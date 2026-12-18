/**
 * SpecGuard Deterministic Context & Release-Readiness Engine
 * Cross-audits Confluence PRD specifications against Jira Issue Acceptance Criteria
 * and traverses Teamwork Graph dependency chains to prevent spec-drift outages.
 */

const UNIT_ALIASES = {
  ms: "ms",
  msec: "ms",
  millisecond: "ms",
  milliseconds: "ms",
  s: "s",
  sec: "s",
  second: "s",
  seconds: "s",
  "req/min": "req/min",
  "requests/min": "req/min",
  rpm: "req/min",
  "req/s": "rps",
  rps: "rps",
  "%": "%",
  percent: "%",
  days: "days",
  day: "days",
  hours: "hours",
  hr: "hours",
  mb: "mb",
  gb: "gb",
  retries: "retries"
};

const CRITICAL_CONCEPTS = [
  { id: "idempotency", label: "Idempotency-Key Enforcement", pattern: /idempoten(?:cy|t)[-\s]?key|idempotent\s+retry/i },
  { id: "hmac", label: "HMAC-SHA256 Webhook Verification", pattern: /hmac[-\s]?sha256|signature\s+verification/i },
  { id: "rollback", label: "Feature Flag / Instant Rollback Kill-Switch", pattern: /feature[-\s]?flag|kill[-\s]?switch|instant\s+rollback/i },
  { id: "encryption", label: "Envelope / Field-Level Encryption (KMS/AES-GCM)", pattern: /aes[-\s]?256|kms\s+envelope|field[-\s]?level\s+encryption/i },
  { id: "audit_log", label: "Immutable Compliance Audit Trail", pattern: /immutable\s+audit|hipaa\s+audit|soc2\s+audit\s+log/i },
  { id: "dlq", label: "Dead-Letter Queue (DLQ) Backpressure Policy", pattern: /dead[-\s]?letter\s+queue|\bdlq\b/i },
  { id: "mtls", label: "Mutual TLS (mTLS) Service Authentication", pattern: /\bmtls\b|mutual\s+tls/i },
  { id: "circuit_breaker", label: "Circuit Breaker Fallback", pattern: /circuit[-\s]?breaker/i }
];

/**
 * Extracts structured requirement clauses and numeric metric constraints from text/HTML/ADF.
 */
export function extractStructuredSpec(rawText = "") {
  const clean = stripMarkup(rawText);
  const lines = clean
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const clauses = [];
  for (const line of lines) {
    const reqMatch = line.match(/^(?:[-*•]\s*)?(?:\[?(REQ-\d+|SEC-\d+|SLA-\d+)\]?[:\s-]+)?(.+)$/i);
    if (!reqMatch) continue;
    const explicitId = reqMatch[1] ? reqMatch[1].toUpperCase() : null;
    const body = reqMatch[2].trim();
    const isNormative =
      Boolean(explicitId) ||
      /\b(MUST|REQUIRED|SHALL|CRITICAL|MANDATORY|P99|P95|SLA|RATE\s+LIMIT|RETENTION|TIMEOUT)\b/i.test(body);
    if (isNormative && body.length >= 12) {
      clauses.push({
        id: explicitId || `SPEC-${clauses.length + 1}`,
        text: body,
        metrics: extractMetricsFromLine(body),
        concepts: detectConcepts(body)
      });
    }
  }

  return {
    cleanText: clean,
    clauses,
    allMetrics: extractMetricsFromLine(clean),
    allConcepts: detectConcepts(clean)
  };
}

export function stripMarkup(input = "") {
  if (typeof input !== "string") {
    return JSON.stringify(input);
  }
  return input
    .replace(/<\/(p|li|tr|h[1-6]|div)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/[ \t]+/g, " ")
    .trim();
}

function detectConcepts(text) {
  return CRITICAL_CONCEPTS.filter((c) => c.pattern.test(text)).map((c) => ({
    id: c.id,
    label: c.label
  }));
}

