import { makeId, sha256, GENESIS_HASH } from './crypto.js';
import { appendLedgerEntry, verifyLedger } from './ledger.js';
import { verifyStepExecution } from './verifier.js';
import { generatePlan, SCENARIOS, MODELSCOPE_PRESET } from './planner.js';
import { createInitialSandboxState, executeSiteAction } from '../spec/sites.js';
import { probeLiveUrl } from './live_adapter.js';
import {
  createInitialDesktopState,
  executeHybridAction,
  HYBRID_ADAPTER_CONTRACT
} from './desktop_adapter.js';
import { buildAuditCertificateJson, renderAuditCertificateHtml } from './certificate.js';
import { loadPolicyPack, listPolicyPacks } from './policy_loader.js';
import { scanIndirectPromptInjection } from './audit_verifier.js';

/**
 * Execute a read-only verifiable inspection step against an immutable captured
 * live-URL probe snapshot so live web audits support 100% deterministic replay.
 */
function executeLiveSnapshotAction(state, step) {
  const nextState = structuredClone(state);
  const snap = nextState.liveProbeSnapshot;
  if (!snap) {
    return {
      ok: false,
      error: 'Missing liveProbeSnapshot in run state.',
      nextState,
      domSelector: 'document',
      domSnapshot: {},
      extracted: {}
    };
  }

  if (!nextState.liveAudit) {
    nextState.liveAudit = {
      targetUrl: snap.safety?.normalizedUrl || step.params?.targetUrl || '',
      safetyPassed: false,
      fetched: false,
      offlineFallback: false,
      manifestFound: false,
      conformanceScore: 0,
      readinessGrade: null
    };
  }

  if (step.tool === 'ssrf_policy_guard') {
    const allowed = Boolean(snap.safety?.allowed);
    nextState.liveAudit.safetyPassed = allowed;
    return {
      ok: allowed,
      error: allowed ? undefined : snap.safety?.reason || 'Blocked by SSRF policy.',
      nextState,
      domSelector: 'policy://ssrf-guard',
      domSnapshot: {
        url: snap.safety?.normalizedUrl || step.params?.targetUrl || '',
        allowed,
        isLocal: Boolean(snap.safety?.isLocal)
      },
      extracted: snap.safety || {}
    };
  }

  if (step.tool === 'fetch_html_signals') {
    const signals = snap.htmlSignals || {};
    nextState.liveAudit.fetched = Boolean(snap.fetched);
    nextState.liveAudit.offlineFallback = Boolean(snap.offlineFallback);
    return {
      ok: true,
      nextState,
      domSelector: 'head > link[rel="agent-manifest"], form, a[href]',
      domSnapshot: {
        finalUrl: snap.finalUrl || snap.safety?.normalizedUrl || '',
        httpStatus: snap.httpStatus ?? null,
        offlineFallback: Boolean(snap.offlineFallback),
        title: signals.title || '',
        manifestLinkCount: (signals.manifestLinks || []).length,
        jsonLdCount: (signals.jsonLd || []).length,
        formCount: (signals.forms || []).length,
        buttonCount: (signals.buttons || []).length,
        linkCount: (signals.links || []).length
      },
      extracted: {
        fetched: Boolean(snap.fetched),
        offlineFallback: Boolean(snap.offlineFallback),
        warning: snap.error || null,
        ...signals
      }
    };
  }

  if (step.tool === 'discover_oaw_manifest') {
    const md = snap.manifestDiscovery || {};
    const score = md.validation?.score ?? 0;
    nextState.liveAudit.manifestFound = Boolean(md.found);
    nextState.liveAudit.conformanceScore = score;
    return {
      ok: true,
      nextState,
      domSelector: 'link[rel="agent-manifest"]',
      domSnapshot: {
        found: Boolean(md.found),
        manifestUrl: md.manifestUrl || null,
        specVersion: md.specVersion || null,
        conformanceScore: score,
        checkedUrls: md.checkedUrls || []
      },
      extracted: md
    };
  }

  if (step.tool === 'seal_readiness_report') {
    const md = snap.manifestDiscovery || {};
    const signals = snap.htmlSignals || {};
    let grade = 'C (Legacy HTML)';
    let recommendation = 'Add /.well-known/agent-manifest.json and <link rel="agent-manifest"> to enable WebMCP agent discovery.';
    if (md.found && md.validation?.valid) {
      grade = 'A (OAW-Native)';
      recommendation = `Conforming OAW site (${md.specVersion}, score ${md.validation.score}/100) with ${(md.capabilities || []).length} declared WebMCP capabilities.`;
    } else if ((signals.jsonLd || []).length > 0 || (signals.forms || []).length > 0) {
      grade = 'B (Structured Web)';
      recommendation = `Detected ${(signals.forms || []).length} form(s) and ${(signals.jsonLd || []).length} JSON-LD block(s); wrap forms in an OAW agent-manifest.json to advertise safe consent gates.`;
    } else if (snap.offlineFallback) {
      grade = 'OFFLINE (Fallback)';
      recommendation = 'Target unreachable in offline environment; run again with network access or point at a local OAW micro-site.';
    }

    nextState.liveAudit.readinessGrade = grade;
    const report = {
      targetUrl: snap.finalUrl || snap.safety?.normalizedUrl || '',
      readinessGrade: grade,
      manifestFound: Boolean(md.found),
      conformanceScore: md.validation?.score ?? 0,
      formsDiscovered: (signals.forms || []).length,
      jsonLdBlocks: (signals.jsonLd || []).length,
      semanticLinks: (signals.links || []).length,
      recommendation
    };

    return {
      ok: true,
      nextState,
      domSelector: 'veriweb://readiness-report',
      domSnapshot: report,
      extracted: report
    };
  }

  return {
    ok: false,
    error: `Unknown live adapter tool "${step.tool}".`,
    nextState,
    domSelector: 'document',
    domSnapshot: {},
    extracted: {}
  };
}

