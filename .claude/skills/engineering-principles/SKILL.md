---
name: engineering-principles
description: Concept-first engineering guidance for planning and reviewing software work.
---

# Engineering Principles

Use this skill to make engineering work predictable across planning, implementation, and review. Treat these principles as defaults: prefer a coherent local convention when the repo already has one, and flag meaningful deviations with the reason they are acceptable.

## Operating Rule

1. Read enough local context to identify the current boundary, contract, data, and delivery patterns.
2. Decide whether the task needs Guide mode, Review mode, or both.
3. Apply the Core Principles to every touched area.
4. Read [defaults-and-examples.md](references/defaults-and-examples.md) only when the repo is silent, the user asks for concrete defaults, or a review needs an example-backed recommendation.
5. Finish with explicit decisions, risks, and deviations.

Completion: every principle the task touches is either applied, marked not applicable, or listed as a deliberate deviation with rationale.

## Guide Mode

Use before implementation.

- State desired behavior, acceptance checks, implementation order, and out-of-scope decisions.
- Name module or domain boundaries and ownership; shape code so a boundary can move without rewriting unrelated domains.
- Define contracts at boundaries: APIs, events, schemas, errors, provider interfaces, and persistence shape.
- Trace side effects: writes, outbound calls, background work, notifications, retries, ordering, and idempotency.
- Plan observability: stable log messages, dynamic context fields, correlation, timing, failures, and secret redaction.
- Plan failure behavior: validation failures, expected business failures, external failures, and unexpected internal failures.
- Plan delivery in small independent steps; avoid parallel work that changes the same files; include tests that prove contract and side-effect behavior.

Completion: the plan names boundaries, contracts, side effects, failure paths, observability, tests, and known deviations.

## Review Mode

Use after implementation or for design critique.

- Check local consistency first: naming, file roles, layering, error shapes, response shapes, data fields, and delivery workflow.
- Check boundary leaks: cross-domain imports, vendor-shaped objects in domain code, business logic in thin entrypoints, and shared code that hides ownership.
- Check contract durability: typed public interfaces, versioning when public, schema validation, typed errors, pagination/filtering/sorting consistency, and documentation where user-facing.
- Check side-effect safety: idempotency keys or event IDs, retry/backoff limits, fallback strategy, duplicate prevention, and no swallowed internal failures.
- Check data hygiene: UTC timestamps, explicit duration units, audit fields where meaningful, soft delete where records should remain traceable, and migrations not edited after merge.
- Check operational readiness: structured logs, consistent fields, safe redaction, environment-aware log routing, governed resource names/tags, remote state, and approval for risky infrastructure changes.

Completion: report blockers first, then deviations with rationale, then smaller cleanup recommendations.

## Core Principles

- Boundaries before code: keep domains independent and communicate through contracts.
- Contracts before convenience: external shape should be typed, stable, and boring for clients to parse.
- Preserve end-to-end type safety: infer types from canonical schemas, contracts, and implementations instead of maintaining parallel manual declarations.
- Adapters at the edge: isolate external systems behind small replaceable providers.
- Side effects are liabilities: make retries, ordering, idempotency, and failure paths explicit.
- Data names carry policy: encode time zones, units, identity, audit, and deletion semantics in durable names.
- Observability is behavior: logs and metrics should explain what happened without leaking sensitive data.
- Infrastructure is governed state: review plans, pin risky dependencies, centralize state, and avoid ad hoc resources.
- Deviations are allowed: record why local context wins and what risk the deviation accepts.
