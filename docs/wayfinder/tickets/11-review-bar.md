---
title: Review bar and repair rounds
type: grilling
status: closed
---
# Review bar and repair rounds

## Question

How does code decide which review findings block, and how many repair rounds run before a human is needed?

## Resolution

Categorical: findings carry a stable ID and severity `blocker | major | minor`; blocker and major block. Two repair
rounds, then the session is `stuck` and waits for a human. Gain/Work/Harm arithmetic and the rare-case exemption are
not built.
Ruling **R14** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md). Council: [Sol r2 O4](../../council/round2-sol.md),
[Opus r2 §3 defence of G/W/H](../../council/round2-opus.md) (overruled). Spec: [DESIGN §4, §9](../../design/DESIGN.md).
