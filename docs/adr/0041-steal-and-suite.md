# Signed steals and reliable suite verification

R72 MAJOR-1 at `4d09abb` accepted a direct holder/epoch edit under an older human tag.
The tag already signed the original claim's exact tree, but verification compared only
the cumulative human-record digest. We retain that stable digest and verify subsequent
session transitions against the signed checkpoint. Binding the current claim directly into
that digest would invalidate legitimate agent handoff/take and require human signatures
for ordinary work transfers.

## Signature boundary and reproduction

`R75.steal` creates two real encrypted-key human tags, changes the clone identity to
`ATTACKER/bbbb`, commits/pushes only holder/epoch, and confirms origin tags did not change.
The unmodified packet returned `office-hours.input` and `land.stage`, exactly as R72 reported.
The regression requires `ci.approval` for both public commands and the explicit unsigned
transition diagnostic in the base-CI doctor row. Earlier fixture attempts stopped at Windows
`Filename too long` while creating/pushing the tag ref; those were not successful repros.
The isolated test Git defaults now enable `core.longpaths`, including bare-origin children.

The shared verifier reads first-parent session changes after the signed checkpoint, checks
its ancestry, and batches historical blobs through the existing snapshot helper. With no
human record it checks from creation, so omitting the human marker cannot skip verification.
An unchanged claim, release at the same epoch, and acquisition after release at epoch + 1
remain agent operations. A held-to-held change or epoch jump requires a new signed checkpoint.
The same pass rejects unrecorded stop clearing/replacement, drop/defer, and historical human
record edits even when their current markers were erased. Steal/signing still verifies the
previous record before publishing the new tag and session ref.

The existing automatic `approve-brief` → `scope-change` stop replacement is permitted: it
adds a human approval and cannot clear the stop. `R75.scope-change` first reproduced an
over-strict history refusal on that honest route, then proves scope approval still leads to
a separate Brief stop, agent advance still refuses, and only the next human approval proceeds.

## Human-only record audit

Enumerated from `stages.approve`, approval handlers/rules, `stages.drop`, `claim.start/take`,
`env.down`, and the tracker writer's field guards; these are distinct writer paths, not just
the five fields previously selected by `humanRecord`.

| Kind / writer | Authenticated representation and omission check | Observed regression / control |
|---|---|---|
| Brief approval / scope-change acceptance or rejection | Separate Brief tag binds text, revision and Answers; human authority receipt; old tree cannot approve replacement | `R62.brief-N1` and all 22 shell attack variants, `R72.authorities` |
| Answers to reserved/irreversible/credentials/external/stuck stops; policy approval/rejection; deferred resume | Answers + cumulative receipt; transition history additionally catches clearing a stop without writing an answer/receipt | `R75.records` reserved/deferred clear; `R72.C2`; `R72.authorities` |
| Raised repair cap / stuck approval | Cap differs from base config and receipt is signed; omission does not hide a direct cap edit | `R75.records` cap; existing stuck/escalation tests |
| Accepted risk / `approve --waive` | Entire waived finding including resolution plus Answers and receipt | `R75.records` waiver; `R72.C2`; `R72.records` |
| Non-Brief human gate stamps | Stage and complete human gate record | `R75.records` gate |
| `take --steal` | Signed checkpoint binds exact claim; subsequent claim history must follow release/take protocol | `R75.steal`, epoch-only and before-any-tag cases; `R75.claim` unsigned transfer control |
| `start --allow-overlap` | Signed Answers marker at creation; removal of an existing marker/receipt is caught by history | `R72.authorities`; marker-erasure control in `R75.claim` |
| Session drop/defer / `stages.drop` | Signed reason/receipt; history additionally catches state-only cancellation/defer without a marker | `R75.records` drop/defer; `R72.authorities` |
| Merge acceptance/rejection / land approval rule | Exact merge-tree tag and recursive human-record verification; rejection has Answers/receipt | `R62.authority`, `R62.signed-normal-ticket`, `R69.approve`, `R73.F-J` |
| `env down --rm --force` | Separate `adlc/force/<tree>` signature before destructive work; no persistent force flag to omit | `R72.authorities`, `policy.human-only: env --force` |
| Triage cancellation and tracker removal of blocker / `needs-review` | Tracker-owned data, not a session human record; human CLI guards remain, without a detached session tag | `R74.Q9`, all `policy.human-only` cases |