function executeAction(preState, step, origin) {
  if (step.siteId === 'live') {
    return executeLiveSnapshotAction(preState, step);
  }
  return executeHybridAction(preState, step, {
    executeBrowserAction: executeSiteAction,
    origin
  });
}

/**
 * VeriWeb Workflow Runtime Engine
 *
 * Orchestrates multi-site Open Agentic Web runs with:
 * - Step-by-step or continuous execution
 * - Explicit Cross-Site Human Consent Gates
 * - Hash-chained Verifiable Step Ledger
 * - Time-Travel Pause & What-If Forking (branching DAG of runs)
 * - 100% Deterministic Replay & Bundle Export/Import
 */
export class VeriWebEngine {
  constructor(options = {}) {
    this.origin = options.origin || 'http://localhost:4173';
    this.runs = new Map();
    this.llmConfig = {
      baseUrl:
        options.llmBaseUrl ||
        process.env.LLM_BASE_URL ||
        (process.env.MODELSCOPE_API_KEY ? MODELSCOPE_PRESET.baseUrl : ''),
      apiKey: options.llmApiKey || process.env.LLM_API_KEY || process.env.MODELSCOPE_API_KEY || '',
      model: options.llmModel || process.env.LLM_MODEL || MODELSCOPE_PRESET.model
    };
  }

  getHybridContract() {
    return HYBRID_ADAPTER_CONTRACT;
  }

  async listPolicyPacks() {
    return listPolicyPacks();
  }

  scanExternalContent(text) {
    return scanIndirectPromptInjection(text);
  }

  getPlannerConfigPublic() {
    return {
      llmConfigured: Boolean(this.llmConfig.baseUrl && this.llmConfig.apiKey),
      baseUrl: this.llmConfig.baseUrl || '',
      model: this.llmConfig.model || MODELSCOPE_PRESET.model,
      preset: MODELSCOPE_PRESET
    };
  }

  setPlannerConfig({ baseUrl, apiKey, model }) {
    if (baseUrl !== undefined) this.llmConfig.baseUrl = String(baseUrl).trim();
    if (apiKey !== undefined) this.llmConfig.apiKey = String(apiKey).trim();
    if (model !== undefined) this.llmConfig.model = String(model).trim();
    return this.getPlannerConfigPublic();
  }

