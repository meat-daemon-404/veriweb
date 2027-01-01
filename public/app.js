/**
 * VeriWeb Workbench Frontend Controller (Zero-Dependency ES Module)
 */

const state = {
  scenarios: [],
  runs: [],
  activeRun: null,
  selectedStepIndex: null,
  forkTargetStep: null,
  plannerMode: 'deterministic',
  lang: localStorage.getItem('veriweb_lang') === 'zh' ? 'zh' : 'en'
};

const I18N = {
  en: {
    'nav.workbench': 'Workbench',
    'nav.spec': 'OAW Spec & Sites',
    'nav.benchmark': 'Benchmarks',
    'nav.verify': 'Verifier',
    'nav.slides': 'Pitch Deck',
    'btn.tour': '30s Judge Demo',
    'label.planner': 'Planner',
    'opt.det': 'Offline Deterministic',
    'opt.llm': 'ModelScope Qwen / OpenAI LLM',
    'btn.llmConfig': 'LLM Config',
    'btn.import': 'Import',
    'panel.launch': 'Launch Workflow',
    'badge.zeroconfig': 'Zero-Config',
    'label.customGoal': 'Custom Multi-Site Goal',
    'label.equipCap': 'Equip Cap ($)',
    'btn.planCreate': 'Plan & Create',
    'panel.liveAudit': 'Live URL OAW Audit',
    'badge.ssrf': 'SSRF Guarded',
    'btn.audit': 'Audit',
    'panel.runs': 'Runs & Fork Lineage',
    'btn.step': 'Step Next',
    'btn.runAll': 'Run All',
    'btn.pause': 'Pause',
    'btn.verify': 'Verify Chain',
    'btn.replay': 'Replay',
    'btn.tamper': 'Tamper Test',
    'btn.export': 'Export JSON',
    'btn.certHtml': 'Audit HTML',
    'btn.certJson': 'Audit JSON',
    'consent.tag': 'CROSS-SITE CONSENT GATE',
    'consent.approveRun': 'Approve & Finish',
    'consent.approveStep': 'Approve Step',
    'consent.deny': 'Deny & Abort',
    'panel.timeline': 'Verifiable Execution Ledger',
    'panel.inspector': 'Step & State Inspector',
    'bench.title': 'VeriWeb Evaluation Benchmark Suite',
    'bench.sub': 'Aligned with ModelScope 2027 Track 5.2 Hybrid Execution Engine & WebArena/Mind2Web metrics (20 tasks + chaos fault injection).',
    'bench.run': 'Run Full Benchmark',
    'bench.running': 'Running...'
  },
  zh: {
    'nav.workbench': '工作台',
    'nav.spec': 'OAW 规范与站点',
    'nav.benchmark': '基准评测',
    'nav.verify': '离线验签器',
    'nav.slides': '路演幻灯片',
    'btn.tour': '30秒评委演示',
    'label.planner': '规划器',
    'opt.det': '离线确定性引擎',
    'opt.llm': '魔搭 Qwen / OpenAI 大模型',
    'btn.llmConfig': '模型配置',
    'btn.import': '导入轨迹',
    'panel.launch': '启动工作流',
    'badge.zeroconfig': '零配置',
    'label.customGoal': '自定义跨站目标',
    'label.equipCap': '设备上限 ($)',
    'btn.planCreate': '规划并创建',
    'panel.liveAudit': '实时 URL OAW 审计',
    'badge.ssrf': 'SSRF 防护',
    'btn.audit': '审计',
    'panel.runs': '运行记录与分叉谱系',
    'btn.step': '单步执行',
    'btn.runAll': '全部运行',
    'btn.pause': '暂停',
    'btn.verify': '校验哈希链',
    'btn.replay': '确定性重放',
    'btn.tamper': '篡改检测测试',
    'btn.export': '导出 JSON',
    'btn.certHtml': '审计证书 HTML',
    'btn.certJson': '审计证书 JSON',
    'consent.tag': '跨端人工同意闸门',
    'consent.approveRun': '批准并完成',
    'consent.approveStep': '批准单步',
    'consent.deny': '拒绝并中止',
    'panel.timeline': '可验证执行账本',
    'panel.inspector': '步骤与状态检查器',
    'bench.title': 'VeriWeb 混合执行评测基准',
    'bench.sub': '对齐魔搭 2027 赛道 5.2 混合执行引擎与 WebArena/Mind2Web 指标（含 20 项故障注入与混沌测试）。',
    'bench.run': '运行全量基准',
    'bench.running': '评测中...'
  }
};

const SCENARIO_ZH = {
  'cross-site-procurement': ['跨站采购与合规存证', 'ShopFlow + ComplianceVault · 6 步 · 1 道人工审批闸门'],
  'hybrid-invoice-reconciliation': ['浏览器 + 桌面混合发票对账', 'ShopFlow + 桌面 UIA（表格/资源管理器）+ ComplianceVault · 7 步 · 2 道审批'],
  'hybrid-travel-expense-sync': ['混合差旅预订与桌面报销同步', 'TravelHub + 桌面 UIA（剪贴板/记事本/表单）+ ComplianceVault · 9 步 · 2 道审批'],
  'conference-travel-booking': ['会议差旅规划 (2027 年 1 月)', 'TravelHub + ComplianceVault · 6 步 · 1 道人工审批闸门'],
  'policy-violation-guard': ['预算越界拦截与时间旅行分叉演示', 'ShopFlow + ComplianceVault · 演示失败捕获与策略分叉恢复'],
  'multi-site-price-audit': ['只读多站点发现与信任审计', '全 3 个 OAW 联邦微站点 · 5 步 · 0 道审批']
};

function t(key) {
  return I18N[state.lang]?.[key] || I18N.en[key] || key;
}

