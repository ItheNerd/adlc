# Phase 4 — Verify

## Milestone path

1. Verify the bound active OpenSpec change against its implementation and run
   focused and affected checks. Evaluate review axes or routes selected by the
   milestone's delivered state.
2. Run the required combined Architecture and Simplicity route from
   [dependency-overlays.md](dependency-overlays.md#architecture-and-simplicity-review)
   against the delivered milestone and affected modules.
3. Consolidate findings, apply accepted blocking corrections as one batch, and
   rerun each invalidated proof or route until it has no blocker.
4. Record the result in the milestone ledger. Reserve the clean full repository
   gate, full E2E suite, and other long-running suites for main Phase 4.

**Gate:** the active change and Architecture and Simplicity result have no
unresolved blocking finding; milestone tasks and focused proof agree; the
latest authoritative architecture report communicates `All Good` or its
unambiguous equivalent for the milestone scope; the change is ready for
milestone Phase 5.

## Main loop

1. After delivery and every already-known accepted repair, define the candidate
   as committed `fixedPoint...HEAD` plus staged, unstaged, and non-ignored
   untracked content. Capture it without changing the index or refs.
2. Use one reviewer dispatch reporting each axis: **Standards**, **Spec**, and
   required **Architecture and Simplicity**, plus selected Phase 4 routes against
   that candidate. Keep the axes distinct in the report. Standards applies
   repository rules with Engineering Principles and Ponytail as lenses; Spec
   compares the candidate with VISION and authoritative outcomes; Architecture and Simplicity runs the combined
   route from
   [dependency-overlays.md](dependency-overlays.md#architecture-and-simplicity-review).
   When selected, `code-review` supplies Standards and Spec through its overlay;
   evaluate both in the same reviewer dispatch, retaining distinct reports,
   instead of its parallel subagents. Do not duplicate them or use it to replace
   Architecture and Simplicity.
3. Consolidate findings before editing. Apply the severity rule from
   [review-plan.md](review-plan.md) and the correction rule from `SKILL.md`;
   implement accepted blocking findings as one coherent repair batch and defer
   optional suggestions with their required disposition.
4. After a repair batch, recapture the candidate and use one recheck dispatch
   scoped to the repair diff, covering each invalidated axis or selected route
   until it has no unresolved blocker. Keep the axes distinct in the report.
5. After accepted review repairs are complete, run the full repository gate only
   when the session's verification policy selects it; otherwise run the targeted
   ledger defined in session preferences. Use real dependencies where behavior
   requires them and append the observed results to the current ledger as session
   proof.
6. Persist the batched findings, dispositions, and proof, then apply the
   bookkeeping closure below. A later semantic change reruns affected axes and
   repeats the full repository gate only when it could affect command proof.
   Diagnose transient environment failures narrowly, retry proportionately, and
   retain unrelated valid proof.

## Bookkeeping closure

After the candidate passes, inspect each batch of derived coordination writes
once. Review dispositions, ledger rows, report or checkpoint metadata, phase
history, and PLAN's derived phase or frontier preserve review and command proof
when this check confirms no other meaning changed. Validate their local format
and links; this is not another review pass.

VISION, approved requirements or design, issue product decisions, PLAN outcome,
ordering or dependencies, OpenSpec behavior or load-bearing design, main specs,
code, tests, configuration, schemas, and contracts are semantic. Any change to
them enters the correction rule; never classify a whole file as bookkeeping.

**Gate:** VISION, requirements, code, tests, docs, and active artifacts agree;
Standards, Spec, Architecture and Simplicity, and every selected route have no
unresolved blocking finding; the ledger contains applicable valid clean proof
for the session-selected full gate or targeted ledger; the latest authoritative
architecture report communicates
`All Good` or its unambiguous equivalent for the complete captured candidate;
main specs remain frozen.
