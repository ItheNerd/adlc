---
title: Metrics and size budgets
type: grilling
status: closed
---
# Metrics and size budgets

## Question

What does adlc measure in v1, and what hard limits keep it lean?

## Resolution

`status --metrics` derives wall time per stage and repair rounds from gate timestamps; no token budgets until
measured. Runtime source ≤4,000 lines (target 3,500) and shipped agent prose ≤900 lines, both enforced by a test.
Rulings **R23, R24** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md). Council: [Opus r2 §4 point 3](../../council/round2-opus.md),
[Sol r2 vote 17](../../council/round2-sol.md), [Spark r2 §5(a)](../../council/round2-spark.md). Spec: [DESIGN §11](../../design/DESIGN.md).
