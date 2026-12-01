---
name: sdlc-loop
description: Start from a loose initiative or baseline, or resume a six-phase SDLC session, and autonomously deliver roadmap or OpenSpec milestones through evidence, review, verification, and consolidation.
---

# SDLC Loop

Evidence gates every phase. Default to autonomous. Infer cadence and the stop
condition from human context and the bound issue; absent a stop, continue safe
authorized milestones inside the bound session until it completes or reaches a
human-only condition or external blocker.

## Human guidance

Read [human-guidance.md](references/human-guidance.md) when starting or
completing a phase or milestone, beginning a material repair, reporting a
substantial checkpoint, or asking for or responding to human input.

## Bootstrap

1. Read every governing repository instruction from the root through the work
   scope before commands or writes.
2. Load [init.md](references/init.md) and complete its dry
   dependency-readiness and repository-guidance gates. Init never creates
   runtime `.scratch` artifacts.
3. Read human context: messages, tickets, decisions, specs, docs, prototypes,
   and links.
4. Select work indicated by human context, then the item linked by the current
   issue, branch, or change, then the first dependency-ready roadmap item. Ask
   only when authoritative sources cannot order active work.
5. Load [session-workspace.md](references/session-workspace.md), bind one
   canonical integration worktree, branch, and session root with one shared name;
   use [parallel-development](../parallel-development/SKILL.md) for initial
   worktree/environment preparation, then retain that environment throughout the
   session, including all subagents; allocate or reuse the stable milestone ID;
   and select or create its primary issue before Phase 0.
6. Reconcile each fact at its authority, capture the fixed point in the primary
   issue, inspect the dirty tree, and persist the bound tuple before any product
   or configuration write.
7. Complete Impeccable initialization in [init.md](references/init.md) after
   binding and fixed-point capture. For confirmed frontend scope, also complete
   its frontend gate, then use the current-phase router. Treat setup output as
   Phase 0 evidence.
8. For a new session, run Phase 0 before planning or product editing. For an
   existing session, apply prospective adoption; missing mandatory Phase 0
   proof defined in [orient.md](references/orient.md) is an unmet bounded gate,
   while valid inherited proof is reused.
9. On an Autonomous resume after Phase 1, load
   [goal-handoff.md](references/goal-handoff.md). Keep the active goal only when
   its full prompt matches `execution/GOAL.md`. Otherwise create that file from
   its template when missing, then activate or self-prompt it. Do not record a
   second handoff.

## Authorities

| Authority | Owns |
| --- | --- |
| `evidence/MNN/intake.md` | Fresh Phase 0 assessment snapshot, frozen when orientation passes |
| `execution/VISION.md` | Session overview, outcomes, scope, exclusions, binding constraints, and completion boundary; frozen before Phase 3 |
| `execution/GOAL.md` | Filled autonomous goal prompt activated at the main Phase 1 handoff |
| Primary issue | Exact state, fixed point, decisions, blockers, corrections, regressions, review dispositions, checkpoint reasons, report links, phase-change history |
| `execution/PLAN.md` | Milestone order/dependencies, coarse phase projection, current frontier, authority pointers |
| Active OpenSpec change | Observable proposed requirements, load-bearing design, deliverable tasks and proof |
| Code and tests | Implementation evidence |
| `openspec/specs/` | Accepted behavior after Phase 5 sync |
| Wayfinder map | Mandatory session destination, orientation decision index, and navigation through any map-scale decision fog |
| Milestone ledger | Commands, meaningful summaries, exit codes, validated state, durable artifact links |
| Git history and tracking refs | Checkpoint commit and push truth |
| HTML reports | Disposable read-only projections |

Persist exact state at each gate or pause in the primary issue. States are
`running`, `awaiting-human`, `blocked`, `paused`, and `complete`; tracker
triage remains separate.

| Mode | Cadence |
| --- | --- |
| Autonomous | After main Phase 1, continue Phase 2–5 and every milestone path without human waits unless the human-only test passes |
| Guided | Pause at requested gates |
| Pairing | Agree task groups when requested or repeated rework makes autonomy unsafe |

Modes change cadence, never authority or permissions.

Once mandatory orientation proof exists, the **human-only test** is the sole
post-handoff rule for deciding whether autonomous work must pause for the user.
It passes only when one of these is true:

- Continuing changes agreed VISION outcomes, scope, exclusions, binding
  constraints, or completion boundary.
- The next action irreversibly changes retained data.
- Production or deployment permission is required.
- Required credentials are unavailable through authorized means.
- External coordination requires the human's identity or authority.
- Policy requires human approval.
- The user explicitly reserved the stop or choice.
- A transformational decision is both difficult to reverse and system-wide:
  its consequences span multiple domains or simultaneously change more than
  one of architectural ownership, public contracts, auth/security policy,
  schema semantics, runtime topology, or long-term external commitments.

Cost, size, novelty, disagreement, or uncertainty alone does not pass. After
main Phase 1, every other in-scope product or technical decision is delegated
to the coordinator; a dependency's HITL label or preferred interaction alone
creates no human gate.

## Loop model

