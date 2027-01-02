# VeriWeb — Open Agentic Web Verifiable Browser & Multi-Site Workflow Runtime

> **Live Open Agentic Web Site**: https://meat-daemon-404.github.io/veriweb/  
> **Standalone .audit.json Verifier**: https://meat-daemon-404.github.io/veriweb/verify.html  
> **Live Judge Pitch Deck**: https://meat-daemon-404.github.io/veriweb/pitch_slides.html  
> **Live OAW Manifest**: https://meat-daemon-404.github.io/veriweb/.well-known/agent-manifest.json  
> **Live Open-Source Repository**: https://github.com/meat-daemon-404/veriweb  
> **Demo Video (YouTube)**: https://youtu.be/1GfTr4l0DT0  
> **Dual-Submission Prototype**: Devpost **Open Agentic Web Challenge ($10K, Jan 2027)** & ModelScope **魔搭 AI 公开赛 2027 (Track 5.2: Hybrid Desktop & Browser Execution Engine)**  
> **Zero external npm dependencies · Zero-config 30-second offline judge mode · Pluggable ModelScope Qwen / OpenAI LLM backend**

![VeriWeb v2.0 Architecture](docs/architecture.svg)
![VeriWeb v2.0 Hybrid Browser + Desktop Benchmark](public/bench-chart.svg)

---

## English Quickstart (30-Second Judge Verification)

### Prerequisites
- **Node.js >= 20** (tested on Node.js v24; uses only Node.js built-in modules — **no `npm install` required**).

### 1. Start the Runtime & Web Workbench
```bash
npm start
```
Open `http://127.0.0.1:4173` in your browser.

### 2. Run Automated Tests, Evaluation Benchmark & CLI Verifier
```bash
npm test    # 27 automated tests (spec, ledger, planner, engine, SSRF, desktop UIA, certificates, batch CLI, policies)
npm run bench  # 50-task Hybrid Browser + Desktop + Chaos evaluation suite (SR, efficiency, consent, P50/P95/P99, determinism)
node src/cli/verify.js <path-to-file.audit.json>  # Offline SHA-256 chain & tamper field pinpoint CLI
node src/cli/verify.js --dir <cert-dir> --json     # Batch multi-certificate verifier CLI
```

### 3. 1-Click 30-Second Guided Judge Demo & Live URL OAW Audit
- Click **Run 30s Judge Demo** in the top navigation bar (or open `http://127.0.0.1:4173/?demo=tour`) for a guided 5-act interactive walkthrough: **Cross-Site Consent Gate -> Signed Approval & Tamper Detection -> Policy Breach & Time-Travel Fork -> Bit-Exact Replay -> Live URL OAW Discovery Audit**.
- Use the **Live URL OAW Audit** box in the left rail to enter ANY public HTTP(S) URL (or click `ShopFlow Live` / `example.com`) to fetch real HTML `<link rel="agent-manifest">`, `/.well-known/agent-manifest.json`, JSON-LD, forms, and semantic links — protected by a strict **SSRF guard** (blocking `169.254.169.254`, RFC1918 private LANs, and non-HTTP schemes) and recorded straight into the replayable SHA-256 ledger.

### 4. Try the 4 Built-In Multi-Site Workflows (Offline Deterministic Mode)
1. **Cross-Site Procurement & Policy Attestation** (`ShopFlow` + `ComplianceVault`): Click **Run All** -> pauses at the **Cross-Site Human Consent Gate** before `commit_checkout` -> click **Approve & Finish** -> click **Verify Chain**, **Replay Determinism**, and **Tamper Test**.
2. **Conference Travel Planner (Jan 2027)** (`TravelHub` + `ComplianceVault`): Searches `SEA -> SFO`, filters non-stop <= $650, validates corporate cap, gates `confirm_itinerary`.
3. **Budget Breach Detection & Time-Travel Fork** (`ShopFlow` + `ComplianceVault`): Attempts to buy a $420 keyboard against a $200 cap -> Verifier blocks execution -> click **Fork @ 3**, raise equipment cap to `$500` (Executive Tier) or swap SKU to `KB-MECH-75`, and finish cleanly on a forked branch.
4. **Read-Only Multi-Site Discovery & Trust Audit**: Audits all 3 federated Open Agentic Web manifests and seals a read-only attestation.

### 5. Optional: Connect ModelScope Qwen / OpenAI LLM Backend
Set `MODELSCOPE_API_KEY` (automatically uses `https://api-inference.modelscope.cn/v1` and `Qwen/Qwen2.5-72B-Instruct`) or click **LLM Config** -> **Preset: ModelScope Qwen2.5-72B**:
```bash
# ModelScope API-Inference (OpenAI-compatible)
MODELSCOPE_API_KEY=ms-<your-token> npm start
```
If the endpoint is unconfigured or returns invalid/unsupported tool calls, VeriWeb validates every step against live site manifests and falls back cleanly to the deterministic planner with an explicit audit warning.

---

## 中文快速上手（魔搭 AI 公开赛 2027 · 30 秒零配置复现）

### 运行环境
- 仅需 **Node.js >= 20**（零第三方 npm 依赖，无需 `npm install`，离线可直接启动与复现）。

### 一键启动与评测
```bash
# 启动 VeriWeb 运行时与可视化工作台 (http://127.0.0.1:4173)
npm start

# 运行全量自动化单元测试与端到端 API 集成测试
npm test

# 运行 ModelScope / WebArena 风格 6 项基准评测脚本
npm run bench
```