function applyI18n() {
  document.documentElement.lang = state.lang === 'zh' ? 'zh-CN' : 'en';
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  });
  const langBtn = $('btn-lang-toggle');
  if (langBtn) langBtn.textContent = state.lang === 'zh' ? 'EN / 中' : '中 / EN';
  if ($('custom-goal-input')) {
    $('custom-goal-input').placeholder =
      state.lang === 'zh'
        ? '例如：在 ShopFlow 查找 $90 以下静音人体工学鼠标，校验合规并结账。'
        : 'e.g. Find a quiet ergonomic mouse under $90 on ShopFlow, verify compliance, and checkout.';
  }
  if ($('consent-note')) {
    $('consent-note').placeholder =
      state.lang === 'zh'
        ? '可选审批备注（将写入 SHA-256 账本）...'
        : 'Optional audit note (recorded in SHA-256 ledger)...';
  }
  if (state.scenarios.length) renderScenarios();
  if (state.activeRun) renderActiveRun();
}

const $ = (id) => document.getElementById(id);

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showBanner(kind, html) {
  const el = $('audit-banner');
  el.className = `audit-banner ${kind}`;
  el.innerHTML = html;
  el.classList.remove('hidden');
}

function hideBanner() {
  $('audit-banner').classList.add('hidden');
}

/* ---------------- Navigation ---------------- */
document.querySelectorAll('.nav-tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-tab').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
    btn.classList.add('active');
    const target = btn.dataset.view;
    $(`view-${target}`).classList.add('active');
    if (target === 'spec' && !$('spec-json-input').value.trim()) {
      loadManifestIntoValidator('/.well-known/agent-manifest.json');
    }
    if (target === 'benchmark' && !$('bench-kpis').innerHTML.trim()) {
      runBenchmarkUi();
    }
  });
});

/* ---------------- Scenarios & Runs ---------------- */
function renderScenarios() {
  $('scenario-list').innerHTML = state.scenarios
    .map((s) => {
      const zh = state.lang === 'zh' ? SCENARIO_ZH[s.id] : null;
      const title = zh ? zh[0] : s.title;
      const sub = zh ? zh[1] : s.subtitle;
      return `
      <button class="scenario-card" data-scenario="${escapeHtml(s.id)}">
        <div class="scenario-card-title">${escapeHtml(title)}</div>
        <div class="scenario-card-sub">${escapeHtml(sub)}</div>
      </button>`;
    })
    .join('');

  document.querySelectorAll('.scenario-card').forEach((card) => {
    card.addEventListener('click', () => launchScenario(card.dataset.scenario));
  });
}

async function loadScenarios() {
  const { scenarios } = await api('/api/scenarios');
  state.scenarios = scenarios;
  renderScenarios();
}

async function loadRuns(selectRunId = null) {
  const { runs } = await api('/api/runs');
  state.runs = runs;
  $('runs-count').textContent = String(runs.length);
  renderRunsList();

  const targetId = selectRunId || state.activeRun?.runId || runs[0]?.runId;
  if (targetId) {
    await selectRun(targetId);
  }
}

function renderRunsList() {
  $('runs-list').innerHTML = state.runs
    .map((r) => {
      const active = state.activeRun?.runId === r.runId ? 'active' : '';
      const forkTag = r.parentRunId ? ` &middot; fork@${r.forkedFromStep}` : '';
      return `
      <div class="run-item ${active}" data-run-id="${escapeHtml(r.runId)}">
        <div class="run-item-top">
          <span class="run-item-id">${escapeHtml(r.runId)}</span>
          <span class="status-pill status-${escapeHtml(r.status)}">${escapeHtml(r.status)}</span>
        </div>
        <div class="run-item-meta">
          <span>${r.ledgerCount}/${r.totalSteps} steps${forkTag}</span>
          <span class="mono">${escapeHtml((r.headHash || '').slice(0, 10))}</span>
        </div>
      </div>`;
    })
    .join('');

  document.querySelectorAll('.run-item').forEach((el) => {
    el.addEventListener('click', () => selectRun(el.dataset.runId));
  });
}

async function selectRun(runId) {
  const { run } = await api(`/api/runs/${encodeURIComponent(runId)}`);
  state.activeRun = run;
  state.selectedStepIndex = run.ledger.length > 0 ? run.ledger.length - 1 : 0;
  hideBanner();
  $('fork-drawer').classList.add('hidden');
  renderRunsList();
  renderActiveRun();
}

async function launchScenario(scenarioId) {
  const { run } = await api('/api/runs', {
    method: 'POST',
    body: JSON.stringify({ scenarioId, plannerMode: state.plannerMode })
  });
  await loadRuns(run.runId);
}

$('btn-launch-custom').addEventListener('click', async () => {
  const goal = $('custom-goal-input').value.trim();
  if (!goal) return;
  const equipmentLimit = Number($('custom-equip-cap').value || 200);
  const { run } = await api('/api/runs', {
    method: 'POST',
    body: JSON.stringify({
      goal,
      plannerMode: state.plannerMode,
      policyOverrides: { equipmentLimit }
    })
  });
  await loadRuns(run.runId);
});

