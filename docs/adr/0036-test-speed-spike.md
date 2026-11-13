# ADR 0036: R68 measured Git reads and an opt-in CLI harness

- Date: 2026-11-13
- Status: measured spike; adopt the immutable Git-read cache, retain the VM runner as an opt-in pilot.
- Base: `8b369722e24db4cd0b0642f895a6823ca177e09e` (`bootstrap`), isolated worktree on `spike/test-speed`.

## Scope and method

R68 asks whether fewer Git processes and fewer Node startups improve the suite without
weakening its guards. This branch does not include the concurrent R67 consolidation work.
The reference audits are [test-value](../reviews/test-value.md) and
[final-sol](../reviews/final-sol.md); earlier process and fixture improvements are recorded
in [ADR 0005](0005-fast-suite-and-guardrails.md) and
[ADR 0017](0017-suite-speed-2.md).

All commands ran in the foreground. Installation began with `npm ci --ignore-scripts`.
Credential, signing and Git configuration operations received fresh HOME, USERPROFILE and
GIT_CONFIG_GLOBAL paths under the requested `scratchpad/spike-home` parent. Fixtures used
short temporary paths, direct Git for Windows, local bare origins and PATH stubs. No live
GitHub or SSH service was contacted, and nothing was pushed.

The optional `ADLC_TEST_TRACE`/`ADLC_SPIKE_DETAILS` trace records commands and Git trace2
events. The env-gated `test/stubs/spike-trace.mjs` preload records Node and child-process
start/close events only with `ADLC_SPIKE_SPAWNS` set. It is test code, excluded from the
published package. `scripts/test-speed-report.mjs` correlates trace2 process IDs with the
spawn ledger. Direct counts mean processes the CLI starts; physical Git counts additionally
include transports and Git invoked inside stubs. The time attributed to Git is the union
of its overlapping child intervals within each CLI call, rather than their sum.
The startup fraction is the sum of time before each correlated packed call's first child divided by
summed correlated CLI elapsed time: startup plus module loading and pre-child setup, not CPU time or
a disjoint partition of concurrent suite wall time. The isolated `--version` pair separately
measures the runner overhead with no Git child.

The initial six-file baseline used three workers and three concurrent cases. Later controls
hit shared-machine contention: one was stopped after another checkout's full suite was
observed; a second completed in 1,150.77 s with 108 passes and four 240 s timeouts (three
flows and the UI-review case). These are failed controls, excluded from speed claims.
The final pair fixes three workers and one case per worker, retaining every assertion and
the original 240 s deadlines. The product-only ticket-flow pair uses one worker, one case,
the same tracing and immutable before/after packed artifacts. Sequential measurements
control settings and the machine, but cannot eliminate changing external load.

An additional attempted control was aborted after its UI case timed out. The requested
`--maxConcurrency=1` was ineffective: this Vitest version's `PROJECT_CLI_OVERRIDES` does
not include maxConcurrency, so inherited project settings kept three cases. A temporary
three-case overlap probe passed 3/3 with the configuration set to one, but failed 2/3 with
configuration three plus the CLI flag one. The probe was removed. The committed
`ADLC_TEST_CONCURRENCY` configuration override preserves the default of three and reaches
both projects; final measurements and full verification set it to one. No deadline was raised.
The final harness pair measures only the five converted files; the native flow is measured
separately, avoiding unchanged flow work in the harness comparison.

## Product change

The trace shows repeated successful `rev-parse --verify <full SHA>` and
`show <full SHA>:<path>` reads after the existing ref/object batch. `Git.tip` and `Git.show`
now retain these successful immutable reads in their existing per-instance maps. There is
no extra process, dependency, module, CLI flag or persistent cache. Missing reads are retried;
HEAD and unbatched symbolic refs are not newly memoized. Ref writes already change the map's
SHA pointer, so the next object key selects the new content. Fetch clears all three caches
before reading, including on failure. A new repository invocation starts with empty maps.
Git replacement objects remain disabled.

The largest repeated immutable read is landing's task document at the same SHA, read six
times before the change; two post-archive paths are each read twice. The same proof SHA is
resolved three times in landing and twice in the verify advance. Repeated HEAD/status/diff
reads also exist, but several straddle checks, archive writes or authority decisions. They
remain fresh; the spike does not cache mutable state to chase a larger percentage. Remote
Git inside the GitHub stub remains outside the product cache.