  listScenarios() {
    return SCENARIOS;
  }

  listRuns() {
    return Array.from(this.runs.values())
      .map((r) => this.summarizeRun(r))
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }

  getRun(runId) {
    const run = this.runs.get(runId);
    if (!run) throw new Error(`Run "${runId}" not found.`);
    return run;
  }

  summarizeRun(run) {
    const integrity = verifyLedger(run.ledger);
    return {
      runId: run.runId,
      scenarioId: run.scenarioId,
      goal: run.goal,
      status: run.status,
      plannerUsed: run.plannerUsed,
      parentRunId: run.parentRunId,
      forkedFromStep: run.forkedFromStep,
      currentStepIndex: run.currentStepIndex,
      totalSteps: run.plan.length,
      ledgerCount: run.ledger.length,
      headHash: integrity.headHash,
      chainIntact: integrity.chainIntact,
      pendingConsent: run.pendingConsent,
      createdAt: run.createdAt,
      updatedAt: run.updatedAt
    };
  }

  /**
   * Create a new verifiable multi-site workflow run.
   */
  async createRun({
    scenarioId = null,
    goal = '',
    plannerMode = 'deterministic',
    policyOverrides = {},
    policyPack = null,
    planOverrides = {}
  } = {}) {
    const scenario = SCENARIOS.find((s) => s.id === scenarioId) || null;
    const resolvedGoal = goal || scenario?.goal || SCENARIOS[0].goal;
    const resolvedScenarioId = scenario?.id || (goal ? 'custom-goal' : SCENARIOS[0].id);
    const loadedPack = policyPack ? await loadPolicyPack(policyPack) : null;
    const mergedPolicy = {
      ...(scenario?.defaultPolicyOverrides || {}),
      ...(loadedPack?.budgetPolicy || {}),
      ...policyOverrides
    };

    const planResult = await generatePlan({
      scenarioId: scenario?.id || null,
      goal: resolvedGoal,
      overrides: planOverrides,
      plannerMode,
      llmConfig: this.llmConfig
    });

    const initialState = createInitialSandboxState(mergedPolicy);
    initialState.desktop = createInitialDesktopState();
    const now = new Date().toISOString();
    const runId = makeId('run');

    const run = {
      runId,
      scenarioId: resolvedScenarioId,
      goal: resolvedGoal,
      plannerMode,
      plannerUsed: planResult.plannerUsed,
      plannerWarnings: planResult.warnings,
      policyOverrides: mergedPolicy,
      parentRunId: null,
      forkedFromStep: null,
      status: 'ready',
      plan: planResult.steps,
      currentStepIndex: 0,
      initialState: structuredClone(initialState),
      state: structuredClone(initialState),
      stateSnapshots: [structuredClone(initialState)],
      ledger: [],
      pendingConsent: null,
      consentGrants: {},
      createdAt: now,
      updatedAt: now
    };

    this.runs.set(runId, run);
    return run;
  }

