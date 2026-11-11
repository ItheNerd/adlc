# ADR 0017: Suite back under eight minutes; fast lane; console windows traced to `spawnDetached`

- Date: 2026-11-11
- Status: accepted for the test infrastructure. No `src/` change; one `src/` fix is described
  for its owner (console windows, below).
- Merged into `bootstrap` on 2026-11-12 with two amendments, marked "At the merge" below.

## Measured before

31 files, 519 tests, 3 workers x 2 tests: 1,760 to 1,830 s on a quiet machine (owner's figure);
2,376 s in this session with three other builds running (the "Before" column below).

A trace of every process the helpers start (`ADLC_TEST_TRACE`, new) over a whole run:

| What                              |     Before |      After |
| --------------------------------- | ---------: | ---------: |
| CLI steps                         |      1,128 |      1,007 |
| git processes inside those steps  |     24,648 |     19,656 |
| git processes started by helpers  |      2,015 |      1,113 |
| git launcher processes on Windows | one per git |       none |

CLI steps were 92% of the traced time; `ticket new` (189), `start` (150) and `advance` (207)
were half of them. Nothing slept: the time is process creation, 60 ms per git process alone
and 120 ms at twelve at once on this machine, under real-time antivirus scanning.

## Decisions

1. **Direct git on Windows.** `Git\cmd\git.exe`, the one on a normal PATH, is a launcher that
   starts `mingw64\bin\git.exe`: two processes per call (194 ms against 100 ms measured under
   the same load). `test/helpers/global.ts` puts `mingw64\bin` first on PATH for the run.
   `ADLC_TEST_GIT_LAUNCHER=1` keeps the launcher.
2. **No git housekeeping in test repos.** `maintenance.auto=false`, `receive.autogc=false`,
   `gc.auto=0` through `GIT_CONFIG_*` in `vite.config.ts`. Every fetch and every push started a
   detached `git maintenance run --auto` that has nothing to do in a ten-commit repo. A
   read-only step in a copied world (item 4, `origin/HEAD` known) went from 12 git processes
   to 9, a writing step from about 25 to 22.
3. **More stages as snapshots** (`test/helpers/repo.ts`): `verify` and `land` join the M1
   stages, built once per run by the real CLI (proof, `advance`, attested review, `advance`).
   `ready()` in `test/m4-ready.ts` copies `land` when a test asks for nothing before the gates;
   with `config`, `brief`, `before` or `review` it runs every step as before. `verified()` in
   `test/m3-review.test.ts` copies `verify`.
4. **Worlds as snapshots** (`test/helpers/machine.ts`). A `world()` whose committed config does
   not depend on its own location is a copy of one built once per run for that config. Its
   leading `ticket new` and `start` steps run through the real CLI the first time a test asks
   for that exact sequence (machine, argv, stdin) and are copied afterwards. A step is copied
   only while the world is byte for byte the snapshot: size and mtime of every file are
   compared, any other helper call ends the chain, a failed step or one that called a stub is
   never shared, and two calls issued together both run for real. Copies carry `origin/HEAD`,
   as a clone does; worlds built in place (`wrap`, `fresh: true`, a path-derived config) do
   not, so the `ls-remote` fallback stays covered. The committed `machines.<name>.path` of a
   copy points at a directory deleted after the snapshot was taken, so `handoff --to` throws in
   a copied world rather than reaching another test's repo; such tests pass `fresh: true`.
   This saved less than hoped: most tests after M2 give each world its own config, so only
   about 40 steps a run are copies. The world itself (20 git processes) is the larger gain.
5. **6 workers x 3 tests** (was 3 x 2). ADR 0005 found more parallel tests only stretched each
   one. With items 1 to 4 that no longer holds on this machine: 4 x 3 took 613 s, 6 x 3 took
   430 s, and the sum of file times stayed the same (1,898 s and 1,775 s). Workers stay at half
   the hardware threads up to six, so a four-thread CI runner keeps two.
6. **Flow tests run together.** `test.each` became `test.concurrent.each` in
   `test/flow.test.ts`: two independent worlds, 238 s in series, 85 s side by side.
7. **Timed files.** The 200-round lock stress test moved, unchanged, from
   `test/mutation-unit.test.ts` to `test/lock-stress.performance.test.ts`. The `timed` project
   runs it and the two wall-time tests once, one at a time, after the parallel files. It costs
   97 s of the run on its own: the rounds wait on timers, not on the machine. Timed tests get
   three attempts at their unchanged limits, because this run's isolation does not stop another
   build on the machine: `perf.status-100-branches` and `hook.post-edit-nomatch-fast` each
   failed once under four concurrent suites before this change. No retry was used in the three
   final runs. `perf.status-100-branches` uses `world({ fresh: true })`, so it is timed in the
   same world as before (no `origin/HEAD`).
   *At the merge:* the retry moved from the whole `timed` project to those two tests
   (`{ retry: 2 }` on each, with the reason beside it). The lock stress test and the hook
   measurement sample (`test/m3fix-performance.test.ts`) assert no wall time and get one attempt.
8. **Kill order on Windows.** `taskkill /T` on the CLI ended the tree in no fixed order. When
   the blocked stub died first, the CLI saw its git step fail and printed a refusal before it
   was killed: `infra.world-kill` failed that way once under load (`json` was not null).
   `exec` now ends the CLI first and then the stub's tree, whose pid the hang marker holds.
9. **Fast lane.** `npm run test:fast`: budget, contracts, guardrails, layers, mutation-unit and
   proc, 230 tests, no packed CLI, 3 to 5 s. `npm run test:changed` is `vp test run --changed`;
   it follows imports, so after a `src/` change it picks the unit files importing that module,
   and a change to `vite.config.ts` or `package.json` reruns everything. `npm run test:times`
   prints the tables in this ADR from a JSON report or a trace. CI still runs `npm test`.

Not done: `test/m4-ci.test.ts` (132 s) and `test/m3-hooks.test.ts` stay serial. The first sets
`process.env.ADLC_PR_LABELS` around in-process calls; the second shares one world.

## Console windows

*At the merge:* superseded. `bootstrap` already carried the fix from ADR 0016: `spawnDetached`
in `src/proc.ts` detaches a hidden `node` launcher on Windows, checked by
`proc.spawn-detached-shim-console-hidden`. The relay sketched below was not applied; the
diagnosis stands as the record of the cause.

Cause, by experiment (a watcher on new visible top-level windows while four spawn variants
ran): `proc.spawnDetached` in `src/proc.ts` passes `detached: true`. On Windows that is
`DETACHED_PROCESS`: the child has no console, and `windowsHide` cannot give it a hidden one.
The first console program below it then gets a new, visible console, which Windows 11 opens as
a Windows Terminal window: `node` behind a `.cmd` launcher (the `claude`, `ssh` and `worker`
stubs here, an npm-installed agent for a user), or `git` under a detached `node`. Four tests
reach it, and four windows opened in each final run: `spawn.start-detached-in-worktree`,
`spawn.executable-template-resolves-before-preflight`, `remote.ssh-stub-take-and-spawn`,
`remote.agent-log-outside-worktree`. Nothing else opened a window: the helpers' own spawns
(`exec`, `taskkill`, the stubs' `sh` and git children) already pass `windowsHide`, and none is
detached on Windows.

It cannot be fixed in the stubs: the window belongs to the process the CLI detaches. Dropping
`detached` on Windows is not a fix either: libuv puts a non-detached child in a kill-on-close
job, and the agent died with the CLI in the experiment. What worked (agent alive after the
parent exited, no window): on `win32`, detach a hidden `node` relay that starts the real
command with `windowsHide`, which gives the whole subtree one hidden console.

```ts
// src/proc.ts, in spawnDetached, replacing the spawn call on win32
const p = spawn._parse(argv[0], argv.slice(1), {}); // cross-spawn's .cmd resolution
const relay =
  "const [f,a,v]=JSON.parse(process.argv[1]);require('node:child_process')" +
  ".spawn(f,a,{stdio:'inherit',windowsHide:true,windowsVerbatimArguments:v})" +
  ".on('error',()=>process.exit(127)).on('exit',(c)=>process.exit(c??1))";
const child = spawn(
  process.execPath,
  ['-e', relay, JSON.stringify([p.command, p.args, !!p.options.windowsVerbatimArguments])],
  { cwd, env, detached: true, windowsHide: true, stdio: ['ignore', file.fd, file.fd] },
);
```

The cost is one idle `node` per running agent on Windows. The four tests above are the check.

## After

Three consecutive runs of `npm test` on the final tree, all green (519 passed, 1 skipped):
430 s, 457 s, 451 s. The first had the machine nearly to itself; another suite was running
during the other two. A fourth pass through `--changed` took 525 s beside another suite.

| File                            | Before s | After s |
| ------------------------------- | -------: | ------: |
| m4-land.test.ts                 |      871 |     178 |
| m2-fixes.test.ts                |      551 |     163 |
| m2-admission.test.ts            |      484 |     121 |
| m2-protocol.test.ts             |      474 |     112 |
| m4-ci.test.ts                   |      468 |     132 |
| flow.test.ts                    |      467 |      85 |
| m3-review.test.ts               |      428 |      99 |
| m3-proof.test.ts                |      348 |     111 |
| m1.test.ts                      |      331 |     102 |
| m1-review.test.ts               |      288 |      98 |
| m2-followups.test.ts            |      220 |      52 |
| m5-env.test.ts                  |      217 |      47 |
| m4-github.test.ts               |      215 |      61 |
| m5-remote.test.ts               |      207 |      62 |
| m1-minor.test.ts                |      184 |      50 |
| mutation-gates.test.ts          |      161 |      51 |
| mutation-claim.test.ts          |      123 |      47 |
| m3-setup.test.ts                |      111 |      35 |
| m3-hooks.test.ts                |      102 |      20 |
| lock-stress.performance.test.ts |        - |      97 |
| mutation-unit.test.ts           |       86 |       1 |
| human-only.test.ts              |       62 |      19 |
| m2-performance.test.ts          |       34 |       9 |
| infra.machine.test.ts           |       28 |      10 |
| infra.stubs.test.ts             |       25 |      19 |
| m0-spikes.test.ts               |       11 |       2 |
| m3-performance.test.ts          |       11 |       2 |
| proc.test.ts                    |        4 |       2 |
| guardrails, layers, budget, contracts |   0 |       0 |
| **run**                         | **2,376** | **430** |

"Before" is one run under load, so its files are slower than the owner's quiet figure by about
a third; the quiet totals are 1,760 to 1,830 s before and 430 s after.

## Limits

- One Windows machine, 20 threads, antivirus on. Linux and macOS were not run here; items 1 and
  8 do nothing there, and CI's two workers are unchanged.
- With several suites on the machine at once, 18 tests in flight stretch each test; a flow test
  reached the 240 s timeout once at 4 x 3 under four suites, before the snapshots. Use
  `--maxWorkers=3` then.
- The antivirus scan per process is the remaining cost. Excluding the scratch directory, or
  pointing `ADLC_TEST_TMPDIR` at a Dev Drive, is the owner's call and was not tried.
- A copied world is older than the test by up to the length of the run. Nothing in `src/`
  compares a session's age to a threshold today; a test that needs fresh timestamps passes
  `fresh: true`.

## At the merge into `bootstrap` (2026-11-12)

`bootstrap` had gained the three fix passes since this branch was cut: 41 files, 630 tests.

- Conflicts: `test/flow.test.ts` (the third flow kept, all three now `test.concurrent`) and
  `test/m4-ready.ts` (snapshots kept with the real hook receipt and the `witness` option).
  `test/budget.test.ts`, `package.json` and `vite.config.ts` merged without conflict.
- The `land` snapshot is attested by a one-use hook receipt, as ADR 0014 requires; a role name
  is no longer accepted. `ready()` starts from `land`, from `verify` when only the review
  differs, and from `build` otherwise, so the fix-pass land tests take the snapshots unchanged.
- `handoff --to` tests added by the fix passes (`m5fix-remote`, the two-machine flow) pass
  `fresh: true`, as item 4 requires.
- Flake found and fixed: the run's scratch directory was `adlc-test-<random>`, so one run in 62
  had `t-1` in every temp path and `env.rm-refuses-unlisted-ignored-file` (which asserts that
  `git worktree list` no longer names `t-1`) failed. It did in the first merged run. The
  directory is now `adlc-run-<random>`.
- Measured on the merged tree, Windows 11, Node 26.13.1, 6 workers x 3 tests, nothing else
  running: **647 s** and **673 s**, each 629 passed and 1 skipped (`live.github-land`), no
  retry used (`perf.status-100-branches` 1,948 and 1,962 ms; `hook.post-edit-nomatch-fast`
  237 and 234 ms). ADR 0018 measured 1,977 s for the same tests before the merge. The 430 s
  above was for 519 tests.
