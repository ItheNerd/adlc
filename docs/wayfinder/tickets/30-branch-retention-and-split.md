---
title: Branch retention, live sessions and idempotent split
type: grilling
status: closed
blocked_by: [6, 7]
---
# Branch retention, live sessions and idempotent split

## Question

After a squash merge the session branch's fate and the live-session count were undefined, and split had no recovery across tracker and session writes.

## Resolution

`adlc/<key>` is never deleted (doctor warns on host auto-delete). Live = holder set and key absent from the default branch. Split writes only to the tracker (one commit on markdown), reuses existing children on rerun, and the parent's block is derived. The github `blocked-by:` line is excluded from `ticket.rev`. Dogfooding moves to the github tracker at M4.
Rulings **R34** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md#rulings-after-round-3-grilling-2026-11-11). Round-3 findings: P8, P10, L15, L19, L24 ([dispositions](../../council/round3-dispositions.md)). Spec: [DESIGN §2, §3, §4 Split, §13](../../design/DESIGN.md).
