---
title: Parallel environments and remote machines
type: grilling
status: closed
blocked_by: [05]
---
# Parallel environments and remote machines

## Question

What is the thinnest environment layer that isolates each session, and how does a remote machine pick up a session
and start an agent?

## Resolution

A worktree outside the repo, `.worktreeinclude`, `ADLC_*` env, three argv hooks (`create`, `ready`, `stop`) and a
hash-derived port base with a bind check. Remote = a configured ssh host + `adlc take` (the ruling's `adlc resume`)
+ an optional agent spawn. The machine-wide registry is cut.
Ruling **R20** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md). Council: [Sol r2 O7](../../council/round2-sol.md), [Opus r2 S4](../../council/round2-opus.md),
[Spark r2 §3 hosts/spawn](../../council/round2-spark.md). Facts: [landscape §6](../../research/landscape.md). Spec: [DESIGN §8](../../design/DESIGN.md).
