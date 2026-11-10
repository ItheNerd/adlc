---
title: Closing gate cheats with small predicates
type: grilling
status: closed
blocked_by: [8, 11]
---
# Closing gate cheats with small predicates

## Question

Gates could be passed with an empty diff, `Scope: **`, rewritten tasks, a self-declared xs size, an uninterviewed m/l brief, self-review, assertion-only finding closure, or by deleting blockers.

## Resolution

Build requires a non-empty product diff for change tickets; scope globs need a literal segment; tasks may change only by box flips after plan; per-size file/line budgets; m/l briefs cite a human answer; `attest: hook` refuses self-attested reviews; closing a finding needs a change to its cited path; removing a blocker is human-only; risk tags apply on the real diff at verify; `ticket.rev` includes kind.
Rulings **R25, R31** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md#rulings-after-round-3-grilling-2026-11-11). Round-3 findings: G1, G3, G4, G6, G7, G9, G10, G11, G16, L16, L17 ([dispositions](../../council/round3-dispositions.md)). Spec: [DESIGN §4, §6, §9](../../design/DESIGN.md).