  /**
   * Create and optionally execute a real Live-URL Discovery & Read-Only Audit Run.
   * Captures live HTTP HTML/OAW manifest signals once into an immutable snapshot
   * so the entire 4-step inspection is recorded in the SHA-256 hash-chained ledger
   * and supports 100% bit-exact deterministic replay.
   */
  async createLiveAuditRun({
    targetUrl,
    allowLocalhost = true,
    allowedLocalPorts = [],
    allowedDomains = [],
    autoRun = true
  } = {}) {
    const probe = await probeLiveUrl(targetUrl, {
      allowLocalhost,
      allowedLocalPorts,
      allowedDomains
    });

    const initialState = createInitialSandboxState();
    initialState.liveProbeSnapshot = probe;

    const plan = [
      {
        actionId: 'act_01_ssrf_policy_guard',
        siteId: 'live',
        agentId: 'veriweb.live-inspector',
        tool: 'ssrf_policy_guard',
        description: `Validate "${targetUrl}" against SSRF, metadata IP, and protocol safety policy.`,
        params: { targetUrl },
        assertions: [],
        riskLevel: 'low',
        requiresConsent: false
      },
      {
        actionId: 'act_02_fetch_html_signals',
        siteId: 'live',
        agentId: 'veriweb.live-inspector',
        tool: 'fetch_html_signals',
        description: 'Fetch live HTML & extract <link rel="agent-manifest">, JSON-LD, forms, and semantic links.',
        params: { targetUrl },
        assertions: [],
        riskLevel: 'low',
        requiresConsent: false
      },
      {
        actionId: 'act_03_discover_oaw_manifest',
        siteId: 'live',
        agentId: 'veriweb.live-inspector',
        tool: 'discover_oaw_manifest',
        description: 'Discover & validate /.well-known/agent-manifest.json against OAW-MVP/0.2 specification.',
        params: { targetUrl },
        assertions: [],
        riskLevel: 'low',
        requiresConsent: false
      },
      {
        actionId: 'act_04_seal_readiness_report',
        siteId: 'live',
        agentId: 'veriweb.live-inspector',
        tool: 'seal_readiness_report',
        description: 'Seal verifiable Open Agentic Web readiness grade & WebMCP upgrade summary.',
        params: { targetUrl },
        assertions: [{ type: 'field_truthy', field: 'readinessGrade' }],
        riskLevel: 'low',
        requiresConsent: false
      }
    ];

    const now = new Date().toISOString();
    const runId = makeId('live');
    const run = {
      runId,
      scenarioId: 'live-url-audit',
      goal: `Live Open Agentic Web Discovery & Read-Only Inspection: ${targetUrl}`,
      plannerMode: 'live-adapter',
      plannerUsed: 'live-url-adapter',
      plannerWarnings: probe.offlineFallback ? [probe.error] : [],
      policyOverrides: {},
      parentRunId: null,
      forkedFromStep: null,
      status: 'ready',
      plan,
      currentStepIndex: 0,
      initialState: structuredClone(initialState),
      state: structuredClone(initialState),
      stateSnapshots: [structuredClone(initialState)],
      ledger: [],
      pendingConsent: null,
      consentGrants: {},
      createdAt: now,
      updatedAt: now
    };

    this.runs.set(runId, run);
    if (autoRun) {
      this.runAll(runId, { autoApproveConsent: false });
    }
    return { run, probe };
  }