This verifies authenticated session records and permitted transitions, not the identity of
the process that wrote an otherwise valid unsigned handoff. A same-principal filesystem
writer can imitate an ordinary released-claim transfer. Likewise, marker-free fabricated
initial admission and direct edits to the independently trusted tracker cannot be inferred
from an absent session marker. R72's fabricated-overlap gap is not promoted to a proven
cryptographic guarantee here. Explicit unsigned mode keeps its documented accident profile.

The hook exception accepts only the exact `approve --help` / `drop --help` segment.
It does not exempt subsequent shell commands or arbitrary arguments containing `--help`.
`R75.hook-help` proves help succeeds and the matching human command still denies; the entire
existing wrapper/destructive-command deny matrix remains required.

## Previous full-run failures: exact causes

The raw JSON reports from ADRs 0039/0040 remain the evidence, rather than the fact a rerun
passed. None of the ten R74 failures was an observed race or order dependence. Nine were
deterministic stale assertions; their repairs were already in `4d09abb`.

| Run / test | Original output and classification | Fix carried into this pass |
|---|---|---|
| R74 `split.children-unblock-parent` | `land.command` on the helper's second verify advance; stale expectation | Shared lifecycle helper asserts review already reached land |
| R74 `live.merged-session-not-counted` | Same `land.command`; stale shared helper | Same helper correction |
| R74 `flow.ticket-to-landed` | Received 4 `policy.gate` during review, expected 0; stale expectation | Assert policy stop on review; retain human approval; batch gather/grill/plan and inspect returned stages |
| R74 `flow.evidence-ticket-done` | Same 4 `policy.gate`; stale expectation | Same correction and fewer CLI steps |
| R74 `flow.two-machines-handoff-then-land` | Same 4 `policy.gate`; stale expectation in this run | Same correction; real two-clone transfer/machine+epoch proof assertions retained |
| R74 `proof.fresh-worktree-next-env-up` | Received `adlc next t-1 --card`, expected build advance; stale NEXT assertion | Keep the stage-aware NEXT assertion already fixed at HEAD |
| R74 `update.respects-the-stuck-stop-after-two-reds` | Received `[0, undefined]`, expected `[4, human.wait]`; stale expectation | Update may succeed while retaining the exact stop; advance still refuses |
| R74 `update.respects-human-stop: reserved` | Received successful update/proof NEXT, expected refusal; stale expectation | Stop retention and corrected approval NEXT, already fixed at HEAD |
| R74 `update.respects-human-stop: deferred` | Same successful update vs expected refusal; stale expectation | Same retention/NEXT correction |
| R74 `R62.brief-N1: typed approval signs the Brief; computed environment names cannot sign its replacement` | Explicit `Test timed out in 240000ms`; load timeout, not an assertion failure | Shared real signed-started/replacement snapshots under `test/helpers/`; original typed-signature test plus five isolated attack groups, all 22 variants and per-attack unchanged-HEAD checks retained |
| R72 `readme.quickstart-literal-windows` | Shell signing failed after the first of two signatures consumed the single piped passphrase; fixture defect | Existing repeatable askpass fixture retained; literal published blocks still run |
| R72 `push-first.accepted-write-parks-concurrent-local-commit-and-warns` | Expected warning to contain `refs/adlc-stale`; real race: cached local tip missed an intervening product commit | Existing fresh local-ref read retained; paused real push / concurrent commit regression required |
| R72 `flow.two-machines-handoff-then-land` | Raw full JSON explicitly says `Test timed out in 240000ms`; load timeout | Batched gather/grill/plan; `advance --prove` instead of separate proof/advance; returned envelopes replace eight next calls; cleanup's returned status supplies done/null-wait; direct Brief import avoids unused repo snapshot setup. Set origin/HEAD once; serialize the independent heavy flows and retain duplicate merge-wait/soft-stop checks in the single-machine case. Real A/B proof/machine/epoch, transfer, pinned merge, archive and both removal assertions remain |

