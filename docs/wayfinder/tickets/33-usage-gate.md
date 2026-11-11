---
title: Usage check before starting a worker
type: grilling
status: closed
blocked_by: [18, 31]
---
# Usage check before starting a worker

## Question

Nothing checked remaining compute or AI-plan usage before starting a worker (B12, C2).

## Resolution

Optional `concurrency.gate` argv, run once per `start`; non-zero is exit 7 (queued) with its stderr tail. adlc reads, stores and counts nothing, so it is not a token budget (3–0).
Rulings **R39** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md#rulings-after-the-baseline-reference-round-4). Votes: [Sol](../../council/round4-sol.md), [Opus](../../council/round4-opus.md), [Spark](../../council/round4-spark.md); [dispositions](../../council/round4-dispositions.md). Spec: DESIGN.next §3 Usage gate, §6 ([DESIGN.next.md](../../design/DESIGN.next.md)).
