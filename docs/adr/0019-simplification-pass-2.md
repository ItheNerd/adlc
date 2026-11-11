# ADR 0019: Simplification pass 2; the problem catalogue; caps follow the measured size

Accepted, 2026-11-12. Runtime source falls from 5,128 to **4,836** non-blank lines with no
intended behaviour change. The target was 4,850. The hard cap stays 5,200 (R58), which leaves
364 lines for the guides, the round-5 items and M6 (estimated at about 300). DESIGN §5 and §11
are synced in this change. Method as in ADR 0007: measure, refactor a module, run its tests and
the fast lane, the full suite at the end, then a mutation sample.

## Before and after

| Module | Before | After | Old cap | New cap |
| --- | ---: | ---: | ---: | ---: |
| proc | 116 | 116 | 120 | 120 |
| contracts | 337 | 356 | 340 | 360 |
| git | 322 | 309 | 330 | 310 |
| config | 180 | 162 | 180 | 170 |
| session | 344 | 335 | 350 | 340 |
| claim | 392 | 335 | 400 | 340 |
| proof | 222 | 206 | 230 | 210 |
| review | 266 | 236 | 270 | 240 |
| env | 308 | 290 | 310 | 290 |
| tracker/index | 84 | 84 | 90 | 90 |
| tracker/markdown | 244 | 244 | 250 | 250 |
| tracker/github | 234 | 234 | 240 | 240 |
| stages | 675 | 563 | 680 | 570 |
| land | 329 | 327 | 330 | 330 |
| status | 259 | 256 | 260 | 260 |
| host | 300 | 298 | 300 | 300 |
| setup | 344 | 328 | 350 | 330 |
| cli | 172 | 157 | 180 | 160 |
| **Total** | **5,128** | **4,836** | 5,200 | 5,200 |

One cap rises: `contracts` from 340 to 360. It gained the catalogue lookup and four predicates
that had two to seven copies elsewhere (below); every module that lost a copy shrank by more.
No import layer changes. New same-direction imports: `env` and `setup` use `git.writeAtomic`,
`land` and `status` use `stages.landing`, `land` uses `session.blocking`.

## What went

