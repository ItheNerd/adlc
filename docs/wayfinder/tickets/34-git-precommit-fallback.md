---
title: Git pre-commit fallback, feedback only
type: grilling
status: closed
blocked_by: [26, 31]
---
# Git pre-commit fallback, feedback only

## Question

Git hooks were cut in round 3; the baseline asks for a pre-commit fallback where the harness has no hooks (B21, C3).

## Resolution

`init` installs `<common>/hooks/pre-commit` (`exec adlc hook pre-commit`) only when no hook exists and `core.hooksPath` is unset. It runs the `on_edit` checks and the `protect` list on staged paths; a failure blocks that commit, but adlc never reads its result, so proofs, gates and CI stay the authority. Codex hook generation is removed in its favour.
Rulings **R40** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md#rulings-after-the-baseline-reference-round-4). Votes: [Sol](../../council/round4-sol.md), [Opus](../../council/round4-opus.md), [Spark](../../council/round4-spark.md); [dispositions](../../council/round4-dispositions.md). Spec: DESIGN.next §2, §7 Git fallback ([DESIGN.next.md](../../design/DESIGN.next.md)).
