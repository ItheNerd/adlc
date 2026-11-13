# ADR 0032: Parity pass as built (R64–R66)

Status: implemented and verified locally; independent benchmark and review remain separate.
Binding contract: ADR 0031, R64/R65/R66, and the unchanged SSH approval authority in ADR 0030.
No new dependency, command, problem id, lifecycle stage or import layer is introduced.

## Delivered items and measured lines

Nonblank runtime deltas are allocated once across shared modules. Example sizes are complete
scripts, counted separately from core. Prose deltas count shipped card lines. Tests below were
checked against existing coverage first; existing unit, hook and onboarding files were extended.

| Item | Disposition | Core delta | Example / prose / data lines | Acceptance evidence |
|---|---|---:|---|---|
| G1 | Built, host wave example | 0 | 81 example | `wave.two-sessions-stop-only-affected`, `wave.resume-from-published-state`; packed CLI, two disjoint tickets, one queued chain, restart from published state |
| G2 | Built, existing gate protocol and provider example | 39 | 75 example | `usage.pause-carries-retry-after`, `usage.status-ready-shows-pause`, `usage.malformed-gate-queues`, `usage.provider-record-check`; legacy success, malformed output, reset ISO, stale snapshot |
| G3 | Built, names-only env audit | 26 | one doctor data row | `config.env-required`, `doctor.env-keys-present-empty-missing`, `doctor.env-keys-hide-values`; first existing file wins, fallback and secret non-disclosure |
| G4 | Built, project-owned browser verification | 0 | 96 example | `browsercheck.runnable-binds-screenshot-and-console`, `browsercheck.compare-needs-five-samples`; offline Chromium fixture, correct/incorrect result, screenshot, console, CDP metrics and close |
| G5 | Built, deterministic HTML projection | 40 | 43 template | `status.html-renders-stages-and-gates`, `status.html-escapes-facts`, `status.html-no-tokens-left`; normal rows and metrics, literal token-like facts, empty state, raw stdout and JSON envelope |
| G6 | Built, derived latency | 0 | 69 example | `latency.derives-verify-to-ci-from-facts`; running/empty checks skipped, verify-to-CI, CI runtime, stage gaps and skew clamp |
| G7 | Built, exact payback | 0 | 63 example | `payback.edges-at-3-and-12-months`, `payback.weights-confidence`; exact rational arithmetic, boundary verdicts, unknown confidence and zero value |
| G8 | Built, assertion on existing ladder | 0 | 0 prose | `cards.r56-lines`; no duplicate ladder instruction |
| G9 | Built, ordinary-language questions | 0 | 3 prose, shared with R66 restore 2 | `cards.r56-lines`; grill and office-hours, recommended option first, settled choice and next gap |
| G10 | Built, literal accident guards | 0 | 6 deny rows | `hook.deny.rm-rf-outside`, `hook.deny.git-reset-hard`, `hook.deny.git-clean-force`, `hook.deny.remove-item-recurse-force`, `hook.deny.terraform-destroy`, `hook.deny.kubectl-delete`; git-status positive controls |
| Usability | Built, batch/resume/prove/start/remove | 40 | 0 | `advance.batch-brief-evidence-decisions`, `advance.batch-resume-after-approve`, `advance.batch-stops-at-first-failure`, `advance.prove-runs-selection-then-gate`, `ticket.new-start-folds-start`, `land.rm-removes-clean-worktree`, `land.no-double-run-after-push`, `usability.s1-at-most-18-commands` |
| R66 restores 3–5 | Built, challenger/decision roles/checkpoints | 0 | 4 prose | `cards.r56-lines`; fresh challenger, cited material-call roles, reversible tie break, scope/secrets diff inspection |

Core grows from **5,199 to 5,344** nonblank lines, net **145**, below R64's **5,350**.
Examples total **384**, outside core; shipped agent prose totals **270 / 900**.
All module ceilings in DESIGN §11 and `budget.test.ts` are measured sizes rounded up to ten.
The problem catalogue remains unchanged at its existing 303-line ceiling.

| Core module | Before | After | Rounded cap |
|---|---:|---:|---:|
| claim | 265 | 272 | 280 |
| cli | 190 | 195 | 200 |
| config | 200 | 201 | 210 |
| contracts | 404 | 432 | 440 |
| land | 355 | 366 | 370 |
| setup | 515 | 540 | 540 |
| stages | 540 | 564 | 570 |
| status | 363 | 405 | 410 |
| tracker/index | 78 | 80 | 80 |

`env.down` and `proof.runProof` expose existing behavior to their higher-layer callers; their
module sizes do not grow. CLI composition folds ticket creation into the existing start owner
without adding an upward tracker import. The shared raw-output path preserves the hook protocol
even when `--json` is supplied; R62's existing hook regression caught and verified that boundary.
Unfilled report tokens fail in a pure contract helper with exit 1; user text containing braces
is escaped as data. Stage batch errors retain their gate id and show all four expected shapes. Two or more recognized stage keys select batching; single-stage envelopes retain their strict schema errors, and single-stage input at build remains refused. Card assertions extend `test/guides-unit.test.ts` rather than creating a duplicate `test/cards.test.ts` (R65).

The post-push regression reaches the merge stop in one land invocation on this R62 baseline;
no additional stale-session workaround was needed. Cleanup uses the existing removal helper,
after merge, from the primary checkout, preserving its dirty/unpushed/link/disposable safeguards.

## Command-count evidence and independent benchmark boundary

The S1 transcript test counts every explicitly issued CLI and git command, including separate
`git add`, `git commit`, `git push` calls. Editor file writes and one-time fixture setup are
excluded; internal CLI spawns are not extra commands (R66). Its 17 commands are:

