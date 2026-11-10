---
title: Run model: invoked CLI or agent runner
type: grilling
status: closed
---
# Run model: invoked CLI or agent runner

## Question

Does adlc run agents itself (runner, daemon, job records) or stay an invoked CLI that hosts drive?

## Resolution

Invoked `next` / `advance`; no daemon and no agent runner. The host (Claude Code, Codex, T3) runs agents; the CLI
gives the next action, cards and gates.
Ruling **R12** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md). Council: [Opus r2 S2](../../council/round2-opus.md), [Spark r2 S4](../../council/round2-spark.md),
[Sol r2 concession 4](../../council/round2-sol.md). Spec: [DESIGN §1, §5](../../design/DESIGN.md).
