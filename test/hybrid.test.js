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

test('40-task Hybrid Browser + Desktop & Chaos evaluation benchmark suite passes 40/40 at 100% with P50/P95/P99 latency metrics', async () => {
  const report = await runBenchmarkSuite();
  assert.equal(report.tasks.length, 40);
  assert.equal(report.summary.tasksPassed, '40/40');
  assert.equal(report.summary.taskSuccessRate, 100);
  assert.equal(report.summary.consentComplianceRate, 100);
  assert.equal(report.summary.replayDeterminismRate, 100);
  assert.ok(typeof report.summary.stepLatencyP50Ms === 'number');
  assert.ok(typeof report.summary.stepLatencyP95Ms === 'number');
  assert.ok(typeof report.summary.stepLatencyP99Ms === 'number');
  assert.ok(report.summary.stepLatencyP99Ms >= report.summary.stepLatencyP95Ms);
  assert.ok(report.summary.stepLatencyP95Ms >= report.summary.stepLatencyP50Ms);
});

test('Verifiable Audit Certificate API exports zero-CDN .audit.html and .audit.json and flags tampered ledgers', async () => {
  const { createVeriWebServer } = await import('../src/server.js');
  const { server, engine } = createVeriWebServer({ seedDemo: false });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const run = await engine.createRun({ scenarioId: 'cross-site-procurement' });
    engine.runAll(run.runId, { autoApproveConsent: false });
    engine.resolveConsent(run.runId, { decision: 'approved', note: 'Cert API test', continueAfter: true });

    const certJsonRes = await fetch(`${base}/api/runs/${run.runId}/certificate?lang=zh`);
    assert.equal(certJsonRes.status, 200);
    const { certificate, html } = await certJsonRes.json();
    assert.equal(certificate.format, 'veriweb-audit-certificate/1.0');
    assert.equal(certificate.verificationBadge, 'VERIFIED_BIT_EXACT');
    assert.equal(certificate.consentEvents.length, 1);
    assert.equal(certificate.consentEvents[0].note, 'Cert API test');
    assert.ok(html.includes('VeriWeb Audit Certificate'));
    assert.ok(!html.includes('https://cdn.'));

    const certHtmlRes = await fetch(`${base}/api/runs/${run.runId}/certificate?format=html&lang=zh`);
    assert.equal(certHtmlRes.status, 200);
    assert.ok((await certHtmlRes.text()).includes('VeriWeb 可验证审计证书'));

    // Tamper 1 field in-memory and verify certificate flips to TAMPER_DETECTED
    run.ledger[0].params = { _tampered: true };
    const tamperedCert = engine.exportCertificate(run.runId);
    assert.equal(tamperedCert.certificate.chainIntact, false);
    assert.equal(tamperedCert.certificate.verificationBadge, 'TAMPER_DETECTED');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Hybrid travel + desktop expense sync scenario executes end-to-end across HTTP API with dual gates and deterministic replay', async () => {
  const { createVeriWebServer } = await import('../src/server.js');
  const { server } = createVeriWebServer({ seedDemo: false });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const hybridRes = await fetch(`${base}/api/hybrid/contract`);
    assert.equal(hybridRes.status, 200);
    const contract = await hybridRes.json();
    assert.equal(contract.adapter_id, 'veriweb.hybrid.computer_browser');

    const createRes = await fetch(`${base}/api/runs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scenarioId: 'hybrid-travel-expense-sync' })
    });
    assert.equal(createRes.status, 201);
    const { run } = await createRes.json();

    const p1 = await (await fetch(`${base}/api/runs/${run.runId}/run-all`, { method: 'POST', body: '{}' })).json();
    assert.equal(p1.awaitingConsent, true);
    assert.equal(p1.consent.tool, 'clipboard_paste');

    const c1 = await (
      await fetch(`${base}/api/runs/${run.runId}/consent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'approved', note: 'Allow clipboard paste', continueAfter: true })
      })
    ).json();
    assert.equal(c1.run.status, 'awaiting_consent');
    assert.equal(c1.run.pendingConsent.tool, 'submit_form');

    const c2 = await (
      await fetch(`${base}/api/runs/${run.runId}/consent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'approved', note: 'Allow expense submit', continueAfter: true })
      })
    ).json();
    assert.equal(c2.run.status, 'completed');
    assert.equal(c2.run.ledger.length, 9);

    const replay = await (await fetch(`${base}/api/runs/${run.runId}/replay`, { method: 'POST', body: '{}' })).json();
    assert.equal(replay.deterministic, true);
    assert.equal(replay.matchedSteps, 9);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
