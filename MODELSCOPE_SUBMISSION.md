# VeriWeb v2.0 — 魔搭 AI 公开赛 2027 参赛交付文档（Track 5.2）

- **赛道课题**：`5.2 高速高精度桌面与浏览器混合执行引擎（Computer / Browser Use）`
- **参赛账号**：`sunzihang39`（已报名）
- **开源仓库**：https://github.com/meat-daemon-404/veriweb
- **在线交互站点**：https://meat-daemon-404.github.io/veriweb/
- **OAW 标准清单**：https://meat-daemon-404.github.io/veriweb/.well-known/agent-manifest.json
- **演示视频（YouTube / 53s 1280x720）**：https://youtu.be/1GfTr4l0DT0 （仓库内源文件 `demo/veriweb-demo.mp4`）

---

## 一、 核心痛点与技术方案

面向 **桌面与浏览器混合执行引擎（Computer / Browser Use）** 赛道，VeriWeb v2.0 解决了混合智能体在实际落地中的四大工程痛点：
1. **Browser DOM 与 Desktop UIA 动作割裂**：通过 `src/runtime/desktop_adapter.js` 内的 `HybridActionAdapter` 统一契约，将浏览器端的 `browser_dom`（WebMCP 站点操作 + SSRF 受控真实 URL 发现）与桌面端的 `desktop_uia`（电子表格对账、文件资源管理器、记事本表单、OS 剪贴板及只读 Windows `UIAutomationClient` 探测命令生成器）纳入同一执行图。
2. **高风险跨端写操作失控**：无论是浏览器端付款确认（`shopflow.commit_checkout`、`travelhub.confirm_itinerary`）还是桌面端磁盘写入/粘贴/提交（`desktop.write_file`、`desktop.clipboard_paste`、`desktop.submit_form`），全部接入统一的 **Cross-Site Human Consent Gate（人工同意闸门）**，拒绝时零副作用中止并落盘。
3. **长程任务不可复现、不可定位**：每一步混合执行均生成规范化 JSON + SHA-256 哈希链账本（`stepHash` 绑定 `prevHash`、`preStateHash`、`postStateHash`、`domSnapshotHash` 与断言校验结果），支持 **Time-Travel Fork（时间旅行分叉）**、**单字节篡改检测** 以及 `.veriweb.json` 跨环境 **100% 确定性重放**。
4. **模型接入门槛与工具幻觉风险**：零第三方依赖开箱 30 秒离线复现；同时原生内置 **ModelScope API-Inference（`https://api-inference.modelscope.cn/v1` + `Qwen/Qwen2.5-72B-Instruct` / `Qwen3-235B-A22B`）** 预设与环境变量 `MODELSCOPE_API_KEY` 支持，所有 LLM 生成计划均经过强白名单 Schema 校验与自动安全回退。

---

## 二、 评测基线与实测结果（8 项混合工作流基准）

![VeriWeb v2.0 Hybrid Benchmark](public/bench-chart.svg)

运行 `npm run bench`（8 项涵盖跨站采购、差旅预订、预算超限时间旅行分叉、只读审计、自然语言目标解析、同意拒绝安全、**Browser+Desktop 混合对账** 与 **Desktop 写入拦截**）：

| 指标 | 实测结果 |
| :--- | :--- |
| 任务成功率 (Task Success Rate) | **100.0% (8/8)** |
| 动作路径效率 (Action Path Efficiency) | **100.0%** |
| 跨端人工同意合规率 (Consent Gate Compliance) | **100.0%** |
| 加密重放确定性 (Bit-Exact Replay Determinism) | **100.0%** |
| OAW 规范一致性评分 (OAW-MVP/0.2) | **100 / 100** |
| 自动化单元与集成测试 (`npm test`) | **19/19 PASS** |

---

## 三、 30 秒一键复现命令

```bash
# 1. 克隆仓库（零 npm install，仅需 Node.js >= 20）
git clone https://github.com/meat-daemon-404/veriweb.git
cd veriweb

# 2. 运行全部 19 项单元测试与集成测试
npm test

# 3. 运行 8 项 Hybrid Browser + Desktop 评测基准并查看 KPI
npm run bench

# 4. 启动本地运行时与 Linear 级暗色工作台 (http://127.0.0.1:4173)
npm start

# 5. （可选）接入魔搭 Qwen 大模型 API-Inference 规划器
# PowerShell:
# $env:MODELSCOPE_API_KEY="ms-..." ; npm start
```
