---
title: Hooks call adlc from PATH with a pinned version
type: grilling
status: closed
blocked_by: [15]
---
# Hooks call adlc from PATH with a pinned version

## Question

Hooks called `node_modules/adlc/dist/cli.js`, absent in non-Node repos and fresh worktrees; a failing hook command does not block in Claude Code, so guards went silently off.

## Resolution

Hooks and cards call `adlc` from PATH. `adlc.yaml` `requires` pins an exact version, read from the base branch; every command and hook refuses a mismatch. Hook commands are `adlc hook <event> || exit 2`, so a missing binary blocks. CI installs the base's pinned version; dogfooding uses the released version, never `dist/`.
Rulings **R28** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md#rulings-after-round-3-grilling-2026-11-11). Round-3 findings: L3 ([dispositions](../../council/round3-dispositions.md)). Spec: [DESIGN §5, §6, §7 Hooks, §9 CI](../../design/DESIGN.md).
