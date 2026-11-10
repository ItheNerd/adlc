---
title: Where session state lives
type: grilling
status: closed
blocked_by: [03]
---
# Where session state lives

## Question

Does session state live on one shared state branch, on main, or on each session's own branch, and who may write it?

## Resolution

On the session branch `adlc/<key>`, in one file `.adlc/sessions/<key>.md`. The CLI is its only writer and git
history is the attempt log; the file merges with the PR as the permanent record. Sol's single state branch was
rejected because it serialises unrelated sessions.
Ruling **R6** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md). Council: [Opus r2 S1](../../council/round2-opus.md), [Spark r2 S1](../../council/round2-spark.md),
[Sol r2 §4 defence](../../council/round2-sol.md). Spec: [DESIGN §2](../../design/DESIGN.md).
