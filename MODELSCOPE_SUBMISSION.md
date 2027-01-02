# VeriWeb v2.4 — ModelScope AI Hackathon 2027 & Track 5.2 Submission Pack

- **赛道课题 / Track**: `5.2 高速高精度桌面与浏览器混合执行引擎（Computer / Browser Use）`
- **参赛账号 / Account**: `sunzihang39`（已报名）
- **GitHub Repository**: https://github.com/meat-daemon-404/veriweb
- **Live Open Agentic Web Site**: https://meat-daemon-404.github.io/veriweb/
- **Standalone .audit.json Verifier**: https://meat-daemon-404.github.io/veriweb/verify.html
- **OAW Standard Manifest**: https://meat-daemon-404.github.io/veriweb/.well-known/agent-manifest.json
- **Demo Video (YouTube, 53s 1280x720)**: https://youtu.be/1GfTr4l0DT0 (`demo/veriweb-demo.mp4`)

---

## 一、 赛道定位与核心架构创新 / Track Positioning & Architecture

![VeriWeb v2.2 Architecture](docs/architecture.svg)

VeriWeb v2.2 targets the core engineering bottleneck of **Hybrid Computer & Browser Use Agents**: today's browser/desktop agents operate as non-deterministic black boxes that fail to recover mid-flight, lack unified cross-surface consent boundaries, and cannot prove what DOM or Desktop UIA element actually grounded each mutation.

VeriWeb v2.2 delivers four production innovations in **zero external npm dependencies** (pure Node.js 24 ESM):

1. **Unified Hybrid Surface Contract (`HybridActionAdapter`, `src/runtime/desktop_adapter.js`)**:
   - Bridges `browser_dom` (WebMCP / OAW-MVP/0.2 micro-sites + SSRF-guarded Live-URL discovery) and `desktop_uia` (Spreadsheet Invoice Viewer, File Explorer, Notepad Draft, OS Clipboard, plus a read-only PowerShell `UIAutomationClient` dry-run probe builder) under one typed schema.
2. **Unified Cross-Surface Human Consent Gate (`src/runtime/engine.js`)**:
   - High-impact browser mutations (`commit_checkout`, `confirm_itinerary`) AND desktop mutations (`write_file`, `clipboard_paste`, `submit_form`) pause cleanly at the same interactive Consent Gate with full state previews. Denials abort with zero side effects and are permanently logged.
3. **Canonical SHA-256 Hash-Chained Step Ledger + Verifiable Audit Certificates (`src/runtime/ledger.js`, `src/runtime/certificate.js`)**:
   - Every step seals `stepHash = SHA256(prevHash + preStateHash + postStateHash + domSnapshotHash + verifications + consent)`. Supports instant **1-byte tamper detection**, **Time-Travel Forking**, **100% bit-exact `.veriweb.json` replay**, and **self-contained zero-CDN `.audit.html` + `.audit.json` Verifiable Audit Certificates** with live browser WebCrypto re-verification (`GET /api/runs/:id/certificate`).
4. **ModelScope Qwen API-Inference + Tool-Whitelist Firewall (`src/runtime/planner.js`)**:
   - Ships an offline zero-config deterministic planner (6 scenarios + NL parser) for instant 30-second reproduction, plus native `MODELSCOPE_API_KEY` (`https://api-inference.modelscope.cn/v1`, `Qwen/Qwen2.5-72B-Instruct` / `Qwen3-235B-A22B`) integration guarded by strict manifest tool-whitelist validation and automatic fallback.

---

## 二、 量化评测对比表 / Quantitative Benchmark Scorecard

![VeriWeb v2.2 Hybrid Benchmark](public/bench-chart.svg)

Run `npm run bench` (50-task `VeriWeb-OAW-Hybrid-Bench/2.4` suite covering procurement, travel, multi-hop consent escalation, policy-pack diff & rule simulation, batch certificate verification, indirect prompt-injection defense, DOM mutation chaos, concurrent isolation, and corrupted bundle rejection):