`infra.git-cache` drives real Git to verify reused SHA reads, repeated negative reads,
changed HEAD and named-ref contents after writes, fetch invalidation and a fresh instance.
Compacting the existing fetch reset offsets the two cache writes: runtime remains
5,350 nonblank lines, with no budget or layer change. No guard was removed or reordered.

## Product measurements

The serial `flow.ticket-to-landed` pair executes the same change ticket, including human
approvals, environment checks, stubbed GitHub merge and archive, and final cleanup. Its 27
CLI calls are isolated from the shared snapshot preamble by the test label. Counts below
are direct CLI spawns; gh counts are identical before/after.

| Command / stage | Git before | Git after | gh each |
| --- | ---: | ---: | ---: |
| `ticket new` | 11 | 11 | 0 |
| `start` | 16 | 16 | 0 |
| `next`, each of seven stages | 5 | 5 | 0 |
| `advance`, office-hours (human approval requested) | 16 | 16 | 0 |
| `advance`, gather | 18 | 18 | 0 |
| `advance`, grill | 17 | 17 | 0 |
| `advance`, plan | 18 | 18 | 0 |
| `advance`, build | 26 | 26 | 0 |
| `advance`, verify (human gate requested) | 31 | 30 | 0 |
| `proof` | 23 | 23 | 0 |
| `review --stage code` | 19 | 19 | 0 |
| `land` (merge approval requested) | 65 | 57 | 9 |
| `approve`, brief / verify, each | 19 | 19 | 0 |
| `approve`, merge | 19 | 17 | 5 |
| `status --human`, waiting / done, each | 5 | 5 | 3 / 1 |
| `status --sync` | 6 | 6 | 0 |
| `env up` / `env down` / `env down --rm` | 12 / 6 / 11 | 12 / 6 / 11 | 0 |
| **Whole flow** | **397** | **386** | **18** |

The whole flow saves eleven direct Git processes (2.77%); landing saves eight (12.31%).
Including Git transports and Git inside stubs, the flow is **537 → 526** processes;
landing is **82 → 74**. Shared fixture construction and test-helper Git are outside these
command counts. The flow case itself includes its world construction and helper commits.
Its measured wall time is **232.650 → 233.166 s**, a 0.22% increase: no demonstrated
wall-time gain from this single loaded pair. Both passed the unchanged 240 s limit.

## Harness change and limits

`helpers/in-process.ts` runs the installed packed package in a fresh VM module graph for
each `main(argv, env, cwd, bin, input)` call. It captures stdout, stderr and exit status;
only immutable bundle source text is shared. A checked entry marker awaits the CLI's
existing asynchronous main function; a changed bundle shape fails loudly. Private process
argv, environment, streams, exit code and working directory belong to the invocation.
Private path resolution follows that working directory. Packed chunks are linked together
before evaluation to handle overlapping dynamic imports.

The opt-in adapter converts five slow audit files: `m1`, `m1-review`, `m2-fixes`,
`m2-admission` and `m3-review`. Default runs remain packed processes, preserving Q5.
Within the pilot, hooks, init, interactive approval, `--spawn`, explicit Node preloads and
every `runUntil` stay native. Named process coverage remains `smoke:packed-bin`,
`signed-approvals`, `r62-hardening`, `m3-hooks`, `m3-performance`, `proc` and `infra.stubs`.
The two new harness cases compare native/VM results and exercise sequential and overlapping
calls with different cwd, authority, formats and exit statuses, asserting host state unchanged.

A Windows bug was found during the spike: cross-spawn's inherited `process.chdir` changed
the real worker cwd. The harness now implements cwd/chdir privately. The regression drives
overlapping real Git reads and an actual configured Node check which prints its cwd, then
compares native and VM output. This was fixed before the final measurements.

Node's VM module API is experimental. The memory probe uses forced collection and records
retained heap/RSS; fresh module state does not imply reclaimed contexts. The pilot also
does not establish general process cancellation or detached-child isolation. These lifecycle
and memory limits, and the small observed startup share, rule out making it the default in
this spike. No public runtime `main` API or broad source refactor is justified here.

