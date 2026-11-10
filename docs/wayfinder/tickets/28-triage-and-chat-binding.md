---
title: Triage, ranking and one chat per worktree
type: grilling
status: closed
blocked_by: [8, 15]
---
# Triage, ranking and one chat per worktree

## Question

Triage was gestured at, two chats in one clone both drove the same session, and the CLI had duplicate read surfaces.

## Resolution

A builtin triage card, preflight warnings (duplicate, overlap, missing size), a defined ranking and columns, and `start` refuses unsized tickets. `next` takes the key from the cwd's branch; `start`/`take` print `cd <worktree>`. `status` absorbs `ticket ls/show` and `env ls`; exit 6 is retired; 19 commands.
Rulings **R34, R36** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md#rulings-after-round-3-grilling-2026-11-11). Round-3 findings: L7, L8, L20, G15 ([dispositions](../../council/round3-dispositions.md)). Spec: [DESIGN §4 Triage, §5](../../design/DESIGN.md).