function extractMetricsFromLine(text) {
  const results = [];
  // Matches contextual metric anchor + value + unit, e.g. "p99 latency <= 150 ms", "rate limit of 250 req/min"
  const regex =
    /(p99|p95|latency|timeout|rate[\s-]?limit|throughput|retention|error[\s-]?budget|uptime|availability|max[\s-]?retries|backoff|payload)[^.\n\d]{0,28}?(\d+(?:\.\d+)?)\s*(ms|msec|milliseconds?|s|sec|seconds?|req\/min|requests\/min|rpm|req\/s|rps|%|percent|days?|hours?|hr|mb|gb|retries)\b/gi;
  let match;
  while ((match = regex.exec(text)) !== null) {
    const rawTopic = match[1].toLowerCase().replace(/[\s-]+/g, "_");
    const topic = normalizeMetricTopic(rawTopic);
    const value = Number(match[2]);
    const rawUnit = match[3].toLowerCase();
    const unit = UNIT_ALIASES[rawUnit] || rawUnit;
    results.push({
      topic,
      value,
      unit,
      normalizedValueMs: unit === "s" ? value * 1000 : unit === "ms" ? value : null,
      snippet: match[0].trim()
    });
  }
  return results;
}

function normalizeMetricTopic(topic) {
  if (topic === "p99" || topic === "p95" || topic === "latency") return "latency_sla";
  if (topic === "timeout") return "timeout_sla";
  if (topic === "rate_limit" || topic === "throughput") return "rate_limit";
  if (topic === "uptime" || topic === "availability") return "availability_sla";
  if (topic === "max_retries") return "retry_budget";
  return topic;
}

/**
 * Tool 1: audit-issue-spec-drift
 * Compares linked Confluence spec requirements against Jira Issue description & acceptance criteria.
 */
export function auditIssueSpecDrift({ issue, confluenceSpec }) {
  const specParsed = extractStructuredSpec(confluenceSpec.body || "");
  const jiraCombined = `${issue.summary || ""}\n${issue.description || ""}\n${issue.acceptanceCriteria || ""}`;
  const jiraParsed = extractStructuredSpec(jiraCombined);

  const numericDrifts = [];
  for (const specMetric of specParsed.allMetrics) {
    const matchingJira = jiraParsed.allMetrics.find((m) => m.topic === specMetric.topic);
    if (!matchingJira) {
      numericDrifts.push({
        type: "MISSING_METRIC_IN_JIRA",
        severity: "HIGH",
        topic: specMetric.topic,
        specExpected: `${specMetric.value} ${specMetric.unit}`,
        jiraActual: "Not specified in Jira AC",
        evidence: specMetric.snippet
      });
      continue;
    }

    const specComparable =
      specMetric.normalizedValueMs !== null && matchingJira.normalizedValueMs !== null
        ? specMetric.normalizedValueMs
        : specMetric.value;
    const jiraComparable =
      specMetric.normalizedValueMs !== null && matchingJira.normalizedValueMs !== null
        ? matchingJira.normalizedValueMs
        : matchingJira.value;

    const unitsCompatible =
      specMetric.unit === matchingJira.unit ||
      (specMetric.normalizedValueMs !== null && matchingJira.normalizedValueMs !== null);

    if (!unitsCompatible || Math.abs(specComparable - jiraComparable) > 1e-6) {
      numericDrifts.push({
        type: "STALE_NUMERIC_THRESHOLD",
        severity: "CRITICAL",
        topic: specMetric.topic,
        specExpected: `${specMetric.value} ${specMetric.unit}`,
        jiraActual: `${matchingJira.value} ${matchingJira.unit}`,
        evidence: `Confluence v${confluenceSpec.version || "?"}: "${specMetric.snippet}" vs Jira ${issue.key}: "${matchingJira.snippet}"`
      });
    }
  }

  const jiraConceptIds = new Set(jiraParsed.allConcepts.map((c) => c.id));
  const missingControls = specParsed.allConcepts
    .filter((c) => !jiraConceptIds.has(c.id))
    .filter((c, idx, arr) => arr.findIndex((x) => x.id === c.id) === idx)
    .map((c) => ({
      type: "OMITTED_MANDATORY_CONTROL",
      severity: "HIGH",
      controlId: c.id,
      label: c.label,
      remediation: `Add explicit acceptance test & implementation task for ${c.label}.`
    }));

  // Clause-level coverage check
  const clauseCoverage = specParsed.clauses.map((clause) => {
    const hasDrift = clause.metrics.some((cm) =>
      numericDrifts.some((nd) => nd.topic === cm.topic)
    );
    const missingConcept = clause.concepts.some((cc) => !jiraConceptIds.has(cc.id));
    const keywordOverlap = computeKeywordOverlap(clause.text, jiraParsed.cleanText);

    let status = "ALIGNED";
    if (hasDrift) status = "CONFLICT_DRIFT";
    else if (missingConcept || keywordOverlap < 0.32) status = "UNCOVERED";

    return {
      clauseId: clause.id,
      text: clause.text,
      status,
      overlapRatio: Number(keywordOverlap.toFixed(2))
    };
  });

  const alignedCount = clauseCoverage.filter((c) => c.status === "ALIGNED").length;
  const totalClauses = Math.max(1, clauseCoverage.length);
  const rawCoveragePct = Math.round((alignedCount / totalClauses) * 100);

  const penalty =
    numericDrifts.filter((d) => d.severity === "CRITICAL").length * 22 +
    numericDrifts.filter((d) => d.severity !== "CRITICAL").length * 12 +
    missingControls.length * 14;
  const specAlignmentScore = Math.max(0, Math.min(100, Math.round(rawCoveragePct * 0.45 + (100 - penalty) * 0.55)));

  const suggestedAcPatch = buildAcceptanceCriteriaPatch({
    issue,
    confluenceSpec,
    numericDrifts,
    missingControls,
    clauseCoverage
  });

  return {
    issueKey: issue.key,
    confluencePageId: confluenceSpec.id,
    confluenceTitle: confluenceSpec.title,
    confluenceVersion: confluenceSpec.version || 1,
    specAlignmentScore,
    totalSpecClauses: clauseCoverage.length,
    alignedClauses: alignedCount,
    numericDrifts,
    missingControls,
    clauseCoverage,
    suggestedAcPatch
  };
}

