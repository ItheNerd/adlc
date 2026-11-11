# ADR 0012: M3–M5 integration and TEMPORARY source ceiling

2026-11-11. Integration implementation decision; the director's budget ruling and
independent integration reviews remain pending. No simplification pass is part of this change.

## Composition

- Merge order: M5, M4, M3. Preserve both sides of shared changes: shipped templates,
  escalation plus ready-hook environment, the larger module ceilings, all milestone
  acceptance IDs and the same-layer exceptions. No import layer is raised.
- Doctor consumes M4's check contract: success, warning string, or Refusal. Checks 15
  and 17 run normally; the third check runs only with `--ci`, reading `ADLC_PR_LABELS`.
  Refusal 7 becomes an unknown row and exit 7; other refusals become gaps and exit 3.
  `--ci --fix` audits without regenerating files.
- Command metadata gains `keyPosition`; env declares its required key at positional 1.
  Pre-sync guards receive the ticket key instead of `up` or `down`; env retains its
  worktree-only behavior and can stop compute while a PR is open without branch writes.
- Status derives the human merge stop from an open PR with passing configured CI at
  land, with no persisted wait. Both normal status and `--human` show awaiting-human,
  reason merge, and `adlc approve <key>`; completed tickets disappear from that queue.
- Land runs M3's complete verify evaluator before integration. At land, task parsing
  and check selection use the recorded verify commit's tasks so archive retries still
  work. Product paths, proof freshness and independent review are checked at HEAD.
  Once a PR is open, the existing record/freshness/live-head checks remain read-only.
  Shared task lookup also reads this key's archived OpenSpec packet during build or
  verify repair. A base merge can re-enter verify after archive has moved the original
  file. Proof selection, stage gates and the PR AC table all use the same lookup.
- M4 positive fixtures reach land through the real review and advance commands.
  Plain-git rewrites remain only for deliberate corrupt-state and PR rendering cases.
  UI fixtures receive an actual Brief approval, screenshot review and verify gate.
- `flow.ticket-to-landed` and `flow.evidence-ticket-done` start fresh tickets and drive
  every stage, environment readiness, proof, hook-attested review, verify approval,
  land, derived done and environment cleanup through the packed CLI.
- Concurrent port probes now hold all ten ports until the entire block is judged,
  then release every acquired listener in finally. The former ten independent
  bind/close operations could divide each block among competing probes and exhaust
  all 20 retries despite free blocks. The existing concurrent Windows path cases
  caught this in the first full integration run; the same cases pass unchanged.
  The collision test uses its own repository basename: unrelated fixtures' short
  probes must not shift its initial block while it asserts the exact next block.

## TEMPORARY budget exception

Measured non-blank runtime source: **4,925**, **325 above** the 4,600 target. Set the
enforced total to **4,950**, the next multiple of 50. This is TEMPORARY until the
director rules after the planned simplification pass; it is not a new long-term target.

The DESIGN column is §11 as received after the M5 merge, before this integration's
total-row sync. The ceiling column retains all larger ADR 0007/0009/0010 ceilings.
Proof rises from 200 to 220 because M3 escalation, M5 ready environment and shared
archived/frozen task lookup now coexist. Status rises from 240 to 260 for the required derived merge
row. Env rises from 170 to 190 for the concurrent block-probe fix. Other module
ceilings are preserved; no assertion is removed.

| Module | DESIGN §11 | Measured | Enforced ceiling |
|---|---:|---:|---:|
| proc.ts | 104 | 104 | 110 |
| contracts.ts | 323 | 329 | 330 |
| git.ts | 312 | 317 | 320 |
| config.ts | 178 | 178 | 180 |
| session.ts | 286 | 353 | 360 |
| claim.ts | 400 | 398 | 410 |
| proof.ts | 161 | 217 | 220 |
| review.ts | 118 | 264 | 280 |
| tracker/index.ts | 77 | 77 | 80 |
| tracker/markdown.ts | 287 | 287 | 290 |
| tracker/github.ts | 327 | 206 | 210 |
| stages.ts | 661 | 661 | 670 |
| env.ts | 170 | 182 | 190 |
| land.ts | 193 | 315 | 320 |
| status.ts | 237 | 258 | 260 |
| host.ts | 274 | 270 | 274 |
| setup.ts | 384 | 343 | 384 |
| cli.ts | 161 | 166 | 170 |
| **Total target / measured / temporary ceiling** | **4,600** | **4,925** | **4,950** |

## Verification scope

Windows, Node 26. Live GitHub, real SSH/Docker and Claude host conformance, Linux,
macOS and Node 24 are outside this local integration verification. The live GitHub
test remains opt-in. Final contributor checks and two complete verification cycles
are recorded below; historical branch verification does not substitute for them.

