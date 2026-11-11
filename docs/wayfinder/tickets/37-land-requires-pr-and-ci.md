---
title: Landing a change requires a PR and CI
type: grilling
status: closed
blocked_by: [13, 19, 31]
---
# Landing a change requires a PR and CI

## Question

The land-without-`gh` path merged with no PR or CI, and a human could merge a red PR (B24, B25).

## Resolution

The no-`gh` path is deleted: `land` exits 7 without `gh`. Before opening the PR, `land` refuses when the default branch has no required status checks, in every merge mode. The owned `--watch` loop is deleted; pending CI prints `gh pr checks <n> --required --watch && adlc land <key>`. Evidence tickets still finish without a PR. Preview deploys join via `land.ci` (B28).
Rulings **R43** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md#rulings-after-the-baseline-reference-round-4). Votes: [Sol](../../council/round4-sol.md), [Opus](../../council/round4-opus.md), [Spark](../../council/round4-spark.md); [dispositions](../../council/round4-dispositions.md). Spec: DESIGN.next §9 Land, §10 #15 ([DESIGN.next.md](../../design/DESIGN.next.md)).
