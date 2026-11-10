---
title: Stage order and what is configurable
type: grilling
status: closed
---
# Stage order and what is configurable

## Question

What are the lifecycle stages and their order, where do triage and review sit, may small tickets skip stages, and how
much of the lifecycle is configurable?

## Resolution

Fixed: `office-hours → gather → grill → plan → build → verify → land`. Triage is a ticket-level step before
`start`; review lives inside `verify`. Depth scales with ticket size; nothing is skipped (`passed_trivial` rejected
2–1). Slots, profiles, models and human gates are configurable; no workflow DAG.
Rulings **R10, R11** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md). Council: [Opus r2 merged sketch](../../council/round2-opus.md),
[Opus r2 S7 on order](../../council/round2-opus.md), [Spark r2 S7](../../council/round2-spark.md), [Opus r2 K5](../../council/round2-opus.md).
Spec: [DESIGN §4](../../design/DESIGN.md).