  /**
   * Execute the next single step of a run.
   * Stops cleanly at Consent Gates unless explicit approval was already granted.
   */
  stepRun(runId, { autoApproveConsent = false } = {}) {
    const run = this.getRun(runId);

    if (run.status === 'completed' || run.status === 'failed' || run.status === 'aborted') {
      return { run, stepped: false, reason: `Run is already ${run.status}.` };
    }

    if (run.currentStepIndex >= run.plan.length) {
      run.status = 'completed';
      run.updatedAt = new Date().toISOString();
      return { run, stepped: false, reason: 'All planned steps completed.' };
    }

    const step = run.plan[run.currentStepIndex];

    // Check cross-site human consent gate
    const grant = run.consentGrants[run.currentStepIndex];
    if (step.requiresConsent && !grant) {
      if (autoApproveConsent) {
        run.consentGrants[run.currentStepIndex] = {
          decision: 'approved',
          decidedAt: new Date().toISOString(),
          note: 'Auto-approved by benchmark/test policy.'
        };
      } else {
        run.status = 'awaiting_consent';
        run.pendingConsent = {
          stepIndex: run.currentStepIndex,
          actionId: step.actionId,
          siteId: step.siteId,
          agentId: step.agentId,
          tool: step.tool,
          riskLevel: step.riskLevel,
          description: step.description,
          params: step.params,
          statePreview: {
            surface: step.surface || (step.siteId === 'desktop' ? 'desktop_uia' : 'browser_dom'),
            shopflowCart: run.state.shopflow.cart,
            heldFlightId: run.state.travelhub.heldFlightId,
            desktopActiveWindow: run.state.desktop?.activeWindow || null,
            desktopClipboard: run.state.desktop?.clipboard?.text || null
          }
        };
        run.updatedAt = new Date().toISOString();
        return { run, stepped: false, awaitingConsent: true, consent: run.pendingConsent };
      }
    }

    const activeGrant = run.consentGrants[run.currentStepIndex] || null;
    const preState = structuredClone(run.state);
    const preStateHash = sha256(preState);
    const t0 = Date.now();

    // If user explicitly denied consent, record denial in the cryptographic ledger and abort cleanly
    if (activeGrant && activeGrant.decision === 'denied') {
      const entry = appendLedgerEntry(run.ledger, {
        actionId: step.actionId,
        siteId: step.siteId,
        siteOrigin: `${this.origin}/sites/${step.siteId}`,
        agentId: step.agentId,
        tool: step.tool,
        description: step.description,
        domSelector: 'consent-gate',
        params: step.params,
        preStateHash,
        postStateHash: preStateHash,
        domSnapshotHash: sha256({ consentDenied: true }),
        domSnapshot: { consentDenied: true },
        extracted: { consentDenied: true },
        verifications: [{ rule: 'human_consent_granted', passed: false, detail: 'Action blocked by human consent denial.' }],
        consent: {
          required: true,
          riskLevel: step.riskLevel,
          decision: 'denied',
          decidedAt: activeGrant.decidedAt,
          note: activeGrant.note || ''
        },
        status: 'denied',
        error: 'Blocked by human consent gate.',
        durationMs: Date.now() - t0
      });
      run.stateSnapshots.push(structuredClone(run.state));
      run.pendingConsent = null;
      run.status = 'aborted';
      run.updatedAt = new Date().toISOString();
      return { run, stepped: true, entry };
    }

    // Execute structured WebMCP / DOM action on isolated sandbox (or live snapshot)
    const execResult = executeAction(preState, step, this.origin);
    const verification = verifyStepExecution(step, execResult, preState);
    const durationMs = Date.now() - t0;

    run.state = execResult.nextState;
    run.stateSnapshots.push(structuredClone(run.state));

    const postStateHash = sha256(run.state);
    const domSnapshotHash = sha256(execResult.domSnapshot || {});
    const passed = Boolean(execResult.ok && verification.passed);

    const entry = appendLedgerEntry(run.ledger, {
      actionId: step.actionId,
      siteId: step.siteId,
      siteOrigin: `${this.origin}/sites/${step.siteId}`,
      agentId: step.agentId,
      tool: step.tool,
      description: step.description,
      domSelector: execResult.domSelector,
      params: step.params,
      preStateHash,
      postStateHash,
      domSnapshotHash,
      domSnapshot: execResult.domSnapshot,
      extracted: execResult.extracted,
      verifications: verification.checks,
      consent: step.requiresConsent
        ? {
            required: true,
            riskLevel: step.riskLevel,
            decision: activeGrant?.decision || 'approved',
            decidedAt: activeGrant?.decidedAt || new Date().toISOString(),
            note: activeGrant?.note || ''
          }
        : { required: false, riskLevel: step.riskLevel, decision: 'not_required', note: '' },
      status: passed ? 'passed' : 'failed',
      error: passed ? null : execResult.error || verification.checks.find((c) => !c.passed)?.detail || 'Assertion failed',
      durationMs
    });

    run.pendingConsent = null;
    run.currentStepIndex += 1;

    if (!passed) {
      run.status = 'failed';
    } else if (run.currentStepIndex >= run.plan.length) {
      run.status = 'completed';
    } else {
      run.status = 'paused';
    }
    run.updatedAt = new Date().toISOString();

    return { run, stepped: true, entry };
  }

