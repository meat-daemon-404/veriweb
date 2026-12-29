import net from 'node:net';
import { validateAgentManifest } from '../spec/manifest.js';

/**
 * Real Live-URL Discovery & Read-Only Execution Adapter
 *
 * Allows judges and users to inspect ANY real public HTTP(S) URL (or explicitly
 * allowlisted local server URL) to discover:
 * - <link rel="agent-manifest" href="...">
 * - /.well-known/agent-manifest.json and /agent-manifest.json
 * - Embedded JSON-LD (<script type="application/ld+json">)
 * - Interactive HTML <form> contracts and semantic <a href> links
 *
 * Enforces strict SSRF protection (blocks cloud metadata, RFC1918 private LANs,
 * non-HTTP(S) schemes, and link-local IPv6) with clean offline fallback.
 */

const MAX_BODY_BYTES = 512 * 1024; // 512 KB cap for safe HTML/JSON reads

function isPrivateIPv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 cloud metadata / link-local
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  return false;
}

function isPrivateIPv6(ip) {
  const lower = ip.toLowerCase();
  return (
    lower === '::1' ||
    lower === '::' ||
    lower.startsWith('fc') ||
    lower.startsWith('fd') ||
    lower.startsWith('fe80') ||
    lower.startsWith('::ffff:127.') ||
    lower.startsWith('::ffff:10.') ||
    lower.startsWith('::ffff:169.254.') ||
    lower.startsWith('::ffff:192.168.')
  );
}

/**
 * Strictly validate a target URL against SSRF and domain allowlist policies.
 */
export function checkUrlSafety(rawUrl, options = {}) {
  const {
    allowLocalhost = false,
    allowedLocalPorts = [],
    allowedDomains = []
  } = options;

  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    return { allowed: false, reason: 'Invalid URL format.', normalizedUrl: null };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      allowed: false,
      reason: `Blocked non-HTTP(S) protocol "${parsed.protocol}".`,
      normalizedUrl: null
    };
  }

  if (parsed.username || parsed.password) {
    return {
      allowed: false,
      reason: 'Blocked URL containing embedded credentials.',
      normalizedUrl: null
    };
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const port = parsed.port ? Number(parsed.port) : parsed.protocol === 'https:' ? 443 : 80;

  // Explicitly block metadata hostnames
  if (
    hostname === 'metadata.google.internal' ||
    hostname === 'metadata.goog' ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.local')
  ) {
    return {
      allowed: false,
      reason: `SSRF guard blocked internal/metadata host "${hostname}".`,
      normalizedUrl: null
    };
  }

  const isLocal = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
  if (isLocal) {
    if (!allowLocalhost) {
      return {
        allowed: false,
        reason: `SSRF guard blocked localhost target "${hostname}" (allowLocalhost=false).`,
        normalizedUrl: null
      };
    }
    if (allowedLocalPorts.length > 0 && !allowedLocalPorts.includes(port)) {
      return {
        allowed: false,
        reason: `SSRF guard blocked localhost port ${port} (not in allowed local ports).`,
        normalizedUrl: null
      };
    }
    return {
      allowed: true,
      reason: `Allowed controlled local target ${hostname}:${port}.`,
      normalizedUrl: parsed.href,
      origin: parsed.origin,
      isLocal: true
    };
  }

  // Block raw private IPv4 / IPv6 literals
  const ipVersion = net.isIP(hostname);
  if (ipVersion === 4 && isPrivateIPv4(hostname)) {
    return {
      allowed: false,
      reason: `SSRF guard blocked private/metadata IPv4 address "${hostname}".`,
      normalizedUrl: null
    };
  }
  if (ipVersion === 6 && isPrivateIPv6(hostname)) {
    return {
      allowed: false,
      reason: `SSRF guard blocked private/link-local IPv6 address "${hostname}".`,
      normalizedUrl: null
    };
  }

  // Optional domain allowlist check
  if (Array.isArray(allowedDomains) && allowedDomains.length > 0) {
    const matched = allowedDomains.some((d) => {
      const clean = String(d).toLowerCase().trim();
      return hostname === clean || hostname.endsWith('.' + clean);
    });
    if (!matched) {
      return {
        allowed: false,
        reason: `Domain "${hostname}" is not in the configured domain allowlist.`,
        normalizedUrl: null
      };
    }
  }

  return {
    allowed: true,
    reason: `Public HTTP(S) target "${hostname}" passed SSRF policy.`,
    normalizedUrl: parsed.href,
    origin: parsed.origin,
    isLocal: false
  };
}

/**
 * Extract structured agentic web signals from raw HTML:
 * - <title>, <meta name="description">
 * - <link rel="agent-manifest" href="...">
 * - <script type="application/ld+json">
 * - <form> action/method/inputs
 * - Semantic <a href> links
 */
