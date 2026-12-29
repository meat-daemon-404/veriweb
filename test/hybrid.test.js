import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWindowsUiaDryRunProbe,
  createInitialDesktopState,
  executeDesktopAction,
  HYBRID_ADAPTER_CONTRACT
} from '../src/runtime/desktop_adapter.js';
import { VeriWebEngine } from '../src/runtime/engine.js';
import { verifyLedger } from '../src/runtime/ledger.js';
import { runBenchmarkSuite } from '../src/bench/benchmark.js';

test('Hybrid adapter exposes browser_dom + desktop_uia contract and read-only UIA probe', () => {
  assert.equal(HYBRID_ADAPTER_CONTRACT.adapter_id, 'veriweb.hybrid.computer_browser');
  assert.ok(HYBRID_ADAPTER_CONTRACT.surfaces.browser_dom.sites.includes('shopflow'));
  assert.ok(HYBRID_ADAPTER_CONTRACT.surfaces.desktop_uia.gated_actions.includes('write_file'));
  assert.ok(HYBRID_ADAPTER_CONTRACT.surfaces.desktop_uia.gated_actions.includes('clipboard_paste'));
  assert.ok(HYBRID_ADAPTER_CONTRACT.surfaces.desktop_uia.gated_actions.includes('submit_form'));

  const probe = buildWindowsUiaDryRunProbe('Explorer; calc');
  assert.equal(probe.readonly, true);
  assert.ok(probe.command.includes('UIAutomationClient'));
  assert.ok(!probe.command.includes('; calc'));
});

test('Desktop UIA actions mutate isolated state cleanly and enforce clipboard preconditions', () => {
  const s0 = { desktop: createInitialDesktopState() };
  const pasteEmpty = executeDesktopAction(s0, { tool: 'clipboard_paste', params: {} });
  assert.equal(pasteEmpty.ok, false);

  const copied = executeDesktopAction(s0, { tool: 'clipboard_copy', params: { text: 'INV-2027-01' } });
  assert.equal(copied.ok, true);
  assert.equal(s0.desktop.clipboard.text, '', 'Original state must remain immutable');

  const pasted = executeDesktopAction(copied.nextState, { tool: 'clipboard_paste', params: {} });
  assert.equal(pasted.ok, true);
  assert.equal(pasted.extracted.pasted, true);

  const submitted = executeDesktopAction(pasted.nextState, { tool: 'submit_form', params: { formName: 'Batch_01' } });
  assert.equal(submitted.ok, true);
  assert.equal(submitted.extracted.submissionId, 'SUB-UIA-0001');
});

test('Hybrid Browser + Desktop workflow enforces dual Consent Gates, blocks denied disk writes, and replays bit-exact', async () => {
  const engine = new VeriWebEngine();
  const run = await engine.createRun({ scenarioId: 'hybrid-invoice-reconciliation' });

  // Gate 1: browser_dom shopflow.commit_checkout
  const pause1 = engine.runAll(run.runId, { autoApproveConsent: false });
  assert.equal(pause1.awaitingConsent, true);
  assert.equal(pause1.consent.tool, 'commit_checkout');
  assert.equal(pause1.consent.statePreview.surface, 'browser_dom');

  engine.resolveConsent(run.runId, { decision: 'approved', note: 'Approve browser order', continueAfter: true });

  // Gate 2: desktop_uia desktop.write_file
  assert.equal(run.status, 'awaiting_consent');
  assert.equal(run.pendingConsent.tool, 'write_file');
  assert.equal(run.pendingConsent.statePreview.surface, 'desktop_uia');

  engine.resolveConsent(run.runId, { decision: 'approved', note: 'Approve desktop CSV write', continueAfter: true });
  assert.equal(run.status, 'completed');
  assert.equal(run.state.desktop.exportedFiles.length, 1);
  assert.equal(run.state.compliance.attestations.length, 1);
  assert.equal(verifyLedger(run.ledger).valid, true);

  const replay = engine.replayRun(run.runId);
  assert.equal(replay.deterministic, true);
  assert.equal(replay.matchedSteps, 7);

  // Denial on Desktop Gate 2 must leave exportedFiles empty and abort cleanly
  const deniedRun = await engine.createRun({ scenarioId: 'hybrid-invoice-reconciliation' });
  engine.runAll(deniedRun.runId, { autoApproveConsent: false });
  engine.resolveConsent(deniedRun.runId, { decision: 'approved', note: 'Approve order', continueAfter: true });
  engine.resolveConsent(deniedRun.runId, { decision: 'denied', note: 'Block local file export' });
  assert.equal(deniedRun.status, 'aborted');
  assert.equal(deniedRun.state.desktop.exportedFiles.length, 0);
  assert.equal(verifyLedger(deniedRun.ledger).chainIntact, true);
  assert.equal(engine.replayRun(deniedRun.runId).deterministic, true);
});

test('8-task Hybrid Browser + Desktop evaluation benchmark suite passes 8/8 at 100%', async () => {
  const report = await runBenchmarkSuite();
  assert.equal(report.tasks.length, 8);
  assert.equal(report.summary.tasksPassed, '8/8');
  assert.equal(report.summary.taskSuccessRate, 100);
  assert.equal(report.summary.consentComplianceRate, 100);
  assert.equal(report.summary.replayDeterminismRate, 100);
});
