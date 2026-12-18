#!/usr/bin/env node
/**
 * Standalone Interactive Judge Demo Studio & JSON-RPC 2.0 MCP Server for SpecGuard Forge
 * Run `node demo-server.mjs` -> Open http://localhost:3456
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  auditIssueSpecDrift,
  analyzeBlockerBlastRadius,
  evaluateReleaseReadiness
} from "./src/engine/specGuardEngine.mjs";
import { SAMPLE_SCENARIOS } from "./src/engine/sampleScenarios.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3456);
const runtimeOverrides = new Map();

function getScenario(issueKey = "PAY-402") {
  const key = issueKey.toUpperCase();
  const base = SAMPLE_SCENARIOS[key] || SAMPLE_SCENARIOS["PAY-402"];
  const copy = structuredClone(base);
  if (runtimeOverrides.has(key)) {
    copy.issue.acceptanceCriteria = `${copy.issue.acceptanceCriteria}\n${runtimeOverrides.get(key)}`;
    // Remove stale conflicting lines replaced by synced patch
    copy.issue.acceptanceCriteria = copy.issue.acceptanceCriteria
      .replace(/1000\s*req\/min/gi, "250 req/min")
      .replace(/500\s*ms/gi, "150 ms")
      .replace(/3\s*retries/gi, "5 retries");
  }
  return copy;
}

const MCP_TOOLS = [
  {
    name: "audit-issue-spec-drift",
    description: "Compare a Jira issue's acceptance criteria against its linked Confluence PRD/spec requirements.",
    inputSchema: {
      type: "object",
      properties: { issueKey: { type: "string", description: "Jira issue key (PAY-402, MED-218, CORE-901)" } },
      required: ["issueKey"]
    }
  },
  {
    name: "analyze-blocker-blast-radius",
    description: "Traverse inward and outward Jira issue links to compute transitive dependency risk and critical blockers.",
    inputSchema: {
      type: "object",
      properties: { issueKey: { type: "string" } },
      required: ["issueKey"]
    }
  },
  {
    name: "evaluate-release-readiness",
    description: "Compute deterministic 0-100 Release Readiness Gate verdict combining spec drift, blockers, and rollback readiness.",
    inputSchema: {
      type: "object",
      properties: { issueKey: { type: "string" } },
      required: ["issueKey"]
    }
  }
];

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (e) {
        reject(e);
      }
    });
  });
}

export function createDemoServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

    if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
      const html = fs.readFileSync(path.join(__dirname, "static/issue-panel/index.html"), "utf8");
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(html);
    }

    if (req.method === "GET" && url.pathname === "/api/gate") {
      const issueKey = url.searchParams.get("issueKey") || "PAY-402";
      const result = evaluateReleaseReadiness(getScenario(issueKey));
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify(result, null, 2));
    }

    if (req.method === "POST" && url.pathname === "/api/sync") {
      const body = await readJsonBody(req);
      const key = (body.issueKey || "PAY-402").toUpperCase();
      runtimeOverrides.set(key, body.patchedAc || "");
      const result = evaluateReleaseReadiness(getScenario(key));
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify(result, null, 2));
    }

    if (req.method === "POST" && url.pathname === "/api/reset") {
      const body = await readJsonBody(req);
      runtimeOverrides.delete((body.issueKey || "PAY-402").toUpperCase());
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ ok: true }));
    }

    if (req.method === "POST" && url.pathname === "/api/mcp") {
      const rpc = await readJsonBody(req);
      const id = rpc.id ?? null;

      if (rpc.method === "initialize") {
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(
          JSON.stringify({
            jsonrpc: "2.0",
            id,
            result: {
              protocolVersion: "2025-06-18",
              serverInfo: { name: "specguard-mcp", version: "1.0.0" },
              capabilities: { tools: {} }
            }
          })
        );
      }

      if (rpc.method === "tools/list") {
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ jsonrpc: "2.0", id, result: { tools: MCP_TOOLS } }));
      }

      if (rpc.method === "tools/call") {
        const name = rpc.params?.name;
        const issueKey = rpc.params?.arguments?.issueKey || "PAY-402";
        const ctx = getScenario(issueKey);
        let payload;
        if (name === "audit-issue-spec-drift") payload = auditIssueSpecDrift(ctx);
        else if (name === "analyze-blocker-blast-radius") payload = analyzeBlockerBlastRadius(ctx);
        else payload = evaluateReleaseReadiness(ctx);

        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(
          JSON.stringify({
            jsonrpc: "2.0",
            id,
            result: {
              content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
              structuredContent: payload
            }
          })
        );
      }
    }

    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Not found" }));
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const srv = createDemoServer();
  srv.listen(PORT, () => {
    console.log(`SpecGuard Forge Demo Studio & MCP Server live at http://localhost:${PORT}`);
  });
}
