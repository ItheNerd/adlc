---
title: Guarding human-only commands
type: grilling
status: closed
blocked_by: [12]
---
# Guarding human-only commands

## Question

The "refuse when stdin is not a TTY" rule broke e2e tests and real terminals, and the `ADLC_AGENT=1` env was hook-scoped, so it never reached agent shells. What fences `approve`, `drop` and `take --steal`?

## Resolution

No TTY rule. `init` puts `ADLC_AGENT=1` in the top-level `env` of `.claude/settings.json` (reaching every agent shell); human-only commands and fields refuse with exit 8 under it, and the deny hook blocks them. It is a fence, not identity, and DESIGN §15 says so.
Rulings **R27** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md#rulings-after-round-3-grilling-2026-11-11). Round-3 findings: L2, G17 ([dispositions](../../council/round3-dispositions.md)). Spec: [DESIGN §5, §7, §15](../../design/DESIGN.md).
