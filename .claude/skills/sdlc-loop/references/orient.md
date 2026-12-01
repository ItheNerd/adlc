# Phase 0 — Orient

1. Confirm the bound root and primary issue from
   [session-workspace.md](session-workspace.md). Read execution order, owning
   sources, human context, VISION and PLAN when present, the session map when
   present, and active
   change.
2. For each new current item, assess its starting material in
   `evidence/MNN/intake.md` from
   [`templates/INTAKE.md`](../templates/INTAKE.md). Treat every baseline claim
   as a hypothesis until evidence or an authorized human decision disposes it;
   record the assessment rather than copying sources. Keep live gaps and
   decisions in the primary issue; freeze intake when this phase first passes.
   Include the prompt and supplied baseline for the session's first item. For a
   later item, prove it fits frozen VISION or invoke the vision-breach rule.
3. Inspect relevant implementation, tests, migrations, runtime commands, and
   dirty tree.
4. Build the intake evidence matrix: claim, source, evidence, disposition, and
   proof. Store immutable supporting proof beneath `evidence/MNN/`.
5. Resolve technical uncertainty from repository evidence and delegated
   authority. Use [decision-loop.md](decision-loop.md) only when its material
   decision or map-expansion test matches.
6. Before the session's human orientation frontier, create draft
   `execution/VISION.md` from
   [`templates/VISION.md`](../templates/VISION.md) when absent. Draft VISION
   from disposed intake evidence and decisions; keep uncertainty explicit.
7. Run Wayfinder's chart-the-map branch with the
   [SDLC Wayfinder prompt](dependency-overlays.md#wayfinder-and-direct-grilling)
   for the session's initial or adoption Phase 0. Complete its exploratory pair,
   create the map and required tickets, and work each ticket in a separate
   Wayfinder session until the human confirms the shared orientation. A simple
   request does not waive this sequence. Select `domain-modeling` only when its
   routing condition matches.
8. Give an independent challenger the intake, confirmed orientation, draft
   VISION, map destination, and governing evidence. Require `pass` or one
   evidence-backed mismatch. A mismatch reopens the owning ticket and grilling
   frontier; repeat until human confirmation and an independent pass agree.
   Reconcile VISION and the map destination to the confirmed orientation, and
   record the confirmation and challenge pass in the primary issue. Only then
   create `execution/PLAN.md` from
   [`templates/PLAN.md`](../templates/PLAN.md) when absent.

Record enough behavior, scope, ownership, side effects, risks, and proof that a
smaller implementation model can proceed without rediscovery. Stop exploring
when every material claim has a disposition; speculative alternatives and
private implementation shape are not orientation gaps.
Any later evidence or decision that changes the confirmed intake, VISION, or map
destination reopens steps 7–8 before this gate can pass.

**Gate:** every material intake claim disposed; exact item and completion
contract; one session map and at least three resolved, round-recorded orientation
tickets exist; human orientation is confirmed; the independent challenge
passed; intake, confirmation, VISION, and map destination agree; human material
incorporated; evidence gaps classified;
every required material decision resolved, expressly out of scope, or blocked
on its selected route; no unresolved material claim missing an owner or route.

An inherited milestone Phase 0 reuses the session orientation proof. A fresh
milestone Phase 0 inside frozen VISION uses autonomous deliberation for only its
new intake and must prove that the session orientation still covers it. An
approved VISION revision repeats the human confirmation and independent
challenge, then updates the same map; create a decision ticket only when the
map-expansion test matches. Existing sessions use prospective adoption: preserve
valid intake evidence, but complete this bounded orientation gate when the map,
required orientation tickets, human confirmation, or challenge proof is missing.