function computeKeywordOverlap(clauseText, jiraText) {
  const stop = new Set([
    "the", "and", "for", "with", "that", "this", "from", "must", "shall", "should",
    "will", "into", "when", "all", "are", "not", "via", "per", "any", "use", "using"
  ]);
  const tokens = clauseText
    .toLowerCase()
    .replace(/[^a-z0-9_/-]+/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !stop.has(t));
  if (tokens.length === 0) return 1;
  const hay = jiraText.toLowerCase();
  const hits = tokens.filter((t) => hay.includes(t)).length;
  return hits / tokens.length;
}

function buildAcceptanceCriteriaPatch({ issue, confluenceSpec, numericDrifts, missingControls, clauseCoverage }) {
  const lines = [
    `### SpecGuard Synced Acceptance Criteria (${issue.key} ← Confluence ${confluenceSpec.id} v${confluenceSpec.version || 1})`
  ];
  for (const d of numericDrifts) {
    lines.push(
      `- [ ] **[SYNCED ${d.topic.toUpperCase()}]** Enforce \`${d.specExpected}\` (replaces stale \`${d.jiraActual}\`).`
    );
  }
  for (const mc of missingControls) {
    lines.push(`- [ ] **[MANDATORY CONTROL]** Implement & integration-test **${mc.label}**.`);
  }
  for (const c of clauseCoverage.filter((x) => x.status === "UNCOVERED")) {
    lines.push(`- [ ] **[${c.clauseId}]** ${c.text}`);
  }
  if (lines.length === 1) {
    lines.push(`- [x] All ${clauseCoverage.length} Confluence specification clauses verified in sync.`);
  }
  return lines.join("\n");
}

/**
 * Tool 2: analyze-blocker-blast-radius
 * Traverses Teamwork Graph dependency links (inward blockers & outward downstream consumers).
 */