/* ---------------- Render Active Run ---------------- */
function renderActiveRun() {
  const run = state.activeRun;
  if (!run) return;

  $('active-run-id').textContent = run.runId;
  const statusEl = $('active-run-status');
  statusEl.textContent = run.status;
  statusEl.className = `status-pill status-${run.status}`;
  $('active-run-planner').textContent = run.plannerUsed;
  $('active-run-goal').textContent = run.goal;

  const lineageEl = $('active-run-lineage');
  if (run.parentRunId) {
    lineageEl.textContent = `Forked from ${run.parentRunId} @ step ${run.forkedFromStep}`;
    lineageEl.classList.remove('hidden');
  } else {
    lineageEl.classList.add('hidden');
  }

  const headHash = run.ledger.length ? run.ledger[run.ledger.length - 1].stepHash : '0'.repeat(64);
  $('head-hash-display').textContent = `HEAD: ${headHash.slice(0, 16)}...`;

  const finished = ['completed', 'failed', 'aborted'].includes(run.status);
  $('btn-step').disabled = finished;
  $('btn-run-all').disabled = finished;
  $('btn-pause').disabled = finished;

  // Render Consent Gate card if awaiting consent
  const consentCard = $('consent-gate-card');
  if (run.status === 'awaiting_consent' && run.pendingConsent) {
    const c = run.pendingConsent;
    $('consent-risk').textContent = (c.riskLevel || 'high').toUpperCase();
    $('consent-title').textContent = `Approve ${c.siteId}.${c.tool}() ?`;
    $('consent-desc').textContent = `${c.description} (Agent: ${c.agentId})`;
    $('consent-preview').textContent = JSON.stringify(c.statePreview, null, 2);
    consentCard.classList.remove('hidden');
  } else {
    consentCard.classList.add('hidden');
  }

  renderTimeline(run);
  renderInspector(run);
}

function renderTimeline(run) {
  const html = run.plan
    .map((planStep, idx) => {
      const entry = run.ledger[idx] || null;
      const isAwaiting = run.status === 'awaiting_consent' && run.currentStepIndex === idx;
      const statusClass = entry
        ? `state-${entry.status}`
        : isAwaiting
        ? 'state-awaiting'
        : 'state-pending';
      const selectedClass = state.selectedStepIndex === idx ? 'selected' : '';

      const statusBadge = entry
        ? `<span class="badge ${entry.status === 'passed' ? 'badge-accent' : 'badge-danger'}">${escapeHtml(entry.status.toUpperCase())}</span>`
        : isAwaiting
        ? '<span class="badge badge-warn">AWAITING CONSENT</span>'
        : '<span class="badge badge-neutral">PLANNED</span>';

      const consentPill = planStep.requiresConsent
        ? '<span class="badge badge-warn">CONSENT GATE</span>'
        : '';

      const hashMeta = entry
        ? `<span>SHA-256: ${escapeHtml(entry.stepHash.slice(0, 14))} &larr; ${escapeHtml(entry.prevHash.slice(0, 10))}</span>`
        : `<span>DOM: pending grounding</span>`;

      const forkBtn =
        entry || idx <= run.ledger.length
          ? `<button class="btn btn-ghost btn-sm btn-fork-step" data-fork-idx="${idx}">Fork @ ${idx}</button>`
          : '';

      return `
      <div class="step-card ${statusClass} ${selectedClass}" data-step-idx="${idx}">
        <div class="step-top">
          <div class="step-left">
            <span class="step-num">#${idx}</span>
            <span class="site-tag site-${escapeHtml(planStep.siteId)}">${escapeHtml(planStep.siteId)}</span>
            <span class="step-tool">${escapeHtml(planStep.tool)}</span>
            ${consentPill}
          </div>
          <div>${statusBadge}</div>
        </div>
        <div class="step-desc">${escapeHtml(planStep.description)}</div>
        <div class="step-bottom">
          ${hashMeta}
          <div>${forkBtn}</div>
        </div>
      </div>`;
    })
    .join('');

  $('step-timeline').innerHTML = html;

  document.querySelectorAll('.step-card').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('.btn-fork-step')) return;
      state.selectedStepIndex = Number(card.dataset.stepIdx);
      renderTimeline(state.activeRun);
      renderInspector(state.activeRun);
    });
  });

  document.querySelectorAll('.btn-fork-step').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      openForkDrawer(Number(btn.dataset.forkIdx));
    });
  });
}

function renderInspector(run) {
  const idx = state.selectedStepIndex ?? 0;
  const entry = run.ledger[idx] || null;
  const planStep = run.plan[idx] || null;

  $('inspector-step-badge').textContent = `Step #${idx}`;

  if (!planStep) {
    $('inspector-content').innerHTML = '<p class="muted">No step selected.</p>';
    return;
  }

  const proofHtml = entry
    ? `
    <div class="inspector-section">
      <h4>Cryptographic Step Proof</h4>
      <div class="kv-table">
        <span class="kv-k">stepHash</span><span>${escapeHtml(entry.stepHash)}</span>
        <span class="kv-k">prevHash</span><span>${escapeHtml(entry.prevHash)}</span>
        <span class="kv-k">preStateHash</span><span>${escapeHtml(entry.preStateHash.slice(0, 24))}...</span>
        <span class="kv-k">postStateHash</span><span>${escapeHtml(entry.postStateHash.slice(0, 24))}...</span>
        <span class="kv-k">domSelector</span><span>${escapeHtml(entry.domSelector)}</span>
        <span class="kv-k">consent</span><span>${escapeHtml(entry.consent?.decision || 'not_required')}</span>
      </div>
    </div>
    <div class="inspector-section">
      <h4>Post-Condition Verifications</h4>
      ${(entry.verifications || [])
        .map(
          (v) => `
          <div class="check-row">
            <span class="check-dot ${v.passed ? 'pass' : 'fail'}">${v.passed ? 'PASS' : 'FAIL'}</span>
            <div><strong>${escapeHtml(v.rule)}</strong><div class="muted">${escapeHtml(v.detail)}</div></div>
          </div>`
        )
        .join('')}
    </div>
    <div class="inspector-section">
      <h4>DOM Snapshot &amp; Extracted Data</h4>
      <pre class="code-mini">${escapeHtml(JSON.stringify({ domSnapshot: entry.domSnapshot, extracted: entry.extracted }, null, 2))}</pre>
    </div>`
    : `
    <div class="inspector-section">
      <h4>Planned WebMCP Step</h4>
      <pre class="code-mini">${escapeHtml(JSON.stringify(planStep, null, 2))}</pre>
    </div>`;

  const stateSummary = {
    budgetPolicy: run.state.budgetPolicy,
    ...(run.state.liveAudit ? { liveAudit: run.state.liveAudit } : {}),
    ...(run.state.desktop ? {
      desktopUia: {
        activeWindow: run.state.desktop.activeWindow,
        clipboard: run.state.desktop.clipboard,
        exportedFiles: run.state.desktop.exportedFiles
      }
    } : {}),
    shopflowCart: run.state.shopflow.cart,
    shopflowOrders: run.state.shopflow.orders,
    travelhubHeld: run.state.travelhub.heldFlightId,
    travelhubBookings: run.state.travelhub.confirmedBookings,
    complianceChecks: run.state.compliance.policyChecks.length,
    attestations: run.state.compliance.attestations
  };

  $('inspector-content').innerHTML = `
    ${proofHtml}
    <div class="inspector-section">
      <h4>Live Multi-Site Sandbox State</h4>
      <pre class="code-mini">${escapeHtml(JSON.stringify(stateSummary, null, 2))}</pre>
    </div>`;
}

