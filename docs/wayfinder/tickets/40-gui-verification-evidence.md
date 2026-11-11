---
title: GUI verification with screenshot evidence
type: grilling
status: closed
blocked_by: [10, 24, 31]
---
# GUI verification with screenshot evidence

## Question

Nothing drove the running app or recorded visual evidence, so a UI step could pass unseen (B23).

## Resolution

Slot `verify-ui` (in the verify card): desktop and 375 px widths, console and empty/loading/error states, a screenshot per step under `.adlc/evidence/<key>/`. A `[ui]` AC is covered only by a reviewer `ac_confirmed` citing an image that `adlc review` commits; `land` removes the directory before the PR so binaries never reach the default branch.
Rulings **R45** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md#rulings-after-the-baseline-reference-round-4). Votes: [Sol](../../council/round4-sol.md), [Opus](../../council/round4-opus.md), [Spark](../../council/round4-spark.md); [dispositions](../../council/round4-dispositions.md). Spec: DESIGN.next §2, §7 verify card, §9 AC coverage ([DESIGN.next.md](../../design/DESIGN.next.md)).
