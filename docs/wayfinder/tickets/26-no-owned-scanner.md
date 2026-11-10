---
title: Checks run as proof and in CI, not at commit time
type: grilling
status: closed
blocked_by: [10, 15]
---
# Checks run as proof and in CI, not at commit time

## Question

The secret scan and size cap ran only in `checkpoint`, so a plain `git commit` skipped them; git hooks were one flag away from bypass.

## Resolution

adlc owns no scanner or size cap. Secret scanning is an ordinary configured check (`gitleaks`) in every profile and in CI. The `checkpoint` command, git hooks and their nonce are deleted; a checkpoint is a plain commit and non-force push, and every gate re-checks scope and diff.
Rulings **R33** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md#rulings-after-round-3-grilling-2026-11-11). Round-3 findings: G5, G12, L11 ([dispositions](../../council/round3-dispositions.md)). Spec: [DESIGN §1, §5, §6, §7, §15](../../design/DESIGN.md).
