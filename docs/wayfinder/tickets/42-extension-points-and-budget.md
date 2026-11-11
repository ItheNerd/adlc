---
title: Extension points, config versioning and the round-4 budget
type: grilling
status: closed
blocked_by: [14, 29, 31]
---
# Extension points, config versioning and the round-4 budget

## Question

Extensibility was implicit, config migration was deferred, and the additions had to fit the caps.

## Resolution

§16 lists what a third party adds without touching core (slots, checks, argv hooks, policy, intake sources, `x-*` keys) and what needs a PR (tracker and host adapters, schema migrations). `adlc.yaml` gains `version`; a breaking release ships a `doctor --fix` migration. Paid for by deleting the no-`gh` land, the watch loop, Codex generation and `features`, the Jaccard and label warnings and doctor 10: runtime 3,881 of 4,000, prose 540 of 900. Changes to modules M1 already builds are the M2·0 follow-up row.
Rulings **R48, R49** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md#rulings-after-the-baseline-reference-round-4). Votes: [Sol](../../council/round4-sol.md), [Opus](../../council/round4-opus.md), [Spark](../../council/round4-spark.md); [dispositions](../../council/round4-dispositions.md). Spec: DESIGN.next §11, §12 M2·0, §16 ([DESIGN.next.md](../../design/DESIGN.next.md)).
