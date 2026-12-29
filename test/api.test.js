import test from 'node:test';
import assert from 'node:assert/strict';
import { createVeriWebServer } from '../src/server.js';

test('HTTP Server serves OAW well-known manifests, micro-sites, UI, and full workflow API end-to-end', async () => {
  const { server } = createVeriWebServer({ seedDemo: false });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    // 1. Root UI & Open Agentic Web well-known routes
    const uiRes = await fetch(`${base}/`);
    assert.equal(uiRes.status, 200);
    assert.ok((await uiRes.text()).includes('VeriWeb'));

    const manifestRes = await fetch(`${base}/.well-known/agent-manifest.json`);
    assert.equal(manifestRes.status, 200);
    const manifest = await manifestRes.json();
    assert.equal(manifest.spec_version, 'oaw-mvp/0.2');

    const networkRes = await fetch(`${base}/networks/veriweb.network.json`);
    assert.equal(networkRes.status, 200);
    const network = await networkRes.json();
    assert.equal(network.network_id, 'veriweb.core');

    // 2. Micro-site HTML and manifest
    const shopHtml = await fetch(`${base}/sites/shopflow`);
    assert.equal(shopHtml.status, 200);
    assert.ok((await shopHtml.text()).includes('ShopFlow Commerce'));

    // 3. Manifest Validator API
    const valRes = await fetch(`${base}/api/manifest/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'manifest', document: manifest })
    });
    const valJson = await valRes.json();
    assert.equal(valJson.valid, true);
    assert.equal(valJson.score, 100);

    // 4. Create Run -> Run All (hits consent gate) -> Approve Consent -> Verify -> Replay -> Export
    const createRes = await fetch(`${base}/api/runs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scenarioId: 'cross-site-procurement' })
    });
    assert.equal(createRes.status, 201);
    const { run } = await createRes.json();

    const runAllRes = await fetch(`${base}/api/runs/${run.runId}/run-all`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}'
    });
    const runAllJson = await runAllRes.json();
    assert.equal(runAllJson.awaitingConsent, true);

    const consentRes = await fetch(`${base}/api/runs/${run.runId}/consent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision: 'approved', note: 'API test approval', continueAfter: true })
    });
    const consentJson = await consentRes.json();
    assert.equal(consentJson.run.status, 'completed');

    const verifyRes = await fetch(`${base}/api/runs/${run.runId}/verify`);
    const verifyJson = await verifyRes.json();
    assert.equal(verifyJson.valid, true);

    const replayRes = await fetch(`${base}/api/runs/${run.runId}/replay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}'
    });
    const replayJson = await replayRes.json();
    assert.equal(replayJson.deterministic, true);

    const exportRes = await fetch(`${base}/api/runs/${run.runId}/export`);
    const bundle = await exportRes.json();
    assert.equal(bundle.format, 'veriweb-replay-bundle/1.0');

    // 5. Benchmark API
    const benchRes = await fetch(`${base}/api/benchmark`, { method: 'POST', body: '{}' });
    const benchJson = await benchRes.json();
    assert.equal(benchJson.summary.taskSuccessRate, 100);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