A **main loop** is the session's one forward pass: Phase 0 → 1 → 2 → 3 → 4 →
5. Main Phase 3 remains current while planned milestones use a direct delivery
path or a selected
[milestone subloop](references/session-workspace.md#milestone-delivery-and-optional-subloop).
Main Phase 4 then runs the batched final review and session-selected
verification; main Phase 5 closes the session.

A **milestone subloop** is an optional, lite same-skill cycle inside main Phase
3. It inherits satisfied Phase 0–2 gates or reapplies only missing or invalidated
ones, delivers the milestone's active OpenSpec change, runs focused verification,
consolidates the milestone, and returns to main Phase 3. It never bootstraps a
session, changes `mainPhase`, moves PLAN backward, or repeats the main goal
handoff.

Observe evidence → choose the smallest gap → load its phase → act, verify, and
record → repeat to its gate or pause. A required route passes when it has no
unresolved blocking finding.

Among phase references, load only the current main or milestone phase. Before a
helper, load [skill-routing.md](references/skill-routing.md), evaluate its
current row plus observed global conditions, and read only selected
dependencies. Load
[reporting.md](references/reporting.md) before the first report. Populate its
shared template for every SDLC-owned HTML report instead of designing a report
shell. Reports owned by `improve-codebase-architecture`, including combined
invocations, retain that skill's template. Load
[coordination.md](references/coordination.md) when decomposing phase, milestone,
or repair work and before dispatch or transfer, and
[decision-loop.md](references/decision-loop.md) for an evidence-exhausted
material decision or any post-handoff direct or dependency choice requiring
human-style confirmation.

| Phase | Read | Gate |
| --- | --- | --- |
| 0 Orient | [orient.md](references/orient.md) | Item, evidence, and draft vision settled |
| 1 Plan | [plan.md](references/plan.md) | Minimal outcome plan and proof complete |
| 2 Review | [review-plan.md](references/review-plan.md) | Vision frozen; every required review result and selected route has no blocker |
| 3 Deliver | [deliver.md](references/deliver.md) | Every planned milestone delivered; every selected subloop accepted |
| 4 Verify | [verify.md](references/verify.md) | Batched required reviews agree and session-selected verification is valid |
| 5 Consolidate | [consolidate.md](references/consolidate.md) | Accepted session records closed and next action named |

Follow [reporting.md](references/reporting.md) at main phase changes. Record
milestone transitions in the primary issue without moving the main phase.

## Safe checkpoints

A bound session commits and pushes authorized changes under the primary issue's
checkpoint policy: `push` (standing) or `ask` (per checkpoint). Worktree choice
alone grants no Git-write permission;
[session-workspace.md](references/session-workspace.md) records the exact policy
and target, plus each approval required by `ask`. An explicit override or
stricter repository rule wins. Never force-push.

Checkpoint when either condition holds:

1. A coherent, substantial task group or repair reaches a recoverable boundary
   where losing it would materially delay recovery.
2. A milestone completes.

For `ask`, obtain the checkpoint's permission first. Then run the narrowest
applicable proof, inspect the diff for scope and secrets, stage only authorized
session changes, commit with a meaningful repository-compliant message, and
push the current branch, establishing its upstream when unambiguous. Before
committing, record the checkpoint reason, scope, proof, and target in the
primary issue; for `ask`, also record the approved action, time, and source. Git
remains the authority for the resulting commit and tracking state. Report the
observed result in chat without copying it back solely to create another commit.
Resolve and retry a failed required checkpoint before further risky work; ask
only when credentials, target, or policy makes it non-delegable. Never create an
empty commit; at a clean milestone boundary, verify the existing checkpoint is
pushed.

## Correction rule

The coordinator classifies and records every correction before acting.

A correction is **material** when it changes an approved requirement, product
scope, architecture or ownership, public contract, auth/security policy, schema
semantics, runtime topology, or milestone boundary. Ambiguity defaults to
material. Open a bounded repair against the earliest owning phase and repeat
every affected downstream gate while the main phase projection stays monotonic.

A **narrow** correction restores already-approved behavior without changing
those dimensions. Return directly to its owning location, run the smallest
affected proof, and rerun only routes it could invalidate. Preserve unrelated
valid gates. Repeat a prior clean full gate only when the later change could
invalidate it.

Tool or environment failures are diagnosed and retried proportionately without
discarding unrelated valid proof.

A **vision breach** exists when safe continuation would require changing the
frozen VISION outcomes, scope, exclusions, binding constraints, or completion
boundary. Immediately stop the current phase, leave VISION unchanged, record
the evidence, consequence, and proposed delta as `awaiting-human`, and produce
an immediate chat status. Only the human may choose to revise, stay within
VISION, or stop. An approved revision opens a bounded Phase 0 repair, reopens
VISION as draft, amends it, and repeats the affected Phase 1 and Phase 2 gates
without reversing PLAN's completed-phase projection. New milestones already
inside VISION use the ordinary correction and planning rules.

## Invariants

- Keep one writable authority per fact; other artifacts point or project.
- Keep OpenSpec outcome-focused and private implementation recommendations
  non-binding unless correctness depends on them.
- Resolve OpenSpec work from the bound active change and main specs. Only the
  archive route creates `openspec/changes/archive/`; afterward its contents are
  immutable history outside normal SDLC reads and writes. Correct archived
  behavior through a new active change.
- Keep `openspec/specs/` read-only outside a Phase 5 sync. `openspec-sync-specs` alone writes accepted deltas before the active change is archived.
- Re-entry stays in the bound session; never create a recovery session.
- Phase 3 implements reviewed scope: current-gate discoveries are corrections;
  other work is queued in the existing session.
- Record process friction at consolidation; change this skill only in a separate
  reviewed task.
