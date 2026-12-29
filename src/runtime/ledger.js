import { GENESIS_HASH, sha256 } from './crypto.js';

/**
 * Compute the canonical SHA-256 hash of a ledger step entry.
 * Excludes non-deterministic timing fields (timestamp, durationMs) from the
 * core execution digest so deterministic replays produce identical hashes!
 */
export function computeStepHash(entry) {
  const hashPayload = {
    stepIndex: entry.stepIndex,
    actionId: entry.actionId,
    siteId: entry.siteId,
    agentId: entry.agentId,
    tool: entry.tool,
    domSelector: entry.domSelector,
    params: entry.params || {},
    preStateHash: entry.preStateHash,
    postStateHash: entry.postStateHash,
    domSnapshotHash: entry.domSnapshotHash,
    status: entry.status,
    verifications: (entry.verifications || []).map((v) => ({
      rule: v.rule,
      passed: v.passed
    })),
    consent: entry.consent
      ? {
          required: Boolean(entry.consent.required),
          riskLevel: entry.consent.riskLevel || 'low',
          decision: entry.consent.decision || 'not_required'
        }
      : { required: false, riskLevel: 'low', decision: 'not_required' },
    prevHash: entry.prevHash
  };
  return sha256(hashPayload);
}

/**
 * Append a new step entry onto a hash-chained verifiable ledger.
 */
export function appendLedgerEntry(ledger, rawEntry) {
  const prevHash = ledger.length > 0 ? ledger[ledger.length - 1].stepHash : GENESIS_HASH;
  const entry = {
    stepIndex: ledger.length,
    actionId: rawEntry.actionId,
    siteId: rawEntry.siteId,
    siteOrigin: rawEntry.siteOrigin,
    agentId: rawEntry.agentId,
    tool: rawEntry.tool,
    description: rawEntry.description || '',
    domSelector: rawEntry.domSelector || 'body',
    params: structuredClone(rawEntry.params || {}),
    preStateHash: rawEntry.preStateHash,
    postStateHash: rawEntry.postStateHash,
    domSnapshotHash: rawEntry.domSnapshotHash,
    domSnapshot: structuredClone(rawEntry.domSnapshot || {}),
    extracted: structuredClone(rawEntry.extracted || {}),
    verifications: structuredClone(rawEntry.verifications || []),
    consent: rawEntry.consent
      ? structuredClone(rawEntry.consent)
      : { required: false, riskLevel: 'low', decision: 'not_required', note: '' },
    status: rawEntry.status,
    error: rawEntry.error || null,
    durationMs: rawEntry.durationMs ?? 0,
    timestamp: rawEntry.timestamp || new Date().toISOString(),
    prevHash
  };

  entry.stepHash = computeStepHash(entry);
  ledger.push(entry);
  return entry;
}

/**
 * Cryptographically verify an entire ledger chain.
 * Detects hash mismatches, broken prevHash links, index tampering, or failed assertions.
 */
export function verifyLedger(ledger) {
  if (!Array.isArray(ledger)) {
    return { valid: false, chainIntact: false, allAssertionsPassed: false, stepCount: 0, issues: ['Ledger is not an array.'], headHash: GENESIS_HASH };
  }

  const issues = [];
  let expectedPrev = GENESIS_HASH;
  let allAssertionsPassed = true;

  for (let i = 0; i < ledger.length; i++) {
    const entry = ledger[i];
    if (entry.stepIndex !== i) {
      issues.push(`Step ${i}: stepIndex mismatch (expected ${i}, got ${entry.stepIndex}).`);
    }
    if (entry.prevHash !== expectedPrev) {
      issues.push(`Step ${i}: broken prevHash link (expected ${expectedPrev.slice(0, 12)}..., got ${String(entry.prevHash).slice(0, 12)}...).`);
    }
    const recomputed = computeStepHash(entry);
    if (entry.stepHash !== recomputed) {
      issues.push(`Step ${i} (${entry.tool}): SHA-256 tamper detected! Expected ${recomputed.slice(0, 12)}..., stored ${String(entry.stepHash).slice(0, 12)}...`);
    }
    if (entry.status !== 'passed' || (entry.verifications || []).some((v) => !v.passed)) {
      allAssertionsPassed = false;
    }
    expectedPrev = entry.stepHash;
  }

  const headHash = ledger.length > 0 ? ledger[ledger.length - 1].stepHash : GENESIS_HASH;
  return {
    valid: issues.length === 0,
    chainIntact: issues.length === 0,
    allAssertionsPassed,
    stepCount: ledger.length,
    headHash,
    issues
  };
}
