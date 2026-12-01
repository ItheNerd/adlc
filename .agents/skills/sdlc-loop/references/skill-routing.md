# Progressive Skill Routing

Evaluate only the current phase row plus observed global conditions. Bootstrap
readiness is mechanical and loads no operational skill.

The coordinator owns routing. Select and load dependencies from evidence;
never ask the user to name, load, or invoke a skill. Describe selected work by
its outcome in plain language and relay only a condition that passes
`SKILL.md`'s human-only test. Name an internal skill only when provenance,
permission, or troubleshooting makes that useful.

When a route is selected:

1. Resolve and literally read its `SKILL.md` in full, then only the references
   required by its selected branch.
2. Apply only its matching
   [dependency overlay](dependency-overlays.md), when one exists.
3. Invoke it through the harness when available; otherwise execute its
   file-backed instructions directly. A skill whose metadata disables model
   invocation requires human invocation. A recorded human instruction that the
   skill run at named SDLC gates supplies that invocation for those gates only;
   resolve its folder, read its `SKILL.md` and selected references, and execute
   it directly when the harness cannot load it normally. Never generalize that
   authorization to another skill, phase, or standalone invocation.
4. Preserve its permissions, artifacts, and proof unrelated to who answers.
   After main Phase 1, [decision-loop.md](decision-loop.md) replaces dependency
   HITL, live-human grilling, confirmation, and reaction completion for delegated
   choices; its recorded agent answer passes that gate. Give a subagent the
   resolved path and the same precedence rule.

Do not reread an unchanged dependency in the same agent run. A missing readable
entrypoint blocks a required route; runtime routing never installs or repairs a
dependency.

## Selectors

- The **architecture condition** is a material change to structure, ownership,
  module interfaces, seams, or architecture. Outside the required Phase 2 and
  Phase 4 Architecture and Simplicity result, it selects a coordinator-run,
  noninteractive review using
  [`codebase-design`](../../codebase-design/SKILL.md). During those required
  results it expands the reviewed scope; it does not decide whether the route
  runs.
- The **prototype condition** is an unresolved logic/state-model or UI-appearance
  question for which throwaway code is the cheapest decisive evidence. UI
  questions use the mattpocock `prototype` skill together with the selected
  Impeccable playbook.
- A **domain-model change** introduces, reconciles, or changes a canonical term,
  glossary entry, or qualifying ADR. Consuming established vocabulary does not
  select it.
- An affected UI selects a named
  [Impeccable](../../impeccable/SKILL.md) playbook, never its menu: Phase 0 or 1
  uses `shape` once for unresolved UI intent; Phase 1 records the Phase 3
  delivery playbook (`new-work` for a new or replacement surface); Phase 3 uses
  that recorded playbook; Phase 4 uses `audit`. Reuse accepted shape evidence.
  Select `critique` only for a viewable artifact needing visual-design judgment.
- Emil applies only to a concrete interaction, motion, or polish target.
- The **domain-skill condition** considers harness-exposed, repository-local,
  and user or personal skills, then selects the set of skills with the narrowest match whose description directly supports the current phase action. Select it only when it materially improves correctness, speed, or required proof. Prefer a
  specific stack, package, or provider match over a broad domain match; on a tie, choose the one aligned with repository ownership rather than running duplicates. Phase 2 or 4 requires explicit review or audit capability.

## Phase matrix

