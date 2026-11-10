---
title: Proof recording and verification selection
type: grilling
status: closed
blocked_by: [05]
---
# Proof recording and verification selection

## Question

How is proof recorded so an agent cannot type it, how are checks selected per change, and what is the final witness?

## Resolution

`adlc proof <check>` runs only named, configured argv checks and records exit code, head SHA and duration.
Profiles are path rules ∪ plan-named checks; unknown paths fall back to the full profile. With PRs, required CI on the
exact head is the final witness. The design adds: a row is fresh only while the product tree is unchanged.
Ruling **R13** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md). Council: [Sol r2 O3, O5](../../council/round2-sol.md), [Opus r2 K6](../../council/round2-opus.md),
[Sol r1 §11](../../council/round1-sol.md). Spec: [DESIGN §9](../../design/DESIGN.md).
