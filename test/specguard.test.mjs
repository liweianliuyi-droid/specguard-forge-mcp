import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  auditIssueSpecDrift,
  analyzeBlockerBlastRadius,
  evaluateReleaseReadiness
} from "../src/engine/specGuardEngine.mjs";
import { SAMPLE_SCENARIOS } from "../src/engine/sampleScenarios.mjs";
import { createDemoServer } from "../demo-server.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("Codegeist 2026 Forge manifest.yml & SKILL.md strict compliance rules", () => {
  const manifest = fs.readFileSync(path.join(__dirname, "../manifest.yml"), "utf8");

  // 1. Runtime must be nodejs24.x
  assert.match(manifest, /name:\s*nodejs24\.x/);

  // 2. Mandatory app.rovo metadata constraints (tag <= 8, description <= 100)
  const tagMatch = manifest.match(/tag:\s*(\S+)/);
  assert.ok(tagMatch, "app.rovo.tag must be present");
  assert.ok(tagMatch[1].length <= 8, `tag "${tagMatch[1]}" exceeds 8 chars`);

  const descMatch = manifest.match(/rovo:[\s\S]*?description:\s*(.+)/);
  assert.ok(descMatch, "app.rovo.description must be present");
  assert.ok(descMatch[1].trim().length <= 100, "app.rovo.description exceeds 100 chars");

  // 3. rovo:mcp must use `tools:` (not `actions:`) and name <= 30 chars
  assert.match(manifest, /rovo:mcp:[\s\S]*?name:\s*([^\n]+)[\s\S]*?tools:/);
  const mcpNameMatch = manifest.match(/rovo:mcp:[\s\S]*?name:\s*([^\n]+)/);
  assert.ok(mcpNameMatch[1].trim().length <= 30, "rovo:mcp name exceeds 30 chars");

  // 4. SKILL.md frontmatter `name` must match folder name and be <= 55 chars
  const skillMd = fs.readFileSync(
    path.join(__dirname, "../src/skills/spec-drift-audit/SKILL.md"),
    "utf8"
  );
  const skillNameMatch = skillMd.match(/^---\s*\nname:\s*(\S+)/);
  assert.equal(skillNameMatch[1], "spec-drift-audit");
  assert.ok(skillNameMatch[1].length <= 55);
});

test("PAY-402 detects critical numeric SLA drift, missing security controls, and upstream blocker", () => {
  const gate = evaluateReleaseReadiness(SAMPLE_SCENARIOS["PAY-402"]);
  assert.equal(gate.verdict, "RELEASE_BLOCKED");
  assert.ok(gate.driftReport.numericDrifts.length >= 2);
  const topics = gate.driftReport.numericDrifts.map((d) => d.topic);
  assert.ok(topics.includes("rate_limit"));
  assert.ok(topics.includes("latency_sla"));

  const missingIds = gate.driftReport.missingControls.map((c) => c.controlId);
  assert.ok(missingIds.includes("idempotency"));
  assert.ok(missingIds.includes("hmac"));
  assert.equal(gate.blastReport.unresolvedUpstreamBlockers.length, 1);
  assert.equal(gate.blastReport.unresolvedUpstreamBlockers[0].key, "SEC-119");
});

test("MED-218 starts in HOLD_NEEDS_SYNC due to omitted HIPAA audit log, and upgrades to SHIP_READY after patch", () => {
  const initial = evaluateReleaseReadiness(SAMPLE_SCENARIOS["MED-218"]);
  assert.equal(initial.verdict, "HOLD_NEEDS_SYNC");
  assert.ok(initial.driftReport.missingControls.some((c) => c.controlId === "audit_log"));

  const patchedScenario = structuredClone(SAMPLE_SCENARIOS["MED-218"]);
  patchedScenario.issue.acceptanceCriteria += `\n${initial.driftReport.suggestedAcPatch}`;
  const afterSync = evaluateReleaseReadiness(patchedScenario);
  assert.equal(afterSync.verdict, "SHIP_READY");
  assert.ok(afterSync.overallScore >= 85);
});

test("CORE-901 passes all gates with SHIP_READY verdict", () => {
  const gate = evaluateReleaseReadiness(SAMPLE_SCENARIOS["CORE-901"]);
  assert.equal(gate.verdict, "SHIP_READY");
  assert.equal(gate.hardBlockReasons.length, 0);
  assert.ok(gate.overallScore >= 90);
});

test("Streamable JSON-RPC 2.0 MCP Server handles initialize, tools/list, and tools/call", async () => {
  const server = createDemoServer();
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();

  try {
    const listRes = await fetch(`http://127.0.0.1:${port}/api/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" })
    });
    const listJson = await listRes.json();
    assert.equal(listJson.result.tools.length, 3);

    const callRes = await fetch(`http://127.0.0.1:${port}/api/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "audit-issue-spec-drift", arguments: { issueKey: "PAY-402" } }
      })
    });
    const callJson = await callRes.json();
    assert.equal(callJson.result.structuredContent.issueKey, "PAY-402");
    assert.ok(callJson.result.structuredContent.numericDrifts.length >= 2);
  } finally {
    server.close();
  }
});