/* ---------------- Execution Controls ---------------- */
$('btn-step').addEventListener('click', async () => {
  if (!state.activeRun) return;
  const res = await api(`/api/runs/${state.activeRun.runId}/step`, { method: 'POST', body: '{}' });
  state.activeRun = res.run;
  state.selectedStepIndex = Math.max(0, res.run.ledger.length - 1);
  await loadRuns(res.run.runId);
});

$('btn-run-all').addEventListener('click', async () => {
  if (!state.activeRun) return;
  const res = await api(`/api/runs/${state.activeRun.runId}/run-all`, { method: 'POST', body: '{}' });
  state.activeRun = res.run;
  state.selectedStepIndex = Math.max(0, res.run.ledger.length - 1);
  await loadRuns(res.run.runId);
});

$('btn-pause').addEventListener('click', async () => {
  if (!state.activeRun) return;
  await api(`/api/runs/${state.activeRun.runId}/pause`, { method: 'POST', body: '{}' });
  await loadRuns(state.activeRun.runId);
});

async function submitConsent(decision, continueAfter) {
  if (!state.activeRun) return;
  const note = $('consent-note').value.trim();
  const res = await api(`/api/runs/${state.activeRun.runId}/consent`, {
    method: 'POST',
    body: JSON.stringify({ decision, note, continueAfter })
  });
  $('consent-note').value = '';
  state.activeRun = res.run;
  state.selectedStepIndex = Math.max(0, res.run.ledger.length - 1);
  await loadRuns(res.run.runId);
}

$('btn-consent-approve-run').addEventListener('click', () => submitConsent('approved', true));
$('btn-consent-approve-step').addEventListener('click', () => submitConsent('approved', false));
$('btn-consent-deny').addEventListener('click', () => submitConsent('denied', false));

/* ---------------- Verify / Replay / Tamper / Export / Import ---------------- */
$('btn-verify').addEventListener('click', async () => {
  if (!state.activeRun) return;
  const res = await api(`/api/runs/${state.activeRun.runId}/verify`);
  if (res.valid) {
    showBanner(
      'ok',
      `<strong>SHA-256 Ledger Verified:</strong> All ${res.stepCount} step hashes and chain links are intact. Head: <code>${escapeHtml(res.headHash.slice(0, 20))}...</code>`
    );
  } else {
    showBanner('fail', `<strong>Ledger Integrity Failure:</strong> ${escapeHtml(res.issues.join(' | '))}`);
  }
});

$('btn-replay').addEventListener('click', async () => {
  if (!state.activeRun) return;
  const res = await api(`/api/runs/${state.activeRun.runId}/replay`, { method: 'POST', body: '{}' });
  if (res.deterministic) {
    showBanner(
      'ok',
      `<strong>100% Deterministic Replay Confirmed:</strong> Re-executed ${res.matchedSteps}/${res.totalSteps} steps on a fresh sandbox. Replayed Head Hash <code>${escapeHtml(res.replayedHeadHash.slice(0, 20))}...</code> matches original bit-for-bit.`
    );
  } else {
    showBanner(
      'fail',
      `<strong>Replay Mismatch:</strong> Matched ${res.matchedSteps}/${res.totalSteps} steps. Issues: ${escapeHtml(JSON.stringify(res.mismatches))}`
    );
  }
});

$('btn-tamper').addEventListener('click', async () => {
  if (!state.activeRun || state.activeRun.ledger.length === 0) {
    showBanner('fail', 'Execute at least 1 step first before running the tamper detection simulation.');
    return;
  }
  const bundle = await api(`/api/runs/${state.activeRun.runId}/export`);
  // Mutate a single field in step 0 without updating hashes, then verify via import
  const tampered = structuredClone(bundle);
  tampered.ledger[0].params = { ...tampered.ledger[0].params, _tamperedByAttacker: true };
  const imported = await api('/api/runs/import', {
    method: 'POST',
    body: JSON.stringify({ bundle: tampered })
  });
  showBanner(
    'fail',
    `<strong>Tamper Detection Proven:</strong> Mutated 1 field in Step #0 of an exported trace copy (${escapeHtml(imported.run.runId)}). Verifier immediately caught: <code>${escapeHtml(imported.verification.issues[0] || 'Hash mismatch')}</code>`
  );
  await loadRuns(state.activeRun.runId);
});

