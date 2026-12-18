---
name: spec-drift-audit
description: Deterministically audits spec drift between Confluence PRDs and Jira acceptance criteria, plus dependency blast radius.
---

# Spec Drift & Release Readiness Audit Skill

When an engineering team asks whether a Jira Story, Epic, or Release is safe to ship:

1. **Extract Ground-Truth Spec Clauses**: Call `audit-issue-spec-drift` with `issueKey` to fetch the linked Confluence specification page and compare quantitative constraints (latency SLAs, rate limits, error budgets, retention windows) and mandatory clauses (`MUST`, `REQUIRED`, `SHALL`, security headers, idempotency, compliance controls) against the Jira issue description and acceptance criteria.
2. **Map Teamwork Graph Blast Radius**: Call `analyze-blocker-blast-radius` with `issueKey` to inspect all inward/outward `Blocks`, `Depends on`, and `Relates to` links, surfacing unresolved blockers, unassigned high-priority dependencies, and downstream services impacted.
3. **Emit Deterministic Gate Verdict**: Call `evaluate-release-readiness` to produce a `SHIP`, `HOLD_WITH_PATCH`, or `BLOCKED` verdict backed by a 0-100 score and ready-to-apply Jira acceptance-criteria remediation patch.
