# Phase 1 — Plan

1. Load the matching planning routes and plan the smallest end-to-end slice.
   Apply Engineering Principles in Guide mode and Ponytail/YAGNI.
2. Keep OpenSpec outcome-focused:
   - Requirements describe observable behavior and scenarios.
   - Design records only load-bearing ownership, transactions and side-effect
     ordering, security, compatibility, data invariants, and necessary seams.
   - Tasks name deliverable slices and observable proof.
   - Parity requirements ("match X") name every real variant of X's policy input
     in tasks.md; use table-driven tests over that list.
   - Recommendations are non-binding; private helper names, adapters, and file
     layouts constrain delivery only when correctness depends on them.
3. Preserve the current stable milestone ID and issue. Give each additional
   independently governed milestone one same-root issue and one deterministic
   OpenSpec change. Reuse the active change for the same outcome. Project its
   delivery path as `direct` when main Phase 0–2 coverage should be sufficient,
   `subloop` when milestone-specific early gates are expected, or `pending` until
   Phase 2 evidence lets Phase 3 finalize it. A milestone drafted ahead of its
   dependency cites that milestone's outputs by name ("as M03 ships") rather than
   restating formats; keep the G0 assumption check.
4. Refine draft VISION only from disposed evidence or a human material decision.
   An unsupported draft-scope change opens a bounded Phase 0 repair before the
   edit; frozen scope uses the vision-breach rule. Update PLAN only with milestone
   outcomes/order/dependencies, coarse phase projection, current frontier, and
   authority links. Keep exact state in the issue and detailed
   behavior/design/tasks in OpenSpec.
5. Record any observed planning command in the milestone verification ledger.
6. Use material decision routing only when its selection test matches; the
   coordinator decides routine sequencing and technical trade-offs.

Plan deeply enough that a smaller implementation model can deliver each slice
from recorded outcomes, constraints, ownership, side effects, failure behavior,
and proof. Stop when the gate is satisfied; leave speculative alternatives and
non-binding private structure to delivery.

**Gate:** assumptions and exclusions explicit; smallest boundary selected;
every milestone has one issue and change; every task has observable proof; PLAN,
VISION, the primary issue, and OpenSpec agree without duplicating authority.

After the main-loop gate passes, load [goal-handoff.md](goal-handoff.md) before
Phase 2. A subloop Phase 1 never repeats this handoff.
