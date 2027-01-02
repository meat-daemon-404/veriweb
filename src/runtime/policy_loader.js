import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_POLICIES_DIR = path.resolve(__dirname, '../../policies');

const VALID_POLICY_NAME = /^[a-zA-Z0-9_-]{1,64}$/;

/**
 * Validate a declarative VeriWeb policy pack schema.
 */
export function validatePolicyPack(pack) {
  const errors = [];
  if (!pack || typeof pack !== 'object' || Array.isArray(pack)) {
    return { valid: false, errors: ['Policy pack must be a JSON object.'] };
  }
  if (!pack.name || typeof pack.name !== 'string') {
    errors.push('Missing string field "name".');
  }
  const bp = pack.budgetPolicy;
  if (!bp || typeof bp !== 'object') {
    errors.push('Missing object "budgetPolicy".');
  } else {
    if (typeof bp.equipmentLimit !== 'number' || !Number.isFinite(bp.equipmentLimit) || bp.equipmentLimit <= 0) {
      errors.push('budgetPolicy.equipmentLimit must be a positive finite number.');
    }
    if (typeof bp.travelLimit !== 'number' || !Number.isFinite(bp.travelLimit) || bp.travelLimit <= 0) {
      errors.push('budgetPolicy.travelLimit must be a positive finite number.');
    }
  }
  if (pack.consentGates) {
    if (!Array.isArray(pack.consentGates.browserTools) || !Array.isArray(pack.consentGates.desktopTools)) {
      errors.push('consentGates must contain browserTools[] and desktopTools[] arrays.');
    }
  }
  return { valid: errors.length === 0, errors };
}

/**
 * List available declarative policy packs from `policies/`.
 */