All twenty packed JavaScript files in the measured candidate match the verification build
byte-for-byte (SHA-256 receipts accompany the results). The measurement artifact was kept
immutable while the mutation campaign rebuilt a separate `dist/`.

## Harness measurements

The five-file pair passes **109/109** in each mode. Reported file times include shared
beforeAll setup; the JSON assertion window excludes that setup. Seconds:

| File | Packed file | VM file | Packed assertion window | VM assertion window |
| --- | ---: | ---: | ---: | ---: |
| m1 | 587.256 | 1,017.853 | 489.372 | 888.374 |
| m1-review | 286.005 | 417.463 | 285.998 | 417.446 |
| m2-fixes | 576.078 | 685.316 | 576.068 | 685.294 |
| m2-admission | 639.811 | 1,077.152 | 541.934 | 947.554 |
| m3-review | 619.214 | 1,063.662 | 521.339 | 934.082 |
| Sum | 2,708.364 | 4,261.446 | 2,414.711 | 3,872.750 |

The parallel group wall is **1,164.97 → 1,705.56 s** (+46.40%). The aggregate assertion
window ratio is **1.603815**. The native half overlaps focused work and then a quieter
interval; the VM half overlaps another checkout's full suite (two file workers). These
are observed same-machine results with fixed local settings, **not a controlled causal
estimate of VM overhead**. The pilot demonstrates correctness and no observed speedup;
it cannot separate runner cost from changing external load.

Of 447 native CLI trace rows, 422 correlate with process accounting. Within those calls,
**5.91%** of elapsed time precedes the first child, and **82.75%** is covered by Git-child
intervals; median pre-child time is **227 ms**. Unmatched traces are excluded, and nested
CLI calls are not double-counted. This is a CLI cost breakdown, not a disjoint partition
of concurrent group wall time. Startup does not dominate.

Twenty alternating measured `--version` trials per mode, after four warmups, give median
**292.420 ms packed → 66.280 ms VM** (77.33% less runner time). After forced collections,
heap is **21.862 → 71.720 MB**, retaining **49.858 MB** across twenty VM calls; RSS is
**98.640 → 180.519 MB**. These are decimal MB, not a claim of unbounded leakage. The VM
pilot workers were approximately 291–320 MiB resident in one mid-run sample. A lower
startup microbenchmark is insufficient evidence for a full-suite rollout.

## Mutation method

The exact 120 first-order operators are frozen in
[r68-mutants.json](../reviews/r68-mutants.json), including original edits/selections and
eight equivalent anchors updated for the current source layout. Serial execution records
test names and SHA-256 before/restoration hashes. Build errors, missing anchors, zero-test
selections and timeouts never count as kills. Every applicable edit was restored byte-for-byte.

The five converted files cover twelve operators: CT02, CT05, SE05, CL06, GI01, GI05,
GI07, ST05, ST06, CC01, CC03 and MD03. Their packed baseline kills eleven; CT02 survives.
The final in-process rerun also kills **11/12 (91.67%)**, with only CT02 surviving:
the converted-file kill rate does not drop. Both runners build fresh mutant-specific snapshots.
The full current campaign kills 111 of 113 applicable operators (98.23%); CT02 and SE04
are the same two inherited survivors. Seven historical attestation/token-parser operators
are absent before this spike: RV01, RV02, RV04, HO05, HO06, HO09 and HO10. They are obsolete,
not equivalent mutants and not credited kills. Thus this is not a claim of 120 runnable
operators or of meeting a rounded 98.3% threshold by counting retired guards.

Three selections required existing-test rechecks: HO07 needed a configured-deny case rather
than built-in denies; LA02's covering case moved; CC02's narrow matcher selected no tests.
All three were killed by the recorded existing selections. GI07 fails through the missing
refusal object, as it did in the reference campaign; its unmutated carrier passes.

An initial MD03 probe reused unmutated fixture snapshots and masked the fingerprint change.
Rebuilding snapshots with each mutant kills it in both runners. Snapshot reuse across
different fingerprint implementations is unsafe; the committed mutation driver always
uses fresh run directories. No assertions or covering tests were deleted to obtain speed.

## Full-suite projection