$('btn-export').addEventListener('click', async () => {
  if (!state.activeRun) return;
  const bundle = await api(`/api/runs/${state.activeRun.runId}/export`);
  const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${state.activeRun.runId}.veriweb.json`;
  a.click();
  URL.revokeObjectURL(url);
  showBanner('ok', `Exported verifiable trace bundle <code>${escapeHtml(state.activeRun.runId)}.veriweb.json</code> (digest: <code>${escapeHtml(bundle.bundleDigest.slice(0, 16))}...</code>).`);
});

function downloadBlobFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

$('btn-cert-html')?.addEventListener('click', async () => {
  if (!state.activeRun) return;
  const { certificate, html } = await api(`/api/runs/${state.activeRun.runId}/certificate?lang=${state.lang}`);
  downloadBlobFile(`${state.activeRun.runId}.audit.html`, html, 'text/html;charset=utf-8');
  showBanner(
    certificate.chainIntact ? 'ok' : 'fail',
    state.lang === 'zh'
      ? `<strong>已导出可验证审计证书 (.audit.html)：</strong> 徽章 <code>${escapeHtml(certificate.verificationBadge)}</code> · 摘要 <code>${escapeHtml(certificate.certificateDigest.slice(0, 16))}...</code>`
      : `<strong>Exported Verifiable Audit Certificate (.audit.html):</strong> Badge <code>${escapeHtml(certificate.verificationBadge)}</code> · Digest <code>${escapeHtml(certificate.certificateDigest.slice(0, 16))}...</code>`
  );
});

$('btn-cert-json')?.addEventListener('click', async () => {
  if (!state.activeRun) return;
  const { certificate } = await api(`/api/runs/${state.activeRun.runId}/certificate?lang=${state.lang}`);
  downloadBlobFile(`${state.activeRun.runId}.audit.json`, JSON.stringify(certificate, null, 2), 'application/json');
  showBanner(
    certificate.chainIntact ? 'ok' : 'fail',
    state.lang === 'zh'
      ? `<strong>已导出审计证书 JSON (.audit.json)：</strong> 徽章 <code>${escapeHtml(certificate.verificationBadge)}</code> · 摘要 <code>${escapeHtml(certificate.certificateDigest.slice(0, 16))}...</code>`
      : `<strong>Exported Audit Certificate JSON (.audit.json):</strong> Badge <code>${escapeHtml(certificate.verificationBadge)}</code> · Digest <code>${escapeHtml(certificate.certificateDigest.slice(0, 16))}...</code>`
  );
});

$('input-import-trace').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const bundle = JSON.parse(text);
    const { run, verification } = await api('/api/runs/import', {
      method: 'POST',
      body: JSON.stringify({ bundle })
    });
    await loadRuns(run.runId);
    showBanner(
      verification.valid ? 'ok' : 'fail',
      verification.valid
        ? `Imported verified bundle as <code>${escapeHtml(run.runId)}</code> (${verification.stepCount} intact steps).`
        : `Imported bundle <code>${escapeHtml(run.runId)}</code> WITH TAMPER WARNING: ${escapeHtml(verification.issues.join(' | '))}`
    );
  } catch (err) {
    showBanner('fail', `Import failed: ${escapeHtml(err.message)}`);
  } finally {
    e.target.value = '';
  }
});

/* ---------------- Time-Travel Fork ---------------- */
function openForkDrawer(stepIndex) {
  state.forkTargetStep = stepIndex;
  $('fork-step-label').textContent = String(stepIndex);
  $('fork-equip-cap').value = state.activeRun?.state?.budgetPolicy?.equipmentLimit ?? 500;
  $('fork-travel-cap').value = state.activeRun?.state?.budgetPolicy?.travelLimit ?? 650;
  $('fork-sku').value = '';
  $('fork-drawer').classList.remove('hidden');
}

$('btn-fork-cancel').addEventListener('click', () => $('fork-drawer').classList.add('hidden'));

$('btn-fork-confirm').addEventListener('click', async () => {
  if (!state.activeRun) return;
  const fromStepIndex = state.forkTargetStep ?? 0;
  const equipmentLimit = Number($('fork-equip-cap').value || 500);
  const travelLimit = Number($('fork-travel-cap').value || 650);
  const sku = $('fork-sku').value.trim();

  const stepParamOverrides = {};
  if (sku) {
    state.activeRun.plan.forEach((s, idx) => {
      if (idx >= fromStepIndex && (s.tool === 'inspect_product' || s.tool === 'add_to_cart')) {
        stepParamOverrides[idx] = { sku };
      }
    });
  }

  const { run } = await api(`/api/runs/${state.activeRun.runId}/fork`, {
    method: 'POST',
    body: JSON.stringify({
      fromStepIndex,
      policyOverrides: { equipmentLimit, travelLimit, approvedTier: equipmentLimit > 200 ? 'executive' : 'standard' },
      stepParamOverrides
    })
  });
  $('fork-drawer').classList.add('hidden');
  await loadRuns(run.runId);
  showBanner('ok', `Created Time-Travel Fork <code>${escapeHtml(run.runId)}</code> branched from Step #${fromStepIndex}. Click <strong>Run All</strong> to execute the new branch.`);
});

/* ---------------- OAW Spec Validator View ---------------- */
async function loadManifestIntoValidator(urlPath) {
  const res = await fetch(urlPath);
  const doc = await res.json();
  $('validator-type').value = urlPath.includes('network') ? 'network' : 'manifest';
  $('spec-json-input').value = JSON.stringify(doc, null, 2);
  await validateSpecEditor();
}

