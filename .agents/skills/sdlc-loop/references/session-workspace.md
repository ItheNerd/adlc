# Shared Session Workspace

An SDLC session binds once to an integration worktree, branch, and
`.scratch/<main-session>/`. Milestones and resumed runs retain that authority.
All subagents operate in that same worktree and environment. They do not create
child worktrees, branches, stacks or replacement sessions, and do not become
writers of the coordinator's shared artifacts.

## Bind the checkout and session

Infer `start` or `resume` from human context; no command form or skill name is
required.

Before a new session writes artifacts, use an exact worktree choice already
stated in the conversation. Otherwise ask: “Should I make a separate repository
copy in a new worktree and branch, based on the branch open now?” Offer **yes
(recommended)—keep this work separate**, then **no—use this folder and branch**.
If chosen, complete the dependency gate in [init.md](init.md), then follow
[parallel-development](../../parallel-development/SKILL.md) for initial creation,
shared session/worktree/branch naming, ownership and environment setup. Do not
redefine those rules here. Use the agreed base (the current checked-out branch
unless the user specifies another), bind that root, and record the base commit.
If declined, bind the current checkout. Resumes and subagents reuse the binding;
a move requires an explicit user request.

Worktree choice and checkpoint authorization are independent. After binding,
reuse a current human-selected policy only while its target still matches.
Otherwise ask once before the first checkpoint: “How should I save checkpoints
for this session?” Offer **commit and push to `<remote>/<branch>`
automatically (recommended)**, then **ask before each commit and push**. When
both choices are unknown and the target is unambiguous, combine the questions
without merging their meanings. Record the policy, target, selection time, and
source in the primary issue. For `ask`, record each checkpoint's approved
action, target, time, and source. A resume asks again only when the policy record
is missing or its target changed.

For a resume, bind only when exactly one root is identified, in order:

1. Use a session or map path supplied by the user or handoff.
2. Otherwise use the `.scratch/<session>/` ancestor of the selected issue or
   `map.md`.
3. Otherwise search existing PLAN files for the exact active OpenSpec change ID
   and require exactly one match.
4. Otherwise bind the sole root whose session name, primary issue, or PLAN
   identifies the selected work with no competing match.

Ask only when a resume has zero or multiple candidates. Read the selected
root's primary issue, VISION, PLAN, map when present, evidence, and active
change, then resume its earliest unmet gate. A missing map, required orientation
tickets, or confirmation proof makes the bounded Phase 0 adoption gate unmet.
Never derive a replacement root from a milestone or change ID.

For a start, reuse the name established by the initial worktree binding for the
session root. Preserve existing bindings and recorded naming exceptions on resume;
use the parallel-development skill as the naming authority, not another allocator.

Before Phase 0 of a new current item, reconcile its stable `MNN` from the issue
and PLAN. Reuse an existing value, require agreement when both record one, and
allocate the next unused ID only when neither does. Never renumber an active or
completed milestone.

## Layout

```text
.scratch/<main-session>/
├── map.md                         # mandatory Wayfinder session map
├── issues/
│   └── NN-<decision-or-milestone>.md
├── evidence/
│   └── MNN/
│       ├── intake.md              # fresh Phase 0 assessment snapshot
│       ├── verification.md        # one milestone verification ledger
│       └── <immutable-proof>.md
└── execution/
    ├── VISION.md
    ├── PLAN.md
    └── GOAL.md                    # filled main Phase 1 autonomous prompt
```

The milestone's primary issue is the exact live-state authority. Keep current
state and dispositions current; append every main or milestone transition:

- Current state: mode, item, state, main phase, active gate, milestone, change,
  repository root, branch, session root, fixed point, and stop condition.
- Checkpoint policy: `push | ask`, exact target, selection time, and source; for
  `ask`, each checkpoint's approved action, time, and source.
- Decisions and blockers.
- Corrections: classification, rationale, invalidated proof, and regression
  target.
- Review routes: `selected` or `not applicable`, evidence, findings, and
  disposition.
- Reports: absolute path and browser-launch result.
- Phase changes: append-only loop kind, completed phase, outcome, reason, and
  next phase.

Record each checkpoint once in the primary issue's dated append-only log: reason,
scope, proof, and intended branch/remote. Git owns the resulting commit and push
truth.

The bound tuple is
`{ repoRoot, branch, sessionRoot, milestoneId, issuePath, changeId, fixedPoint,
mainPhase, activeGate }`. `mainPhase` is PLAN's monotonic session phase;
`activeGate` is the current main, milestone, or recheck gate. Resolve every field
before delegation; helpers never ask the user for a value already owned by the
primary issue. Use `not-created` only before Phase 1 creates `changeId`, and
`none` after Phase 5 archives it or while no correction change is active.

The Wayfinder map is initialized once per session and reused. Any child ticket
remains the exact answer authority required by that skill. In initial or
adoption Phase 0, the owning ticket's `## Comments` is the authority for each
grilling exchange. The primary issue records the human orientation confirmation
and independent challenge; milestone issues record only relevant ticket links
and resulting phase changes. The map indexes the confirmed destination and
navigates decision fog; it never becomes live state or a second decision store.

Freeze intake when a fresh Phase 0 first passes. An inherited Phase 0 creates no
new intake; its assessment points to reused evidence from the primary issue.
Other evidence files are immutable research, prototypes, or generated proof.
Neither owns live state. HTML reports stay in the OS temp directory and are
indexed by the primary issue; phase-change reports may link a selected route's
separate report.