1. ticket new --start
2. advance --input packet (Brief stop)
3. approve Brief
4. git add plan
5. git commit plan
6. git push plan
7. advance --input same packet (gather, grill, plan)
8. git add implementation
9. git commit implementation
10. git push implementation
11. advance --prove
12. review
13. advance verify
14. land (merge stop)
15. approve merge
16. land --rm
17. status --sync (assert done)

| Ticket | Before, binding benchmark | After observed here |
|---|---:|---|
| S1 | 24 (ADR 0031; RESULTS §E; §C abbreviates this as 23) | 17, measured full shortcut transcript |
| S2 | 22 | Independent benchmark re-run pending |
| S3 | 9 | Independent benchmark re-run pending; wave parity tested separately |
| S4 | 12 | Independent benchmark re-run pending |
| S5 | 11 | Independent benchmark re-run pending |
| S6 | 22 | Independent benchmark re-run pending |
| S7 | 27 | Independent benchmark re-run pending |

The S1 fixture explicitly uses the existing unsigned test profile with local bare origin and
stubbed GitHub; it does not measure signing-key prompts or hosted witness reruns. Signed approval
regressions remain in the full suite. Do not infer an S1–S7 aggregate, cross-tool win or production
wall-time improvement from this test. R64 assigns that re-run and its honesty audit independently.
RESULTS.md is preserved as the historical baseline.

## Deliberately not built

All G1–G10 ship. ADR 0031's cuts remain: no prose trimming for cost parity, provider-specific
rate-limit parser, diagram-layout audit, stored PR time blob/backfill, `next --do` agent runner,
or core wave scheduler. R66 restore 1 (default owner-skill guides) and optional restore 6
(split evidence inheritance) are not built. No sdlc-loop prose or sub-skills were copied.
Cards express judgement; printing them is not proof an agent followed them. Literal shell
patterns remain accident guards; signed tags and base-owned CI remain the approval authority.

## Verification ledger

Every implementation slice had an observed failing test before its change. G8 already existed;
its assertion was folded into the existing card test. No test was pruned or weakened. The fast
lane passed **335** checks; the focused seven-file run passed **38** checks in **162.88 s**.
The env-key and usage-gate packed tests also passed in the focused onboarding/admission run.
Contributor check, lint and typecheck passed before the final full run.

One full run: `npm test -- --maxWorkers=3 --reporter=default --reporter=json --outputFile=C:/Users/Jay/AppData/Local/Temp/adlc-parity-full.json`.
It completed **79 files / 988 cases in 2,408.04 s**: initially 983 passed, four failed and one deliberate live-GitHub skip.
There were no timeouts. The four failures were resolved with observed passing focused reruns:

| Failure | Root cause and disposition | Final proof |
|---|---|---|
| `refusal.readable-input` | New regression: single-stage unknown fields were classified as a batch. Preserve the original stage schema/id. | Existing assertion passes unchanged. |
| `build.refuses-input-unticked-tasks-dirty-tree-and-file-count` | New regression: a lone passed-stage scope was accepted as a batch. Only multi-stage packets select batch replay. | Existing assertion passes unchanged; batch/resume and S1 still pass. |
| `gate.nonzero-exit-7-nothing-stored` | Fixture mismatch with the new protocol: generic agent stub prints non-JSON stdout on retry. Explicit empty-stdout success models a valid legacy provider. | Every original no-write/storage/call-count assertion remains; retry passes. |
| `hook.allows-ordinary-commands` | Intentional G10 contract change: forced `git clean -fdx dist` is now forbidden. Retain the control count with `git clean -ndx dist`, and test the forced scoped variant in the deny table. | Ordinary control and destructive deny tests pass. |

The focused recheck passed **30 executed cases across seven files in 144.62 s**. Its filtered skips
do not replace full-run passes. Case audit: **987 passed, one deliberate skip, zero unresolved**, all
79 current test files accounted for. Additional red/green assertions cover exit 10 with textual
stdout and an offline latency fixture whose PR has no checks entry; it never falls back to live gh.
The final fast lane passed **335** cases.

Performance passed unchanged limits: status/100 branches **1,210 ms, five Git calls**;
20-sample hook measurements passed and single no-match post/pre calls were **285/287 ms**.
All seven R62 signed-approval tests and the literal Windows README quickstart passed.
Reports and case audit remain in the OS temp directory as `adlc-parity-full.json`,
`adlc-parity-recheck.json`, `adlc-parity-targeted.json`, `adlc-parity-case-audit.json`.
Final contributor checks passed on the final source: `npm run check`, `npm run lint`,
`npm run fmt -- --check`, `npm run typecheck`, `npm run build`, and generated command-table check.
`npm run pack` and `npm run smoke:packed-bin` passed: installed Windows bin, LF shebang,
zero install-time dependencies, fresh init/ticket/start/next. Retained smoke directory:
`C:/Users/Jay/AppData/Local/Temp/adlc-packed-cahJyJ`; tarball shasum
`e2edf99d77a60ebb1bcca3ef3688bab0daabe0e6`.
The ordinary-command control keeps every original case, replacing only the now-forbidden
forced clean with its safe dry-run form; the forced scoped clean remains explicitly denied. No repository push is authorized or performed. Live browser, providers,
hosted GitHub, Node 24, Linux/macOS and the independent benchmark/review are not claimed here.

Examples and their offline tests are committed separately as `38b0e8f`; runtime, cards, data,
regressions and this specification/verification record form the following parity commit.
