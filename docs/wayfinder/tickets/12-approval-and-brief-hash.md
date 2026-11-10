---
title: Human approval and intent drift
type: grilling
status: closed
blocked_by: [08]
---
# Human approval and intent drift

## Question

What exactly does the human approve, how is a later change of intent detected, and how are agents kept from approving?

## Resolution

The Brief (outcomes, acceptance criteria, non-goals) is hashed at approval; a changed hash at any gate stops the
session as `awaiting-human`. `approve` refuses under `ADLC_AGENT=1` and the shipped hook denies it. The design applies
the same rule to a hash of the ticket text.
Ruling **R15** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md). Council: [Opus r2 S5](../../council/round2-opus.md), [Sol r2 O3](../../council/round2-sol.md),
[Spark r2 O8](../../council/round2-spark.md). Spec: [DESIGN §4, §15](../../design/DESIGN.md).
