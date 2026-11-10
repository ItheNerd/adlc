---
title: Merge and land
type: research
status: closed
blocked_by: [10]
---
# Merge and land

## Question

How does a session land safely when the base moves, who merges by default, and what happens without `gh`?

## Resolution

`land` opens a PR with `gh`, requires green CI on the exact head, and merges with `--match-head-commit`. Human merge
is the default. No custom merge lock: the host's merge queue or up-to-date rule covers base movement. Without `gh`:
scratch-merge the current base, rerun proof, fast-forward.
Ruling **R16** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md). Council: [Sol r2 O6](../../council/round2-sol.md),
[Spark r2 O2 and §5(d)](../../council/round2-spark.md), [Opus r2 O2](../../council/round2-opus.md). Spec: [DESIGN §9](../../design/DESIGN.md).