### 核心能力一览
- **严格符合 Open Agentic Web (OAW-MVP/0.2) 规范**：内置 `/.well-known/agent-manifest.json`、`/networks/veriweb.network.json` 及 3 个真实可访问的联邦微站点（`ShopFlow` 电商、`TravelHub` 差旅、`ComplianceVault` 合规审计），附带在线 JSON 规范校验器。
- **结构化 WebMCP / DOM 动作规划器**：支持零配置离线确定性模式（4 个跨站场景 + 自然语言目标解析）以及可插拔 OpenAI / 魔搭（ModelScope）大模型后端，并具备 Schema 白名单校验与安全回退。
- **加密可验证步骤账本（SHA-256 Hash-Chained Ledger）**：每步记录 `preStateHash`、`postStateHash`、`domSnapshotHash`、DOM 选择器锚定、后置断言与人工同意记录，内置 **Tamper Test（篡改检测演示）** 实时捕捉单字段篡改。
- **跨站人工同意闸门（Cross-Site Consent Gate）**：高风险财务/提交动作自动暂停等待人类审批或拒绝，拒绝时零副作用中止并写入不可篡改账本。
- **时间旅行分叉（Time-Travel Fork）与 100% 确定性重放（Deterministic Replay）**：支持从任意历史步骤分叉修改预算策略或参数继续执行，并支持导出/导入 `.veriweb.json` 凭证包在全新沙箱中逐比特复现哈希链。
- **真实 URL 发现与只读审计适配器（Live-URL Discovery Adapter）**：支持输入任意公网 HTTP(S) 地址或本地微站点，自动发现 `<link rel="agent-manifest">`、`/.well-known/agent-manifest.json`、JSON-LD、HTML 表单与语义链接，内置严格 SSRF 防护（拦截云元数据 IP、内网段及非 HTTP 协议）与离线回退，并纳入同一条可确定性重放的 SHA-256 账本。
- **一键 30 秒评委引导演示（Run 30s Judge Demo）**：顶部导航栏一键启动 5 幕交互导览，自动走通跨站审批闸门、单字节篡改检测、预算超限时间旅行分叉、逐比特重放与真实 URL 审计。
- **内置评测基准（`npm run bench`）与 GitHub CI**：已内置 `.github/workflows/ci.yml`（Node 20/24 矩阵自动跑 `npm test` 与 `npm run bench`）。

---

## Live Endpoints & Architecture

| Endpoint | Purpose |
| :--- | :--- |
| `GET /` | Interactive VeriWeb Workbench Dashboard |
| `GET /.well-known/agent-manifest.json` | Root Open Agentic Web `agent-manifest.json` (`oaw-mvp/0.2`) |
| `GET /networks/veriweb.network.json` | Portable multi-site `.network.json` agent graph |
| `GET /sites/{shopflow,travelhub,compliance}` | 3 live OAW micro-sites (HTML + `<link rel="agent-manifest">`) |
| `GET /sites/{id}/agent-manifest.json` | Site-level WebMCP capability & consent manifests |
| `POST /api/runs` | Plan & create a new workflow run (scenario or custom NL goal) |
| `POST /api/runs/:id/{step,run-all,pause}` | Stepwise or continuous execution controls |
| `POST /api/runs/:id/consent` | Approve or deny a pending Cross-Site Consent Gate |
| `POST /api/runs/:id/fork` | Time-Travel Fork from any historical step with overrides |
| `GET /api/runs/:id/verify` | Verify SHA-256 hash chain & post-condition assertions |
| `POST /api/runs/:id/replay` | Re-execute trace from genesis & verify bit-exact determinism |
| `GET /api/runs/:id/export` / `POST /api/runs/import` | Portable `.veriweb.json` verifiable replay bundle |
| `GET /api/policies` | List declarative governance policy packs (`policies/*.json`) |
| `GET /api/runs/:id/certificate` | Self-contained zero-CDN `.audit.html` & `.audit.json` verifiable certificate |
| `POST /api/live/audit` / `POST /api/live/probe` | Real HTTP Live-URL OAW discovery & SSRF-guarded verifiable audit run |
| `POST /api/manifest/validate` | Validate any external OAW `agent-manifest.json` or `.network.json` |
| `POST /api/benchmark` | Run the 50-task evaluation suite via HTTP |

## Project Layout
```
src/
├── server.js               # HTTP server, OAW well-known routes, REST API, static UI
├── spec/
│   ├── manifest.js         # OAW-MVP/0.2 manifest & network generator + strict validator
│   └── sites.js            # 3 federated sandboxed OAW micro-sites + WebMCP handlers
├── runtime/
│   ├── crypto.js           # Canonical JSON & SHA-256 hashing
│   ├── ledger.js           # Hash-chained verifiable step ledger & tamper detector
│   ├── planner.js          # Deterministic + Pluggable OpenAI/ModelScope LLM planner
│   ├── verifier.js         # DOM grounding & pre/post-condition assertion verifier
│   └── engine.js           # Workflow lifecycle, consent gates, time-travel fork, replay
└── bench/
    └── benchmark.js        # CLI & API evaluation benchmark suite
public/
├── index.html              # VeriWeb Workbench UI
├── styles.css              # Precision dark workbench theme
└── app.js                  # Zero-dependency ES module dashboard controller
test/
└── *.test.js               # 27 automated tests (node --test)
```

### Demo Video & ModelScope Mirror
- Automated 1280x720 walkthrough recording: `demo/veriweb-demo.mp4` (regeneratable anytime via `python scripts/record_demo.py`).
- ModelScope mirror packager: `python scripts/prepare_modelscope_mirror.py` (outputs `outputs/modelscope_mirror/` and `outputs/modelscope_mirror_manifest.json`).

## License
MIT License — see [LICENSE](./LICENSE).
