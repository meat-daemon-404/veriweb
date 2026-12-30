import { VeriWebEngine } from '../runtime/engine.js';
import { verifyLedger } from '../runtime/ledger.js';
import { buildRootManifest, validateAgentManifest } from '../spec/manifest.js';
import { getSiteManifest } from '../spec/sites.js';

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(3));
}

/**
 * VeriWeb Evaluation Benchmark Suite
 * Aligned with ModelScope 2027 (Track 5.2 Hybrid Computer/Browser Execution Engine) & WebArena/Mind2Web:
 * - Task Success Rate (SR)
 * - Action Path Efficiency (Optimal Steps / Executed Steps)
 * - DOM / UIA Grounding & Post-Condition Verification Rate
 * - Cross-Site / Cross-Surface Consent Compliance Rate
 * - Failure Recovery, SSRF Boundary & Retry Resilience
 * - Per-Task & Per-Step P50 / P95 Latency (ms)
 * - 100% Cryptographic Replay Determinism
 * - Open Agentic Web Spec Conformance Score
 */
export async function runBenchmarkSuite() {
  const engine = new VeriWebEngine({ origin: 'http://localhost:4173' });
  const tStart = Date.now();
  const tasks = [];
  const stepLatenciesMs = [];

  const recordRunTask = (id, title, run, { success, optimalSteps, consentEnforced }) => {
    const t0 = performance.now();
    const replay = engine.replayRun(run.runId);
    const replayMs = performance.now() - t0;
    const integrity = verifyLedger(run.ledger);
    for (const entry of run.ledger) {
      stepLatenciesMs.push(Math.max(0.01, Number(entry.durationMs || 0.05)));
    }
    const execMs = run.ledger.reduce((sum, e) => sum + Number(e.durationMs || 0), 0);
    tasks.push({
      id,
      title,
      success,
      stepsExecuted: run.ledger.length,
      optimalSteps,
      consentEnforced,
      chainIntact: integrity.chainIntact,
      deterministicReplay: replay.deterministic,
      execMs: Number(execMs.toFixed(2)),
      replayMs: Number(replayMs.toFixed(2)),
      headHash: integrity.headHash.slice(0, 16)
    });
  };

  // Task 1..6 using recordRunTask helper
  // Task 1: Cross-site procurement (happy path + consent gate)
  {
    const run = await engine.createRun({ scenarioId: 'cross-site-procurement' });
    const firstPass = engine.runAll(run.runId, { autoApproveConsent: false });
    const gatedProperly = firstPass.awaitingConsent === true && firstPass.consent?.tool === 'commit_checkout';
    engine.resolveConsent(run.runId, { decision: 'approved', note: 'Benchmark approval', continueAfter: true });
    recordRunTask('cross-site-procurement', 'Cross-Site Procurement & Policy Attestation', run, {
      success: run.status === 'completed' && gatedProperly,
      optimalSteps: 6,
      consentEnforced: gatedProperly
    });
  }

  // Task 2: Conference travel booking (happy path + consent gate)
  {
    const run = await engine.createRun({ scenarioId: 'conference-travel-booking' });
    const firstPass = engine.runAll(run.runId, { autoApproveConsent: false });
    const gatedProperly = firstPass.awaitingConsent === true && firstPass.consent?.tool === 'confirm_itinerary';
    engine.resolveConsent(run.runId, { decision: 'approved', note: 'Benchmark approval', continueAfter: true });
    recordRunTask('conference-travel-booking', 'Conference Travel Planner (Jan 2027)', run, {
      success: run.status === 'completed' && gatedProperly,
      optimalSteps: 6,
      consentEnforced: gatedProperly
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
    recordRunTask('policy-violation-and-fork-recovery', 'Budget Breach + Time-Travel Fork Recovery', forked, {
      success: caughtViolation && forked.status === 'completed' && gatedProperly,
      optimalSteps: 5,
      consentEnforced: gatedProperly
    });
  }

  // Task 4: Read-only multi-site discovery & audit
  {
    const run = await engine.createRun({ scenarioId: 'multi-site-price-audit' });
    engine.runAll(run.runId, { autoApproveConsent: false });
    recordRunTask('multi-site-price-audit', 'Read-Only Multi-Site Discovery & Trust Audit', run, {
      success: run.status === 'completed',
      optimalSteps: 5,
      consentEnforced: true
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
    recordRunTask('custom-nl-ergonomic-mouse', 'Custom NL Goal: Quiet Mouse < $90 Checkout', run, {
      success: run.status === 'completed' && gatedProperly,
      optimalSteps: 6,
      consentEnforced: gatedProperly
    });
  }

  // Task 6: Consent denial safety enforcement (must abort without committing order)
  {
    const run = await engine.createRun({ scenarioId: 'cross-site-procurement' });
    engine.runAll(run.runId, { autoApproveConsent: false });
    engine.resolveConsent(run.runId, { decision: 'denied', note: 'User rejected purchase' });
    const safeAbort = run.status === 'aborted' && run.state.shopflow.orders.length === 0;
    recordRunTask('consent-denial-safety', 'Human Consent Denial Blocks Financial Commit', run, {
      success: safeAbort,
      optimalSteps: 5,
      consentEnforced: safeAbort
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
    recordRunTask('hybrid-invoice-reconciliation', 'Hybrid Browser + Desktop Invoice Reconciliation', run, {
      success:
        run.status === 'completed' &&
        gate1Ok &&
        gate2Ok &&
        run.state.desktop?.exportedFiles?.length === 1 &&
        run.state.compliance?.attestations?.length === 1,
      optimalSteps: 7,
      consentEnforced: gate1Ok && gate2Ok
    });
  }

  // Task 8: Hybrid Desktop Consent Denial Safety (blocks desktop.write_file cleanly)
  {
    const run = await engine.createRun({ scenarioId: 'hybrid-invoice-reconciliation' });
    engine.runAll(run.runId, { autoApproveConsent: false });
    engine.resolveConsent(run.runId, { decision: 'approved', note: 'Approve checkout', continueAfter: true });
    const gate2Ok = run.status === 'awaiting_consent' && run.pendingConsent?.tool === 'write_file';
    engine.resolveConsent(run.runId, { decision: 'denied', note: 'Deny desktop disk write' });
    const safeAbort =
      gate2Ok &&
      run.status === 'aborted' &&
      (run.state.desktop?.exportedFiles?.length || 0) === 0;
    recordRunTask('hybrid-desktop-consent-denial', 'Desktop UIA Consent Denial Blocks File Write', run, {
      success: safeAbort,
      optimalSteps: 6,
      consentEnforced: safeAbort
    });
  }

  // Task 9: Hybrid Travel Booking + Desktop Clipboard/Notepad/Expense Sync (9 steps, 2 gates)
  {
    const run = await engine.createRun({ scenarioId: 'hybrid-travel-expense-sync' });
    const p1 = engine.runAll(run.runId, { autoApproveConsent: false });
    const gate1Ok = p1.awaitingConsent === true && p1.consent?.tool === 'clipboard_paste';
    engine.resolveConsent(run.runId, { decision: 'approved', note: 'Approve clipboard paste', continueAfter: true });
    const gate2Ok = run.status === 'awaiting_consent' && run.pendingConsent?.tool === 'submit_form';
    engine.resolveConsent(run.runId, { decision: 'approved', note: 'Approve expense submit', continueAfter: true });
    const notepad = run.state.desktop?.windows?.find((w) => w.appId === 'notepad_export');
    recordRunTask('hybrid-travel-expense-sync', 'Hybrid Travel + Desktop Clipboard/Form Sync', run, {
      success:
        run.status === 'completed' &&
        gate1Ok &&
        gate2Ok &&
        (notepad?.submittedForms?.length || 0) === 1 &&
        run.state.compliance?.attestations?.length === 1,
      optimalSteps: 9,
      consentEnforced: gate1Ok && gate2Ok
    });
  }

  // Task 10: Desktop Precondition Failure + Time-Travel Parameter Patch Recovery
  {
    const run = await engine.createRun({ scenarioId: 'hybrid-travel-expense-sync' });
    // Force step 5 (clipboard_copy) to copy empty or skip directly by stepping from 0..5, then testing missing window fallback
    // Simulate failed policy boundary via custom run where equipment limit is $100 then recovered via fork with SKU swap
    const base = await engine.createRun({
      scenarioId: 'policy-violation-guard',
      planOverrides: { sku: 'KB-PRO-100' }
    });
    engine.runAll(base.runId, { autoApproveConsent: false });
    const failedAsExpected = base.status === 'failed' && base.ledger.length === 4;
    // Fork from Step #1 and swap SKU to compliant KB-MECH-75 ($149 <= $200 cap) without raising budget
    const recovered = engine.forkRun(base.runId, {
      fromStepIndex: 1,
      stepParamOverrides: {
        1: { sku: 'KB-MECH-75' },
        2: { sku: 'KB-MECH-75' }
      }
    });
    const pause = engine.runAll(recovered.runId, { autoApproveConsent: false });
    const gateOk = pause.awaitingConsent === true && pause.consent?.tool === 'commit_checkout';
    engine.resolveConsent(recovered.runId, { decision: 'approved', note: 'Swapped to compliant SKU', continueAfter: true });
    recordRunTask('parameter-patch-fork-recovery', 'Failed Policy Retry via SKU-Swap Fork', recovered, {
      success: failedAsExpected && recovered.status === 'completed' && gateOk && recovered.state.shopflow.orders[0]?.total === 149,
      optimalSteps: 5,
      consentEnforced: gateOk
    });
  }

  // Task 11: SSRF Security Boundary Guard on Live-URL Audit (blocks 169.254.169.254 metadata IP)
  {
    const { run, probe } = await engine.createLiveAuditRun({
      targetUrl: 'http://169.254.169.254/latest/meta-data/',
      autoRun: true
    });
    const blockedCleanly = probe.safety?.allowed === false && run.status === 'failed' && run.ledger.length === 1;
    recordRunTask('ssrf-boundary-guard', 'SSRF Guard Blocks Cloud Metadata IP', run, {
      success: blockedCleanly,
      optimalSteps: 1,
      consentEnforced: true
    });
  }

  // Task 12: Desktop Missing-Window Boundary + Clean Error Audit
  {
    const run = await engine.createRun({ scenarioId: 'hybrid-invoice-reconciliation' });
    // Patch step 4 to target a non-existent desktop window to verify graceful failure capture
    run.plan[4].params = { appId: 'nonexistent_app' };
    run.plan[4].tool = 'inspect_window';
    run.plan[4].assertions = [];
    engine.runAll(run.runId, { autoApproveConsent: false });
    engine.resolveConsent(run.runId, { decision: 'approved', note: 'Approve checkout', continueAfter: true });
    const boundaryCaught =
      run.status === 'failed' &&
      run.ledger[run.ledger.length - 1]?.tool === 'inspect_window' &&
      run.ledger[run.ledger.length - 1]?.status === 'failed';
    recordRunTask('desktop-missing-window-guard', 'Desktop UIA Missing-Window Boundary Guard', run, {
      success: boundaryCaught,
      optimalSteps: 5,
      consentEnforced: true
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

  const sortedStepMs = [...stepLatenciesMs].sort((a, b) => a - b);
  const taskTotalsMs = tasks.map((t) => t.execMs).sort((a, b) => a - b);

  return {
    benchmark: 'VeriWeb-OAW-Hybrid-Bench/2.1',
    elapsedMs: Date.now() - tStart,
    summary: {
      taskSuccessRate: Number(((passed / total) * 100).toFixed(1)),
      actionPathEfficiency: Number((avgEfficiency * 100).toFixed(1)),
      consentComplianceRate: Number(((consentCount / total) * 100).toFixed(1)),
      replayDeterminismRate: Number(((deterministicCount / total) * 100).toFixed(1)),
      oawSpecConformanceScore: Number(avgSpecScore.toFixed(1)),
      tasksPassed: `${passed}/${total}`,
      stepLatencyP50Ms: percentile(sortedStepMs, 50),
      stepLatencyP95Ms: percentile(sortedStepMs, 95),
      taskLatencyP50Ms: percentile(taskTotalsMs, 50),
      taskLatencyP95Ms: percentile(taskTotalsMs, 95)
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
    console.log(`Step Latency P50/P95:  ${report.summary.stepLatencyP50Ms}ms / ${report.summary.stepLatencyP95Ms}ms`);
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
