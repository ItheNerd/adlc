---
title: Land writes nothing once a PR exists
type: grilling
status: closed
blocked_by: [13]
---
# Land writes nothing once a PR exists

## Question

Land recorded the PR, the merge wait and the approval as commits on the PR head, so the head CI had witnessed moved and `--match-head-commit` could never match. How does land pin a head it keeps changing?

## Resolution

Once an open PR exists, the CLI writes nothing to `adlc/<key>`. The `pr` field is deleted; number and head are read live with `gh pr view`; `awaiting-human(merge)` is derived. Archive and base merge happen before the PR, and a product-changing base merge returns the session to verify, so the final proof and review cover the merged candidate.
Rulings **R26** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md#rulings-after-round-3-grilling-2026-11-11). Round-3 findings: L1, P4, P9 ([dispositions](../../council/round3-dispositions.md)). Spec: [DESIGN §3 Publish, §4, §9 Land](../../design/DESIGN.md).