R72's later three-file reviewer rerun lost its exact failure line; its duration alone was
inconclusive. The preserved original full JSON supplies the explicit timeout above. No
timeout has been raised, no retry added, and no order-dependent defect has been established.
The existing README's 360-second override predates this pass and is unchanged.

The first new full run passed **1,153 / 0 failed / 1 live skip**, 90 files, npm exit 0,
3,672.04 seconds. Its case diagnostics exposed one permitted performance retry, so it is
not counted toward the stricter clean pair below. `hook.post-edit-nomatch-fast` first measured
a **588.338 ms median** against **300 ms**, then **288 ms** on retry. This was a timing
assertion, not a 240-second deadline or an observed logic race; the OS scheduling/scan cause
was not profiled. `m3-performance` and `m3fix-performance` repeated the same two twenty-sample
hook batches in four fresh worlds. They are now two tests sharing one warmed, read-only world
in `m3-performance`, retaining all four acceptance/review IDs in their titles. Every invocation
must still exit 0, each event still has twenty measured samples and a separate warm-up, and both
medians must remain below 300 ms. Four batches (84 hook CLI calls) become two (42 calls), plus
one real status warm-up. No retry or threshold is added; the duplicate weak `median > 0`
assertion is subsumed by the existing exit checks and the strict median bound. The deleted
file contains no remaining unique test behavior.

## Budget and verification

Core is **5,537 / 5,540**, with no increase to the ceiling. The transition verifier is
paid for by fixed Git argv / stage-input / budget / intake tables,
direct reuse of validated split-parent data, shared bundled package
metadata, and deletion of single-use tag-name/report wrappers. The original fetch/repository
argv are unchanged. Hook/setup metadata now imports the same bundled package manifest as CLI;
the layer guard explicitly permits only those three owners to import that data. No dependency
or source layer is added. Per-module ceilings are redistributed
to measured tens: approval 260; git 310; status 380; GitHub tracker 310. CLI retains its original
210-line module ceiling after preserving custom-tracker batching. Other ceilings
are unchanged. `DESIGN.md` and the budget test move together with this ADR.

An intermediate simplification experiment failed packet build because a proof-local `why`
name was redeclared; it was fully reverted, with no passing evidence attributed to that run.
Initial fast lane was 385 passes / 2 budget failures before simplification; it was not green.
The first focused security/hook run passed 77/77 before the later budget refactor and expanded
record audit; final-tree results are recorded below.

The next full run (`full2`) passed 1,151 tests, 89 files, 1 live skip, zero failures and
zero retries (3,568.08 seconds; npm exit 0). Hook medians were 283/291 ms and status over
100 branches took 1,464 ms / five Git invocations. Its frozen manifest stayed unchanged.
During the following run, manual review found that removing CLI's second snapshot call
lost batching for a non-default `tracker.branch`: configuration initially snapshots only
`adlc/tickets`. That following run (`full3`) was intentionally interrupted before any edit;
it is not passing evidence. `R75.tracker` reproduced an individual
`git show origin/custom/tickets:tickets/t-1.md`, then passed after restoring the original
post-configuration snapshot. The default snapshot was already memoized, so keeping the
call preserves both paths. This costs one of the four spare source lines, leaving three.
The fast lane caught the proposed 200-line CLI ceiling (201 measured); retaining the original
210-line module ceiling fixes that check without raising the 5,540-line core ceiling.
The earlier full pass is retained as evidence for that candidate, not counted as one of
the final consecutive pair. No source/test edits occur during either final full run.

