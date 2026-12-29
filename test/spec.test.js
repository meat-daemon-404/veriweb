import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRootManifest,
  buildRootNetwork,
  validateAgentManifest,
  validateAgentNetwork
} from '../src/spec/manifest.js';
import {
  getSiteManifest,
  getSiteNetwork,
  renderSiteHtml,
  createInitialSandboxState,
  executeSiteAction
} from '../src/spec/sites.js';

test('Root and federated OAW manifests pass strict conformance validation with 100/100 score', () => {
  const rootRes = validateAgentManifest(buildRootManifest('http://localhost:4173'));
  assert.equal(rootRes.valid, true);
  assert.equal(rootRes.score, 100);
  assert.equal(rootRes.errors.length, 0);

  for (const siteId of ['shopflow', 'travelhub', 'compliance']) {
    const mRes = validateAgentManifest(getSiteManifest(siteId, 'http://localhost:4173'));
    assert.equal(mRes.valid, true, `${siteId} manifest should be valid`);
    assert.equal(mRes.score, 100, `${siteId} manifest should score 100`);

    const nRes = validateAgentNetwork(getSiteNetwork(siteId, 'http://localhost:4173'));
    assert.equal(nRes.valid, true, `${siteId} network should be valid`);
  }

  const rootNetRes = validateAgentNetwork(buildRootNetwork('http://localhost:4173'));
  assert.equal(rootNetRes.valid, true);
  assert.equal(rootNetRes.score, 100);
});

test('Manifest and network validators catch missing fields and broken edges', () => {
  const badManifest = validateAgentManifest({ site: { name: 'Broken', origin: 'ftp://invalid' } });
  assert.equal(badManifest.valid, false);
  assert.ok(badManifest.errors.length >= 3);

  const badNetwork = validateAgentNetwork({
    network_id: 'bad',
    entry_agent: 'ghost',
    agents: [{ id: 'a1' }],
    edges: [{ from: 'a1', to: 'missing_agent' }]
  });
  assert.equal(badNetwork.valid, false);
  assert.ok(badNetwork.errors.some((e) => e.includes('entry_agent')));
  assert.ok(badNetwork.errors.some((e) => e.includes('unknown agent')));
});

test('Sandboxed micro-sites render HTML with agent-manifest link and mutate isolated state cleanly', () => {
  for (const siteId of ['shopflow', 'travelhub', 'compliance']) {
    const html = renderSiteHtml(siteId);
    assert.ok(html.includes('rel="agent-manifest"'));
  }

  const s0 = createInitialSandboxState();
  const r1 = executeSiteAction(s0, { siteId: 'shopflow', tool: 'search_catalog', params: { query: 'keyboard', maxPrice: 180 } });
  assert.equal(r1.ok, true);
  assert.equal(r1.extracted.recommendedSku, 'KB-MECH-75');
  assert.equal(s0.shopflow.currentQuery, '', 'Original state must not be mutated');

  const r2 = executeSiteAction(r1.nextState, { siteId: 'shopflow', tool: 'add_to_cart', params: {} });
  assert.equal(r2.ok, true);
  assert.equal(r2.extracted.cartTotal, 149);

  const r3 = executeSiteAction(r2.nextState, { siteId: 'compliance', tool: 'check_budget_policy', params: { category: 'equipment' } });
  assert.equal(r3.ok, true);
  assert.equal(r3.extracted.compliant, true);
});
