---
title: Session identity across machines, and splitting
type: grilling
status: closed
blocked_by: [05]
---
# Session identity across machines, and splitting

## Question

Is a session per ticket or per pickup, and how are oversized tickets broken up without deadlock?

## Resolution

One session per ticket for its whole lifecycle, across machines and chats. Distinct deliverables become child
tickets via `split`, written to the tracker (never the session branch), with the parent `blocked_by` its children.
Ruling **R8** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md). Council: [Opus r2 K1](../../council/round2-opus.md) and [Sol r2 S8](../../council/round2-sol.md)
against per-pickup sessions; [Spark r2 O3](../../council/round2-spark.md) on the split deadlock, answered by tracker-resident
children. Spec: [DESIGN §4](../../design/DESIGN.md).