export function parseHtmlSignals(html, baseUrl) {
  const source = String(html || '');

  const titleMatch = source.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decodeEntities(titleMatch[1].trim()).slice(0, 140) : '';

  const descMatch = source.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']*)["'][^>]*>/i)
    || source.match(/<meta[^>]*content=["']([^"']*)["'][^>]*name=["']description["'][^>]*>/i);
  const description = descMatch ? decodeEntities(descMatch[1].trim()).slice(0, 220) : '';

  // Discover <link rel="agent-manifest" href="...">
  const manifestLinks = [];
  const linkRegex = /<link\b([^>]+)>/gi;
  let lm;
  while ((lm = linkRegex.exec(source)) !== null) {
    const attrs = parseAttributes(lm[1]);
    if (attrs.rel && /\bagent-manifest\b/i.test(attrs.rel) && attrs.href) {
      try {
        manifestLinks.push(new URL(attrs.href, baseUrl).href);
      } catch {
        // Ignore malformed href
      }
    }
  }

  // Extract JSON-LD blocks
  const jsonLd = [];
  const ldRegex = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let ld;
  while ((ld = ldRegex.exec(source)) !== null && jsonLd.length < 6) {
    try {
      const parsed = JSON.parse(ld[1].trim());
      jsonLd.push({
        type: parsed['@type'] || (Array.isArray(parsed['@graph']) ? 'Graph' : 'Unknown'),
        name: parsed.name || parsed.headline || null
      });
    } catch {
      jsonLd.push({ type: 'MalformedJsonLd', name: null });
    }
  }

  // Extract HTML forms & input fields (WebMCP candidate actions)
  const forms = [];
  const formRegex = /<form\b([^>]*)>([\s\S]*?)<\/form>/gi;
  let fm;
  while ((fm = formRegex.exec(source)) !== null && forms.length < 10) {
    const fAttrs = parseAttributes(fm[1]);
    const inner = fm[2];
    const inputs = [];
    const inputRegex = /<(?:input|select|textarea)\b([^>]*)>/gi;
    let im;
    while ((im = inputRegex.exec(inner)) !== null && inputs.length < 12) {
      const iAttrs = parseAttributes(im[1]);
      if (iAttrs.name || iAttrs.id) {
        inputs.push({
          name: iAttrs.name || iAttrs.id,
          type: iAttrs.type || 'text'
        });
      }
    }
    forms.push({
      id: fAttrs.id || null,
      method: (fAttrs.method || 'GET').toUpperCase(),
      action: fAttrs.action ? safeResolveUrl(fAttrs.action, baseUrl) : baseUrl,
      inputs
    });
  }

  // Extract semantic navigation links (deduplicated, capped at 12)
  const links = [];
  const seenHref = new Set();
  const aRegex = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let am;
  while ((am = aRegex.exec(source)) !== null && links.length < 12) {
    const aAttrs = parseAttributes(am[1]);
    if (!aAttrs.href || aAttrs.href.startsWith('#') || /^javascript:/i.test(aAttrs.href)) continue;
    const resolved = safeResolveUrl(aAttrs.href, baseUrl);
    if (!resolved || seenHref.has(resolved)) continue;
    seenHref.add(resolved);
    const text = decodeEntities(am[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 60);
    links.push({ href: resolved, text: text || resolved });
  }

  // Extract interactive buttons with data-risk or id
  const buttons = [];
  const btnRegex = /<button\b([^>]*)>([\s\S]*?)<\/button>/gi;
  let bm;
  while ((bm = btnRegex.exec(source)) !== null && buttons.length < 10) {
    const bAttrs = parseAttributes(bm[1]);
    const label = decodeEntities(bm[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 50);
    buttons.push({
      id: bAttrs.id || null,
      risk: bAttrs['data-risk'] || 'low',
      label
    });
  }

  return {
    title,
    description,
    manifestLinks,
    jsonLd,
    forms,
    buttons,
    links
  };
}

function parseAttributes(attrString) {
  const attrs = {};
  const re = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
  let m;
  while ((m = re.exec(attrString)) !== null) {
    attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  }
  return attrs;
}

function safeResolveUrl(href, baseUrl) {
  try {
    return new URL(href, baseUrl).href;
  } catch {
    return null;
  }
}

function decodeEntities(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&middot;/g, '·')
    .replace(/&rarr;/g, '->')
    .replace(/&larr;/g, '<-');
}

async function safeFetchText(url, timeoutMs = 8000) {
  const res = await fetch(url, {
    method: 'GET',
    redirect: 'follow',
    headers: {
      'User-Agent': 'VeriWeb-OAW-Inspector/1.0 (+https://open-agentic-web.org)',
      Accept: 'text/html,application/json,application/xhtml+xml;q=0.9,*/*;q=0.8'
    },
    signal: AbortSignal.timeout(timeoutMs)
  });

  const contentType = res.headers.get('content-type') || '';
  const reader = res.body?.getReader();
  let text = '';
  if (reader) {
    const chunks = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        chunks.push(value.slice(0, Math.max(0, value.byteLength - (total - MAX_BODY_BYTES))));
        await reader.cancel();
        break;
      }
      chunks.push(value);
    }
    text = Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
  } else {
    text = (await res.text()).slice(0, MAX_BODY_BYTES);
  }

  return {
    ok: res.ok,
    status: res.status,
    finalUrl: res.url || url,
    contentType,
    text
  };
}

