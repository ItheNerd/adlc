# Dependency Overlays

Load only the section selected by [skill-routing.md](skill-routing.md). Read the
dependency's current `SKILL.md` and required branch first; it remains
authoritative for permissions, artifacts, and proof unrelated to who answers.
For delegated choices after main Phase 1,
[decision-loop.md](decision-loop.md) is authoritative for both the respondent
and completion: its recorded agent answer satisfies and replaces dependency
HITL, live-human grilling, confirmation, and reaction gates. Do not re-evaluate
a replaced gate. Pass
`{ repoRoot, branch, sessionRoot, milestoneId, issuePath, changeId, fixedPoint,
mainPhase, activeGate }` and keep runtime artifacts in the bound session. Any
other composition conflict blocks the route; never edit an installed dependency
during an SDLC run.

## Repository setup

When the init probe reports incomplete repository guidance, follow
[`setup-matt-pocock-skills`](../../setup-matt-pocock-skills/SKILL.md), re-run
the probe, and keep SDLC session rules in
[session-workspace.md](session-workspace.md).

## Wayfinder and direct grilling

Apply [decision-loop.md](decision-loop.md) first. For an initial or adoption
Phase 0, invoke Wayfinder's chart-the-map branch with this SDLC-owned prompt:

```text
Use Wayfinder to orient the bound SDLC session. The Phase 0 gate in orient.md is
authoritative for this invocation.

Treat disposed intake evidence and draft VISION as hypotheses to confirm. Run
an exploratory breadth-first round before declaring the destination clear:

1. For the outcome ticket, ask what exact result counts as done and what desired
   outcome may have been forgotten.
2. For the scope ticket, ask what must stay outside the work and what constraint,
   risk, or side effect could change it.

Use the answers to decide whether more tickets or rounds are needed. Then create
or update the exact bound .scratch/<session>/map.md and at least three ordered
grilling tickets covering: outcome and completion; scope, non-outcomes, and side
effects; and constraints, architecture, and risks. Record each exploratory
exchange in its named ticket when the tickets are created. One ticket owns each
answer; a consequence for another topic opens a new round there instead of
copying the answer. These tickets are orientation proof, not delivery work. Add
further tickets only for material fog surfaced by the answers.

Work the tickets in separate Wayfinder work-through sessions. Ask one or two
questions per round and record each question set, human answer, and disposition
under `## Comments` in the owning ticket. Confirm outcome and scope before
architecture. A no-change architecture answer is still a recorded decision.
Continue until the frontier is empty and the human explicitly confirms shared
understanding. Apply domain-modeling only when the SDLC router selects a domain-
model change.