The diagnostic full run executed all 31 files / 520 tests: 516 passed, three failed,
one live-GitHub skip, 1,549.13 s. Two failures were the competing port probes above;
a four-worker replay of the actual probe function failed 88/100 attempts before
the fix and 0/100 after it. All eight unchanged environment tests then passed
concurrently. The third failure was a timing flake: no-match hook 399 ms in that
run, then 250 ms isolated with the unchanged 300 ms assertion. Final timing files
run separately after the parallel suite has fully torn down, without other work
from this integration running concurrently. No timing threshold is raised.

The next parallel-only diagnostic ran all 29 non-timing files / 518 tests in
1,553.57 s: 516 passed, one failed, one live-GitHub skip. Both formerly failing
Windows path cases passed. The remaining failure was fixture interference in
`env.port-bind-collision-next-block`: another a/t-1 probe shifted its first block,
then ended, so reallocation correctly returned to the original hash's now-free
block instead of the test's expected next block. A unique `port-collision` clone
name isolates this assertion; neither production allocation nor its assertion is
changed for this fixture repair.

The default harness now uses the successful verification settings: at most three
workers, two concurrent tests per worker, 240-second test and setup deadlines.
The new full-ticket flows execute over twenty CLI steps and measured about 200 s
under Windows load; the old 90-second deadline would reject them. This changes
deadlines, not assertions or the 300 ms / 5 s performance limits. CONTRIBUTING is
updated accordingly, and this repository's CI job allows 40 minutes instead of 20
because the observed complete functional suite takes 26 minutes before packing.
The generic project CI template's timeout is unchanged.

Two functional passes before the final archive recovery extension each passed
517 tests with one live-GitHub skip (29 files), in 1,568.72 s and 1,694.51 s.
Build, pack and installed-bin smoke passed after both. Extending the existing
base-merge test to archive first, then complete proof/review/verify/land exposed a
deterministic `plan.tasks` refusal: the task file was legitimately archived. The
shared lookup fixes that recovery and keeps the PR's AC evidence table populated.
The extended recovery test and both full flows (now including archive) pass 3/3.

## Final verification on the integrated source

Both cycles used the final runtime source and test bodies, with the configured
defaults (up to three workers, two concurrent tests, 240-second deadlines).
The functional project ran first. After it exited and its temporary repositories
were cleaned up, each performance file ran alone in a separate foreground Vitest
invocation with one worker. No other integration verification ran during timing.

| Check | Cycle 1 | Cycle 2 |
|---|---:|---:|
| Functional files | 29 passed | 29 passed |
| Functional tests | 517 passed, 1 skipped | 517 passed, 1 skipped |
| Functional suite time | 1,728.85 s | 1,805.49 s |
| Isolated warm hook time | 235 ms | 227 ms |
| Isolated status / 100 branches | 3,510 ms, 7 git invocations | 3,149 ms, 7 git invocations |
| Hook test invocation time | 9.06 s | 9.23 s |
| Status test invocation time | 21.44 s | 19.24 s |
| Complete test coverage | 31 files, 519 passed, 1 skipped | 31 files, 519 passed, 1 skipped |
| Complete suite time (sum of the three invocations) | 1,759.35 s | 1,833.96 s |
| check, lint, fmt -- --check, typecheck | all exit 0 | all exit 0 |
| build, pack, smoke:packed-bin | all exit 0 | all exit 0 |

The one skip is `live.github-land`. Both `flow.ticket-to-landed` and
`flow.evidence-ticket-done` passed in both final cycles. A report audit compared
the union of each cycle's three JSON reports against every `test/**/*.test.ts`
file: 31 unique files, no missing or extra file, 520 tests, zero failures.

Commands for the test partition (the other contributor commands are unchanged):

```powershell
npm test -- --project=parallel
npm test -- test/m3-performance.test.ts --project=timed --maxWorkers=1
npm test -- test/m2-performance.test.ts --project=timed --maxWorkers=1
```

Each invocation also emitted a JSON report using Vitest's JSON reporter. Retained
reports are under `C:/Users/Jay/AppData/Local/Temp/`, named
`adlc-integration-final-archive1-parallel.json`, `adlc-integration-final-archive1-hook.json`,
`adlc-integration-final-archive1-status.json`, and the corresponding three `archive2` files.
The packed artifact SHA-1 was identical after both cycles:
`584e3c71437ed6796fdd6e2fa8c4d0f080d6a9e0`. Both smoke runs installed it offline,
ran the Windows cmd bin, and checked its LF shebang and zero install-time dependencies.

Flakes and corrections remain visible in the record above. A subsequent combined
timing-only invocation also measured the hook at 470 ms (status 4,341 ms); a
post-run system sample showed 55% CPU despite no integration tests running.
Individual final timing files passed twice with the original 300 ms / 5 s limits.
No final-cycle assertion failed. The port-probe race, collision fixture interference,
and deterministic archived-task recovery failure were corrected before these cycles.

Initial pending council/review/wiki documents were committed unchanged before the
merges. New owner-authored R57 wiki/research/ADR documents and late M3 reviews that
appeared during integration were preserved outside the integration commit, as were
the pre-existing untracked `.agents/` and `.claude/` directories. No push was made.
