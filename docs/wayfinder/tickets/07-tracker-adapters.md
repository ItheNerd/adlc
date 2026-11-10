---
title: Ticket tracker adapters for v1
type: research
status: closed
---
# Ticket tracker adapters for v1

## Question

Which trackers ship in v1, where do markdown tickets live when main is protected, and who decides "done"?

## Resolution

A tracker adapter interface with two v1 adapters: `markdown` (files on an `adlc/tickets` branch through a
CLI-managed worktree, so protected main is untouched) and `github` (`gh` issues). Done is derived from the session,
never written. Linear and GitHub Projects are cut.
Ruling **R9** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md). Council: [Opus r2 O1 self-attack](../../council/round2-opus.md),
[Sol r2 vote 11](../../council/round2-sol.md), [Spark r2 votes](../../council/round2-spark.md). Facts: [landscape §7](../../research/landscape.md).
Spec: [DESIGN §2](../../design/DESIGN.md).