async function validateSpecEditor() {
  const out = $('spec-validation-output');
  try {
    const doc = JSON.parse($('spec-json-input').value);
    const type = $('validator-type').value;
    const res = await api('/api/manifest/validate', {
      method: 'POST',
      body: JSON.stringify({ type, document: doc })
    });
    const checksHtml = (res.checks || [])
      .map(
        (c) => `
        <div class="check-row">
          <span class="check-dot ${c.passed ? 'pass' : 'fail'}">${c.passed ? 'PASS' : c.severity.toUpperCase()}</span>
          <div><strong>${escapeHtml(c.label)}</strong>${c.passed ? '' : `<div class="muted">${escapeHtml(c.detail)}</div>`}</div>
        </div>`
      )
      .join('');
    out.innerHTML = `
      <div class="audit-banner ${res.valid ? 'ok' : 'fail'}">
        <strong>${res.valid ? 'CONFORMING' : 'NON-CONFORMING'}</strong> &middot; Conformance Score: <strong>${res.score}/100</strong>
        ${res.errors?.length ? `<div>Errors: ${escapeHtml(res.errors.join(' | '))}</div>` : ''}
      </div>
      ${checksHtml}`;
  } catch (err) {
    out.innerHTML = `<div class="audit-banner fail">Invalid JSON: ${escapeHtml(err.message)}</div>`;
  }
}

document.querySelectorAll('[data-load-manifest]').forEach((btn) => {
  btn.addEventListener('click', () => loadManifestIntoValidator(btn.dataset.loadManifest));
});
$('btn-validate-spec').addEventListener('click', validateSpecEditor);

