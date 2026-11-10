---
title: OpenSpec boundary and swappable skill slots
type: research
status: closed
---
# OpenSpec boundary and swappable skill slots

## Question

How does adlc use OpenSpec, and how is one skill swapped for another without touching code?

## Resolution

Shell out to the pinned OpenSpec CLI (`validate`, `--json`); never touch internals. It fills the `plan` slot by
default. `slots: {stage: skill-name}` in `adlc.yaml`; swap by editing one line. The CLI checks a slot's output, never
its method; `doctor` resolves names per host.
Rulings **R17, R18** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md). Council: [Sol r2 O8, concession 6](../../council/round2-sol.md),
[Opus r1 §9](../../council/round1-opus.md). Facts: [landscape §3–4](../../research/landscape.md). Spec: [DESIGN §6–7](../../design/DESIGN.md).