| Phase | Required now | Conditional now |
| --- | --- | --- |
| Bootstrap | Follow [init.md](init.md); no operational dependency | Failed repository-guidance gate → [`setup-matt-pocock-skills`](../../setup-matt-pocock-skills/SKILL.md) |
| Phase 0 | Phase reference; initial main Phase 0 or missing orientation adoption proof → [`wayfinder`](../../wayfinder/SKILL.md) and [`grilling`](../../grilling/SKILL.md) | External fact → [`research`](../../research/SKILL.md); domain-model change → [`domain-modeling`](../../domain-modeling/SKILL.md); prototype condition → [`prototype`](../../prototype/SKILL.md); evidence-exhausted material decision or map expansion → [decision routing](decision-loop.md); unresolved affected UI intent → Impeccable `shape`; concrete interaction target → [`emil-design-eng`](../../emil-design-eng/SKILL.md) |
| Phase 1 | [`engineering-principles`](../../engineering-principles/SKILL.md) Guide; [`ponytail`](../../ponytail/SKILL.md) full | New change → [`openspec-propose`](../../openspec-propose/SKILL.md); incomplete artifacts → [`openspec-continue-change`](../../openspec-continue-change/SKILL.md); material module seam → [`codebase-design`](../../codebase-design/SKILL.md); domain-model change → domain-modeling; prototype condition → prototype; evidence-exhausted material decision → decision routing; unresolved affected UI intent → Impeccable `shape`; concrete interaction, motion, or polish target → Emil |
| Phase 2 | Separate Standards and Spec plan axes; required [Architecture and Simplicity](dependency-overlays.md#architecture-and-simplicity-review) result; Engineering Principles Review and Ponytail remain Standards lenses | Domain-skill condition → selected reviewer; evidence-exhausted material decision blocker → decision routing |
| Phase 3 | Engineering Principles Guide; Ponytail full; [`openspec-apply-change`](../../openspec-apply-change/SKILL.md) | Missing or incomplete planning artifacts → correction rule; test-first request or behavior best pinned by a failing test → [`tdd`](../../tdd/SKILL.md); affected UI delivery → recorded Impeccable playbook; concrete interaction, motion, or polish target → Emil; material planning discovery → correction rule |
| Milestone Phase 4 | [`openspec-verify-change`](../../openspec-verify-change/SKILL.md) for the bound active change; required [Architecture and Simplicity](dependency-overlays.md#architecture-and-simplicity-review) result | Review axes or routes selected by delivered milestone state; full E2E and long-running suites stay deferred |
| Main Phase 4 | One reviewer dispatch reporting distinct final Standards and Spec axes; required [Architecture and Simplicity](dependency-overlays.md#architecture-and-simplicity-review) result; Engineering Principles Review and Ponytail remain Standards lenses | Non-trivial change or repository policy → [`code-review`](../../code-review/SKILL.md); active correction change → [`openspec-verify-change`](../../openspec-verify-change/SKILL.md); affected UI → Impeccable `audit`; viewable artifact needing visual-design judgment → Impeccable `critique`; changed interaction, motion, or polish target → Emil review; domain-skill condition → selected reviewer |
| Milestone or main Phase 5 | Bound active change → [`openspec-sync-specs`](../../openspec-sync-specs/SKILL.md), then [`openspec-archive-change`](../../openspec-archive-change/SKILL.md); no active change → validate main specs | A false gate returns through the correction rule |

Selected subloop Phase 0–2 uses the matching main-phase row only when that gate
is fresh or invalidated; the mandatory live orientation routes are initial-main
and adoption-only. Phase 1 creates or completes OpenSpec artifacts;
milestone Phase 3 applies the reviewed active change, milestone Phase 4 verifies
it, and Phase 5 alone syncs and archives it. Short names refer to linked routes
in this table. A selected
`code-review` supplies both main Phase 4 axes; it is not an additional pair and
does not replace the required Architecture and Simplicity result.

## Nested branches

| Selected route and condition | Additional route |
| --- | --- |
| [`grill-with-docs`](../../grill-with-docs/SKILL.md) or Wayfinder grilling | [`grilling`](../../grilling/SKILL.md) and domain-modeling |
| Wayfinder research ticket | research |
| Wayfinder prototype ticket matching the prototype condition | prototype |
| Wayfinder Notes name a skill | Resolve only that named installed skill |
| Architecture candidate enters grilling | grilling and domain-modeling |
| TDD reaches an unresolved test-facing interface | Read [`codebase-design`](../../codebase-design/SKILL.md) as vocabulary only; do not invoke its harness or session |

## Global conditions

| Condition | Route |
| --- | --- |
| Initial session worktree/environment preparation | Complete the conditional `--parallel` readiness gate in [init.md](init.md), then use [parallel-development](../../parallel-development/SKILL.md); subsequent work and subagents inherit the bound environment rather than repeating setup |
| Unexpected failure or regression | [`diagnosing-bugs`](../../diagnosing-bugs/SKILL.md) before editing; an expected TDD red result is excluded |
| Cross-task or agent transfer | [`handoff`](../../handoff/SKILL.md) |
| Domain-skill condition | Resolve and apply its selected current-phase capability with repository rules first |

If Wayfinder or review exposes missing tracker guidance, return to the Bootstrap
repository-guidance gate without starting another session.
