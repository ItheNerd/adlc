---
title: An orchestrator that never codes
type: grilling
status: closed
blocked_by: [9, 16, 31]
---
# An orchestrator that never codes

## Question

There was no orchestrator role, and nothing stopped the main chat from editing product code (B13, B14).

## Resolution

An `orchestrate` card (`next --card --role orchestrator`) loops over `status --ready`, starts with `start --spawn` (the same detached spawn as `handoff --to`, now `proc.spawnDetached`) and reads each session's derived state as the worker's report. The PreToolUse hook denies agent edits in the primary checkout (`protect.main_checkout`). P0 at the cap gets a `handoff` NEXT for the lowest-ranked session (B8).
Rulings **R42** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md#rulings-after-the-baseline-reference-round-4). Votes: [Sol](../../council/round4-sol.md), [Opus](../../council/round4-opus.md), [Spark](../../council/round4-spark.md); [dispositions](../../council/round4-dispositions.md). Spec: DESIGN.next §3 Start, §4 cards, §7 PreToolUse ([DESIGN.next.md](../../design/DESIGN.next.md)).