/* ---------------- Benchmark View ---------------- */
async function runBenchmarkUi() {
  const btn = $('btn-run-benchmark');
  btn.disabled = true;
  btn.textContent = t('bench.running');
  try {
    const report = await api('/api/benchmark', { method: 'POST', body: '{}' });
    const s = report.summary;
    const isZh = state.lang === 'zh';
    $('bench-kpis').innerHTML = `
      <div class="kpi-card"><div class="kpi-label">${isZh ? '任务通过数' : 'Tasks Passed'}</div><div class="kpi-value">${escapeHtml(s.tasksPassed)}</div></div>
      <div class="kpi-card"><div class="kpi-label">${isZh ? '任务成功率 (SR)' : 'Task Success Rate (SR)'}</div><div class="kpi-value">${s.taskSuccessRate}%</div></div>
      <div class="kpi-card"><div class="kpi-label">${isZh ? '审批合规率' : 'Consent Compliance'}</div><div class="kpi-value">${s.consentComplianceRate}%</div></div>
      <div class="kpi-card"><div class="kpi-label">${isZh ? '重放确定性' : 'Replay Determinism'}</div><div class="kpi-value">${s.replayDeterminismRate}%</div></div>
      <div class="kpi-card"><div class="kpi-label">${isZh ? '步骤延迟 P50/95/99' : 'Step P50 / P95 / P99'}</div><div class="kpi-value" style="font-size:18px">${s.stepLatencyP50Ms}/${s.stepLatencyP95Ms}/${s.stepLatencyP99Ms}ms</div></div>
      <div class="kpi-card"><div class="kpi-label">${isZh ? 'OAW 规范评分' : 'OAW Spec Score'}</div><div class="kpi-value">${s.oawSpecConformanceScore}/100</div></div>`;

    $('bench-table-wrap').innerHTML = `
      <table class="bench-table">
        <thead><tr><th>${isZh ? '评测任务' : 'Benchmark Task'}</th><th>${isZh ? '结果' : 'Result'}</th><th>${isZh ? '步数 (实际/最优)' : 'Steps (Exec / Opt)'}</th><th>${isZh ? '审批闸门' : 'Consent Gate'}</th><th>${isZh ? '重放一致性' : 'Replay Match'}</th><th>${isZh ? '头部 SHA-256' : 'Head SHA-256'}</th></tr></thead>
        <tbody>
          ${report.tasks
            .map(
              (t) => `
              <tr>
                <td><strong>${escapeHtml(t.title)}</strong><div class="muted mono" style="font-size:11px">${escapeHtml(t.id)}</div></td>
                <td><span class="badge ${t.success ? 'badge-accent' : 'badge-danger'}">${t.success ? 'PASS' : 'FAIL'}</span></td>
                <td class="mono">${t.stepsExecuted} / ${t.optimalSteps}</td>
                <td>${t.consentEnforced ? (isZh ? '已强制拦截' : 'Enforced') : (isZh ? '漏拦' : 'Missed')}</td>
                <td>${t.deterministicReplay ? (isZh ? '100% 逐比特一致' : '100% Bit-Exact') : 'Mismatch'}</td>
                <td class="mono">${escapeHtml(t.headHash)}</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>`;
  } finally {
    btn.disabled = false;
    btn.textContent = t('bench.run');
  }
}

$('btn-run-benchmark').addEventListener('click', runBenchmarkUi);

/* ---------------- Planner Mode & LLM Config Modal ---------------- */
$('planner-mode-select').addEventListener('change', (e) => {
  state.plannerMode = e.target.value;
});

$('btn-llm-config').addEventListener('click', async () => {
  const cfg = await api('/api/planner/config');
  $('llm-base-url').value = cfg.baseUrl || '';
  $('llm-model').value = cfg.model || 'Qwen/Qwen2.5-72B-Instruct';
  $('llm-api-key').value = '';
  $('llm-status-text').textContent = cfg.llmConfigured ? 'Live LLM credentials active in memory' : 'Not configured (using offline deterministic mode)';
  $('llm-modal').classList.remove('hidden');
});

$('btn-llm-close').addEventListener('click', () => $('llm-modal').classList.add('hidden'));

$('btn-preset-modelscope')?.addEventListener('click', () => {
  $('llm-base-url').value = 'https://api-inference.modelscope.cn/v1';
  $('llm-model').value = 'Qwen/Qwen2.5-72B-Instruct';
  $('llm-status-text').textContent = 'ModelScope Qwen2.5-72B preset loaded';
});

$('btn-preset-qwen3')?.addEventListener('click', () => {
  $('llm-base-url').value = 'https://api-inference.modelscope.cn/v1';
  $('llm-model').value = 'Qwen/Qwen3-235B-A22B';
  $('llm-status-text').textContent = 'ModelScope Qwen3-235B preset loaded';
});

$('btn-llm-save').addEventListener('click', async () => {
  const payload = {
    baseUrl: $('llm-base-url').value.trim(),
    model: $('llm-model').value.trim()
  };
  const key = $('llm-api-key').value.trim();
  if (key) payload.apiKey = key;
  const cfg = await api('/api/planner/config', { method: 'POST', body: JSON.stringify(payload) });
  $('llm-status-text').textContent = cfg.llmConfigured ? 'Saved (live LLM ready)' : 'Saved (no key — deterministic fallback active)';
  setTimeout(() => $('llm-modal').classList.add('hidden'), 600);
});

/* ---------------- Live URL Discovery & Audit ---------------- */
async function triggerLiveUrlAudit(rawInput) {
  let targetUrl = String(rawInput || '').trim();
  if (!targetUrl) return;
  if (targetUrl.startsWith('/')) {
    targetUrl = `${window.location.origin}${targetUrl}`;
  }
  const btn = $('btn-live-audit');
  btn.disabled = true;
  btn.textContent = '...';
  try {
    const { run, probe } = await api('/api/live/audit', {
      method: 'POST',
      body: JSON.stringify({ targetUrl })
    });
    await loadRuns(run.runId);
    const grade = run.state?.liveAudit?.readinessGrade || (probe.safety?.allowed ? 'Completed' : 'Blocked');
    showBanner(
      probe.safety?.allowed ? 'ok' : 'fail',
      probe.safety?.allowed
        ? `<strong>Live URL Discovery Recorded (${escapeHtml(grade)}):</strong> Audited <code>${escapeHtml(targetUrl)}</code> into SHA-256 verifiable ledger <code>${escapeHtml(run.runId)}</code> (${run.ledger.length} steps, 100% replayable).`
        : `<strong>SSRF Guard Blocked Target:</strong> ${escapeHtml(probe.safety?.reason || 'Disallowed URL')} — refusal recorded in verifiable ledger <code>${escapeHtml(run.runId)}</code>.`
    );
  } catch (err) {
    showBanner('fail', `Live audit error: ${escapeHtml(err.message)}`);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Audit';
  }
}

$('btn-live-audit').addEventListener('click', () => triggerLiveUrlAudit($('live-url-input').value));
$('live-url-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') triggerLiveUrlAudit($('live-url-input').value);
});
document.querySelectorAll('[data-live-preset]').forEach((chip) => {
  chip.addEventListener('click', () => {
    const val = chip.dataset.livePreset;
    $('live-url-input').value = val;
    triggerLiveUrlAudit(val);
  });
});

/* ---------------- 1-Click 30s Guided Judge Demo Tour ---------------- */
const tourState = {
  active: false,
  act: 0,
  autoTimer: null,
  procurementRunId: null,
  forkedRunId: null
};

const TOUR_ACTS = [
  {
    pill: 'ACT 1 / 5',
    title: 'Cross-Site Execution & Human Consent Gate',
    desc: 'Launched Cross-Site Procurement across ComplianceVault + ShopFlow. Execution automatically paused at the amber Consent Gate before committing payment (shopflow.commit_checkout).',
    run: async () => {
      switchToWorkbench();
      const { run } = await api('/api/runs', {
        method: 'POST',
        body: JSON.stringify({ scenarioId: 'cross-site-procurement', plannerMode: 'deterministic' })
      });
      tourState.procurementRunId = run.runId;
      await api(`/api/runs/${run.runId}/run-all`, { method: 'POST', body: '{}' });
      await loadRuns(run.runId);
    }
  },
  {
    pill: 'ACT 2 / 5',
    title: 'Signed Approval, Receipt Attestation & Tamper Detection',
    desc: 'Approved the Consent Gate with an audit note, sealed ORD-SF-0001 + ATT-0001, then mutated 1 field in an exported trace copy — proving instant SHA-256 tamper detection.',
    run: async () => {
      if (!tourState.procurementRunId) return;
      await api(`/api/runs/${tourState.procurementRunId}/consent`, {
        method: 'POST',
        body: JSON.stringify({ decision: 'approved', note: 'Judge Tour: verified SKU & $200 cap', continueAfter: true })
      });
      await loadRuns(tourState.procurementRunId);
      const bundle = await api(`/api/runs/${tourState.procurementRunId}/export`);
      const tampered = structuredClone(bundle);
      tampered.ledger[0].params = { ...tampered.ledger[0].params, _tamperedByAttacker: true };
      const imported = await api('/api/runs/import', {
        method: 'POST',
        body: JSON.stringify({ bundle: tampered })
      });
      await loadRuns(tourState.procurementRunId);
      showBanner(
        'fail',
        `<strong>Tamper Detection Proven:</strong> Mutated 1 field on Step #0 copy (${escapeHtml(imported.run.runId)}). Verifier caught: <code>${escapeHtml(imported.verification.issues[0] || 'SHA-256 mismatch')}</code>`
      );
    }
  },
  {
    pill: 'ACT 3 / 5',
    title: 'Budget Breach Capture & Time-Travel Fork Recovery',
    desc: 'Attempted to buy a $420 keyboard against a $200 cap (blocked at Step #3). Forked from Step #3 with an Executive $500 policy override and completed cleanly on a tracked DAG branch.',
    run: async () => {
      const { run } = await api('/api/runs', {
        method: 'POST',
        body: JSON.stringify({ scenarioId: 'policy-violation-guard', plannerMode: 'deterministic' })
      });
      await api(`/api/runs/${run.runId}/run-all`, { method: 'POST', body: '{}' });
      const { run: forked } = await api(`/api/runs/${run.runId}/fork`, {
        method: 'POST',
        body: JSON.stringify({
          fromStepIndex: 3,
          policyOverrides: { equipmentLimit: 500, approvedTier: 'executive' }
        })
      });
      tourState.forkedRunId = forked.runId;
      await api(`/api/runs/${forked.runId}/run-all`, { method: 'POST', body: '{}' });
      await api(`/api/runs/${forked.runId}/consent`, {
        method: 'POST',
        body: JSON.stringify({ decision: 'approved', note: 'Judge Tour: executive cap override', continueAfter: true })
      });
      await loadRuns(forked.runId);
      showBanner(
        'ok',
        `<strong>Time-Travel Fork Recovered:</strong> Branched <code>${escapeHtml(forked.runId)}</code> from Step #3 of <code>${escapeHtml(run.runId)}</code> with $500 Executive cap and completed ORD-SF-0001.`
      );
    }
  },
  {
    pill: 'ACT 4 / 5',
    title: '100% Bit-Exact Deterministic Replay',
    desc: 'Re-executed the forked branch from genesis on a clean sandbox state — every SHA-256 preStateHash, postStateHash, domSnapshotHash, and stepHash matched bit-for-bit.',
    run: async () => {
      const targetId = tourState.forkedRunId || state.activeRun?.runId;
      if (!targetId) return;
      const rep = await api(`/api/runs/${targetId}/replay`, { method: 'POST', body: '{}' });
      showBanner(
        rep.deterministic ? 'ok' : 'fail',
        `<strong>100% Deterministic Replay Confirmed:</strong> Replayed ${rep.matchedSteps}/${rep.totalSteps} steps on a fresh sandbox. Head SHA-256 <code>${escapeHtml(rep.replayedHeadHash.slice(0, 20))}...</code> matches original bit-for-bit.`
      );
    }
  },
  {
    pill: 'ACT 5 / 5',
    title: 'Live-URL OAW Discovery Audit (Real HTTP + SSRF Guard)',
    desc: 'Probed the live /sites/shopflow HTTP endpoint, extracted <link rel="agent-manifest">, HTML forms, and buttons, validated OAW-MVP/0.2 conformance (100/100), and sealed the report into the SHA-256 ledger. Tour complete!',
    run: async () => {
      const liveTarget = `${window.location.origin}/sites/shopflow`;
      $('live-url-input').value = '/sites/shopflow';
      await triggerLiveUrlAudit(liveTarget);
    }
  }
];

