# <Initiative> — Execution Plan

Session root: `.scratch/<main-session>`
Updated: <ISO timestamp>
Current milestone: <MNN or none>
Current main phase: <Phase 0–5 or complete>
Current issue: [<title>](../issues/<file>.md)
Current OpenSpec change: `<active-change-id, not-created, or none>`

## Session progress

- [ ] Phase 0 — Orient
- [ ] Phase 1 — Plan
- [ ] Phase 2 — Review
- [ ] Phase 3 — Deliver
- [ ] Phase 4 — Verify
- [ ] Phase 5 — Consolidate

## Milestones

- **M01 — <outcome>** · `queued | active | complete`
  - Path and gate: <pending, direct Phase 3–5, subloop Phase 0–5, or complete>
  - Issue: [<ticket>](../issues/<file>.md)
  - OpenSpec ID: <exact-change-id; historical label after archive>
  - Depends on: <IDs or none>

## Current frontier

Next: <one concrete action>
Authority: [<primary issue>](../issues/<file>.md)

## Authority links

- Session outcome and scope: [VISION](VISION.md)
- Decisions and exact state: [primary issue](../issues/<file>.md)
- Intake assessment: [intake](../evidence/MNN/intake.md), `inherited: <source>`,
  or `legacy session`
- Wayfinder orientation and decisions: [map](../map.md)
- Verification: [ledger](../evidence/MNN/verification.md) or `not created`
- Supporting proof: [evidence](../evidence/MNN/)
- Detailed behavior, design, and tasks: <OpenSpec links>

<!--
PLAN is a coarse projection. Exact state, blockers, corrections, checks, and
phase history live in their owning issue or ledger. Session main phase moves
only forward and stays at Phase 3 while milestone paths run. Select a subloop
only for missing or invalidated early-gate evidence; it may inherit satisfied
gates. Rechecks do not reopen completed progress. Mark a milestone complete only
after its direct or subloop Phase 5.
-->
