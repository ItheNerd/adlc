---
title: Subloops, corrections and evidence-only tickets
type: grilling
status: closed
blocked_by: [08]
---
# Subloops, corrections and evidence-only tickets

## Question

How do in-session subloops and corrections work, where do tasks live, and how does a ticket that needs observation
rather than a code change finish?

## Resolution

Inside `build`/`verify`: `regress --kind narrow|material`; material reopens the owning stage and invalidates later
gates. Tasks live in the plan slot's artifact. Tickets carry `kind: change | evidence`; evidence tickets finish
without a PR.
Rulings **R21, R22** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md). Council: [Sol r2 §5 evidence-only gap](../../council/round2-sol.md),
[Sol r2 O8 on milestones](../../council/round2-sol.md). Spec: [DESIGN §4](../../design/DESIGN.md).
