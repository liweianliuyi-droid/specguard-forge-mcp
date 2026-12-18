# SpecGuard Forge — Context-Grounded Spec-to-Issue Drift & Release-Readiness Gate

> **Built for Atlassian Codegeist 2026 (`Apps for Software Teams` + `Best Atlassian MCP App` + `Best Rovo Agents` + `Best Teamwork Graph Integration`)**

### 🎬 Live Interactive Judge Studio & Official HD Demo Video (1440×900 + Voiceover)
- **Live Interactive Web Console (GitHub Pages):** **[https://liweianliuyi-droid.github.io/specguard-forge-mcp/](https://liweianliuyi-droid.github.io/specguard-forge-mcp/)**
- **Narrated HD Product Demo MP4 (`v1.0.0` Release):** **[https://github.com/liweianliuyi-droid/specguard-forge-mcp/releases/tag/v1.0.0](https://github.com/liweianliuyi-droid/specguard-forge-mcp/releases/tag/v1.0.0)**

---

## 📸 Product Screenshots (Jira Issue Panel · Confluence v2 · Teamwork Graph · `rovo:mcp`)

| 01 · Critical Fintech SLA Drift & Blocker (`PAY-402`) | 02 · Omitted HIPAA Compliance Control (`MED-218`) |
| :---: | :---: |
| ![PAY-402 Blocked](./docs/screenshots/01-pay402-blocked.png) | ![MED-218 Hold](./docs/screenshots/02-med218-hold.png) |

| 03 · One-Click Confluence → Jira AC Sync (`96/100 SHIP_READY`) | 04 · Live `rovo:mcp` JSON-RPC Tool Inspector (`CORE-901`) |
| :---: | :---: |
| ![MED-218 Ship Ready](./docs/screenshots/03-med218-synced-ready.png) | ![CORE-901 MCP](./docs/screenshots/04-core901-mcp.png) |

---

## Why SpecGuard Forge?

Engineering outages rarely start in code—they start in **context drift** across Atlassian tools:
1. An architect updates a **Confluence PRD/Security Spec** (e.g., tightening rate limits from `1000 req/min` to `250 req/min`, cutting p99 latency SLA from `500 ms` to `150 ms`, and mandating `Idempotency-Key` + `HMAC-SHA256`), while the linked **Jira Story** keeps outdated acceptance criteria.
2. Release managers approve a `FixVersion` without noticing an unassigned upstream `is blocked by` security prerequisite or high downstream service blast radius across the **Teamwork Graph**.

**SpecGuard Forge** eliminates both failure modes natively inside **Jira**, **Rovo Agents**, and **`rovo:mcp`**:
- **Jira Issue Panel (`jira:issuePanel`)**: Displays a deterministic `0–100` Release Readiness Gate (`SHIP_READY` / `HOLD_NEEDS_SYNC` / `RELEASE_BLOCKED`), clause-by-clause Confluence spec alignment, Teamwork Graph dependency blast radius, and a **1-Click Sync Confluence Spec → Jira AC** remediation patch.
- **Native Forge MCP Server (`rovo:mcp`)**: Exposes `audit-issue-spec-drift`, `analyze-blocker-blast-radius`, and `evaluate-release-readiness` directly to Rovo Studio and external MCP clients (Claude Desktop, Cursor, Antigravity).
- **Assignable Rovo Release Architect (`rovo:agent` + `rovo:skill`)**: Bound strictly to `api.asUser()` permissions.

## Quickstart (Instant Local Judge Demo + MCP Server)

```bash
# Run automated verification & manifest compliance tests
node --test test/specguard.test.mjs

# Launch Interactive Demo Studio & JSON-RPC 2.0 MCP Server
node demo-server.mjs
# Open http://localhost:3456
```

## Deploying to Atlassian Cloud via Forge CLI

```bash
npm install -g @forge/cli
forge login
forge register specguard-forge
forge deploy
forge install --product jira
forge install --product confluence
```

## License

MIT