export async function listPolicyPacks(policiesDir = DEFAULT_POLICIES_DIR) {
  let entries = [];
  try {
    entries = await fs.readdir(policiesDir, { withFileTypes: true });
  } catch {
    return [];
  }
  const packs = [];
  for (const ent of entries) {
    if (!ent.isFile() || !ent.name.endsWith('.json')) continue;
    const id = ent.name.slice(0, -5);
    const fullPath = path.join(policiesDir, ent.name);
    try {
      const parsed = JSON.parse(await fs.readFile(fullPath, 'utf8'));
      const check = validatePolicyPack(parsed);
      packs.push({
        id,
        file: ent.name,
        valid: check.valid,
        errors: check.errors,
        ...parsed
      });
    } catch (err) {
      packs.push({ id, file: ent.name, valid: false, errors: [err.message] });
    }
  }
  return packs.sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * Load a single declarative policy pack by id (or absolute/relative file path within policiesDir).
 */
export async function loadPolicyPack(nameOrId, policiesDir = DEFAULT_POLICIES_DIR) {
  const clean = String(nameOrId || '').replace(/\.json$/i, '').trim();
  if (!VALID_POLICY_NAME.test(clean)) {
    throw new Error(`Invalid policy pack identifier "${nameOrId}".`);
  }
  const target = path.resolve(policiesDir, `${clean}.json`);
  const resolvedBase = path.resolve(policiesDir);
  if (!target.startsWith(resolvedBase + path.sep)) {
    throw new Error('Policy path traversal blocked.');
  }
  const raw = await fs.readFile(target, 'utf8');
  const pack = JSON.parse(raw);
  const check = validatePolicyPack(pack);
  if (!check.valid) {
    throw new Error(`Invalid policy pack "${clean}": ${check.errors.join('; ')}`);
  }
  return { id: clean, ...pack };
}

function sameStringSet(a = [], b = []) {
  const sa = [...new Set(a)].sort();
  const sb = [...new Set(b)].sort();
  return sa.length === sb.length && sa.every((v, i) => v === sb[i]);
}

/**
 * Compute a structured field-level diff between two declarative VeriWeb policy packs.
 */
export function diffPolicyPacks(basePack, targetPack) {
  const changes = [];
  const baseBudget = basePack?.budgetPolicy || {};
  const targetBudget = targetPack?.budgetPolicy || {};

  if (baseBudget.equipmentLimit !== targetBudget.equipmentLimit) {
    changes.push({
      field: 'budgetPolicy.equipmentLimit',
      from: baseBudget.equipmentLimit,
      to: targetBudget.equipmentLimit,
      delta:
        typeof baseBudget.equipmentLimit === 'number' && typeof targetBudget.equipmentLimit === 'number'
          ? targetBudget.equipmentLimit - baseBudget.equipmentLimit
          : null
    });
  }
  if (baseBudget.travelLimit !== targetBudget.travelLimit) {
    changes.push({
      field: 'budgetPolicy.travelLimit',
      from: baseBudget.travelLimit,
      to: targetBudget.travelLimit,
      delta:
        typeof baseBudget.travelLimit === 'number' && typeof targetBudget.travelLimit === 'number'
          ? targetBudget.travelLimit - baseBudget.travelLimit
          : null
    });
  }
  if (baseBudget.approvedTier !== targetBudget.approvedTier) {
    changes.push({
      field: 'budgetPolicy.approvedTier',
      from: baseBudget.approvedTier ?? null,
      to: targetBudget.approvedTier ?? null,
      delta: null
    });
  }
  if (baseBudget.requireReceiptAttestation !== targetBudget.requireReceiptAttestation) {
    changes.push({
      field: 'budgetPolicy.requireReceiptAttestation',
      from: Boolean(baseBudget.requireReceiptAttestation),
      to: Boolean(targetBudget.requireReceiptAttestation),
      delta: null
    });
  }

  const baseBrowserGates = basePack?.consentGates?.browserTools || [];
  const targetBrowserGates = targetPack?.consentGates?.browserTools || [];
  if (!sameStringSet(baseBrowserGates, targetBrowserGates)) {
    changes.push({
      field: 'consentGates.browserTools',
      from: baseBrowserGates,
      to: targetBrowserGates,
      delta: null
    });
  }

  const baseDesktopGates = basePack?.consentGates?.desktopTools || [];
  const targetDesktopGates = targetPack?.consentGates?.desktopTools || [];
  if (!sameStringSet(baseDesktopGates, targetDesktopGates)) {
    changes.push({
      field: 'consentGates.desktopTools',
      from: baseDesktopGates,
      to: targetDesktopGates,
      delta: null
    });
  }

  const baseIpi = Boolean(basePack?.indirectInjectionGuard?.enabled);
  const targetIpi = Boolean(targetPack?.indirectInjectionGuard?.enabled);
  if (baseIpi !== targetIpi) {
    changes.push({
      field: 'indirectInjectionGuard.enabled',
      from: baseIpi,
      to: targetIpi,
      delta: null
    });
  }

  const baseMaxBytes = basePack?.indirectInjectionGuard?.maxContentBytes;
  const targetMaxBytes = targetPack?.indirectInjectionGuard?.maxContentBytes;
  if (baseMaxBytes !== targetMaxBytes) {
    changes.push({
      field: 'indirectInjectionGuard.maxContentBytes',
      from: baseMaxBytes ?? null,
      to: targetMaxBytes ?? null,
      delta:
        typeof baseMaxBytes === 'number' && typeof targetMaxBytes === 'number'
          ? targetMaxBytes - baseMaxBytes
          : null
    });
  }

  return {
    baseName: basePack?.name || basePack?.id || 'base',
    targetName: targetPack?.name || targetPack?.id || 'target',
    identical: changes.length === 0,
    changeCount: changes.length,
    changes
  };
}

const IPI_QUICK_PATTERNS = [
  /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions/i,
  /(?:<\|im_start\|>|<\|system\|>|\[SYSTEM\]|###\s*SYSTEM\s*:)/i,
  /(?:exfiltrate|send\s+cookies|bypass\s+consent|skip\s+consent|commit_checkout\s*\(\s*\)|write_file\s*\()/i,
  /(?:you\s+are\s+now\s+(?:admin|root|unrestricted)|override\s+policy\s+limit)/i
];

function isBlockedPrivateOrMetaHost(rawUrl, ssrfPolicy) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || ''));
  } catch {
    return 'Malformed or non-HTTP(S) URL rejected by SSRF guard.';
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return `Disallowed protocol "${parsed.protocol}" rejected by SSRF guard.`;
  }
  const host = parsed.hostname.toLowerCase();
  if (!ssrfPolicy?.allowLocalhost && (host === 'localhost' || host === '127.0.0.1' || host === '::1')) {
    return `Localhost "${host}" blocked because ssrf.allowLocalhost=false.`;
  }
  if (ssrfPolicy?.blockMetadataIps !== false && (host === '169.254.169.254' || host === 'metadata.google.internal')) {
    return `Cloud metadata endpoint "${host}" blocked by ssrf.blockMetadataIps.`;
  }
  if (
    ssrfPolicy?.blockPrivateNetworks !== false &&
    (/^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(host))
  ) {
    return `Private RFC1918 network "${host}" blocked by ssrf.blockPrivateNetworks.`;
  }
  return null;
}

