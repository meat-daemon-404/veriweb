import test from 'node:test';
import assert from 'node:assert/strict';
import { canonicalJson, sha256, GENESIS_HASH } from '../src/runtime/crypto.js';
import { appendLedgerEntry, verifyLedger } from '../src/runtime/ledger.js';

test('canonicalJson produces identical hashes regardless of key order', () => {
  const a = { z: 1, a: { c: 3, b: 2 }, arr: [{ y: 9, x: 8 }] };
  const b = { arr: [{ x: 8, y: 9 }], a: { b: 2, c: 3 }, z: 1 };
  assert.equal(canonicalJson(a), canonicalJson(b));
  assert.equal(sha256(a), sha256(b));
});

test('Verifiable ledger chains SHA-256 hashes and immediately detects tampering', () => {
  const ledger = [];
  const e0 = appendLedgerEntry(ledger, {
    actionId: 'act_01',
    siteId: 'shopflow',
    siteOrigin: 'http://localhost:4173/sites/shopflow',
    agentId: 'shopflow.front',
    tool: 'search_catalog',
    domSelector: '#shop-search-form',
    params: { query: 'keyboard', maxPrice: 180 },
    preStateHash: sha256({ step: 0 }),
    postStateHash: sha256({ step: 1 }),
    domSnapshotHash: sha256({ ok: true }),
    verifications: [{ rule: 'tool_execution_ok', passed: true, detail: 'ok' }],
    status: 'passed'
  });

  const e1 = appendLedgerEntry(ledger, {
    actionId: 'act_02',
    siteId: 'shopflow',
    siteOrigin: 'http://localhost:4173/sites/shopflow',
    agentId: 'shopflow.front',
    tool: 'add_to_cart',
    domSelector: '#btn-add-cart',
    params: { sku: 'KB-MECH-75' },
    preStateHash: sha256({ step: 1 }),
    postStateHash: sha256({ step: 2 }),
    domSnapshotHash: sha256({ cart: 1 }),
    verifications: [{ rule: 'cart_non_empty', passed: true, detail: 'ok' }],
    status: 'passed'
  });

  assert.equal(e0.prevHash, GENESIS_HASH);
  assert.equal(e1.prevHash, e0.stepHash);

  const okCheck = verifyLedger(ledger);
  assert.equal(okCheck.valid, true);
  assert.equal(okCheck.chainIntact, true);
  assert.equal(okCheck.allAssertionsPassed, true);

  // Tamper with a single parameter on step 0
  const tampered = structuredClone(ledger);
  tampered[0].params.maxPrice = 9999;
  const tamperCheck = verifyLedger(tampered);
  assert.equal(tamperCheck.valid, false);
  assert.equal(tamperCheck.chainIntact, false);
  assert.ok(tamperCheck.issues.some((msg) => msg.includes('SHA-256 tamper detected')));
});