`full4` passed 1,152 tests, 89 files, one live skip, zero failures/retries, npm exit 0
(3,544.69 seconds; 3,606.11 including wrapper/cleanup). Hook medians were 281/286 ms;
100-branch status took 1,449 ms / five Git invocations. The following `full5` hit the
explicit 240,000 ms deadline again in `flow.two-machines-handoff-then-land`
(240,019.87 ms observed), while the other flows passed. It was stopped after 364 reported
cases and that one failure, before any test-tree edit; the unfinished remainder is unverified
for that attempt. The earlier reductions were therefore insufficient under suite load.

The final flow repair removes five further explicit CLI calls across the three cases:
each uses the status already returned by `env down --rm`, and the two-machine case no
longer repeats the human-status and soft-stop/unchanged-HEAD checks that the single-machine
case still asserts. It still exercises real human merge, pinned merge argv, one archive,
machine/epoch proof and removal on both machines; both removal results must now be true.
One `remote set-head` avoids repeated `ls-remote` discovery on the fresh primary clone.
The three independent worlds now run serially within the file, preventing three full flows
from competing with each other as well as the other workers. This changes scheduling, not
shared state or dependencies between cases. A copied fixture would contain stale committed
SSH paths, so the two-machine world remains fresh. No setup was moved off its test clock,
and the 240-second limit is unchanged. Targeted final flows passed 3/3: 69.65, 53.91 and
86.70 seconds; the full-suite pair below is the required load verification.

## Final verification

`npm run check` passed format (190 files), lint and types (146 files). The final fast lane
passed **387/387**. Targeted final flows passed **3/3**; the final packed-bin smoke passed
init, ticket new, start and next from an offline-installed tarball. The exact steal and help
tests were first observed red before their fixes. The custom-tracker regression was also
observed red, then green, as recorded above.

Two consecutive complete runs on the final frozen source/test tree used
`npm test -- --maxWorkers=3 --maxConcurrency=2`, with default/JSON and per-case evidence
reporters. Every permitted performance retry was counted explicitly; neither run needed one.

| Run | Files passed | Tests passed | Live skip | Failures | Retries | npm exit | Vitest seconds |
|---|---:|---:|---:|---:|---:|---:|---:|
| `full6` | 89 | 1,152 | 1 | 0 | 0 | 0 | 3,605.85 |
| `full7` | 89 | 1,152 | 1 | 0 | 0 | 0 | 3,649.07 |

The outer foreground commands took 3,669.85 and 3,711.34 seconds including wrapper/cleanup.
SHA-256 manifests of `src`, `templates`, `test`, package manifests, Vite config and TypeScript
config matched before and after both runs. No source or test edits occurred between them.
The one skipped case is `live.github-land: real gh replies parse`; live GitHub is unverified.
All thirteen prior failing paths in the cause table passed in both case ledgers. The Brief
test and all five attack groups stayed below 58.33 seconds. The two-machine flow took
144.34 / 138.56 seconds, with machine/epoch and both real removal results asserted.

Post-/pre-tool medians were 285/287 ms in `full6` and 283/296 ms in `full7`, below the
unchanged 300 ms limit. Status over 100 branches took 1,468 / 1,156 ms and five Git invocations
in each run. No timeout, retry allowance or performance threshold was increased.

Evidence is retained under
`C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/fix75-home/isolated-1794597923678/`:
`full6.log`, `full7.log`, their JSON reports and `*-cases.jsonl` ledgers,
`clean-flow-full-results.json`, and `frozen-flow-files.json`. Earlier failed/interrupted
attempts and red/green targeted logs remain separate from these final passes.

All commands are foreground; HOME, USERPROFILE and GIT_CONFIG_GLOBAL are isolated under the
requested `fix75-home` scratch root before credential/configuration subprocesses. No project
push, `.claude/` or `.agents/` edit, or reviewer report is part of this change.
Spark's separately committed `r74-reverify-spark.md` targets `4d09abb`; it is excluded from
this implementation commit.