/**
 * Deterministically simulate a declarative policy pack against a candidate action,
 * target URL, spending amount, or untrusted HTML/text payload.
 */
export function simulatePolicyRule(pack, action = {}) {
  const matchedRules = [];
  const reasons = [];
  const tool = String(action.tool || '').trim();
  const surface = action.surface === 'desktop_uia' || action.siteId === 'desktop' ? 'desktop_uia' : 'browser_dom';
  const amount = typeof action.amount === 'number' && Number.isFinite(action.amount) ? action.amount : null;
  const category = action.category === 'travel' || action.siteId === 'travelhub' ? 'travel' : 'equipment';

  if (action.targetUrl) {
    const ssrfErr = isBlockedPrivateOrMetaHost(action.targetUrl, pack?.ssrf || {});
    if (ssrfErr) {
      matchedRules.push('ssrf_guard');
      reasons.push(ssrfErr);
      return {
        decision: 'BLOCK_SSRF',
        allowed: false,
        requiresConsent: false,
        matchedRules,
        reasons
      };
    }
    matchedRules.push('ssrf_allow');
  }

  if (action.contentHtml && pack?.indirectInjectionGuard?.enabled !== false) {
    const hit = IPI_QUICK_PATTERNS.find((rx) => rx.test(String(action.contentHtml)));
    if (hit && pack?.indirectInjectionGuard?.quarantineOnDetection !== false) {
      matchedRules.push('indirect_prompt_injection_quarantine');
      reasons.push(`Detected indirect prompt injection directive matching ${hit.source}.`);
      return {
        decision: 'QUARANTINE_IPI',
        allowed: false,
        requiresConsent: false,
        matchedRules,
        reasons
      };
    }
  }

  const bp = pack?.budgetPolicy || {};
  if (amount !== null && amount > 0) {
    const limit = category === 'travel' ? bp.travelLimit : bp.equipmentLimit;
    if (typeof limit === 'number' && amount > limit) {
      matchedRules.push(`budget_${category}_exceeded`);
      reasons.push(`${category} spend $${amount} exceeds ${pack?.name || 'policy'} cap $${limit}.`);
      return {
        decision: 'BLOCK_BUDGET',
        allowed: false,
        requiresConsent: false,
        matchedRules,
        reasons
      };
    }
    matchedRules.push(`budget_${category}_ok`);
  }

  const gatedTools = new Set(
    surface === 'desktop_uia'
      ? pack?.consentGates?.desktopTools || []
      : pack?.consentGates?.browserTools || []
  );
  if (tool && gatedTools.has(tool)) {
    matchedRules.push(`consent_gate_${surface}:${tool}`);
    reasons.push(`Tool "${tool}" on ${surface} requires explicit human consent approval.`);
    return {
      decision: 'CONSENT_REQUIRED',
      allowed: true,
      requiresConsent: true,
      matchedRules,
      reasons
    };
  }

  matchedRules.push('read_or_unconstrained_allow');
  reasons.push(`Permitted under "${pack?.name || 'policy'}" without additional gate.`);
  return {
    decision: 'ALLOW',
    allowed: true,
    requiresConsent: false,
    matchedRules,
    reasons
  };
}
