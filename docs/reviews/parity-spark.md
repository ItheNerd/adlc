# Parity pass review (Spark)

Target: `38b0e8f` (examples) + `7fac0d6` (protocols/usability) vs ADR 0031,
ADR 0032, R64–R66, CODING_STANDARDS. Method: isolated clone, packed tarball +
rebuilt `dist/cli.js`, every item hand-driven, targeted test files only (no
full suite; a sibling instance owns the benchmark). No subagents. Cross-model
skipped: this brief forbids subagents. Claims below were driven live or are
marked not proven.

## Findings (index)

| ID | Sev | One line |
|----|-----|----------|
| F1 | blocker | `ticket new --start` fails past the first ticket |
| F2 | major | G10 under-blocks nearby destructive spellings |
| F3 | major | One corrupt session crashes `status` (T6, new surface) |
| F4 | minor | `land --rm` from inside the worktree degrades |
| F5 | minor | `advance --prove` outside build misleads |
| F6 | minor | Folded-start test covers only the first ticket (Q2) |
| N1 | nit | Batch relies on object key order |

## F1. Folded start reads a stale ticket listing (blocker)

- **What this is:** `ticket new --start` runs create then start in one
  process (`src/cli.ts:170-174`), reusing one `git` handle.
- **Problem:** startup `snapshot()` caches the ticket listing in `git.trees`;
  ticket write pushes but never invalidates it. The folded start misses the
  just-created ticket. First ticket works (no branch, no cache); every later
  `--start` fails `ticket.missing` while the ticket WAS created. Live:
  `ticket new secondfold --start` → `No ticket t-6`; separate `start t-4`
  works; with a one-line `git.trees.clear()` the 7th `--start` works.
- **Fix:** clear `git.trees` before the folded start (1 line, proven in
  clone); add a second-ticket `--start` regression test.
- **If we skip it:** the flagship shortcut errors on every real repo.

## F2. G10 under-blocks (major)

Live hook probes from a session worktree, all exit 0 (allowed): `rm -r -f
/tmp/x` (split flags), `rm -rf foo/../../outside` (mid-path `..`), `sudo rm
-rf /tmp/x`, `del /s /q` and `rd /s /q` (no rows — the native Windows
fat-finger deletes), `del -Recurse -Force` (PowerShell alias), `git -C sub
reset --hard`. Spec-literal edges: `Remove-Item -Recurse` without `-Force`
allowed; `git clean -fdx dist` blocked even scoped in-worktree.
- **Fix:** data rows for `del`/`rd`+aliases; widen the rm row to split flags
  and mid-path `..` (still data); note sudo/wrapper residual in §15.
- **If we skip it:** C5 passes its literal probes while nearby spellings
  delete anyway.

## F3. One corrupt session crashes `status` (major, T6)

- **What this is:** parity adds `C.section(body, 'Brief')` per row
  (`src/status.ts:104`) and per fact (`:215`).
- **Problem:** `section()` throws a plain Error on duplicate sections, outside
  the per-row `session.invalid` isolation. A hand-edited session with two
  `## Brief` blocks makes `status` exit 1 with zero rows — the exact C7 class.
  Proven live, then repaired. Metrics, `--html`, and wave polling share it.
- **Fix:** reject duplicate sections in `loadSession`/`readSession` as
  `session.invalid` so the row degrades instead of the command.
- **If we skip it:** one bad session file blinds every read path.

## F4. `land --rm` from inside the worktree (minor)

`land --rm` chdirs to the primary checkout then runs `down()`
(`src/land.ts:239-240`), but `down()`'s `env.rm-inside` guard reads the
already-changed `process.cwd()` — so it proceeds to delete the caller's cwd
instead of refusing like `env down --rm` (spec: "refuses like --rm"). Proven
by code; live land not hand-driven. Fix: check `within()` before chdir.

## F5. `--prove` outside build misleads (minor)

At office-hours/gather with no diff, `advance --prove` refuses `proof.none`
with `NEXT: adlc proof t-1 --help` (nonsense — no checks known yet) instead of
the real need (Brief input; plain advance says so). No gate is skipped and no
human stop is cleared: proof rows go stale on later commits, waits still stop
the batch, `--prove` cannot run while waiting. Fix: document `--prove` as
build-only, or no-op the proof phase off build/verify.

## F6. Folded-start test blind spot (minor, Q2)

`ticket.new-start-folds-start` runs on a ticketless repo, so it cannot see F1.
Needs a second-ticket `--start` positive control (~6 lines, same file).

## N1. Batch relies on key order (nit)

`Object.values(C.examples).slice(0,4)` and `names[stages.indexOf(s.stage)]`
assume literal key order matches stage order (true today: office-hours,
gather, grill, plan, review). A reorder breaks the batch fix text and field
mapping silently. Fix: index by stage key.

## What held

- G1 wave: `--once` prints per-session NEXT, starts under cap, respects cap;
  park-only-affected + resume pass in `wave.test.ts` (95 s).
- G2: pause → exit 7 + retry-after NEXT; `--ready` shows pause/unknown;
  queued start stores nothing; hanging gate returns `usage: unknown` after the
  10 s timeout; usage.mjs wired as a real gate end-to-end. 30 s/10 s bounds;
  strict `resets_at` parsing; spoof surface is base-owned config only.
- G3: present/empty/missing rows, `.env.local`-first fallback, no value leak
  (JSON and human).
- G4: check writes screenshot+console+metrics, exits 0/2, validates shape and
  args; compare medians + `inconclusive` under 5, object form, filtering.
- G5: hostile title fully escaped, no leftover tokens, stdout only, no remote
  refs; metrics and `--json` variants hold.
- G6/G7: live empty run without gh; skew clamp; edges 3.0/12.0, weights 1/2/5.
- G8/G9/R66: lines present, fresh prose (no SL copies), caps hold.
- Batch/`--prove`-at-build/`land --rm`/no-double-run/S1-17: `parity.test.ts`
  6/6 green (387 s). Double-land: no code change; R62 baseline + regression
  lock (ADR 0032 honest; exact §B.1 repro fidelity not proven from the text).
- `land --rm` dirty/unpushed refusals share `down()` guards (code-verified,
  not hand-driven); immune to F1 (fresh `repository()` handle).
- Fast gates: budget/layers/contracts 66 green; hook denys 20 green;
  ordinary-commands control green; examples+unit 74 green.
- Test genuineness: 3 reverts fail as expected (brace escape, reset-ms,
  deny-row removal). R65: no redundant new tests; levels complement.

## Spec deltas

- G9 line reworded from the ADR's SL quote to plain language ("Use everyday
  words…") — correct under the owner's never-copy-prose clarification.
- `git clean -fdx dist` moved from allow-list to deny-list — intentional,
  recorded, tested both sides.

## Verdict

Fix F1 first (blocker); F2 and F3 before merge. F4–F6 + N1 are small
follow-ups. Lean: no speculative code found; nothing to delete.
Not checked: live land, live browser, hosted GitHub, full suite.
