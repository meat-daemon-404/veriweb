# VeriWeb — Dual-Submission Hackathon Pack

- **Live Public Open Agentic Web Site (Devpost URL)**: https://meat-daemon-404.github.io/veriweb/
- **Live Public OAW Manifest**: https://meat-daemon-404.github.io/veriweb/.well-known/agent-manifest.json
- **Live GitHub Repository**: https://github.com/meat-daemon-404/veriweb
- **Demo Video Asset**: `https://youtu.be/1GfTr4l0DT0` (Unlisted YouTube demo, 52.68s 1280x720 H.264; local copy `demo/veriweb-demo.mp4`)
- **Target 1 (Devpost)**: **Open Agentic Web Challenge** ($10,000, Deadline: Jan 11, 2027) — Cognizant AI Lab, Mozilla, MIT Media Lab NANDA, AWS
- **Target 2 (ModelScope)**: **魔搭 AI 公开赛 2027** (Deadline: Jan 10, 2027) — Agent & Self-Improvement / Browser Execution Engine Track

---

## 1. Ready-to-Paste Pitch (Devpost — English)

### Tagline
**VeriWeb: The Open Agentic Web Verifiable Browser & Multi-Site Workflow Runtime — WebMCP planning, hash-chained step ledgers, cross-site human consent gates, time-travel forking, and 100% deterministic replay.**

### Inspiration
Today's browser agents are black boxes: they click across live websites with opaque prompts, leave no cryptographic audit trail, cannot be deterministically replayed when a transaction goes wrong, and frequently cross trust boundaries (checkout, ticketing, sharing PII) without structured human consent. As the **Open Agentic Web** (Cognizant AI Lab, Mozilla, MIT NANDA) establishes open `agent-manifest.json` and `.network.json` standards, the ecosystem needs a **verifiable execution runtime** that treats browser workflows like reproducible, inspectable, consent-gated distributed transactions.

