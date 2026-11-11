# ADR 0018: Integrate the M3, M4 and M5 fix passes

2026-11-11. Integrator on `bootstrap`, starting at `077f267`; no push or simplification pass.

Merged in order: `fix/m5` (`d2a4593`, merge `0c1a753`), `fix/m4` (`e8abff1`, merge
`001ca2c`), `fix/m3` (`13c006a`, merge `0eba15c`). Read each diff against `07a78bd`
and ADR 0012/0014/0015/0016 before merging. Untracked `.agents/` and `.claude/` are excluded.

## Conflicts and composition

M5 and M4 merged cleanly. M3 conflicted in five files:

- `src/git.ts`: shared commit trailers/session-branch snapshot batching plus opt-in unborn-origin init.
- `src/setup.ts`: adapter registry and named local/CI doctor lists plus typed area/detail rows,
  strict settings and bootstrap. CI runs no local network checks; local doctor runs no CI checks.
- `src/stages.ts`: validated regress/drop close PRs before writing; one `regressTo` serves land,
  narrow regression and review repair. Review gates evaluate; advance persists repairs. Removed
  the competing session repair implementation.
- `test/m4-ready.ts`: witness setup, mkdir, and real one-use hook receipts.
- `test/budget.test.ts`: final measured ceilings below replace historical ceilings.

Automatic test merges retain both sides' assertions, real PNG fixtures, hook receipts and all
regression files. The generated agent template now has frontmatter delimiters on their own
lines: formatting had rewritten the old opener as a horizontal rule. Setup asserts the opener.

## Deferred cross-file fixes

- ADR 0016 S9: proof's machine comes from the fenced holder. A conflicting nonempty
  `adlc.machine` refuses with exit 5 before checks/writes and names the git-config repair.
  Unset configuration uses the holder's machine. Physical-host guarantees need CI provenance.
- ADR 0016 D2/D6: a configured ready hook needs regular `.adlc.env`; absence is exit 3,
  NEXT `adlc env up <key>`. A missing ready executable is exit 7. Both recoveries are tested.
- ADR 0016 D3: one dotenv reader serves up/down/proof and rejects links before reading.
  Proof's link regression preserves the external target. DESIGN/layers gain an explicit
  same-layer proof → env edge; neither module changes layers.
- ADR 0014 Spark m7/D3 and m14: contracts owns the pure evidence-image path predicate and
  canonical full review example. Session retains locked filesystem/signature validation;
  review retains its boundary schema. Path cases and an actual invalid-review envelope test
  the contract; no second validator/schema exists.
- ADR 0015 F15: init refuses a tracker kind different from the published base before
  generating files or writing new config. The refusal names the shared `t-<n>` namespace
  and requires a fresh repository; it does not migrate legacy sessions. A direct human config
  push can bypass init, as with other local guards (DESIGN §15).
- ADR 0015 S10: optional command help carries land's branch freeze, repair, human merge and
  exit policy; packed CLI help is tested.

`flow.two-machines-handoff-then-land` drives every stage: A builds and records a passing proof
that cannot satisfy B's machine label, then hands off through the ssh stub. B takes epoch 2,
creates its environment, proves, submits hook-attested review, passes human verify, archives,
opens the PR, receives human merge via gh, observes derived done and cleans both worktrees.
The original change/evidence flows remain. All guardrails enforce their assertions. Spec-sync
builds M0–M5, scans every test file including fix passes, and tests that those files stay in the
scan. M6 remains future-milestone diagnostics.

## R58 source budget

R58 supersedes ADR 0012/0016's temporary ceilings: hard total **5,200** non-blank runtime
source lines; each module ceiling is measured size rounded up to ten. Raised ceilings buy
the composed fixes/contracts above; no runtime code moved into policy templates to hide size.

| Module | Non-blank lines | Enforced cap |
| --- | ---: | ---: |
| claim.ts | 392 | 400 |
| cli.ts | 172 | 180 |
| config.ts | 180 | 180 |
| contracts.ts | 337 | 340 |
| env.ts | 308 | 310 |
| git.ts | 322 | 330 |
| host.ts | 300 | 300 |
| land.ts | 329 | 330 |
| proc.ts | 116 | 120 |
| proof.ts | 222 | 230 |
| review.ts | 266 | 270 |
| session.ts | 344 | 350 |
| setup.ts | 344 | 350 |
| stages.ts | 675 | 680 |
| status.ts | 259 | 260 |
| tracker/github.ts | 234 | 240 |
| tracker/index.ts | 84 | 90 |
| tracker/markdown.ts | 244 | 250 |
| **Total** | **5,128** | **5,200** |

## Verification

Completed 2026-11-12 on Windows, Node **26.13.1**. Every command ran in the foreground and
was waited to completion. No delegation, push, new runtime dependency, widened test timeout,
or performance-threshold change was used.

