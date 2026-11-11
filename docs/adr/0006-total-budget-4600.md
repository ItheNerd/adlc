# ADR 0006: 4,600 runtime lines and independent module ownership

The director raises the total runtime source cap from 4,000 to **4,600**
non-blank lines. Round-4 baseline additions increased the original estimate;
the independent design review in `docs/reviews/m2-spark.md` judged the reviewed
protocol growth essential. M3–M6 were estimated to need roughly 1,300 more lines.
The total remains a hard test, independent of individual module ceilings.
No dependency, runtime plugin loader or framework is added.

DESIGN remains untouched at the director's request; its author will sync these
rulings. CONTRIBUTING and `test/budget.test.ts` enforce the new number.
AGENTS contains no total to change.

## Module ceilings

ADR 0004 remains the baseline. These changes pay for implemented behaviour,
including command definitions moved out of cli/contracts into their owners.

| Module | Previous cap | New cap | Actual | Reason |
|---|---:|---:|---:|---|
| proc | 100 | 115 | 111 | Resolve executables before Windows detached spawn can falsely succeed |
| contracts | 300 | 340 | 322 | Pure admission/readiness, command/bootstrap, doctor-check and pre-sync guard contracts; command tables leave |
| git | 270 | 330 | 326 | Batch snapshot moves here from claim; clean-worktree adoption belongs here |
| config | 190 | 190 | 187 | Shared stage-to-slot mapping fits existing cap |
| session | 250 | 310 | 297 | Terminal-write fence, successful-publication recovery warnings, lifecycle types, shared human-answer writer and external approval contract |
| claim | 360 | 460 | 430 | Own start/take/handoff definitions and args, recovery and shared readiness; admission/snapshot leave; headroom for specified M5 handoff routing |
| proof | 190 | 190 | 164 | Own proof command fits existing headroom |
| stages | 530 | 730 | 703 | Own six command definitions/args; approval rules and gate injection replace shared dispatch edits |
| status | 200 | 290 | 283 | Own next/status commands and args; corrupt-ticket rows, released-session capacity and unified preflight |
| cli | 210 | 170 | 161 | Composition, parsing, bootstrap dispatch, pre-sync guards and envelope only; command semantics leave |
| tracker/markdown | 300 shared | 300 | 298 | Body validation, isolated reads and reserved corrupt keys fit after common command parsing moves out |
| tracker/index | 300 shared | 100 | 81 | Adapter contract, common ticket command through the selected factory, and static composition |
| tracker/github | 327 shared in DESIGN | 327 | 6 | Separate file ceiling; future adapter cannot consume markdown's allowance |
| review | 118 | 118 | 8 | Empty, wired command/gate/approval interface |
| env | 170 | 170 | 4 | Empty, wired command list |
| land | 193 | 193 | 10 | Empty, wired command/gate/approval/doctor-check/pre-sync-guard interface |
| host | 274 | 274 | 4 | Empty, wired command list |
| setup | 384 | 384 | 6 | Empty command factory receiving land's doctor checks |
| **Total runtime** | **4,000** | **4,600** | **3,401** | Hard aggregate ceiling remains independent of module ceilings |

The old grouped tracker cap is split into independent file ceilings. This is
necessary for parallel ownership; every file still counts against 4,600.
The five other empty modules use DESIGN §11 unchanged: review **118**, env **170**,
land **193**, host **274**, setup **384**. Future raises still require an ADR.

## Adding behaviour without editing the composition

Each owner exports `commands`: plain definitions containing name, synopsis,
purpose, humanOnly, args, positional cardinality, key/session requirements and
handler. Definitions supply strict per-command parsing and generated help.
Human-only command policy is enforced once by the dispatcher. The same flag
can have different types in different commands: status/start `--human` needs no
argv surgery. Globals remain in cli; adding a command never edits cli/contracts.
Commands such as init export a `bootstrap` handler instead of `run`: it receives
cwd/args without first demanding origin or adlc.yaml. Ordinary handlers receive
validated repository/config context; no fake config is passed to bootstrap.

Review and land additionally export `gates`, `approvals` and `approveArgs`.
A gate is keyed by stage; the composed gates drive advance and next/status.
Approval rules match either a wait reason or an argument flag, so a waiver can
work at any human stop. Rules receive flags and the original wait; extensions
precede built-ins. New gate/approval behaviour lives entirely in its owner.
An external approval rule may return a result before ordinary wait validation
and session publication, allowing derived merge approvals without a stored wait
or an extra session commit. Both paths use session's `recordAnswers` writer.
Land's `beforeCommands` guards run before session sync, allowing its PR write
fence to refuse publication without edits to claim or the M5 implementer's files.
The empty modules are already imported into the static composition.

Parallel ownership after this pass:

- M3: `src/review.ts`, `src/host.ts`, `src/setup.ts`; stage/review work uses review's
  gate and approval exports. Setup owns generation and doctor orchestration.
- M4: `src/land.ts`, `src/tracker/github.ts`; register the adapter in github's
  `adapters` object, land/merge rules in land's exports. CI checks should be
  exported in land's `doctorChecks`; setup's command factory already receives
  that list, so M3 and M4 do not both edit setup to register checks.
- M5: `src/env.ts`, `src/claim.ts`; environment/remote work and handoff's args
  remain in their owning files.
- None edits `src/cli.ts`, the tracker composition, or another owner's gate/
  approval table to register a command, adapter or stage gate.

## Review disposition and proof map

All Opus findings F1–F13 and Spark findings F1–F19 are addressed. The only
subpart left unchanged is Opus F13's repeated cheap refsLoaded guard in tip/show:
factoring it would add an abstraction without reducing I/O or meaningful code.
The dead lock branch, misplaced snapshot, duplicate readiness, redundant take
update, argv surgery and unused exports are removed.
The old empty-lock crash fixture now uses a complete token from an exited
process, matching the atomic writer; its concurrent serialization assertion stays.