## Verification ledger

Create `evidence/MNN/verification.md` when the first new check is recorded. Use
one row per observed command:

```markdown
| Time | Validated state | Phase/correction | Command | Scope and purpose | Summary | Exit | Artifacts | Validity |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
```

Record meaningful output rather than full logs. Mark a row invalidated only by
a later change that could affect what it proved; retain unrelated valid proof.

## VISION, PLAN, and integration

At the session's first Phase 0 pass create `execution/VISION.md` from
[`templates/VISION.md`](../templates/VISION.md), PLAN from
[`templates/PLAN.md`](../templates/PLAN.md), and the one Wayfinder map through
[orient.md](orient.md). VISION owns the session overview and scope; PLAN points
to it and keeps only milestones, coarse projection, and authority links. Phase
1 and Phase 2 may refine the draft from disposed evidence and recorded
decisions. Phase 2 rechecks the orientation proof and freezes VISION before
Phase 3. At the Autonomous main Phase 1 handoff, create `execution/GOAL.md` from
[`templates/GOAL.md`](../templates/GOAL.md). Later changes follow the
vision-breach rule in `SKILL.md`.

PLAN's session `mainPhase` advances 0 → 1 → 2 → 3, stays at 3 while milestone
delivery paths run, then advances 4 → 5. Each milestone projects `direct` or
`subloop` and its current gate. At each passed main gate, tick that phase in
PLAN's `Session progress` checklist and advance `Current main phase` in the
same update. Neither projection decreases; rechecks never untick a phase and
live in the primary issue.

The coordinator is the sole writer of shared issue lifecycle metadata, map, and
VISION/PLAN. Subagents return proposed deltas. Write a fact once at its
authority, then update only necessary pointers or coarse projections. Re-read
shared files before integration and block on semantic conflicts.

## Milestone delivery and optional subloop

Inside main Phase 3, use the direct path when durable main Phase 0–2 evidence
fully covers a milestone. Select a subloop when an early gate is missing or
invalidated. The gate assessment below is the sole selector.

A selected subloop runs this same skill and its routing and coordination for the
bound milestone as a lite main loop: reuse the session and tuple, skip Bootstrap
and the goal handoff, keep `mainPhase` at 3, omit main-loop reports and full-
repository proof, and use `activeGate` for its phase. A **fresh** Phase 0, 1, or
2 executes that method; a **skim** inherits a satisfied gate from durable
evidence. After the main Phase 1 handoff, both paths remain autonomous and plan
no human interaction; route every question through
[decision-loop.md](decision-loop.md), with only the human-only test allowed to
pause them.

At milestone selection, assess the early gates:

- Phase 0: frozen VISION and its resolved map orientation proof fully cover the
  outcome and no material intake claim or decision is new.
- Phase 1: the primary issue records a passed gate and points to still-current
  PLAN and OpenSpec evidence that satisfies it.
- Phase 2: Standards, Spec, and every applicable route already reviewed that
  exact scope with no unresolved blocker.

If all three pass, record `direct` and enter milestone Phase 3. Otherwise record
`subloop`, reapply the earliest unmet or invalidated gate and its affected
successors, and skim only the satisfied gates. Small scope alone is not
evidence. Record the assessment and reused proof in the primary issue, with no
entry or simulated-pass report. Delegate a bounded early-gate recheck through
[coordination.md](coordination.md) when that improves speed or confidence.

Both paths apply the bound active OpenSpec change in milestone Phase 3, use the
focused milestone branch in [verify.md](verify.md), and use
[consolidate.md](consolidate.md) for milestone Phase 5 before returning to main
Phase 3. Main Phase 4 begins only after every planned milestone is complete and
every selected subloop is accepted.

During either path, work outside the current gate becomes a queued enhancement
or task issue under the existing `issues/` folder. Record its evidence, reason,
dependency, and future trigger without expanding the active milestone. Work
required by the current gate is a correction and cannot be deferred. Ordinary
implementation defects, missing focused tests, and evidence updates are direct
repairs inside the current milestone path.

## Prospective adoption

Apply this workflow to an existing session at its next unmet gate:

- Append an adoption note; preserve completed valid gates, issue history,
  previous reports, and old PLAN history.
- Treat obsolete exact-state fields in a legacy PLAN as historical snapshots;
  update only its coarse projection and pointers.
- Create a missing VISION from already-adopted scope: draft when Phase 1 or 2 is
  still unmet, frozen at Phase 3 or later. If authorities disagree or creation
  would alter scope, invoke the vision-breach rule instead of inventing scope.
- Before a new Phase 4 review, recover a missing fixed point only from durable
  pre-change evidence. Never default it to current HEAD; if no unique point can
  be proven, keep Phase 4 unmet and request human input.
- Create the ledger prospectively. Reference old clean verification only when
  durable observed evidence exists; never reconstruct missing output.
- A missing new-format field alone does not invalidate a gate. Missing proof
  makes the corresponding gate unmet.
- A missing map, required orientation tickets, human orientation confirmation,
  or independent challenge is substantive missing proof. Preserve the existing
  intake assessment and run a bounded Phase 0 adoption check before further
  planning or delivery.
- Never create a replacement session, regenerate old reports, or repeat valid
  Phase 0 evidence collection solely because this skill changed.
