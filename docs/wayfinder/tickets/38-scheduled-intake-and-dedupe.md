---
title: Scheduled intake and source dedupe
type: grilling
status: closed
blocked_by: [7, 28, 31]
---
# Scheduled intake and source dedupe

## Question

Nothing pulled from external sources, and duplicates were only guessed by title similarity (B1, B2, C4).

## Resolution

An `intake` slot and card, scheduled by the host (cron, a Claude routine, a CI `schedule:` job), with no daemon and no cursor. `ticket new --source` returns the existing ticket on an exact source match (exit 0, `merged_into`), so reruns are idempotent; `--add-source` merges a duplicate from another link. Intake output carries `needs-review`, which only a human removes. The Jaccard warning is deleted.
Rulings **R44** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md#rulings-after-the-baseline-reference-round-4). Votes: [Sol](../../council/round4-sol.md), [Opus](../../council/round4-opus.md), [Spark](../../council/round4-spark.md); [dispositions](../../council/round4-dispositions.md). Spec: DESIGN.next §4 cards, §5 `ticket`, §6 `intake` ([DESIGN.next.md](../../design/DESIGN.next.md)).
