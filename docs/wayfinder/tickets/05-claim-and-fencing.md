---
title: Claim, fencing, handoff and take protocol
type: prototype
status: closed
blocked_by: [04]
---
# Claim, fencing, handoff and take protocol

## Question

How does one clone exclusively own a session across machines, and what happens on races, crashes, stale holders and
offline work, without a server or a clock?

## Resolution

Creating the branch with an expected-absent push is the claim. Every state write is a commit carrying `epoch`,
pushed fast-forward. `handoff` releases; `take` bumps the epoch; taking an unreleased session needs `--steal`, which
is human-only. No TTL. The prototype is the numbered git-level protocol and failure table in [DESIGN §3](../../design/DESIGN.md).
Ruling **R7** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md). Council: [Sol r2 O1 "TTL is not fencing"](../../council/round2-sol.md),
[Opus r2 §3 branch-as-claim](../../council/round2-opus.md), [Spark r2 S1](../../council/round2-spark.md).