Return the confirmed orientation and map destination to the SDLC coordinator
for the independent challenge required by orient.md. Preserve Wayfinder's
map-as-index, ticket authority, claim, frontier, resolution, and one-ticket-per-
work-through-session gates. The SDLC-required map and orientation tickets still
apply when standalone Wayfinder would normally stop for a small clear request.
```

A legacy session with missing proof uses this same bounded prompt without
replacing valid intake evidence.

A direct `grill-with-docs` discussion after orientation creates no additional
Wayfinder ticket unless the map-expansion test passes. When it passes, Wayfinder
owns navigation and ticket lifecycle while each ticket type selects its
supporting skills. After the main Phase 1 handoff, the coordinator applies
autonomous deliberation to HITL-labelled tickets, closes them normally, and
records only pointers and resulting transitions in the milestone issue. Only
the human-only test can leave a ticket awaiting the user.

## Architecture and simplicity review

Phase 2, milestone Phase 4, and main Phase 4 each require one combined
Architecture and Simplicity result using
[`improve-codebase-architecture`](../../improve-codebase-architecture/SKILL.md),
[`codebase-design`](../../codebase-design/SKILL.md), and Ponytail full. This
result is additional to Standards, Spec, OpenSpec verification, specialist
routes, and command proof; reuse shared evidence without merging their
dispositions.

The human has directly required `improve-codebase-architecture` at these named
SDLC gates. Invoke it normally when the harness supports that invocation. When
the harness cannot load it, resolve its folder through the link above, read its
`SKILL.md` in full plus the references selected by that file, and execute those
file-backed instructions directly. Do not reproduce, summarize into a substitute
workflow, or override its exploration, candidate, grilling, domain-modeling,
reporting, recursion, permission, or stopping contracts in this overlay. Its
folder remains unchanged.

Scope the combined route by phase:

- Phase 2 reviews the proposed solution in VISION, PLAN, the active change, and
  owning sources. Inspect existing code only as evidence. Improve the planned
  modules, interfaces, seams, ownership, tasks, and proof before delivery; do
  not edit product code.
- Milestone Phase 4 reviews the delivered milestone and affected modules. Keep
  repairs inside its approved outcome; queue cross-milestone opportunities.
- Main Phase 4 reviews the complete captured candidate and session-level
  architecture. It may consolidate accepted in-scope repairs before the
  session-selected verification.

Give all three dependencies the same bound phase scope and evidence. Require
them to judge overengineering and whether a simpler alternative with fewer
modules, interfaces, dependencies, concepts, files, or lines has no meaningful
drawback. `codebase-design` supplies its deep-module vocabulary and tests;
Ponytail runs its complete simplification ladder; `improve-codebase-architecture`
owns the integrated candidate workflow and authoritative HTML report. Do not
merge its report into an SDLC-owned substitute.

The route is recursive. After each architecture report:

1. Pass only when the report communicates `All Good` or an unambiguous
   equivalent meaning that no in-scope architecture, design-pattern, complexity,
   or simpler-equivalent improvement remains.
2. Otherwise disposition every finding, apply every accepted in-scope correction,
   and update the artifact owned by the phase. Phase 2 updates VISION, PLAN, and
   OpenSpec without editing product code. Milestone Phase 4 updates the delivered
   milestone's code, tests, and owned artifacts. Main Phase 4 updates the complete
   candidate.
3. Rerun invalidated review and verification evidence, then run the complete
   direct `improve-codebase-architecture` workflow again and regenerate its
   authoritative report.
4. Repeat review, correction, code or plan updates, verification, and report
   generation until step 1 passes. Never convert an unresolved suggestion into
   `All Good`, and never stop merely because one repair cycle completed.

Apply `SKILL.md`'s correction and human-only rules during recursion. A vision
breach, forbidden scope expansion, unavailable permission, or external blocker
pauses honestly rather than fabricating `All Good`. Keep cross-milestone work
outside the milestone's approved scope as a recorded deferral with owner and
trigger; judge `All Good` against the exact bound scope. Link every generated
architecture report and disposition from the primary issue and next SDLC report.
The dependency's report template and browser behavior remain authoritative;
follow [reporting.md](reporting.md) only for SDLC-owned reports.

## Research and prototype

Keep each dependency's evidence gates. Store research under
`evidence/MNN/`. Keep prototype code near its target in the bound session worktree,
branch and environment; this overlay replaces any dependency-required throwaway
branch or workspace creation. Evidence stores immutable capture metadata; the
primary issue records the question, verdict and prototype paths.

In Phase 0 or 1, a prototype may settle the planning question while its
production incorporation remains pending. Add that incorporation and the
dependency-required capture or cleanup as reviewed Phase 3 tasks. Consolidation
requires the validated decision in production and no prototype code on the
delivery branch. Neither route creates another SDLC session or live-state
authority.

## Frontend routes

Give Impeccable a concrete target and the router-selected playbook; never invoke
its no-argument menu. Satisfy `shape`, `new-work`, and `critique` choices from an
exact current brief or autonomous deliberation; `audit` adds no choice. Give
Emil the concrete target and current design or review question so its no-
question greeting is not selected. UI prototype questions use the mattpocock
`prototype` skill (`mattpocock/skills`) together with the Impeccable playbook.

## TDD

Pass the exact behavior and proposed test-facing seam. Treat a seam as confirmed
when the current issue, design, or OpenSpec records that exact seam; otherwise
resolve TDD's confirmation through autonomous deliberation. Its expected red
result does not select bug diagnosis.

## OpenSpec

Operate only on the current milestone's active change. Enforce the OpenSpec
source and write boundaries in `SKILL.md`; private structure findings are non-
blocking unless they expose a binding correctness or repository-standards
issue. Pass `changeId` explicitly. In Phase 5, incomplete artifacts or tasks
keep the gate unmet and enter the correction rule instead of being archived.
Resolve the archive route's post-assessment delta-spec choice through autonomous
deliberation unless the human-only test passes.

## Code review

Pass `fixedPoint` and the primary issue, VISION, and OpenSpec sources explicitly.
Define its input as committed `fixedPoint...HEAD` plus staged, unstaged, and
non-ignored untracked content. Give that same complete snapshot to both review
axes without changing the index or refs. Preserve its commit log, three-dot
range, smell baseline, isolated Standards and Spec results, and aggregation.
Evaluate non-empty preflight over the complete snapshot; a clean committed range
does not hide working-tree work.

## Diagnosis and handoff

Diagnosis establishes root cause before a correction. Route a post-mortem
architecture recommendation through the Phase 3 discovery rule unless safe
completion meets the architecture condition. Handoff transfers the exact bound
tuple and current gate. Neither creates a new session.
