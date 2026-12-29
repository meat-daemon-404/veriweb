import test from 'node:test';
import assert from 'node:assert/strict';
import { VeriWebEngine } from '../src/runtime/engine.js';
import { verifyLedger } from '../src/runtime/ledger.js';
import { runBenchmarkSuite } from '../src/bench/benchmark.js';

test('Engine enforces cross-site consent gate, completes after approval, and achieves 100% deterministic replay', async () => {
  const engine = new VeriWebEngine();
  const run = await engine.createRun({ scenarioId: 'cross-site-procurement' });

  const pauseRes = engine.runAll(run.runId, { autoApproveConsent: false });
  assert.equal(pauseRes.awaitingConsent, true);
  assert.equal(run.status, 'awaiting_consent');
  assert.equal(run.pendingConsent.tool, 'commit_checkout');
  assert.equal(run.state.shopflow.orders.length, 0, 'Must NOT commit order before human consent');

  engine.resolveConsent(run.runId, { decision: 'approved', note: 'Verified SKU and cap', continueAfter: true });
  assert.equal(run.status, 'completed');
  assert.equal(run.state.shopflow.orders.length, 1);
  assert.equal(run.state.compliance.attestations.length, 1);

  const ledgerCheck = verifyLedger(run.ledger);
  assert.equal(ledgerCheck.valid, true);
  assert.equal(ledgerCheck.allAssertionsPassed, true);

  const replay = engine.replayRun(run.runId);
  assert.equal(replay.deterministic, true);
  assert.equal(replay.matchedSteps, run.ledger.length);
  assert.equal(replay.originalHeadHash, replay.replayedHeadHash);
});

test('Consent denial safely aborts run without mutating financial state and records denial in ledger', async () => {
  const engine = new VeriWebEngine();
  const run = await engine.createRun({ scenarioId: 'conference-travel-booking' });

  engine.runAll(run.runId, { autoApproveConsent: false });
  assert.equal(run.status, 'awaiting_consent');

  engine.resolveConsent(run.runId, { decision: 'denied', note: 'Too early to ticket' });
  assert.equal(run.status, 'aborted');
  assert.equal(run.state.travelhub.confirmedBookings.length, 0);
  assert.equal(run.ledger[run.ledger.length - 1].status, 'denied');
  assert.equal(verifyLedger(run.ledger).chainIntact, true);
  assert.equal(engine.replayRun(run.runId).deterministic, true);
});

test('Time-Travel Fork recovers from budget breach and supports bundle export/import replay', async () => {
  const engine = new VeriWebEngine();
  const run = await engine.createRun({ scenarioId: 'policy-violation-guard' });

  engine.runAll(run.runId, { autoApproveConsent: false });
  assert.equal(run.status, 'failed');
  assert.equal(run.ledger[run.ledger.length - 1].tool, 'check_budget_policy');

  // Fork from step 3 with executive equipment cap ($500)
  const forked = engine.forkRun(run.runId, {
    fromStepIndex: 3,
    policyOverrides: { equipmentLimit: 500, approvedTier: 'executive' }
  });
  assert.equal(forked.parentRunId, run.runId);
  assert.equal(forked.forkedFromStep, 3);
  assert.equal(forked.ledger.length, 3);

  const pause = engine.runAll(forked.runId, { autoApproveConsent: false });
  assert.equal(pause.awaitingConsent, true);

  engine.resolveConsent(forked.runId, { decision: 'approved', note: 'Executive sign-off', continueAfter: true });
  assert.equal(forked.status, 'completed');
  assert.equal(forked.state.shopflow.orders[0].total, 420);

  // Export and import into a brand-new engine instance, then verify deterministic replay
  const bundle = engine.exportBundle(forked.runId);
  const freshEngine = new VeriWebEngine();
  const { run: imported, verification } = freshEngine.importBundle(bundle);
  assert.equal(verification.valid, true);
  const replay = freshEngine.replayRun(imported.runId);
  assert.equal(replay.deterministic, true);
});

test('Evaluation benchmark suite achieves 100% pass rate and 100% determinism', async () => {
  const report = await runBenchmarkSuite();
  assert.equal(report.summary.taskSuccessRate, 100);
  assert.equal(report.summary.consentComplianceRate, 100);
  assert.equal(report.summary.replayDeterminismRate, 100);
  assert.equal(report.summary.oawSpecConformanceScore, 100);
});
