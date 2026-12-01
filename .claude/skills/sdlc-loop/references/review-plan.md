# Phase 2 — Review

Review the plan through three separate required results:

- **Standards:** repository rules with Engineering Principles and Ponytail as
  lenses in one review result.
- **Spec:** the plan, active change, and any milestone change prepared for Phase
  3 delivery against VISION, the primary issue, and authoritative product
  sources.
- **Architecture and Simplicity:** run the direct
  `improve-codebase-architecture` + `codebase-design` + Ponytail full result
  defined by
  [dependency-overlays.md](dependency-overlays.md#architecture-and-simplicity-review)
  against the proposed solution.

Evaluate the Phase 2 conditional routes in
[skill-routing.md](skill-routing.md). Record each named route as `selected` with
its result or `not applicable` with evidence; add specialists only when an
observed condition selects them. Use subagents only through
[coordination.md](coordination.md).

A finding blocks only when it is unresolved, in scope, and concerns correctness,
security, accessibility baseline, approved requirements, documented repository
standards, architecture required for safe completion, or verification integrity.
Reject or defer optional polish, speculative architecture, and non-required
improvements with owner, reason, and concrete future trigger.

Apply the correction rule in `SKILL.md` to accepted findings.

Before the gate passes, independently recheck the human orientation confirmation
and Phase 0 challenge against intake evidence, the map destination, VISION,
PLAN, and every reviewed change. Confirm every milestone fits that same scope,
then, if VISION is still draft, set its status and timestamp to `frozen`. A
mismatch opens the bounded material or vision-breach repair owned by `SKILL.md`;
Phase 3 never begins against a draft, unconfirmed, or expanded-by-implication
vision.

**Gate:** Standards, Spec, and Architecture and Simplicity remain separately
reported; each has no unresolved blocking finding; every selected route has no
unresolved blocking finding; every deferral has owner, reason, and trigger; the
orientation proof and map agree with VISION; VISION is frozen; PLAN remains the
smallest coherent coarse projection; the latest authoritative architecture
report communicates `All Good` or its unambiguous equivalent for the Phase 2
scope.