1. **The problem catalogue** (about 280 lines). ADR 0007 counted 126 refusal sites at about 750
   lines and left them: a refusal spelled its condition, id, message, next command and exit code,
   one per line. The fix passes then put the hook and review messages in `templates/` tables
   (ADR 0014), so there were three conventions. Now `templates/problems.json` is the one home
   of each id's exit code and message, and a site reads
   `refuse(await git.clean(), 'build.dirty', 'git commit -am "Complete tasks"')`: the check, the
   id, the command that makes progress. `{}` in a message is filled by the site
   (`refuse(done, 'start.blocked', cmd, blocker)`); where one id carries different messages the
   entry holds only the code and the site passes the message. Ids are typed from the JSON, so
   a misspelt or uncatalogued id does not compile. `requireThat` is gone; `host.json`'s `why`
   table and `templates/review.json` are folded in. `new Refusal(...)` remains for ids built
   from data (`<stage>.input`, `<command>.human`, `land.ci-<state>`, gh's own classes) and for
   the three ids that have a second exit code at one site, each with a comment saying so:
   `session.missing` (5 when the ref vanishes under a holder), `review.attestation` (8 on the
   command, 3 at the gate), `review.ui` (3 at the gate, 2 on input), and for `human.wait` and
   `doctor.pr-workflow`, whose code depends on state.
   This reverses ADR 0007's judgement that a table hides the message from its check. What
   changed: the id now names the problem at the site, the compiler checks it, and a new
   guardrail (`guardrail.problem-catalogue`) fails on an entry nothing uses or a code outside
   the DESIGN §5 classes. The cost is real and is stated: to read a message you open the JSON.
2. **One predicate per concept**, each replacing copies written independently by the fix passes:
   `holds` (the claim fence: this clone, at this epoch; four copies in claim, session and env),
   `terminal` (seven), `isAgent` (the human-only fence, six), `within` (is a path inside a
   root; three different spellings in config, env and host), `hasHeading` (four), `blocking`
   (the review bar; review and land), `landing` (a change session at land; land, stages and
   status), `stop` (raising a human stop; stages, review and proof built the same object).
3. **One atomic write.** `env` (temp file, rename) and `setup` (temp file, rename or exclusive
   link) each had one; `git.writeAtomic` serves both and always removes its temp file.
4. **One input refusal.** `session.badInput` builds the `<stage>.input` refusal with the
   stage's example for both the file reader and the stage parsers; `stages.requireRunning` is
   the one "session is not running" check for `advance` and `regress`.
5. **Static text and tables out of TypeScript.** The five input examples moved to
   `templates/examples.json`. One human-gate enum (`humanGates`: config, session and
   `start --human` each spelled it) and one list of agent stop reasons (`agentReasons`: the
   `wait` command restated four of the five `answerReasons`).

## Review lists

Already applied by the fix passes, so nothing was left to take: m3-spark D1 to D8, the m4-sol
ledger (typed mutation plan, one regression transition, label dedupe), m5-spark D3, m2-spark
F4, F7 and F14. Checked and left:

- **Why review evidence is written in `session.ts`** (m3-spark). It stays: the screenshot blobs,
  the commit that carries them and the session commit are one locked write and one ref CAS
  (ADR 0014). Moving the file checks to `review.ts` would run them before the claim and
  terminal checks and so change which refusal a stale holder sees.
- **m4-sol "nine narration comments".** The lines it cited no longer exist; the comments now in
  `land.ts` and `tracker/github.ts` state reasons. `src/` has 142 comment lines in all.
- **m4-sol "consolidate the branch and strict reads".** They are two endpoints on purpose: the
  comment in `unattended` records that a token without admin rights cannot read the second.

## Left, and why

- **Command definitions, schemas and the session literal** are data, and every key is spec.
- **`land.land`, the `host` hook handler and `status.status`** (about 95, 135 and 110 lines) are
  sequences whose order is the invariant (T4: every refusal before the first visible write).
  Splitting them adds lines.
- **Refusals that still take several lines** (62 of 195 sites) have a long condition or a long
  next command; hoisting those into locals only moves lines.
- **Two live-session computations** (`claim.admit` over session refs, `status` over tickets):
  m2-spark F3. They isolate failures differently (start must refuse a corrupt session, status
  shows it as a row), so merging them needs a correctness ruling, not a simplification.
- **`host` and `setup` read `package.json` at run time** though `cli` imports it: the layer
  guard gives only `cli` that import. Passing the version down would save about seven lines
  and touch the `Command` contract; left for M6, which reworks `setup`.

Found while reading, not changed because it is behaviour: `adlc land <key>` at the verify stage
prints `NEXT: adlc status <key>` ("Verification implementation is pending") where
`adlc advance <key>` makes progress (O1), because `land` calls `next` without the composed
gates. The `milestone.boundary` refusal in `advance` is unreachable in the composed CLI for the
same reason. Both belong to the M6 review.

## Behaviour notes

No test was weakened or deleted. `guardrail.problem-id` now reads the id argument of `refuse`
and `refusal` as well as `Refusal`, and checks the catalogue's keys. Three edges differ, each
stricter or equal:

- `env down --rm` treats a working directory named `..x` inside the worktree as inside it
  (the old check read any name starting with `..` as outside).
- `doctor --fix` and `env up` write through a randomly named temp file created exclusively,
  removed even when the rename fails (`setup` used `<path>.<pid>.tmp` and overwrote it).
- `config.env-root` compares paths as `path.relative` does, so on Windows a root that differs
  only in letter case is inside the repository too (the old check compared the strings).
- A `review` input that cannot be read no longer falls back to a generic hint before `review`
  replaces it with `review.input`; the printed refusal is unchanged.

## Mutation sample

Fifty first-order mutants across fourteen of the seventeen modules this pass changed: contracts
(6), git (3), config (2), session (5), claim (6), proof (3), review (5), stages (8), env (4),
land (4), host, setup, cli and tracker/markdown (1 each); status, tracker/index and
tracker/github changed by a few lines and were not sampled. Each deletes or inverts one guard,
most of them at a site this pass rewrote by hand. Each was applied to
a copy of the repository (the working tree was never mutated), the covering test files were run
there against a CLI packed from the mutated source, and the copy's file was put back.

46 were killed by the suite as first run. Of the four survivors:

- Two were the wrong choice of covering test, and an existing test kills each: 17 by
  `fences.unpublished-commits-of-a-lost-claim-are-parked-not-pushed`, 22 by
  `usage.errors-name-the-problem-and-a-next-command`.
- Two were gaps that predate this pass, and each has a new test in
  `test/mutation-gates.test.ts`. 14: with the wait guard removed, `proof` still exits 4 (the
  session is waiting) but runs the checks and records a row; the old test asserted only the
  code. `wait.proof-and-review-refuse-during-a-human-stop` asserts the ids, that no row is
  written, and that both commands run again after the answer. 26: the verify gate's own
  attestation check had no test (only the `review` command's);
  `verify.gate-refuses-a-self-attested-review-once-the-hook-is-required` reaches it by
  changing the base config between the review and the gate.

All 50 are killed on the final tree.

| # | Module | Mutant | First run | Killed by |
| ---: | --- | --- | --- | --- |
| 1 | contracts | refusal: detail not filled into the message | killed | `m5-env`: env.hooks-argv-no-shell |
| 2 | contracts | terminal: dropped no longer terminal | killed | `m2-admission`: drop.terminal-preserves-claim-and-cannot-resume |
| 3 | contracts | within: every path is inside | killed | `mutation-unit`: config.env-root-inside-repository-refused |
| 4 | contracts | isAgent: never an agent | killed | `human-only`: policy.human-only: approve exits 8 under ADLC_AGENT=1 (H2) |
| 5 | contracts | hasHeading: never | killed | `mutation-unit`: input.office-hours-accepts-only-its-own-key |
| 6 | contracts | isLive: terminal sessions stay live | killed | `m2-admission`: drop.terminal-preserves-claim-and-cannot-resume |
| 7 | git | update: CAS conflict classified as git.failed | killed | `m1-minor`: git.cas-conflict-and-external-failure-are-classified |
| 8 | git | adopt: dirty worktree no longer refused | killed | `m2-fixes`: sync.dirty-worktree-refuses-before-moving-ref |
| 9 | git | writeAtomic: parent directory not created | killed | `m3-setup`: agents-block.lists-checks |
| 10 | config | worktreePath: env.root inside the repo accepted | killed | `mutation-unit`: config.env-root-inside-repository-refused |
| 11 | config | loadConfig: version mismatch ignored | killed | `m1`: version.mismatch-refused |
| 12 | session | holds: epoch not compared | killed | `mutation-claim`: fences.stale-document-and-foreign-claim-cannot-write |
| 13 | session | writeSession: terminal session written | killed | `m2-fixes`: session.dropped-holder-cannot-publish-proof |
| 14 | session | refuseIfWaiting: proof and review run during a human stop | survived: new test | `mutation-gates`: wait.proof-and-review-refuse-during-a-human-stop |
| 15 | session | blocking: an open major no longer blocks | killed | `m3-review`: review.repair-two-rounds-then-stuck |
| 16 | session | badInput: no example in the fix | killed | `m1-minor`: input.unreadable-file-has-stage-example |
| 17 | claim | sync: stale-epoch local commits published instead of parked | survived: wrong test chosen | `mutation-claim`: fences.unpublished-commits-of-a-lost-claim-are-parked-not-pushed |
| 18 | claim | start: agent may pass --allow-overlap | killed | `m2-admission`: admission.allow-overlap-human-only |
| 19 | claim | take: agent may --steal | killed | `human-only`: policy.human-only |
| 20 | claim | take: terminal session resumed | killed | `m2-admission`: drop.terminal-preserves-claim-and-cannot-resume |
| 21 | claim | handoff: dirty worktree released | killed | `mutation-claim`: handoff-and-take.fence-stale-claims-dirty-trees-and-park-local-commits |
| 22 | claim | start --human accepts merge | survived: wrong test chosen | `mutation-gates`: usage.errors-name-the-problem-and-a-next-command |
| 23 | proof | proof: a foreign adlc.machine accepted | killed | `integration-fix`: S9 proof.machine-is-the-fenced-holder-before-any-check-runs |
| 24 | proof | proof: ready hook runs without .adlc.env | killed | `integration-fix`: D2 D3 D6 proof.ready-environment-refuses-missing-file-and-recovers |
| 25 | proof | proof: exhausted escalation does not stop | killed | `m3-proof`: escalate.red-twice-bumps-rung |
| 26 | review | verify gate: self-attested review accepted | survived: new test | `mutation-gates`: verify.gate-refuses-a-self-attested-review-once-the-hook-is-required |
| 27 | review | verify gate: [ui] AC without a committed screenshot | killed | `m3-review`: ui.ac-needs-screenshot |
| 28 | review | review: no hook receipt needed | killed | `m3-review`: review.self-attested-refused |
| 29 | review | review: one id addressed twice | killed | `m3-review`: review.open-id-cannot-disappear-or-be-forged |
| 30 | review | review: cold-read cap never reached | killed | `m3-review`: review.plan-cold-read-and-cap |
| 31 | stages | requireRunning: stage commands run during a stop | killed | `mutation-unit`: regress.refused-during-a-human-stop |
| 32 | stages | landing: an evidence session counts as landing | killed | `m4-land`: evidence.done-without-pr: Result on stdin, state done, no PR |
| 33 | stages | integrity: drift at land writes a scope-change stop | killed | `m4fix-land`: land.drift-refused-without-write |
| 34 | stages | build gate: out-of-scope product paths pass | killed | `m1`: build.out-of-scope-refused |
| 35 | stages | approve --no without an answer | killed | `mutation-unit`: approve.no-needs-a-reason-and-never-advances |
| 36 | stages | wait: an agent may raise stuck | killed | `mutation-unit`: wait.refuses-cli-reasons-and-empty-questions: stuck ["Help"] |
| 37 | stages | regress may move forward | killed | `mutation-unit`: regress.refuses: forward |
| 38 | stages | next: a terminal session still gets a stage action | killed | `mutation-unit`: status.rows-name-state-and-next-command |
| 39 | env | env up: not the holder | killed | `m5fix-env`: env.up-requires-holder; down stays local (S4) |
| 40 | env | env down --force by an agent | killed | `human-only`: policy.human-only |
| 41 | env | env down --rm from inside the worktree | killed | `m5fix-env`: env.rm-inside-worktree-refused-before-deleting (S3, D1) |
| 42 | env | env: a failed hook is not refused | killed | `m5-env`: env.hooks-argv-no-shell |
| 43 | land | verified: an open major does not block land | killed | `m4-land`: land.refuses-open-major: the verify gate must still hold |
| 44 | land | witness: no pull_request_target doctor workflow needed | killed | `m4-ci`: doctor.pr-workflow-check |
| 45 | land | finish: merge without green CI | killed | `m4-land`: land.ci-pending-exit-3: NEXT is gh pr checks --watch |
| 46 | land | doctor --ci: Brief hash not written by a human | killed | `m4-ci`: ci.doctor-detects-forged-brief |
| 47 | host | hook: an agent commit may touch protected paths | killed | `m3-setup`: precommit.protect-and-on-edit |
| 48 | setup | doctor --fix does not install the pre-commit fallback | killed | `m3-setup`: precommit.installed-when-absent |
| 49 | cli | human-only commands run for an agent | killed | `human-only`: policy.human-only: approve exits 8 under ADLC_AGENT=1 (H2) |
| 50 | tracker/markdown | an agent may clear needs-review | killed | `m2-followups`: ticket.agent-cannot-clear-needs-review |

## Verification (Windows 11, Node 26.13.1)

`npm run check`, `lint`, `fmt -- --check`, `typecheck`, `build`, `pack` and `smoke:packed-bin`
pass on the final tree. `npm test` on the final tree: 41 files, **632 passed, 1 skipped**
(`live.github-land`) in **657 s**; 633 tests are the 630 of ADR 0017's merge plus the new
guardrail and the two survivor tests. No retry was used. An earlier run, on the tree before the
examples table, the shared enums, the review-bar predicate and the new tests, passed everything
but the then-stale `contracts` cap in 611 s.

Timed tests in the final run: `perf.status-100-branches` 2,107 ms with 8 git invocations (limit
5,000 ms); `hook.post-edit-nomatch-fast` **299 ms** against its 300 ms limit. That is noise, not
this pass: the same source measured 234 ms in the run before and 234 ms alone afterwards, and
the 20-sample test in the 299 ms run ranged from 236 to 363 ms where the others stay near 230.
The limit has no headroom on this machine (m3-spark said so); nothing here changes the hook path
beyond a 10 kB JSON table in the bundle (592.00 to 595.91 kB).

Not verified: Linux, macOS, Node 24, live GitHub, real ssh, live Claude Code hooks. The mutation
sample is 50 of the guards, chosen by hand; it is not a mutation score.
