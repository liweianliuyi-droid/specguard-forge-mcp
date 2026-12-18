/**
 * Realistic Enterprise Software Team Scenarios for Judge Testing, Unit Tests & Demo Video
 */
export const SAMPLE_SCENARIOS = {
  "PAY-402": {
    issue: {
      key: "PAY-402",
      summary: "Migrate Merchant Payout Webhook Dispatcher to v3 Edge Pipeline",
      status: "Ready for Release",
      fixVersion: "payments-2026.12.3",
      components: ["payout-dispatcher", "merchant-webhooks"],
      description:
        "Implement asynchronous merchant payout webhook delivery on the new edge worker pool. Includes unit test coverage for payload serialization.",
      acceptanceCriteria: `
- Rate limit enforced at 1000 req/min per merchant tenant.
- End-to-end p99 latency under 500 ms across regional endpoints.
- Retry failed deliveries up to 3 retries before marking failed.
      `.trim()
    },
    confluenceSpec: {
      id: "CONF-8841",
      title: "PRD & Security Spec: Merchant Payout Webhooks v3 (Post-Incident Revision)",
      version: 7,
      url: "https://your-domain.atlassian.net/wiki/spaces/PAY/pages/8841",
      body: `
<h2>Merchant Payout Webhooks v3 — Normative Architecture Requirements</h2>
<ul>
  <li>REQ-101: Tenant rate limit MUST be capped at 250 req/min to protect downstream ledger write quotas.</li>
  <li>SLA-102: Regional p99 latency MUST stay within 150 ms under peak checkout load.</li>
  <li>SEC-103: Every outbound request and retry MUST attach an Idempotency-Key header and HMAC-SHA256 signature verification header.</li>
  <li>REQ-104: Exhausted deliveries after 5 retries MUST route to a Dead-Letter Queue (DLQ) with Prometheus alert thresholds.</li>
  <li>REQ-105: Rollout MUST be gated behind a tenant-scoped feature flag for instant rollback.</li>
</ul>
      `.trim()
    },
    linkedIssues: [
      {
        key: "SEC-119",
        relation: "is blocked by",
        summary: "Provision rotating KMS webhook signing secrets in prod vault",
        status: "In Progress",
        statusCategory: "indeterminate",
        priority: "Highest",
        assignee: "UNASSIGNED",
        components: ["kms-vault"]
      },
      {
        key: "BILL-510",
        relation: "blocks",
        summary: "Instant Marketplace Seller Settlement Dashboard",
        status: "In Review",
        statusCategory: "indeterminate",
        priority: "High",
        assignee: "Elena Rostova",
        components: ["seller-portal"]
      },
      {
        key: "LEDGER-308",
        relation: "blocks",
        summary: "Automated Reconciliation Worker v3",
        status: "Ready for QA",
        statusCategory: "indeterminate",
        priority: "High",
        assignee: "Marcus Vance",
        components: ["ledger-reconciler"]
      }
    ]
  },

  "MED-218": {
    issue: {
      key: "MED-218",
      summary: "FHIR Patient Diagnostic Export Endpoint with KMS Encryption",
      status: "In Review",
      fixVersion: "clinical-2026.12.1",
      components: ["fhir-export-api", "audit-pipeline"],
      description:
        "Expose bulk FHIR diagnostic bundle export with KMS envelope encryption (AES-256) and OpenTelemetry latency metric alert.",
      acceptanceCriteria: `
- p99 latency under 200 ms for single-patient bundle export.
- API rate limit set to 120 req/min per clinical integration token.
- AES-256 KMS envelope encryption applied to all exported PHI artifacts.
- Gated behind LaunchDarkly feature flag for instant rollback; full integration test suite passing.
      `.trim()
    },
    confluenceSpec: {
      id: "CONF-9204",
      title: "HIPAA Clinical Data Export — Engineering Specification",
      version: 4,
      url: "https://your-domain.atlassian.net/wiki/spaces/CLIN/pages/9204",
      body: `
<ul>
  <li>SLA-201: Single-patient export p99 latency MUST remain at or below 200 ms.</li>
  <li>REQ-202: Clinical token rate limit MUST be enforced at 120 req/min.</li>
  <li>SEC-203: All PHI payloads MUST use AES-256 KMS envelope encryption at rest and in transit.</li>
  <li>SEC-204: Every export invocation MUST emit an immutable HIPAA audit log event before streaming bytes.</li>
  <li>REQ-205: Production rollout MUST include a feature flag kill-switch for instant rollback.</li>
</ul>
      `.trim()
    },
    linkedIssues: [
      {
        key: "INFRA-88",
        relation: "is blocked by",
        summary: "Dedicated HIPAA S3 Object-Lock Bucket Provisioning",
        status: "Done",
        statusCategory: "done",
        priority: "High",
        assignee: "DevOps Bot",
        components: ["aws-infra"]
      },
      {
        key: "PORTAL-441",
        relation: "blocks",
        summary: "Clinician EHR One-Click Chart Download",
        status: "To Do",
        statusCategory: "new",
        priority: "Medium",
        assignee: "Priya Nair",
        components: ["ehr-frontend"]
      }
    ]
  },

  "CORE-901": {
    issue: {
      key: "CORE-901",
      summary: "Multi-Region GraphQL Gateway Cache Coalescing",
      status: "Ready for Prod",
      fixVersion: "gateway-2026.12.9",
      components: ["graphql-edge"],
      description:
        "Request coalescing layer for hot GraphQL queries with circuit breaker fallback, Prometheus telemetry alert dashboard, and contract test + load test verification.",
      acceptanceCriteria: `
- Edge p99 latency <= 45 ms under 10k concurrent clients.
- Upstream origin timeout fixed at 800 ms with circuit breaker fallback.
- Tenant rate limit enforced at 500 rps.
- Controlled via runtime feature flag for instant rollback + HMAC-SHA256 signed cache-purge hook.
      `.trim()
    },
    confluenceSpec: {
      id: "CONF-9510",
      title: "Edge GraphQL Coalescing RFC-042",
      version: 3,
      url: "https://your-domain.atlassian.net/wiki/spaces/CORE/pages/9510",
      body: `
<ul>
  <li>SLA-301: Edge p99 latency MUST not exceed 45 ms.</li>
  <li>SLA-302: Upstream origin timeout MUST be 800 ms with circuit breaker fallback.</li>
  <li>REQ-303: Tenant rate limit MUST enforce 500 rps ceiling.</li>
  <li>SEC-304: Cache invalidation webhook MUST require HMAC-SHA256 signature verification and feature flag instant rollback.</li>
</ul>
      `.trim()
    },
    linkedIssues: [
      {
        key: "CORE-890",
        relation: "is blocked by",
        summary: "Redis Cluster TLS 1.3 Upgrade",
        status: "Done",
        statusCategory: "done",
        priority: "High",
        assignee: "Linus Chen",
        components: ["redis-cache"]
      }
    ]
  }
};