  /**
   * Execute steps continuously until completion, failure, or Consent Gate pause.
   */
  runAll(runId, { autoApproveConsent = false } = {}) {
    const run = this.getRun(runId);
    let stepsExecuted = 0;
    const maxLoops = run.plan.length + 2;

    for (let i = 0; i < maxLoops; i++) {
      if (['completed', 'failed', 'aborted'].includes(run.status)) break;
      const result = this.stepRun(runId, { autoApproveConsent });
      if (result.awaitingConsent) {
        return { run, stepsExecuted, awaitingConsent: true, consent: result.consent };
      }
      if (!result.stepped) break;
      stepsExecuted += 1;
    }
    return { run, stepsExecuted, awaitingConsent: false };
  }

  pauseRun(runId) {
    const run = this.getRun(runId);
    if (!['completed', 'failed', 'aborted'].includes(run.status)) {
      run.status = 'paused';
      run.updatedAt = new Date().toISOString();
    }
    return run;
  }

  /**
   * Approve or deny a pending cross-site Consent Gate, then immediately execute that gated step.
   */
  resolveConsent(runId, { decision = 'approved', note = '', continueAfter = false } = {}) {
    const run = this.getRun(runId);
    if (run.status !== 'awaiting_consent' || !run.pendingConsent) {
      throw new Error(`Run "${runId}" is not awaiting consent.`);
    }
    const normalized = decision === 'approve' || decision === 'approved' ? 'approved' : 'denied';
    run.consentGrants[run.pendingConsent.stepIndex] = {
      decision: normalized,
      decidedAt: new Date().toISOString(),
      note: String(note || '')
    };
    run.status = 'paused';
    const stepOutcome = this.stepRun(runId);
    if (continueAfter && normalized === 'approved' && !['completed', 'failed', 'aborted'].includes(run.status)) {
      this.runAll(runId, { autoApproveConsent: false });
    }
    return { run, stepOutcome };
  }

  /**
   * Time-Travel Fork:
   * Clone a run from any historical step boundary (0 .. ledger.length),
   * optionally apply budget policy overrides or step parameter patches,
   * and create a new independent verifiable branch!
   */
  forkRun(runId, { fromStepIndex = null, policyOverrides = {}, stepParamOverrides = {}, newGoal = null } = {}) {
    const parent = this.getRun(runId);
    const maxForkIdx = parent.ledger.length;
    const forkIdx = fromStepIndex == null ? Math.max(0, maxForkIdx - 1) : Math.max(0, Math.min(Number(fromStepIndex), maxForkIdx));

    const newRunId = makeId('fork');
    const now = new Date().toISOString();

    // Clone preserved prefix ledger & state snapshots up to forkIdx
    const preservedLedger = structuredClone(parent.ledger.slice(0, forkIdx));
    const preservedSnapshots = structuredClone(parent.stateSnapshots.slice(0, forkIdx + 1));
    const baseState = structuredClone(preservedSnapshots[preservedSnapshots.length - 1] || parent.initialState);

    // Apply policy overrides into the live forked state (e.g. executive budget limit override)
    if (policyOverrides && Object.keys(policyOverrides).length > 0) {
      baseState.budgetPolicy = {
        ...baseState.budgetPolicy,
        ...policyOverrides
      };
      preservedSnapshots[preservedSnapshots.length - 1] = structuredClone(baseState);
    }

    // Clone plan and apply optional parameter patches for steps >= forkIdx
    const forkedPlan = structuredClone(parent.plan).map((step, idx) => {
      if (idx >= forkIdx && stepParamOverrides[idx]) {
        return {
          ...step,
          params: { ...step.params, ...stepParamOverrides[idx] }
        };
      }
      return step;
    });

    const forkedRun = {
      runId: newRunId,
      scenarioId: parent.scenarioId,
      goal: newGoal || `${parent.goal} [Forked @ step ${forkIdx}]`,
      plannerMode: parent.plannerMode,
      plannerUsed: parent.plannerUsed,
      plannerWarnings: [...parent.plannerWarnings],
      policyOverrides: { ...parent.policyOverrides, ...policyOverrides },
      parentRunId: parent.runId,
      forkedFromStep: forkIdx,
      status: forkIdx >= forkedPlan.length ? 'completed' : 'paused',
      plan: forkedPlan,
      currentStepIndex: forkIdx,
      initialState: structuredClone(parent.initialState),
      state: baseState,
      stateSnapshots: preservedSnapshots,
      ledger: preservedLedger,
      pendingConsent: null,
      consentGrants: {},
      createdAt: now,
      updatedAt: now
    };

    this.runs.set(newRunId, forkedRun);
    return forkedRun;
  }

