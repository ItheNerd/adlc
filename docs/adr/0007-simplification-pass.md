# ADR 0007: Simplification pass; module caps follow the measured size

Accepted, 2026-11-11. Runtime source falls from 3,401 to **3,234** non-blank lines with no
behaviour change. The target was 3,050; this pass stops 184 lines above it (see "What stayed").
The 4,600 total (ADR 0006) is unchanged. DESIGN §11 is synced to ADRs 0006 and 0007 in this change.

## Before and after

| Module | Before | After | Old cap | New cap |
|---|---:|---:|---:|---:|
| proc | 111 | 104 | 115 | 110 |
| contracts | 322 | 323 | 340 | 330 |
| git | 326 | 312 | 330 | 320 |
| config | 187 | 178 | 190 | 180 |
| session | 297 | 286 | 310 | 290 |
| claim | 430 | 409 | 460 | 410 |
| proof | 164 | 161 | 190 | 170 |
| stages | 703 | 661 | 730 | 670 |
| status | 283 | 237 | 290 | 240 |
| cli | 161 | 161 | 170 | 170 |
| tracker/index | 81 | 77 | 100 | 80 |
| tracker/markdown | 298 | 287 | 300 | 290 |
| Built modules | 3,363 | 3,196 | | |
| review, env, land, host, setup, tracker/github | 38 | 38 | 1,466 | 1,466 |
| **Total** | **3,401** | **3,234** | 4,600 | 4,600 |

A built module's cap is now its measured size rounded up to ten (`test/budget.test.ts`). The six
modules no milestone has built keep their DESIGN §11 budgets: a cap of ten on an empty interface
would turn the first line of M3–M5 into an ADR. `git` includes the lock fix below (+7 lines).

## What went

- **One home per repeated sequence.** `commitSession` (session) is the one session-file commit,
  used by `start`, holder writes and push-first writes. `contention` (claim) computes live
  sessions and the admission conflict once for `start` and `take`. `command` (config) fills a
  configured argv, replacing four casts. `cardText` and `briefOf` (stages), `view` and `machine`
  (session), `proc.stdin`, `literalGlobs` (contracts) each replace two to four copies.
- **Handlers live in their definitions.** `advance`, `regress` and `wait` were functions with one
  caller, the command's `run`; they are the `run` bodies now. `start`, `take` and `handoff` lost
  their default parameters. `status` takes one filter instead of five positional flags.
- **Parallel structures.** `pushFirst` had `human` and `retry` flags that were always equal: a
  human write retries, a claim change does not. One flag. Admission takes the session's planned
  scope as an argument instead of each caller rebuilding the ticket. Invalid status rows have one
  constructor, and the session loop no longer throws a refusal to catch it four lines later.
- **Branches that could not run.** The scope-change approval re-cleared a stop `approve` had
  already cleared; `write` re-checked a ticket `get` had just returned (a vanished ticket is the
  `ticket.conflict` it always also was); `next` tested the same two conditions twice.
- **Platform instead of code.** The commit message goes to `commit-tree` on stdin (no temp file);
  `git.clean(cwd)` replaces three hand-written `status --porcelain` reads; `proc` keeps one tail
  per stream and drops the unused `signal`.

Two failure paths are stricter, on purpose: `hash-object` failing is reported as that (it used to
surface one step later), and a `git status` that fails in a worktree refuses (exit 7) where
`take` and `handoff` used to read it as clean.

## What stayed, and why the total is not 3,050

- 126 refusal sites, about 750 lines. Each is a check with its problem id, message and next
  command; the formatter gives each argument a line. A message table or a shorter helper name
  saves lines only by hiding the message from its check, so neither was done.
- Schemas (session, config, ticket: about 170 lines) and the twelve command definitions (about
  150) are data, and every key is spec.
- Every validation at a trust boundary, every data-safety guard, the batched git calls and the
  owner-export composition are untouched. `status` still loads sessions itself: it isolates a
  corrupt one as a row, where `start` must refuse.

Remaining headroom: 4,600 − 3,234 = 1,366 for an estimated 1,300 in M3–M6.

## Lock eviction (step before this pass)

A stale lock is unlinked only by the waiter that exclusively creates
`<lock>.<sha256 of the stale token>` and, holding it, still finds that token in the lock. Two
waiters used to be able to unlink in turn, the second removing the first's live lock (two holders
in 15 of 200 rounds). DESIGN §3 "Lock" carries the rule. Limit: a crash while holding that file
leaves the stale lock in place; `lock.held` names it.

## Tests

No test was weakened. Tests that called a handler directly call it through its owner's `commands`
(`run` in `test/helpers/memory.ts`); `approve` and `drop`, the transitions handed to `pushFirst`,
are exported for theirs.

Mutation sample after the refactor: 51 first-order mutants across contracts (6), config (4),
session (6), git (6), claim (7), stages (11), status (4), tracker/markdown (4), proof (2) and
proc (1). 49 were killed by the existing suite. Two survived and each got a test:

- `admission` ignoring the session's own planned scope (the new argument):
  `admission.own-planned-scope-replaces-the-ticket-files`.
- Ticket `files` without a literal segment accepted: `scope.rejects` passed for the wrong reason
  (its fixture carried a `body` key the strict schema refused); it now has a positive control.

## Verification (Windows 11, Node 26)

`npm run check`, `lint`, `fmt -- --check`, `typecheck`, `build`, `pack` and `smoke:packed-bin`
pass on the final tree. `npm test`: 427 tests, 426 passed in 527 s. The one failure is the wall
time of `perf.status-100-branches` (5,694 ms against 5,000; its seven-git-invocation assertion
passed). The machine was under outside load at the time (40–80 % CPU): the unrefactored commit
`43f320a` measured 7,231 ms on the same test minutes later, the final tree 5,320–6,923 ms. The
suite run on the first-pass tree, with the same `status.ts`, passed 426 of 426 with 2,824 ms.
A quiet rerun of that one test is still owed.

Verified before commit: check, lint, fmt, typecheck, build, pack and the packed-bin smoke pass;
`npm test` runs 427 tests in 20 files, all green (543 s; `status100` 3,465 ms).

The second ADR 0005 (`m2-protocol-recovery`) is renumbered 0008 in this change, with its references.