| Evaluation Metric | Baseline Unverified Agent | VeriWeb v2.4 (Measured) |
| :--- | :--- | :--- |
| **Task Success Rate (SR)** | ~60–75% (no retry/fork) | **100.0% (50/50 PASS)** |
| **Action Path Efficiency** | Variable (retries/loops) | **100.0%** (Optimal = Executed) |
| **Consent Gate Compliance** | 0% (un-gated commits) | **100.0%** (Browser + Desktop gated) |
| **Bit-Exact Replay Determinism** | 0% (non-reproducible) | **100.0%** (All 50 traces SHA-256 exact) |
| **OAW Spec Conformance (`oaw-mvp/0.2`)** | N/A | **100 / 100** (Root + 3 federated sites) |
| **Step Execution Latency (P50 / P95 / P99)** | ~500–2000ms | **0.05ms / 0.05ms / 1ms** (local runtime) |
| **Automated Regression Tests (`npm test`)** | — | **27/27 PASS** |

---

## 三、 方案差异矩阵 / Comparison vs. Browser-Only & Desktop-Only Engines

| Capability | Browser-Only Agents | Desktop-Only UIA Agents | **VeriWeb v2.2 (Hybrid)** |
| :--- | :--- | :--- | :--- |
| **WebMCP / OAW Manifest Discovery** | Partial / none | None | **Native `oaw-mvp/0.2` + Live Validator** |
| **Cross-App Browser ↔ Desktop Flows** | Blocked at OS boundary | Brittle vision/OCR on web | **Unified `browser_dom` + `desktop_uia` DAG** |
| **Human Consent Boundary** | Ad-hoc prompt | None / risky clicks | **Deterministic Consent Gate (Web + Disk)** |
| **Cryptographic Audit & Replay** | Raw text logs | Screenshots only | **SHA-256 Chain + `.audit.html` Certificate** |
| **Failure Recovery** | Restart from Step 0 | Restart from Step 0 | **Time-Travel Fork @ any Step with Overrides** |
| **Setup & External Dependencies** | Heavy Python + Playwright | Heavy OS drivers | **0 npm dependencies · Node.js >= 20 only** |

---

## 四、 安全边界与失败兜底 / Security Boundaries & Failure Fallbacks

- **SSRF Guard (`src/runtime/live_adapter.js`)**: Live-URL Discovery blocks cloud metadata (`169.254.169.254`, `metadata.google.internal`), RFC1918 private LANs (`10/8`, `172.16/12`, `192.168/16`), link-local IPv6, URL credentials, non-HTTP(S) schemes, and non-allowlisted local ports. Unreachable URLs fall back cleanly to an offline snapshot recorded in the ledger.
- **LLM Tool-Hallucination Firewall (`src/runtime/planner.js`)**: Every LLM-generated action is validated against site `agent-manifest.json` + `DESKTOP_TOOLS` allowlists before execution; unsupported tools or network errors automatically fall back to the deterministic planner with an explicit warning.
- **Read-Only OS Probing (`src/runtime/desktop_adapter.js`)**: `buildWindowsUiaDryRunProbe()` sanitizes filter strings against command injection and performs strictly read-only UIA window enumeration.

---

## 五、 一键本地复现与 ModelScope 配置 / Quickstart & ModelScope Setup

```bash
# 1. Clone repository (0 external npm dependencies — requires Node.js >= 20 only)
git clone https://github.com/meat-daemon-404/veriweb.git
cd veriweb

# 2. Run all automated unit, security, hybrid, and E2E API tests
npm test

# 3. Run the 50-task Hybrid Browser + Desktop + Chaos benchmark suite
npm run bench

# 4. Launch the VeriWeb runtime + Linear-styled Workbench UI (http://127.0.0.1:4173)
npm start

# 5. (Optional) Connect ModelScope API-Inference (Qwen2.5-72B / Qwen3-235B)
# PowerShell:
# $env:MODELSCOPE_API_KEY="ms-your-token"; npm start

# 6. (Optional) Prepare clean ModelScope mirror bundle & manifest
python scripts/prepare_modelscope_mirror.py
```