| Review IDs | Regression or enforcing check |
|---|---|
| Opus F1 | `sync.incoming-product-preserves-worktree-and-index`, `sync.dirty-worktree-refuses-before-moving-ref` |
| Opus F2 | `take.parked-clone-recovers-without-steal`, `take.parked-owner-recovers-after-human-defer-without-steal` |
| Opus F3; Spark F3 | `drop.releases-cap-and-overlap`, `drop.terminal-preserves-claim-and-cannot-resume` |
| Opus F4 | `take.rechecks-cap-after-release`, `take.rechecks-admission-after-release` |
| Opus F5 | `split.children-start-without-overlap-override`, `split.children-unblock-parent` |
| Opus F6 | `start.crash-after-push-points-to-take`, `start.lost-ack-adopts-published-claim` |
| Opus F7 | `spawn.missing-binary-refuses-before-publishing`, `spawn.start-detached-in-worktree` |
| Opus F8 | `session.dropped-holder-cannot-publish-proof` |
| Opus F9–F10 | `handoff.without-worktree-and-defer-return-progress`, `split.children-start-without-overlap-override` |
| Opus F11 | `push-first.accepted-write-parks-concurrent-local-commit-and-warns` |
| Opus F12 | `race.stale-holder-push-parked-after-proof-push-rejection`; lost-ack/crash/split tests above |
| Opus F13; Spark F4, F8–F9, F11–F12 | `guardrail.unused-export`, `layers.imports`, `budget.module`, `lock.recovers-dead-holder-and-serializes-writers`, full lifecycle regressions |
| Spark F1 | `ticket.corrupt-record-isolated-from-status-and-start` |
| Spark F2 | `ticket.duplicate-heading-refused-before-write` |
| Spark F5 | `key.invalid-prints-actionable-next` |
| Spark F6 | `brief.defer-approval-points-to-drop` |
| Spark F7, F13 | `gate.skill-stamp`, `card.outside-session-roles`, `session.waived-finding-roundtrip` |
| Spark F10, F14–F19 | Card/prose budgets, `commands.owner-args-distinguish-human-types-and-refuse-foreign-flags`, `build.input-refused-before-opening-file`, and enforcing guardrails |

Command extraction preserves trimmed split titles (`split.retry-idempotent`
includes surrounding whitespace) and literal label values. The
`ticket.labels-stay-literal-and-review-next-preserves-them` regression checks
comma-containing labels and the exact repeated-flag repair command.

All formerly pending guardrails now enforce, including every nonzero-envelope
row. `spike.packed-bin` and `spike.expect-absent-push` are automated against the
packed CLI/real bare git. The five remaining M0 toolchain/host probes have
individual ADR 0001 rationales in the spec-sync allowlist. Stubbed external
tools cannot certify real CLI flags or real host hook payloads; their original
unverified limitations remain explicit. Historical review files are preserved.

Initial full attempts overlapped the director's five-worker mutation campaign:
six protocol cases hit 90 seconds and a snapshot waiter hit its 120-second
deadline. The packed build was ready in 11 seconds; the lost-ack reproduction
passed alone in 37.9 seconds. A loaded 100-row status measured 6.18 seconds
with seven git calls. Repository defaults remain unchanged. The director
authorized verification-only CLI timeout overrides, one full run under load
and clean reruns of affected files instead of two full runs; assertion failures
remain defects, and a wall-clock failure requires an isolated performance rerun.
Shared build/snapshot waits now honor a larger CLI hook timeout while preserving
their ordinary 120/180-second limits. Reproduction polls use the effective test
deadline and release barriers in `finally`; the lock test inherits the configured
test timeout instead of redundantly pinning the default 90 seconds.

## Verification on the shared machine

The final full run used
`npx vp test run --testTimeout=300000 --hookTimeout=300000 --maxWorkers=3 --maxConcurrency=2 --reporter=verbose`:
17 files, 246 tests, 245 passed; only `perf.status-100-branches` exceeded its
unchanged five-second assertion (6,497.6854 ms). Duration was 936.84 seconds.
With the mutation campaign still running, the required single-file rerun used
`npx vp test run test/m2-performance.test.ts --testTimeout=300000 --hookTimeout=300000 --maxWorkers=1 --maxConcurrency=1 --reporter=verbose`:
1/1 passed, status measured 3,072 ms and seven git invocations, duration 19.91 s.
This is the director-authorized replacement for two full runs. No timeout or
worker defaults in vite.config.ts changed; no mutation processes were stopped.

After the full run, the empty M4 interfaces gained pre-sync guards and external
approval results; human answer appending moved unchanged to its one shared
writer. The current packed CLI passed `approve.from-clone-without-worktree`
(1/1, 26.12 s), and current guards/layers/budgets passed 58/58 (1.24 s).
The entire current `test/m2-protocol.test.ts` then passed 16/16 (162.46 s),
using the same raised CLI budgets with `--maxWorkers=1 --maxConcurrency=2`.
All seven non-suite contributor commands passed on the final runtime source:
`npm run check`, `npm run lint`, `npm run fmt -- --check`, `npm run typecheck`,
`npm run build`, `npm run pack`, `npm run smoke:packed-bin` (PASS packed-bin).
The final deletion pass removed stale skipped-guardrail commentary; the main
deletions are the dispatch tables, duplicate predicates and redundant git work
listed above. `git diff --check` passed. No commit or push was made.
The five listed manual external-tool/host spikes and other operating systems
were not reverified here. All validation logs and retained reproductions are
under the assigned `scratchpad/m2-fix` directory.
