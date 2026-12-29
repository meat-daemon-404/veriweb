import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { checkUrlSafety, parseHtmlSignals, probeLiveUrl } from '../src/runtime/live_adapter.js';
import { createVeriWebServer } from '../src/server.js';
import { verifyLedger } from '../src/runtime/ledger.js';

test('SSRF safety guard strictly blocks cloud metadata, private LANs, and non-HTTP schemes', () => {
  const blockedUrls = [
    'http://169.254.169.254/latest/meta-data/',
    'http://10.0.0.1/admin',
    'http://192.168.1.10/config',
    'http://172.16.5.2/internal',
    'http://metadata.google.internal/computeMetadata/v1/',
    'http://[::1]:8080/',
    'file:///etc/passwd',
    'ftp://example.com/file',
    'https://user:pass@example.com/'
  ];

  for (const url of blockedUrls) {
    const res = checkUrlSafety(url, { allowLocalhost: false });
    assert.equal(res.allowed, false, `Expected SSRF guard to block ${url}`);
  }

  // Localhost only allowed when explicitly permitted + port matched
  assert.equal(checkUrlSafety('http://127.0.0.1:4173/sites/shopflow', { allowLocalhost: false }).allowed, false);
  assert.equal(
    checkUrlSafety('http://127.0.0.1:9999/secret', { allowLocalhost: true, allowedLocalPorts: [4173] }).allowed,
    false
  );
  assert.equal(
    checkUrlSafety('http://127.0.0.1:4173/sites/shopflow', { allowLocalhost: true, allowedLocalPorts: [4173] }).allowed,
    true
  );

  // Public HTTPS allowed by default, and domain allowlist enforced when provided
  assert.equal(checkUrlSafety('https://example.com/docs').allowed, true);
  assert.equal(checkUrlSafety('https://evil.example.org/', { allowedDomains: ['example.com'] }).allowed, false);
  assert.equal(checkUrlSafety('https://docs.example.com/', { allowedDomains: ['example.com'] }).allowed, true);
});

test('parseHtmlSignals extracts agent-manifest link, JSON-LD, forms, buttons, and links', () => {
  const html = `<!doctype html>
  <html>
    <head>
      <title>Demo Storefront</title>
      <meta name="description" content="OAW Demo Page" />
      <link rel="agent-manifest" href="/.well-known/agent-manifest.json" />
      <script type="application/ld+json">{"@type":"WebSite","name":"Demo Store"}</script>
    </head>
    <body>
      <form id="search-f" action="/search" method="GET">
        <input name="q" type="search" />
        <input name="maxPrice" type="number" />
      </form>
      <button id="buy-btn" data-risk="financial">Commit Purchase</button>
      <a href="/catalog">Browse Catalog</a>
    </body>
  </html>`;

  const signals = parseHtmlSignals(html, 'https://demo.example.com/page');
  assert.equal(signals.title, 'Demo Storefront');
  assert.equal(signals.description, 'OAW Demo Page');
  assert.deepEqual(signals.manifestLinks, ['https://demo.example.com/.well-known/agent-manifest.json']);
  assert.equal(signals.jsonLd[0].type, 'WebSite');
  assert.equal(signals.forms.length, 1);
  assert.equal(signals.forms[0].inputs.length, 2);
  assert.equal(signals.buttons[0].risk, 'financial');
  assert.equal(signals.links[0].href, 'https://demo.example.com/catalog');
});

test('Live-URL Discovery Audit executes real HTTP fetch, validates OAW manifest, logs SSRF refusal, and replays deterministically', async () => {
  const { server } = createVeriWebServer({ seedDemo: false });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    // 1. Live audit of a real OAW micro-site (/sites/shopflow)
    const auditRes = await fetch(`${base}/api/live/audit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetUrl: `${base}/sites/shopflow` })
    });
    assert.equal(auditRes.status, 201);
    const { run, probe } = await auditRes.json();

    assert.equal(probe.fetched, true);
    assert.equal(probe.manifestDiscovery.found, true);
    assert.equal(probe.manifestDiscovery.validation.score, 100);
    assert.equal(run.status, 'completed');
    assert.equal(run.ledger.length, 4);
    assert.equal(run.state.liveAudit.readinessGrade, 'A (OAW-Native)');
    assert.equal(verifyLedger(run.ledger).valid, true);

    // 2. Verify 100% bit-exact deterministic replay of the live audit run
    const replayRes = await fetch(`${base}/api/runs/${run.runId}/replay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}'
    });
    const replay = await replayRes.json();
    assert.equal(replay.deterministic, true);
    assert.equal(replay.matchedSteps, 4);

    // 3. SSRF block attempt is rejected and cryptographically recorded in the ledger
    const ssrfRes = await fetch(`${base}/api/live/audit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetUrl: 'http://169.254.169.254/latest/meta-data/' })
    });
    assert.equal(ssrfRes.status, 201);
    const ssrfData = await ssrfRes.json();
    assert.equal(ssrfData.probe.safety.allowed, false);
    assert.equal(ssrfData.run.status, 'failed');
    assert.equal(ssrfData.run.ledger.length, 1);
    assert.equal(ssrfData.run.ledger[0].tool, 'ssrf_policy_guard');
    assert.equal(verifyLedger(ssrfData.run.ledger).chainIntact, true);

    // 4. Offline fallback when target host/port is unreachable
    const closedSrv = http.createServer();
    await new Promise((resolve) => closedSrv.listen(0, '127.0.0.1', resolve));
    const deadPort = closedSrv.address().port;
    await new Promise((resolve) => closedSrv.close(resolve));

    const offlineProbe = await probeLiveUrl(`http://127.0.0.1:${deadPort}/`, {
      allowLocalhost: true,
      allowedLocalPorts: [deadPort],
      timeoutMs: 1500
    });
    assert.equal(offlineProbe.safety.allowed, true);
    assert.equal(offlineProbe.fetched, false);
    assert.equal(offlineProbe.offlineFallback, true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
