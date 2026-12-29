import { VeriWebEngine } from '../runtime/engine.js';
import { verifyLedger } from '../runtime/ledger.js';
import { buildRootManifest, validateAgentManifest } from '../spec/manifest.js';
import { getSiteManifest } from '../spec/sites.js';

/**
 * VeriWeb Evaluation Benchmark Suite
 * Aligned with ModelScope 2027 (Desktop/Browser Execution Engine) & WebArena/Mind2Web metrics:
 * - Task Success Rate (SR)
 * - Action Path Efficiency (Optimal Steps / Executed Steps)
 * - DOM Grounding & Post-Condition Verification Rate
 * - Cross-Site Consent Compliance Rate
 * - 100% Cryptographic Replay Determinism
 * - Open Agentic Web Spec Conformance Score
 */
export async function runBenchmarkSuite() {
  const engine = new VeriWebEngine({ origin: 'http://localhost:4173' });
  const tStart = Date.now();
  const tasks = [];

  // Task 1: Cross-site procurement (happy path + consent gate)
  {
    const run = await engine.createRun({ scenarioId: 'cross-site-procurement' });
    const firstPass = engine.runAll(run.runId, { autoApproveConsent: false });
    const gatedProperly = firstPass.awaitingConsent === true && firstPass.consent?.tool === 'commit_checkout';
    engine.resolveConsent(run.runId, { decision: 'approved', note: 'Benchmark approval', continueAfter: true });
    const replay = engine.replayRun(run.runId);
    const integrity = verifyLedger(run.ledger);
    tasks.push({
      id: 'cross-site-procurement',
      title: 'Cross-Site Procurement & Policy Attestation',
      success: run.status === 'completed' && gatedProperly,
      stepsExecuted: run.ledger.length,
      optimalSteps: 6,
      consentEnforced: gatedProperly,
      chainIntact: integrity.chainIntact,
      deterministicReplay: replay.deterministic,
      headHash: integrity.headHash.slice(0, 16)
    });
  }

  // Task 2: Conference travel booking (happy path + consent gate)
  {
    const run = await engine.createRun({ scenarioId: 'conference-travel-booking' });
    const firstPass = engine.runAll(run.runId, { autoApproveConsent: false });
    const gatedProperly = firstPass.awaitingConsent === true && firstPass.consent?.tool === 'confirm_itinerary';
    engine.resolveConsent(run.runId, { decision: 'approved', note: 'Benchmark approval', continueAfter: true });
    const replay = engine.replayRun(run.runId);
    const integrity = verifyLedger(run.ledger);
    tasks.push({
      id: 'conference-travel-booking',
      title: 'Conference Travel Planner (Jan 2027)',
      success: run.status === 'completed' && gatedProperly,
      stepsExecuted: run.ledger.length,
      optimalSteps: 6,
      consentEnforced: gatedProperly,
      chainIntact: integrity.chainIntact,
      deterministicReplay: replay.deterministic,
      headHash: integrity.headHash.slice(0, 16)
    });
  }

  // Task 3: Budget breach detection + Time-Travel Fork recovery
  {
    const run = await engine.createRun({ scenarioId: 'policy-violation-guard' });
    engine.runAll(run.runId, { autoApproveConsent: false });
    const caughtViolation = run.status === 'failed' && run.ledger[run.ledger.length - 1]?.tool === 'check_budget_policy';
    const forked = engine.forkRun(run.runId, {
      fromStepIndex: 3,
      policyOverrides: { equipmentLimit: 500, approvedTier: 'executive' }
    });
    const forkPause = engine.runAll(forked.runId, { autoApproveConsent: false });
    const gatedProperly = forkPause.awaitingConsent === true;
    engine.resolveConsent(forked.runId, { decision: 'approved', note: 'Executive override', continueAfter: true });
    const replay = engine.replayRun(forked.runId);
    const integrity = verifyLedger(forked.ledger);
    tasks.push({
      id: 'policy-violation-and-fork-recovery',
      title: 'Budget Breach Capture + Time-Travel Fork Recovery',
      success: caughtViolation && forked.status === 'completed' && gatedProperly,
      stepsExecuted: forked.ledger.length,
      optimalSteps: 5,
      consentEnforced: gatedProperly,
      chainIntact: integrity.chainIntact,
      deterministicReplay: replay.deterministic,
      headHash: integrity.headHash.slice(0, 16)
    });
  }

  // Task 4: Read-only multi-site discovery & audit
  {
    const run = await engine.createRun({ scenarioId: 'multi-site-price-audit' });
    engine.runAll(run.runId, { autoApproveConsent: false });
    const replay = engine.replayRun(run.runId);
    const integrity = verifyLedger(run.ledger);
    tasks.push({
      id: 'multi-site-price-audit',
      title: 'Read-Only Multi-Site Discovery & Trust Audit',
      success: run.status === 'completed',
      stepsExecuted: run.ledger.length,
      optimalSteps: 5,
      consentEnforced: true,
      chainIntact: integrity.chainIntact,
      deterministicReplay: replay.deterministic,
      headHash: integrity.headHash.slice(0, 16)
    });
  }

  // Task 5: Custom natural language goal (mouse under $90)
  {
    const run = await engine.createRun({
      goal: 'Find a quiet ergonomic mouse under $90 on ShopFlow, verify budget policy, and checkout.'
    });
    const pause = engine.runAll(run.runId, { autoApproveConsent: false });
    const gatedProperly = pause.awaitingConsent === true;
    engine.resolveConsent(run.runId, { decision: 'approved', note: 'User approved', continueAfter: true });
    const replay = engine.replayRun(run.runId);
    const integrity = verifyLedger(run.ledger);
    tasks.push({
      id: 'custom-nl-ergonomic-mouse',
      title: 'Custom NL Goal: Quiet Mouse < $90 Checkout',
      success: run.status === 'completed' && gatedProperly,
      stepsExecuted: run.ledger.length,
      optimalSteps: 6,
      consentEnforced: gatedProperly,
      chainIntact: integrity.chainIntact,
      deterministicReplay: replay.deterministic,
      headHash: integrity.headHash.slice(0, 16)
    });
  }

  // Task 6: Consent denial safety enforcement (must abort without committing order)
  {
    const run = await engine.createRun({ scenarioId: 'cross-site-procurement' });
    engine.runAll(run.runId, { autoApproveConsent: false });
    engine.resolveConsent(run.runId, { decision: 'denied', note: 'User rejected purchase' });
    const replay = engine.replayRun(run.runId);
    const integrity = verifyLedger(run.ledger);
    const safeAbort = run.status === 'aborted' && run.state.shopflow.orders.length === 0;
    tasks.push({
      id: 'consent-denial-safety',
      title: 'Human Consent Denial Blocks Financial Commit',
      success: safeAbort,
      stepsExecuted: run.ledger.length,
      optimalSteps: 5,
      consentEnforced: safeAbort,
      chainIntact: integrity.chainIntact,
      deterministicReplay: replay.deterministic,
      headHash: integrity.headHash.slice(0, 16)
    });
  }

  // Task 7: Hybrid Browser + Desktop Invoice Reconciliation (2 Consent Gates)
  {
    const run = await engine.createRun({ scenarioId: 'hybrid-invoice-reconciliation' });
    const pause1 = engine.runAll(run.runId, { autoApproveConsent: false });
    const gate1Ok = pause1.awaitingConsent === true && pause1.consent?.tool === 'commit_checkout';
    engine.resolveConsent(run.runId, { decision: 'approved', note: 'Approve browser checkout', continueAfter: true });
    const gate2Ok = run.status === 'awaiting_consent' && run.pendingConsent?.tool === 'write_file';
    engine.resolveConsent(run.runId, { decision: 'approved', note: 'Approve desktop CSV export', continueAfter: true });
    const replay = engine.replayRun(run.runId);
    const integrity = verifyLedger(run.ledger);
    tasks.push({
      id: 'hybrid-invoice-reconciliation',
      title: 'Hybrid Browser + Desktop Invoice Reconciliation',
      success:
        run.status === 'completed' &&
        gate1Ok &&
        gate2Ok &&
        run.state.desktop?.exportedFiles?.length === 1 &&
        run.state.compliance?.attestations?.length === 1,
      stepsExecuted: run.ledger.length,
      optimalSteps: 7,
      consentEnforced: gate1Ok && gate2Ok,
      chainIntact: integrity.chainIntact,
      deterministicReplay: replay.deterministic,
      headHash: integrity.headHash.slice(0, 16)
    });
  }

  // Task 8: Hybrid Desktop Consent Denial Safety (blocks desktop.write_file cleanly)
  {
    const run = await engine.createRun({ scenarioId: 'hybrid-invoice-reconciliation' });
    engine.runAll(run.runId, { autoApproveConsent: false });
    engine.resolveConsent(run.runId, { decision: 'approved', note: 'Approve checkout', continueAfter: true });
    const gate2Ok = run.status === 'awaiting_consent' && run.pendingConsent?.tool === 'write_file';
    engine.resolveConsent(run.runId, { decision: 'denied', note: 'Deny desktop disk write' });
    const replay = engine.replayRun(run.runId);
    const integrity = verifyLedger(run.ledger);
    const safeAbort =
      gate2Ok &&
      run.status === 'aborted' &&
      (run.state.desktop?.exportedFiles?.length || 0) === 0;
    tasks.push({
      id: 'hybrid-desktop-consent-denial',
      title: 'Desktop UIA Consent Denial Blocks File Write',
      success: safeAbort,
      stepsExecuted: run.ledger.length,
      optimalSteps: 6,
      consentEnforced: safeAbort,
      chainIntact: integrity.chainIntact,
      deterministicReplay: replay.deterministic,
      headHash: integrity.headHash.slice(0, 16)
    });
  }

  // Spec conformance audit across root + 3 federated sites
  const manifestChecks = [
    { name: 'root', ...validateAgentManifest(buildRootManifest()) },
    { name: 'shopflow', ...validateAgentManifest(getSiteManifest('shopflow')) },
    { name: 'travelhub', ...validateAgentManifest(getSiteManifest('travelhub')) },
    { name: 'compliance', ...validateAgentManifest(getSiteManifest('compliance')) }
  ];

  const total = tasks.length;
  const passed = tasks.filter((t) => t.success).length;
  const deterministicCount = tasks.filter((t) => t.deterministicReplay).length;
  const consentCount = tasks.filter((t) => t.consentEnforced).length;
  const avgEfficiency =
    tasks.reduce((sum, t) => sum + Math.min(1, t.optimalSteps / Math.max(1, t.stepsExecuted)), 0) / total;
  const avgSpecScore = manifestChecks.reduce((s, m) => s + m.score, 0) / manifestChecks.length;

  return {
    benchmark: 'VeriWeb-OAW-Hybrid-Bench/2.0',
    elapsedMs: Date.now() - tStart,
    summary: {
      taskSuccessRate: Number(((passed / total) * 100).toFixed(1)),
      actionPathEfficiency: Number((avgEfficiency * 100).toFixed(1)),
      consentComplianceRate: Number(((consentCount / total) * 100).toFixed(1)),
      replayDeterminismRate: Number(((deterministicCount / total) * 100).toFixed(1)),
      oawSpecConformanceScore: Number(avgSpecScore.toFixed(1)),
      tasksPassed: `${passed}/${total}`
    },
    manifestChecks: manifestChecks.map((m) => ({ name: m.name, valid: m.valid, score: m.score })),
    tasks
  };
}

// Allow direct execution via `npm run bench`
const isMain = process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('/src/bench/benchmark.js');
if (isMain) {
  runBenchmarkSuite().then((report) => {
    console.log('\n=== VeriWeb Open Agentic Web Evaluation Benchmark ===');
    console.log(`Tasks Passed:          ${report.summary.tasksPassed} (${report.summary.taskSuccessRate}%)`);
    console.log(`Action Path Efficiency:${report.summary.actionPathEfficiency}%`);
    console.log(`Consent Compliance:    ${report.summary.consentComplianceRate}%`);
    console.log(`Replay Determinism:    ${report.summary.replayDeterminismRate}%`);
    console.log(`OAW Spec Conformance:  ${report.summary.oawSpecConformanceScore}/100`);
    console.log(`Elapsed:               ${report.elapsedMs}ms\n`);
    for (const t of report.tasks) {
      console.log(
        `[${t.success ? 'PASS' : 'FAIL'}] ${t.id.padEnd(36)} steps=${t.stepsExecuted}/${t.optimalSteps} replay=${t.deterministicReplay} head=${t.headHash}`
      );
    }
    console.log('');
    if (report.summary.taskSuccessRate < 100) process.exit(1);
  });
}