export function analyzeBlockerBlastRadius({ issue, linkedIssues = [] }) {
  const unresolvedUpstreamBlockers = [];
  const downstreamImpacted = [];
  const unassignedCriticalDeps = [];
  const impactedComponents = new Set(issue.components || []);

  for (const link of linkedIssues) {
    (link.components || []).forEach((c) => impactedComponents.add(c));
    const isDone = (link.statusCategory || "").toLowerCase() === "done";
    const relation = (link.relation || "").toLowerCase();

    if (relation.includes("blocked by") || relation.includes("depends on")) {
      if (!isDone) {
        unresolvedUpstreamBlockers.push({
          key: link.key,
          summary: link.summary,
          status: link.status,
          priority: link.priority || "Medium",
          assignee: link.assignee || "UNASSIGNED"
        });
        if (!link.assignee || link.assignee === "UNASSIGNED") {
          unassignedCriticalDeps.push(link.key);
        }
      }
    } else if (relation.includes("blocks") || relation.includes("impacts") || relation.includes("consumed by")) {
      downstreamImpacted.push({
        key: link.key,
        summary: link.summary,
        status: link.status,
        service: (link.components && link.components[0]) || "core-service"
      });
    }
  }

  const blockerPenalty =
    unresolvedUpstreamBlockers.length * 26 + unassignedCriticalDeps.length * 14 + Math.min(20, downstreamImpacted.length * 4);
  const dependencyHealthScore = Math.max(0, 100 - blockerPenalty);

  let blastRadiusTier = "LOW";
  if (downstreamImpacted.length >= 3 || impactedComponents.size >= 4) blastRadiusTier = "HIGH";
  else if (downstreamImpacted.length >= 1 || unresolvedUpstreamBlockers.length >= 1) blastRadiusTier = "MEDIUM";

  return {
    issueKey: issue.key,
    dependencyHealthScore,
    blastRadiusTier,
    unresolvedUpstreamBlockers,
    unassignedCriticalDeps,
    downstreamImpacted,
    impactedServicesCount: impactedComponents.size,
    impactedServices: Array.from(impactedComponents)
  };
}

/**
 * Tool 3: evaluate-release-readiness
 * Combines Spec Drift + Teamwork Graph Blast Radius + Operational Rollback Safety into an actionable Gate Verdict.
 */
export function evaluateReleaseReadiness({ issue, confluenceSpec, linkedIssues = [] }) {
  const driftReport = auditIssueSpecDrift({ issue, confluenceSpec });
  const blastReport = analyzeBlockerBlastRadius({ issue, linkedIssues });

  const fullIssueText = `${issue.description || ""}\n${issue.acceptanceCriteria || ""}`;
  const hasRollbackPlan = /feature[-\s]?flag|kill[-\s]?switch|rollback/i.test(fullIssueText);
  const hasTelemetryAlert = /metric|alert|datadog|prometheus|cloudwatch|otel|dashboard/i.test(fullIssueText);
  const hasTestEvidence = /integration\s+test|load\s+test|e2e|unit\s+test|contract\s+test/i.test(fullIssueText);

  const operationalSafetyScore =
    (hasRollbackPlan ? 40 : 0) + (hasTelemetryAlert ? 30 : 0) + (hasTestEvidence ? 30 : 0);

  const overallScore = Math.round(
    driftReport.specAlignmentScore * 0.5 +
      blastReport.dependencyHealthScore * 0.35 +
      operationalSafetyScore * 0.15
  );

  const hardBlockReasons = [];
  if (driftReport.numericDrifts.some((d) => d.severity === "CRITICAL")) {
    hardBlockReasons.push(
      `Critical SLA/threshold conflict between Confluence v${confluenceSpec.version || 1} and Jira ${issue.key}`
    );
  }
  if (blastReport.unresolvedUpstreamBlockers.length > 0) {
    hardBlockReasons.push(
      `${blastReport.unresolvedUpstreamBlockers.length} unresolved upstream blocker(s): ${blastReport.unresolvedUpstreamBlockers.map((b) => b.key).join(", ")}`
    );
  }

  let verdict = "SHIP_READY";
  if (hardBlockReasons.length > 0 || overallScore < 60) {
    verdict = "RELEASE_BLOCKED";
  } else if (overallScore < 85 || driftReport.missingControls.length > 0) {
    verdict = "HOLD_NEEDS_SYNC";
  }

  return {
    evaluatedAt: new Date().toISOString(),
    issueKey: issue.key,
    fixVersion: issue.fixVersion || "2026.12-R2",
    verdict,
    overallScore,
    scores: {
      specAlignment: driftReport.specAlignmentScore,
      dependencyHealth: blastReport.dependencyHealthScore,
      operationalSafety: operationalSafetyScore
    },
    operationalChecklist: {
      hasRollbackPlan,
      hasTelemetryAlert,
      hasTestEvidence
    },
    hardBlockReasons,
    driftReport,
    blastReport
  };
}