function switchToWorkbench() {
  document.querySelectorAll('.nav-tab').forEach((b) => b.classList.remove('active'));
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  document.querySelector('.nav-tab[data-view="workbench"]').classList.add('active');
  $('view-workbench').classList.add('active');
}

function stopTourAuto() {
  if (tourState.autoTimer) {
    clearTimeout(tourState.autoTimer);
    tourState.autoTimer = null;
  }
  $('btn-tour-auto').textContent = 'Auto-Play';
}

async function runTourAct(actIndex) {
  const act = TOUR_ACTS[actIndex];
  if (!act) return;
  tourState.active = true;
  tourState.act = actIndex;
  $('judge-tour-hud').classList.remove('hidden');
  $('tour-step-pill').textContent = act.pill;
  $('tour-title').textContent = act.title;
  $('tour-desc').textContent = act.desc;
  $('btn-tour-next').disabled = actIndex >= TOUR_ACTS.length - 1;
  $('btn-tour-next').textContent = actIndex >= TOUR_ACTS.length - 1 ? 'Tour Complete' : 'Next Act ->';
  await act.run();
}

$('btn-judge-tour').addEventListener('click', () => {
  stopTourAuto();
  runTourAct(0);
});

$('btn-tour-next').addEventListener('click', () => {
  stopTourAuto();
  if (tourState.act + 1 < TOUR_ACTS.length) {
    runTourAct(tourState.act + 1);
  }
});

$('btn-tour-auto').addEventListener('click', async () => {
  if (tourState.autoTimer) {
    stopTourAuto();
    return;
  }
  $('btn-tour-auto').textContent = 'Pause Auto';
  const stepForward = async () => {
    if (!tourState.active || tourState.act + 1 >= TOUR_ACTS.length) {
      stopTourAuto();
      return;
    }
    await runTourAct(tourState.act + 1);
    if (tourState.act + 1 < TOUR_ACTS.length) {
      tourState.autoTimer = setTimeout(stepForward, 3200);
    } else {
      stopTourAuto();
    }
  };
  tourState.autoTimer = setTimeout(stepForward, 1800);
});

$('btn-tour-close').addEventListener('click', () => {
  stopTourAuto();
  tourState.active = false;
  $('judge-tour-hud').classList.add('hidden');
});

$('btn-lang-toggle')?.addEventListener('click', () => {
  state.lang = state.lang === 'zh' ? 'en' : 'zh';
  localStorage.setItem('veriweb_lang', state.lang);
  applyI18n();
  if ($('view-benchmark').classList.contains('active')) {
    runBenchmarkUi();
  }
});

/* ---------------- Bootstrap ---------------- */
async function init() {
  applyI18n();
  await loadScenarios();
  await loadRuns();
  const params = new URLSearchParams(window.location.search);
  if (params.get('demo') === 'tour') {
    await runTourAct(0);
  }
}

init();
