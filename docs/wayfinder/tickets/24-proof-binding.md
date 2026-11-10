---
title: What a proof is bound to
type: grilling
status: closed
blocked_by: [10]
---
# What a proof is bound to

## Question

A proof recorded HEAD after the run, so a concurrent commit could be certified untested; self-reported machine labels faked "final test on B"; the task loop produced only diagnostic runs.

## Resolution

A proof counts only if the tree was clean and HEAD identical before and after the run; it is bound to that SHA. Rows record `machine` and `platform`; platform labels must agree. Product paths (outside `.adlc/**` and `openspec/**`) drive freshness. The task loop is test → code → tick → commit → proof; dirty runs are diagnostic and never count as reds.
Rulings **R30** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md#rulings-after-round-3-grilling-2026-11-11). Round-3 findings: P2, G8, G13, L5 ([dispositions](../../council/round3-dispositions.md)). Spec: [DESIGN §1, §4, §9](../../design/DESIGN.md).
