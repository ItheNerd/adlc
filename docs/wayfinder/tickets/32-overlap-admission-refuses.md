---
title: Overlapping or solo work is refused at start
type: grilling
status: closed
blocked_by: [28, 31]
---
# Overlapping or solo work is refused at start

## Question

Triage only warned about overlap, and nothing ran migrations or large refactors alone (B6, B7, C1).

## Resolution

`start` refuses when a live session overlaps the ticket's `files` (literal-prefix comparison against its `scope`), shares a touched `risk` tag, either side is `solo`, or the ticket declares no `files` while another session is live. A human may override with `start --allow-overlap`; agents get exit 8. Sol wanted no override and a host arbiter; Spark wanted warnings. The start race stays a listed limit.
Rulings **R38** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md#rulings-after-the-baseline-reference-round-4). Votes: [Sol](../../council/round4-sol.md), [Opus](../../council/round4-opus.md), [Spark](../../council/round4-spark.md); [dispositions](../../council/round4-dispositions.md). Spec: DESIGN.next §3 Admission, §15 ([DESIGN.next.md](../../design/DESIGN.next.md)).