### What VeriWeb Does
VeriWeb is a zero-dependency, browser-native verifiable multi-site runtime and workbench:
1. **Strict Open Agentic Web Conformance (`oaw-mvp/0.2`)**: Publishes live `/.well-known/agent-manifest.json` and `/networks/veriweb.network.json` alongside **three live federated OAW micro-sites** (`ShopFlow Commerce`, `TravelHub Itinerary`, and `ComplianceVault Trust Registry`), plus a built-in **OAW Spec Validator** for auditing any external site's manifest or network graph.
2. **Structured WebMCP / DOM-Action Planner**: Compiles user goals into typed, schema-validated multi-site plans grounded to real DOM selectors (`#shop-search-form`, `[data-sku]`, `#policy-evaluator`). Runs **zero-config offline** via a deterministic planner (4 flagship scenarios + custom NL parser) or plugs into **any OpenAI / ModelScope-compatible LLM** with strict tool-whitelist validation and automatic safe fallback.
3. **Cryptographic Hash-Chained Verifiable Step Ledger**: Every executed step computes a canonical SHA-256 `stepHash` binding `prevHash`, `preStateHash`, `postStateHash`, `domSnapshotHash`, DOM grounding selector, post-condition assertions, and human consent decision. Includes a 1-click **Tamper Test** proving instant detection of a single-field mutation.
4. **Cross-Site Human Consent Gates**: High-risk actions declared in a site's manifest (`commit_checkout`, `confirm_itinerary`) automatically suspend execution with a live state preview, letting users approve (with a signed audit note) or deny (clean zero-mutation abort recorded in the ledger).
5. **Time-Travel Forking & 100% Deterministic Replay**: When a workflow hits a failure (e.g., `POLICY_LIMIT_EXCEEDED` on a $420 keyboard vs. a $200 cap), users can **Fork** from any historical step with updated policy caps or parameters — creating a traceable DAG branch — and export/import `.veriweb.json` bundles that replay bit-for-bit deterministically on a fresh sandbox.
6. **Real Live-URL Discovery & SSRF-Guarded Read-Only Adapter**: Judges can enter ANY real public HTTP(S) URL (or VeriWeb's own live micro-sites) to discover `<link rel="agent-manifest">`, `/.well-known/agent-manifest.json`, JSON-LD, HTML `<form>` contracts, and semantic links — strictly guarded against SSRF (blocking `169.254.169.254`, RFC1918 LANs, and non-HTTP schemes) with clean offline fallback and deterministic snapshot replay inside the exact same SHA-256 ledger.
7. **1-Click "Run 30s Judge Demo" Guided Tour**: A single top-bar button (or `/?demo=tour`) guides judges through all 5 flagship capabilities in 30 seconds with interactive callouts and zero setup.

---

## 2. Ready-to-Paste Pitch (魔搭 AI 公开赛 2027 — 中文)

### 项目名称
**VeriWeb：面向开放智能体网络（Open Agentic Web）的可验证浏览器执行引擎与跨站工作流运行时**

### 课题背景与痛点解决
在长程网页任务与桌面/浏览器智能体执行引擎（Browser Execution Engine）领域，现有方案普遍面临四大工程难题：
1. **执行不可复现**：动态页面与无结构化动作导致失败轨迹无法稳定复现与回归测试；
2. **缺乏显式验证与风控**：缺少步级 DOM 锚定检验、后置断言（Post-condition Assertions）以及高风险跨站写操作的人类同意闸门（Consent Gate）；
3. **故障恢复成本高**：长程任务在第 N 步触发预算超限或策略冲突时只能从头重跑，无法基于历史快照分叉恢复；
4. **评测基线碎片化**：缺少同时衡量任务成功率（SR）、动作路径效率、合规拦截率与确定性重放一致性的工程化评测框架。

### 核心技术方案与工程亮点
- **零依赖工业级轻量架构**：纯 Node.js ESM 实现，零外部 npm 依赖，开箱 30 秒即可启动完整前后端与评测脚本，满足魔搭公开赛“可运行、可复现、工程质感达标”的硬性要求。
- **双模式结构化 WebMCP 规划器**：默认离线确定性引擎支持零配置一键复现；同时原生兼容 **ModelScope API-Inference / DashScope / Qwen / OpenAI** 接口，所有 LLM 生成的步骤均经过站点 `agent-manifest.json` 工具白名单强校验与异常安全回退。
- **SHA-256 哈希链可验证执行账本**：基于规范化 JSON（Canonical JSON）对每一步前后状态、DOM 快照、断言结果与审批决策计算确定性哈希，任何单字节篡改都会在链式校验中被精确定位。
- **时间旅行分叉（Time-Travel Fork）与确定性重放（Deterministic Replay）**：支持从任意历史步骤克隆状态快照并注入新策略/参数继续执行，支持 `.veriweb.json` 轨迹包导出/导入并在干净沙箱中实现 100% 哈希一致重放。
- **内置评测基准（`npm run bench`）**：对标 WebArena / Mind2Web 维度，自动输出任务成功率（100%）、路径效率（100%）、同意闸门合规率（100%）、重放确定性（100%）与 OAW 规范一致性（100/100）。

---

## 3. System Architecture (Mermaid)

```mermaid
flowchart LR
    U[User / Judge Workbench UI] -->|Goal or Scenario| P[Structured WebMCP Planner]
    P -->|Offline Mode| P1[Deterministic + NL Parser]
    P -->|Live Mode| P2[ModelScope / OpenAI LLM + Whitelist Guard]
    P1 --> E[VeriWeb Workflow Runtime Engine]
    P2 --> E

    E -->|Discover & Validate| M[OAW Manifest & Network Spec Validator]
    M -.-> S1[ShopFlow Micro-Site]
    M -.-> S2[TravelHub Micro-Site]
    M -.-> S3[ComplianceVault Trust Registry]

    E -->|Risk Check| CG{Cross-Site Consent Gate}
    CG -->|Deny| L[SHA-256 Hash-Chained Verifiable Ledger]
    CG -->|Approve / Low Risk| X[Sandboxed Site Executor]

    X --> V[DOM Grounding & Post-Condition Verifier]
    V --> L
    L -->|Snapshot @ Step k| F[Time-Travel Fork Branching DAG]
    L -->|Export .veriweb.json| R[Deterministic Replay Verifier]
    F --> E
```

---

## 4. Judging-Criteria Alignment Matrix

### A. Devpost — Open Agentic Web Challenge (Weighted Priority Order)

| Priority | Criterion | How VeriWeb Maximizes Score |
| :--- | :--- | :--- |
| **1 (Highest)** | **Conformance to Specification** | Serves live `/.well-known/agent-manifest.json`, `/networks/veriweb.network.json`, and 3 federated site manifests (`oaw-mvp/0.2`) with `<link rel="agent-manifest">` HTML discovery, WebMCP tool contracts, NANDA trust metadata, and a live Spec Validator achieving **100/100**. |
| **2** | **Design & User Experience** | Complete 3-column precision Workbench UI with live hash-chained timeline, interactive Consent Gate approval card, inline Time-Travel Fork drawer, Step & State Inspector, Spec Validator tab, and Benchmark KPI dashboard. |
| **3** | **Potential Impact** | Directly solves enterprise & consumer trust barriers in multi-site agent automation (auditability, consent enforcement, reproducible debugging, and portable `.veriweb.json` evidence bundles). Zero-dependency MIT codebase ready for immediate reuse. |
| **4** | **Quality of the Idea** | Combines Open Agentic Web federation with cryptographic step ledgers and Git-like Time-Travel Forking — turning brittle browser scripts into verifiable, forkable, replayable web transactions. |

### B. ModelScope — 魔搭 AI 公开赛 2027

| Evaluation Dimension | VeriWeb Evidence & Reproducibility |
| :--- | :--- |
| **可运行与可复现性 (Reproducibility)** | Zero `npm install` needed; `npm test` (15/15 passing in <350ms) + `npm run bench` (6/6 passing in <20ms) + `.github/workflows/ci.yml` (Node 20/24 CI) + 1-click **Run 30s Judge Demo** UI. |
| **评测基线表现 (Evaluation Baseline)** | 6-task benchmark reports **100% Task Success Rate**, **100% Action Path Efficiency**, **100% Consent Compliance**, **100% Bit-Exact Replay Determinism**, and **100/100 OAW Spec Score**. |
| **关键技术突破 (Technical Depth)** | Canonical SHA-256 execution ledger + deterministic state-snapshot forking + LLM tool-hallucination whitelist firewall compatible with ModelScope Qwen API-Inference. |
| **长期开源生命力 (Open-Source Readiness)** | Clean modular ESM architecture (`spec/`, `runtime/`, `bench/`, `test/`), MIT license, zero dependency rot, ready for GitHub + ModelScope dual-repo publication. |

---

## 5. 2-Minute Demo Script (Video & Live Defense)

- **0:00 – 0:20 | The Problem & Live OAW Spec Conformance**
  - Open `http://127.0.0.1:4173`. Switch briefly to **OAW Spec & Micro-Sites** tab.
  - Show `/.well-known/agent-manifest.json` scoring **100/100** in the Spec Validator and point out the 3 live federated micro-sites (`ShopFlow`, `TravelHub`, `ComplianceVault`).
- **0:20 – 0:55 | Multi-Site Execution + Cross-Site Human Consent Gate**
  - Switch to **Workflow Workbench** and select **Cross-Site Procurement & Policy Attestation**.
  - Click **Run All**. Show steps #0–#3 executing across `ComplianceVault` and `ShopFlow`, then automatically pausing at the amber **Cross-Site Consent Gate** before `shopflow.commit_checkout`.
  - Enter an audit note (`"Approved Q1 workstation keyboard"`) and click **Approve & Finish**. Show Step #4 confirming `ORD-SF-0001` and Step #5 sealing attestation `ATT-0001`.
- **0:55 – 1:25 | Cryptographic Proof, Replay Determinism & Tamper Detection**
  - Click **Verify Chain** (all 6 SHA-256 hashes verified) and **Replay Determinism** (6/6 steps bit-exact hash match on a fresh sandbox).
  - Click **Tamper Test**: show VeriWeb mutating 1 field on an exported copy and immediately flagging `SHA-256 tamper detected` on Step #0.
- **1:25 – 1:50 | Time-Travel Fork Recovery from Policy Violation**
  - Launch **Budget Breach Detection & Time-Travel Fork Demo** and click **Run All**. Show Step #3 failing cleanly with `POLICY_LIMIT_EXCEEDED: $420 exceeds equipment cap ($200)`.
  - Click **Fork @ 3**, raise Equipment Cap to `$500` (Executive Tier), click **Create Fork Branch**, then **Run All** -> **Approve & Finish**. Show the forked branch completing cleanly while preserving parent lineage.
- **1:50 – 2:00 | Evaluation Benchmark & Open-Source Wrap-Up**
  - Open **Evaluation Benchmark** tab showing 100% across all 5 KPIs, mention ModelScope Qwen LLM pluggability, and close with the GitHub + ModelScope open-source links.
