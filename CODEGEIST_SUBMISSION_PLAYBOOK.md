# Atlassian Codegeist 2026 提交与 3 分钟视频全套手册（12月22日截止）

- **比赛官网**：https://codegeist2026.devpost.com/
- **冲击奖项（一鱼四吃）**：
  1. 主赛道：**Apps for Software Teams**（第 1 名 `\$15,000` / 第 2 名 `\$8,000` / 第 3 名 `\$5,000`）
  2. 专项奖 1：**Best Atlassian MCP App**（`\$1,500`）
  3. 专项奖 2：**Best Agents (Rovo / Assignable Agents)**（`\$1,500`）
  4. 专项奖 3：**Best Teamwork Graph Integration**（`\$1,500`）

---

## 一、3 分钟上线生成评委一键安装链接（Installation Link）

1. 打开 https://developer.atlassian.com/ 免费注册/登录开发者账号，免费开启一个测试用 Jira + Confluence Cloud 站点。
2. 在本目录（`/Users/weianlee/Documents/Antigravity/shangjin/codegeist-specguard`）执行：
   ```bash
   npx @forge/cli login
   npx @forge/cli register specguard-release-gate
   npx @forge/cli deploy -e production
   ```
3. 打开 Developer Console -> 你的 App -> **Distribution** -> 开启 **Sharing**，即可一键复制 **Installation Link** 贴进 Devpost 表单！
4. 同时将本目录推送到你的 GitHub 新建公开仓库（例如 `liweianliuyi-droid/specguard-forge-mcp`）。

---

## 二、Devpost 表单直接复制粘贴文案（地道英文母语级）

### 1. Project Name
`SpecGuard Forge — Context-Grounded Spec-to-Issue Drift & Release Gate (Rovo + MCP)`

### 2. Elevator Pitch (Short Description)
`Eliminates spec-drift outages by cross-auditing Confluence PRDs against Jira Acceptance Criteria and Teamwork Graph blocker chains—exposed via Jira Issue Panel, Rovo Agent, and native Forge rovo:mcp.`

### 3. Inspiration & What It Does
```text
Production incidents frequently begin long before a pull request is opened: an architect revises a Confluence PRD (tightening rate limits from 1,000 req/min to 250 req/min, cutting p99 latency SLAs from 500ms to 150ms, or adding mandatory HMAC-SHA256 & Idempotency-Key controls), while linked Jira stories ship against stale acceptance criteria and hidden upstream blockers.

SpecGuard Forge turns Atlassian's Teamwork Graph into an active, deterministic Release Readiness Gate:
1. Confluence-to-Jira Spec Drift Engine: Parses linked Confluence v2 specifications into normative clauses and unit-normalized quantitative SLAs, flagging numeric conflicts and omitted security/compliance controls directly inside the Jira Issue Panel.
2. One-Click Acceptance Criteria Sync: Generates an exact remediation checklist patch that syncs Jira stories back to the latest Confluence spec version in one click.
3. Teamwork Graph Dependency Blast Radius: Traverses inward (`is blocked by`) and outward (`blocks`) Jira links to surface unassigned critical-path bottlenecks and impacted downstream services.
4. Native `rovo:mcp` & Assignable Rovo Agent: Exposes `audit-issue-spec-drift`, `analyze-blocker-blast-radius`, and `evaluate-release-readiness` both to our Rovo Release Architect agent (`rovo:agent` + `rovo:skill`) and external IDE MCP clients (`rovo:mcp`).
```

### 4. How We Built It
```text
- Atlassian Forge (`nodejs24.x`, `arm64`) with strict `api.asUser()` permission boundaries across Jira Cloud REST API v3 (`/rest/api/3/issue/{key}`, `/remotelink`) and Confluence REST API v2 (`/wiki/api/v2/pages/{id}`).
- `rovo:mcp` (`specguard-mcp`), `rovo:agent` (`specguard-rovo-agent`), and `rovo:skill` (`spec-drift-audit`) compliant with 2026 `app.rovo` discovery metadata limits.
- Deterministic zero-hallucination metric & normative clause parser backed by automated Node.js unit and MCP protocol integration tests.
```

---

## 三、2 分 30 秒满分演示视频录制脚本

1. 终端运行 `node demo-server.mjs`，浏览器打开 `http://localhost:3456`，按 `Cmd + Shift + 5` 录屏：
2. **0:00 – 0:45（痛点与严重漂移拦截）**：默认展示 `PAY-402`（`RELEASE_BLOCKED · 34/100`），指一下红色的 `rate_limit`（Confluence v7 要求 `250 req/min`，Jira 还是旧的 `1000 req/min`）和 `latency_sla`（`150 ms` vs `500 ms`），以及右侧未分配的上游安全阻塞单 `SEC-119`。
3. **0:45 – 1:35（一键同步 Confluence 规范修复放行）**：点击上方第二个标签 `MED-218 · HIPAA Export (HOLD_NEEDS_SYNC)`，展示漏掉了 Confluence 要求的 `HIPAA Audit Log`；点击蓝色按钮 **`Sync Confluence Spec → Jira AC`**，分数瞬间飙升至 `96 / 100` 变成绿色 **`SHIP_READY`**！
4. **1:35 – 2:25（`rovo:mcp` 与 `manifest.yml` 架构亮剑）**：在右侧 **Live `rovo:mcp` Tool Inspector** 依次点击 3 个 MCP 工具展示实时返回的 JSON-RPC 2.0 结构化证据；最后切回编辑器展示 `manifest.yml` 里的 `rovo:mcp`、`rovo:agent`、`rovo:skill`，完美收官！
