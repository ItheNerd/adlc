# Defects found while hardening the suite against mutants

Commit `46f5d5a` (`bootstrap`), Windows 11, Node 26. Found while writing `test/mutation-*.test.ts`. Both are
fixed since; each has a test that names its id.

## D2 (major): `lock` is not exclusive while a stale lock is evicted

`src/git.ts` `lock`: a waiter that finds a dead holder reads the lock file, checks it still has the content it
read, then unlinks it. The check and the unlink are two steps. Two waiters can both pass the check; the first
unlinks and links its own lock; the second then unlinks **the first waiter's live lock** and links its own. Both
run their action.

- Reproduction: `test/mutation-unit.test.ts` `lock.stale-eviction-keeps-one-holder` (skipped: a race). Eight
  waiters in one process on an empty lock file older than 3 s: 31 of 60 rounds had two holders at once; on a
  lock file naming a dead pid, 27 of 260. Run it with `test.skip` changed to `test`.
- Seen in the existing suite too: `lock.recovers-empty-crash-and-serializes-writers` (two waiters) failed once
  with `expected 2 to be 1` on unmodified `git.ts` while the machine was loaded.
- Effect: after a crash leaves a lock behind, two commands for the same key (or two ticket writes) can
  interleave. `update-ref` CAS and the push still fence the published history, so the damage is a refused or
  parked write, not a lost one; the session file in the worktree can be refreshed by the loser.
- Fix direction: evict by `rename` of the stale file to a unique name (atomic, one winner) before linking, or
  re-read after `link` and back off when the token is not ours.
- **Fixed.** Eviction is exclusive as well: a waiter that finds a dead holder hard-links its own candidate to
  `<lock>.<sha256 of the stale token>` (the grave). Only the waiter that creates the grave re-reads the lock and
  unlinks it if it still holds that stale token, then removes the grave; the others wait. A late waiter that gets
  the grave after the eviction finds another token and unlinks nothing. `rename` was not used: it cannot compare,
  so a waiter could move a live successor away and a third could link in the gap. Limit: a crash while holding a
  grave leaves that stale lock in place (`lock.held` names the file). The reproduction now uses a dead-pid token
  (an empty lock file is no longer evicted at all) and runs as a stress test, 200 of 200 rounds clean; the
  unfixed code broke 15 of 200.

## D1 (minor, judgement call): a split child copies the parent's `sources`

`src/tracker/markdown.ts` `split` builds a child from the parent's frontmatter, so the child gets the same
`sources`. DESIGN §2 calls `sources` the intake identity ("exact match dedupes"). Two tickets then share one
identity, and once the parent is dropped, `adlc ticket new … --source <url>` returns the first child as
`merged_into` instead of creating a ticket.

- Reproduction: `test/mutation-claim.test.ts` `split.children-do-not-share-the-parent-intake-source`
  (`test.fails`): `ticket new One --source https://issues.example/1`, `split t-1 --into Child`; `t-2` has
  `sources: [https://issues.example/1]`.
- The same copy carries `labels` (so `needs-review` and `solo`), `files`, `size` and `priority` to the child;
  those look intended.
- **Fixed in `bcfcf66`** ([ADR 0008](../adr/0008-m2-protocol-recovery.md), safe sync, recovery and admission: "split children inherit files and labels
  but not source dedupe links"). A child is a new request, not the intake item the parent came from, so
  dedupe-by-source keeps one ticket per source. The test is a plain test now.

## Not defects, but worth knowing

- `build.unpublished` (`src/stages.ts`) was reported unreachable in `m1-fable-mutation.md` (S34). It is
  reachable offline: `sync` cannot publish, the proof row is written locally, and the gate then refuses. Now
  covered by `build.refuses-unpublished-product-commits-while-offline`.
- `adlc next` during an agent stop exits 4 through two guards (`integrity` and the envelope's `wait ? 4 : 0`),
  and `advance` through `integrity` and the `state === 'running'` check. Removing either one alone changes only
  the problem id, not the exit code.
- A ticket's `status: dropped` cannot be set through the CLI in M2 (no flag); the guards that read it
  (`start.unsized`, source dedupe, ranking) are reachable only from a hand-edited tracker branch. They are tested
  at unit level.

## Mutation run this came from

335 first-order mutants over `src/` (the 146 of `m1-fable-mutation.md` re-applied to the current code, plus 189
for claim, admission, tracker, status, proof selection, publish and the new config keys). Per mutant: the
existing tests that exercise the guard, then the new `test/mutation-*.test.ts`.

| | mutants | killed before | killed now |
|---|---|---|---|
| Earlier survivors (88; one split in two) | 89 | 10 | 88 |
| Earlier kills | 57 | 55 | 57 |
| New guards | 189 | 74 | 183 |
| All | 335 | 139 (41.5 %) | 328 (97.9 %) |

Still surviving:

- `session.ts` `git.update(ref, sha, tip)` without the old value (N06): needs a write between two steps inside
  the lock; no seam.
- `git.ts` re-read before unlinking a stale lock (L6): since the D2 fix the re-read happens under the grave, and
  `lock.stale-eviction-keeps-one-holder` kills its removal.
- Redundant with a second guard, so removing one changes nothing observable: park in `take` (also parked by
  `pushFirst`), `ticket.missing` inside `write` (also in `get`), `tracker.offline` in `cli.ts` (also in the
  tracker), `session.missing` in `sync` (also in `loadSession`).
- `skill.missing` in `stages.ts` (S65): not tested.