  /**
   * Export a self-contained Verifiable Audit Certificate (.audit.json + .audit.html)
   * including secondary deterministic replay verification.
   */
  exportCertificate(runId, { lang = 'en' } = {}) {
    const run = this.getRun(runId);
    const replayResult = this.replayRun(runId);
    const certificate = buildAuditCertificateJson(run, replayResult);
    const html = renderAuditCertificateHtml(certificate, { lang });
    return { certificate, html };
  }

  /**
   * Export a self-contained verifiable replay bundle (.veriweb.json).
   */
  exportBundle(runId) {
    const run = this.getRun(runId);
    const verification = verifyLedger(run.ledger);
    const bundle = {
      format: 'veriweb-replay-bundle/1.0',
      exportedAt: new Date().toISOString(),
      origin: this.origin,
      runId: run.runId,
      scenarioId: run.scenarioId,
      goal: run.goal,
      plannerUsed: run.plannerUsed,
      parentRunId: run.parentRunId,
      forkedFromStep: run.forkedFromStep,
      policyOverrides: run.policyOverrides,
      initialState: run.initialState,
      plan: run.plan,
      ledger: run.ledger,
      headHash: verification.headHash,
      integrity: verification
    };
    bundle.bundleDigest = sha256({
      runId: bundle.runId,
      initialState: bundle.initialState,
      headHash: bundle.headHash,
      stepHashes: bundle.ledger.map((e) => e.stepHash)
    });
    return bundle;
  }

  /**
   * Import a previously exported .veriweb.json replay bundle into the runtime.
   */
  importBundle(bundle) {
    if (!bundle || bundle.format !== 'veriweb-replay-bundle/1.0' || !Array.isArray(bundle.ledger)) {
      throw new Error('Invalid VeriWeb replay bundle format.');
    }
    const verification = verifyLedger(bundle.ledger);
    const runId = makeId('imp');
    const now = new Date().toISOString();

    // Reconstruct state snapshots by replaying actions from initialState
    let state = structuredClone(bundle.initialState || createInitialSandboxState(bundle.policyOverrides));
    const snapshots = [structuredClone(state)];
    for (const entry of bundle.ledger) {
      if (entry.status !== 'denied') {
        const res = executeAction(state, { siteId: entry.siteId, tool: entry.tool, params: entry.params }, this.origin);
        state = res.nextState;
      }
      snapshots.push(structuredClone(state));
    }

    const run = {
      runId,
      scenarioId: bundle.scenarioId || 'imported',
      goal: bundle.goal || 'Imported VeriWeb trace bundle',
      plannerMode: 'deterministic',
      plannerUsed: bundle.plannerUsed || 'imported',
      plannerWarnings: [],
      policyOverrides: bundle.policyOverrides || {},
      parentRunId: bundle.runId || null,
      forkedFromStep: bundle.forkedFromStep ?? null,
      status: verification.allAssertionsPassed && bundle.ledger.length >= (bundle.plan?.length || 0) ? 'completed' : 'paused',
      plan: structuredClone(bundle.plan || []),
      currentStepIndex: bundle.ledger.length,
      initialState: structuredClone(bundle.initialState || createInitialSandboxState()),
      state,
      stateSnapshots: snapshots,
      ledger: structuredClone(bundle.ledger),
      pendingConsent: null,
      consentGrants: {},
      createdAt: now,
      updatedAt: now
    };

    this.runs.set(runId, run);
    return { run, verification };
  }