The complete native contributor command takes **3,956.210 s (65.94 min)** including npm
startup and cleanup; Vitest reports **3,907.24 s**. The following is a time-only model for
converting the other eligible e2e files, not a full-suite VM execution:

`T = F + P × ((1 − f) + f × r)`

- `P = 3,779.088 s`: first-to-last parallel assertion window in the full native report.
- `F = 177.122 s`: the remaining command wall, retaining the timed lane and cleanup.
- `f = 0.919558`: eligible share of summed parallel file assertion windows. Unit and
  infrastructure files, guardrail/budget/layer/baseline checks, signing, human-only and
  security suites, hooks, Windows process checks and the literal README stay native.
- `r = 1.603815`: the five-file VM/native assertion-window ratio measured above.

This gives **6,054.523 s (100.91 min)**. The loaded pilot therefore provides no evidence
for a faster full suite. Scheduling, fixture sharing and unequal external load prevent
treating this number as a causal forecast or a validated regression estimate.

An optimistic startup scenario scales only the measured 5.91% pre-child share by the
`--version` ratio: `r = 1 − 0.059089912 × (1 − 66.28 / 292.4199) = 0.954303`.
Keeping the same fixed costs gives **3,797.411 s (63.29 min)**, about 2.65 min below the
native command. This assumes pre-child work scales like `--version`; some of it is setup,
and remaining native calls further limit savings. Neither estimate establishes memory
feasibility for thousands of fresh VM graphs. The fixed-file selection and all inputs are
recorded in the results JSON for reproduction.

## Final verification

All contributor commands completed in the foreground with exit zero. The full run used
PowerShell `$env:ADLC_TEST_CONCURRENCY='1'`, packed mode, and no measurement preloads:

| Command | Observed result |
| --- | --- |
| `npm ci --ignore-scripts` | Passed first, before implementation |
| `npm run check` | Formatting, lint and types passed, no warnings |
| `npm run lint` | Passed |
| `npm run fmt -- --check` | Passed (after `npm run fmt`) |
| `npm run typecheck` | Passed |
| `npm run test:fast` | 385/385, 13 files |
| `npm test -- --maxWorkers=3 --maxConcurrency=1` | 1,067 passed, one live GitHub skip, 84 files |
| `npm run build` | Passed; all twenty JS hashes equal the measured candidate |
| `npm run pack` | Passed, including its build |
| `npm run smoke:packed-bin` | Passed: offline installed tarball, real Windows `.cmd`, init → ticket → start → next |

The full run started only after the other checkout's full run exited. The existing
`hook.post-edit-nomatch-fast` timing test used **one configured retry** before passing;
no retry policy or deadline was changed. The live GitHub case is unverified, not a passing
live integration. The new Git-cache case and both serial/concurrent VM-isolation cases
pass in the complete full run. No test was deleted or assertion relaxed by this spike.

Final review hardened only the standalone mutation driver: it pre-seeds each report with
null, excludes runner errors/signals and non-test exit codes, and records the process result.
Six black-box runner probes pass (survivor, assertion kill, test timeout, runner error,
stale report and output-buffer failure), each restoring its disposable subject byte-for-byte.
Formatting, check, lint and typecheck passed again afterward. The runtime and test harness
were unchanged after the full run; all twenty package hashes still match the measured artifact.
One discarded probe assumed Windows self-SIGTERM exposes a signal; it instead reported exit 1
without a signal. An out-of-band termination after a completed failure report cannot always
be distinguished from test exit 1 on Windows. This is not claimed as a classified failure;
the recorded campaign used completed Vitest reports and had no such termination.

## Recommendation

Adopt partly: the two immutable-read cache writes have bounded scope, observable freshness
coverage and no net runtime growth. Keep the five-file VM pilot opt-in. Startup is a small
share of this Windows workload, while Git creation and transport dominate; a general VM
rollout needs memory and lifecycle work and independent review before changing Q5 or the
suite default. Do not extrapolate an isolated `--version` improvement to the entire suite.

Raw local receipts are under ignored `.spike/`; portable measurements and mutation outcomes
are retained in [r68-speed-results.json](../reviews/r68-speed-results.json). Linux, macOS,
Node 24 and hosted CI were not exercised by this Windows spike.
Independent review of this spike has not been performed; this ADR reports implementation
and test evidence for the coordinating agent's review.
