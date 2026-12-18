import Resolver from "@forge/resolver";
import api, { route, storage } from "@forge/api";
import {
  auditIssueSpecDrift,
  analyzeBlockerBlastRadius,
  evaluateReleaseReadiness,
  stripMarkup
} from "./engine/specGuardEngine.mjs";
import { SAMPLE_SCENARIOS } from "./engine/sampleScenarios.mjs";

const resolver = new Resolver();

/**
 * Fetches live Jira issue + inward/outward links + remote Confluence page via Atlassian REST APIs
 * bound strictly to invoking user permissions (`api.asUser()`).
 * Gracefully falls back to deterministic sample scenario when testing in sandbox/demo mode.
 */
async function loadJiraAndConfluenceContext(issueKey, explicitPageId) {
  if (SAMPLE_SCENARIOS[issueKey]) {
    const override = await storage.get(`ac-override:${issueKey}`).catch(() => null);
    const scenario = structuredClone(SAMPLE_SCENARIOS[issueKey]);
    if (override) {
      scenario.issue.acceptanceCriteria = override;
    }
    return scenario;
  }

  // Live Jira Cloud REST API v3 fetch
  const issueRes = await api
    .asUser()
    .requestJira(route`/rest/api/3/issue/${issueKey}?fields=summary,description,status,issuelinks,components,fixVersions`);
  if (!issueRes.ok) {
    throw new Error(`Unable to fetch Jira issue ${issueKey}: HTTP ${issueRes.status}`);
  }
  const issueJson = await issueRes.json();
  const fields = issueJson.fields || {};

  // Discover linked Confluence page via Jira Remote Issue Links if not explicitly provided
  let pageId = explicitPageId;
  if (!pageId) {
    const remoteRes = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/remotelink`);
    if (remoteRes.ok) {
      const remotes = await remoteRes.json();
      for (const rl of remotes) {
        const url = rl?.object?.url || "";
        const m = url.match(/\/pages\/(\d+)/) || url.match(/pageId=(\d+)/);
        if (m) {
          pageId = m[1];
          break;
        }
      }
    }
  }

  let confluenceSpec = {
    id: pageId || "UNLINKED",
    title: "No Linked Confluence Specification Found",
    version: 1,
    body: ""
  };

  if (pageId) {
    const pageRes = await api
      .asUser()
      .requestConfluence(route`/wiki/api/v2/pages/${pageId}?body-format=storage`);
    if (pageRes.ok) {
      const pageJson = await pageRes.json();
      confluenceSpec = {
        id: String(pageJson.id),
        title: pageJson.title || `Confluence Page ${pageId}`,
        version: pageJson.version?.number || 1,
        body: pageJson.body?.storage?.value || ""
      };
    }
  }

  const linkedIssues = (fields.issuelinks || []).map((l) => {
    const isInward = Boolean(l.inwardIssue);
    const target = l.inwardIssue || l.outwardIssue || {};
    const relation = isInward ? l.type?.inward || "is blocked by" : l.type?.outward || "blocks";
    return {
      key: target.key,
      relation,
      summary: target.fields?.summary || "",
      status: target.fields?.status?.name || "Unknown",
      statusCategory: target.fields?.status?.statusCategory?.key || "indeterminate",
      priority: target.fields?.priority?.name || "Medium",
      assignee: target.fields?.assignee?.displayName || "UNASSIGNED",
      components: []
    };
  });

  const descText = stripMarkup(fields.description || "");
  return {
    issue: {
      key: issueJson.key,
      summary: fields.summary || "",
      status: fields.status?.name || "Open",
      fixVersion: fields.fixVersions?.[0]?.name || "Unreleased",
      components: (fields.components || []).map((c) => c.name),
      description: descText,
      acceptanceCriteria: descText
    },
    confluenceSpec,
    linkedIssues
  };
}

// Custom UI Jira Issue Panel Resolvers
resolver.define("getReleaseGateContext", async ({ payload, context }) => {
  const issueKey = payload?.issueKey || context?.extension?.issue?.key || "PAY-402";
  const ctx = await loadJiraAndConfluenceContext(issueKey, payload?.confluencePageId);
  return evaluateReleaseReadiness(ctx);
});

resolver.define("applySyncedAcceptanceCriteria", async ({ payload, context }) => {
  const issueKey = payload?.issueKey || context?.extension?.issue?.key || "PAY-402";
  const patchedAc = payload?.patchedAc || "";

  if (SAMPLE_SCENARIOS[issueKey]) {
    await storage.set(`ac-override:${issueKey}`, patchedAc);
    const ctx = await loadJiraAndConfluenceContext(issueKey);
    return evaluateReleaseReadiness(ctx);
  }

  // Live Jira description append/update via REST API v3
  await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      body: {
        type: "doc",
        version: 1,
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: patchedAc }]
          }
        ]
      }
    })
  });

  const ctx = await loadJiraAndConfluenceContext(issueKey);
  return evaluateReleaseReadiness(ctx);
});

export const uiResolver = resolver.getDefinitions();

/**
 * Unified Forge Action Handler powering BOTH `rovo:agent` and `rovo:mcp` tools!
 */
export async function actionHandler(payload, context) {
  const actionKey = context?.moduleKey || payload?.actionKey || "evaluate-release-readiness";
  const issueKey = (payload?.issueKey || "PAY-402").toUpperCase();
  const ctx = await loadJiraAndConfluenceContext(issueKey, payload?.confluencePageId);

  if (actionKey === "audit-issue-spec-drift") {
    return auditIssueSpecDrift(ctx);
  }
  if (actionKey === "analyze-blocker-blast-radius") {
    return analyzeBlockerBlastRadius(ctx);
  }
  return evaluateReleaseReadiness(ctx);
}