All contributor commands passed: `npm run check`, `npm run lint`, `npm run fmt -- --check`,
`npm run typecheck`, grouped `npm test`, `npm run build`, `npm run pack`, and
`npm run smoke:packed-bin`. Smoke installed offline and passed the Windows cmd bin,
LF-shebang and zero-install-time-dependencies checks. Tarball SHA-1:
`9bdbd434fdfd78dae2748dd2b62b4a9398d3c85e`. Smoke retained
`C:/Users/Jay/AppData/Local/Temp/adlc-packed-m3G2iI`.

| Final green invocation | Files | Passed / skipped | Seconds |
| --- | ---: | ---: | ---: |
| budgets, layers, guardrails, contracts | 4 | 82 / 0 | 9.60 |
| flow, integration-fix, m3-setup | 3 | 17 / 0 | 360.24 |
| m4-ci, m4-github, m4-land, m4fix-land, m4fix-tracker | 5 | 50 / 1 | 601.76 |
| m3-hooks, m3-proof, m3-review, m3fix-onboarding, m3fix-security | 5 | 84 / 0 | 233.49 |
| m5-env, m5-remote, m5fix-env, m5fix-remote, m5fix-console | 5 | 32 / 0 | 173.69 |
| m2-admission, m2-fixes, m2-followups, m2-protocol, mutation-claim, mutation-gates | 6 | 95 / 0 | 356.18 |
| human-only, infra.machine, infra.stubs, m0-spikes, m1-minor, m1-review, m1, mutation-unit, proc | 9 | 266 / 0 | 201.17 |
| m3-performance, alone | 1 | 1 / 0 | 8.78 |
| m2-performance, alone | 1 | 1 / 0 | 18.60 |
| m3fix-performance, alone | 1 | 1 / 0 | 13.07 |
| **Unique final coverage** | **40** | **629 / 1** | **1,976.56** |

Every name in the table denotes `test/<name>.test.ts`. Functional commands used
`--project=parallel --maxWorkers=3 --maxConcurrency=2`, except composition (two workers,
one concurrent test); performance commands used `--project=timed --maxWorkers=1`, one
file per invocation. Each added `--reporter=verbose --reporter=json --outputFile=<report>`
(guards/composition used the default reporter instead of verbose). A report audit compared
the union against `test/**/*.test.ts`: 40 unique files, 630 tests, no missing/extra file,
zero failures. The only skip is the existing opt-in `live.github-land`.

The three flows passed: ticket-to-landed **124.859 s**, evidence-ticket-done **77.976 s**,
two-machines-handoff-then-land **110.323 s**. They retain the 240-second deadline.
Isolated performance: warm no-match hook **250 ms** (limit 300); status/100 branches
**2,812 ms**, **8 git invocations** (limit 5,000 ms). The separate 20-warm-hook sample:
247, 280, 234, 363, 234, 280, 235, 280, 233, 309, 266, 296, 237, 284, 249, 288, 245,
287, 245, 292 ms. Those samples characterize variation; no universal sub-300-ms claim.
The Windows detached-shim regression observed `visible=False`.

Two earlier events are retained rather than called green or attributed to load:

- A tool interruption lost the first core invocation's handle and terminated its process.
  It produced no JSON report; process inspection confirmed no ADLC test process remained.
  Every affected file was rerun to completion in smaller groups. Unrelated dev processes
  were inspected only and left alone.
- The first M2/mutation group had 94 passes and one failure: the old ready-hook mutation
  fixture lacked `.adlc.env`, so D6 correctly refused before the deliberately failing hook.
  Added a local exclude entry and real `env up`; all original failed-proof assertions stay.
  The entire mutation-gates file passed alone (15 tests, 96.78 s), then the complete six-file
  group passed again (95 tests, 356.18 s). No runtime source changed during these test runs.

No suite timeout occurred. Final green invocations total **32 min 56.56 s**; completed test
invocations including the diagnostic failure and focused repair rerun total **40 min 7.72 s**.
The interrupted attempt and shell/tool overhead are excluded from those report durations.

Reports are retained in `C:/Users/Jay/AppData/Local/Temp/` as `adlc-fix-final-<group>.json`,
where groups are `guards`, `compose`, `m4`, `m3`, `m5`, `m2-green`, `core`, `hook`, `status`,
`warm`; diagnostic `m2` and focused `mutation-gates` reports are retained too. The coverage
audit is `adlc-fix-final-coverage.json`. No source/test body changed after its final pass.

Live GitHub/hosted CI, real SSH/Docker, live Claude hooks, Linux/macOS and Node 24 are outside
this Windows/Node 26 stub-backed run. `live.github-land` remains opt-in.