/**
 * Probe a live URL (HTML + OAW agent-manifest.json discovery) safely with offline fallback.
 */
export async function probeLiveUrl(rawUrl, options = {}) {
  const safety = checkUrlSafety(rawUrl, options);
  if (!safety.allowed) {
    return {
      safety,
      fetched: false,
      offlineFallback: false,
      error: safety.reason,
      htmlSignals: null,
      manifestDiscovery: null
    };
  }

  let pageFetch;
  try {
    pageFetch = await safeFetchText(safety.normalizedUrl, options.timeoutMs || 8000);
  } catch (err) {
    return {
      safety,
      fetched: false,
      offlineFallback: true,
      error: `Live network fetch unavailable (${err.message}); recorded offline fallback snapshot.`,
      htmlSignals: {
        title: '(Offline Fallback)',
        description: 'Target unreachable in current network environment.',
        manifestLinks: [],
        jsonLd: [],
        forms: [],
        buttons: [],
        links: []
      },
      manifestDiscovery: {
        found: false,
        checkedUrls: [
          `${safety.origin}/.well-known/agent-manifest.json`,
          `${safety.origin}/agent-manifest.json`
        ],
        manifestUrl: null,
        validation: null
      }
    };
  }

  // If the URL directly returned JSON (e.g. an agent-manifest.json URL), handle it cleanly
  let htmlSignals;
  let directManifestDoc = null;
  if (pageFetch.contentType.includes('application/json')) {
    try {
      directManifestDoc = JSON.parse(pageFetch.text);
    } catch {
      directManifestDoc = null;
    }
    htmlSignals = {
      title: directManifestDoc?.site?.name || 'JSON Endpoint',
      description: directManifestDoc?.site?.description || '',
      manifestLinks: directManifestDoc ? [pageFetch.finalUrl] : [],
      jsonLd: [],
      forms: [],
      buttons: [],
      links: []
    };
  } else {
    htmlSignals = parseHtmlSignals(pageFetch.text, pageFetch.finalUrl);
  }

  // Discover candidate OAW manifest URLs in priority order
  const candidateUrls = [];
  for (const href of htmlSignals.manifestLinks) {
    if (!candidateUrls.includes(href)) candidateUrls.push(href);
  }
  const wellKnown = `${safety.origin}/.well-known/agent-manifest.json`;
  const rootManifest = `${safety.origin}/agent-manifest.json`;
  if (!candidateUrls.includes(wellKnown)) candidateUrls.push(wellKnown);
  if (!candidateUrls.includes(rootManifest)) candidateUrls.push(rootManifest);

  let foundManifest = null;
  let foundUrl = null;
  const checkedUrls = [];

  if (directManifestDoc && typeof directManifestDoc === 'object' && directManifestDoc.spec_version) {
    foundManifest = directManifestDoc;
    foundUrl = pageFetch.finalUrl;
    checkedUrls.push(pageFetch.finalUrl);
  } else {
    for (const candidate of candidateUrls) {
      const candSafe = checkUrlSafety(candidate, options);
      if (!candSafe.allowed) continue;
      checkedUrls.push(candidate);
      try {
        const mRes = await safeFetchText(candidate, options.timeoutMs || 5000);
        if (mRes.ok) {
          const parsed = JSON.parse(mRes.text);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            foundManifest = parsed;
            foundUrl = candidate;
            break;
          }
        }
      } catch {
        // Candidate missing or non-JSON; continue
      }
    }
  }

  const validation = foundManifest ? validateAgentManifest(foundManifest) : null;

  return {
    safety,
    fetched: true,
    offlineFallback: false,
    httpStatus: pageFetch.status,
    finalUrl: pageFetch.finalUrl,
    contentType: pageFetch.contentType,
    htmlSignals,
    manifestDiscovery: {
      found: Boolean(foundManifest),
      checkedUrls,
      manifestUrl: foundUrl,
      specVersion: foundManifest?.spec_version || null,
      frontAgent: foundManifest?.front_agent?.id || null,
      capabilities: foundManifest?.front_agent?.capabilities || [],
      validation
    }
  };
}
