---
title: Stack, toolchain and runtime dependencies
type: research
status: closed
---
# Stack, toolchain and runtime dependencies

## Question

Which language, runtime, toolchain and runtime libraries, given the owner's TypeScript/Node/Vite+ preference and
Windows as a first-class platform?

## Resolution

TypeScript ESM on Node ≥24 with Vite+ pinned. An M0 spike proves `vp pack` produces a working bin on Windows;
tsdown + vitest + oxlint + oxfmt is the one-time fallback. Runtime deps `yaml`, `zod`, `cross-spawn`, all bundled,
zero install-time deps (`cross-spawn` because Node will not spawn `.cmd` shims without a shell).
Rulings **R2, R3** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md). Council: [Opus r2 §4 "wrongly cut"](../../council/round2-opus.md),
[Spark r1 §3](../../council/round1-spark.md), [Sol r1 §3](../../council/round1-sol.md). Facts: [landscape §1, §8](../../research/landscape.md).
Spec: [DESIGN §11–12](../../design/DESIGN.md).