  /**
   * Deterministic Replay Verification:
   * Re-executes every recorded step from genesis on a clean sandbox state and
   * compares every SHA-256 preStateHash, postStateHash, domSnapshotHash, and stepHash.
   */
  replayRun(runIdOrBundle) {
    const source = typeof runIdOrBundle === 'string' ? this.exportBundle(runIdOrBundle) : runIdOrBundle;
    const originalLedger = source.ledger || [];
    const ledgerIntegrity = verifyLedger(originalLedger);

    let replayState = structuredClone(source.initialState || createInitialSandboxState(source.policyOverrides));
    // If this run was forked with a policy override at forkedFromStep, apply policy override at that boundary
    const forkStep = source.forkedFromStep;

    const replayedLedger = [];
    const mismatches = [];

    for (let i = 0; i < originalLedger.length; i++) {
      if (forkStep != null && i === forkStep && source.policyOverrides) {
        replayState.budgetPolicy = { ...replayState.budgetPolicy, ...source.policyOverrides };
      }
      const orig = originalLedger[i];
      const planStep = source.plan?.[i] || {
        actionId: orig.actionId,
        siteId: orig.siteId,
        agentId: orig.agentId,
        tool: orig.tool,
        description: orig.description,
        params: orig.params,
        assertions: [],
        riskLevel: orig.consent?.riskLevel || 'low',
        requiresConsent: Boolean(orig.consent?.required)
      };

      const preState = structuredClone(replayState);
      const preStateHash = sha256(preState);

      let entry;
      if (orig.status === 'denied') {
        entry = appendLedgerEntry(replayedLedger, {
          actionId: orig.actionId,
          siteId: orig.siteId,
          siteOrigin: orig.siteOrigin,
          agentId: orig.agentId,
          tool: orig.tool,
          description: orig.description,
          domSelector: 'consent-gate',
          params: orig.params,
          preStateHash,
          postStateHash: preStateHash,
          domSnapshotHash: sha256({ consentDenied: true }),
          domSnapshot: { consentDenied: true },
          extracted: { consentDenied: true },
          verifications: orig.verifications,
          consent: orig.consent,
          status: 'denied',
          error: orig.error,
          durationMs: 0
        });
      } else {
        const execResult = executeAction(preState, planStep, this.origin);
        const verification = verifyStepExecution(planStep, execResult, preState);
        replayState = execResult.nextState;
        const postStateHash = sha256(replayState);
        const domSnapshotHash = sha256(execResult.domSnapshot || {});
        const passed = Boolean(execResult.ok && verification.passed);

        entry = appendLedgerEntry(replayedLedger, {
          actionId: orig.actionId,
          siteId: orig.siteId,
          siteOrigin: orig.siteOrigin,
          agentId: orig.agentId,
          tool: orig.tool,
          description: orig.description,
          domSelector: execResult.domSelector,
          params: orig.params,
          preStateHash,
          postStateHash,
          domSnapshotHash,
          domSnapshot: execResult.domSnapshot,
          extracted: execResult.extracted,
          verifications: verification.checks,
          consent: orig.consent,
          status: passed ? 'passed' : 'failed',
          error: orig.error,
          durationMs: 0
        });
      }

      if (entry.stepHash !== orig.stepHash) {
        mismatches.push({
          stepIndex: i,
          tool: orig.tool,
          expectedHash: orig.stepHash,
          replayedHash: entry.stepHash,
          preStateMatch: entry.preStateHash === orig.preStateHash,
          postStateMatch: entry.postStateHash === orig.postStateHash,
          domSnapshotMatch: entry.domSnapshotHash === orig.domSnapshotHash
        });
      }
    }

    const originalHead = originalLedger.length ? originalLedger[originalLedger.length - 1].stepHash : GENESIS_HASH;
    const replayedHead = replayedLedger.length ? replayedLedger[replayedLedger.length - 1].stepHash : GENESIS_HASH;

    return {
      deterministic: ledgerIntegrity.valid && mismatches.length === 0 && originalHead === replayedHead,
      ledgerIntegrity,
      totalSteps: originalLedger.length,
      matchedSteps: originalLedger.length - mismatches.length,
      originalHeadHash: originalHead,
      replayedHeadHash: replayedHead,
      mismatches
    };
  }
}
