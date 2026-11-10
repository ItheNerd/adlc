---
title: Repair rounds cannot be reset
type: grilling
status: closed
blocked_by: [11, 17]
---
# Repair rounds cannot be reset

## Question

Material regress reset the repair counter and narrow regress never counted, so R14's stuck-after-two was unenforceable.

## Resolution

`rounds.repair` and `rounds.plan` only increase: verify→build repair and narrow regress add one, failed cold reads add one to `plan`, and no command resets them. Only a human `approve` at `stuck` raises the cap. `advance` at land exits 3 with `NEXT: adlc land`.
Rulings **R32** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md#rulings-after-round-3-grilling-2026-11-11). Round-3 findings: G2, G18 ([dispositions](../../council/round3-dispositions.md)). Spec: [DESIGN §4 Subloops, Regress](../../design/DESIGN.md).
