---
title: One write primitive and who may write
type: grilling
status: closed
blocked_by: [5]
---
# One write primitive and who may write

## Question

State commits swept up staged files, the holder guard forbade take and cross-clone approval, a failed handoff left a local release, and ticket retries could not replay on a new tip.

## Resolution

One plumbing primitive commits a single file through a temporary index. Holder writes check the claim at the local tip; push-first writes (handoff, take, approve, drop, tickets) commit on the remote tip and move the local ref only after the push is accepted. Approve and drop need no claim or worktree. Ticket writes take a tickets lock, re-apply on rejection, renumber only new tickets. The tickets worktree is deleted. The local lock is evicted only when its pid is dead.
Rulings **R25, R34** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md#rulings-after-round-3-grilling-2026-11-11). Round-3 findings: L4, P3, P5, P6, P7, P12, P13 ([dispositions](../../council/round3-dispositions.md)). Spec: [DESIGN §3](../../design/DESIGN.md).
