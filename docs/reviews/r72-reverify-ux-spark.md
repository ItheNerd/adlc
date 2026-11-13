# R72 usability re-count (Spark, independent)

Commit: `ff69662` (ruling R72 item 3, author Sol).
Method: live S1–S7 in scratch repos, signed default, local bare origin, `gh`/`openspec`/`ssh`/`claude` stubs, `terminal.mjs` typed-yes adapter with isolated `HOME`/`USERPROFILE`/`GIT_CONFIG_GLOBAL` and `SSH_ASKPASS`. Steps chosen from README + each command's `NEXT`. Counting by `docs/benchmark/PROTOCOL.md` §3a: every typed CLI/shell invocation counts (tool verbs, `git clone`, failed ownership attempts, repros, screenshots, killed + resume proves); file edits, typed-yes (counted with its approve), internal dispatch, hooks/CI, setup/bootstrap, and postcondition assertions do not.

Driver (own code): `C:\Users\Jay\AppData\Local\Temp\claude\a36aa472041430e5\bcb3ccc5-b74e-41c5-9091-612d5be5ff7e\scratchpad\rv72-ux\bench\run.mjs`. Raw rows: `bench/S1.jsonl` … `bench/S7.jsonl` (argv, cwd, exit, ms, stdout/stderr slice, input slice, `count`, `next`, `problem`). CLI: `bench` builds `adlc` at `ff69662` (`dist/cli.js`, `0.0.0`). All runs foreground.

## Counts

| Scenario | Sol (ADR 0039) | Spark (this report) | Agree? |
|---|---|---|---|
| S1 | 10 | 9 | No (−1, batching) |
| S2 | 10 | 10 | Yes |
| S3 | 13 | 13 | Yes |
| S4 | 12 | 12 | Yes |
| S5 | 10 | 10 | Yes |
| S6 | 15 | 13 | No (−2, clean run) |
| S7 | 13 | 13 | Yes |
| Total | 83 | 80 | — |

Endpoints (all seven): merged to `main` (`src/app.cjs` contains `hello`), final `env down --rm` JSON `status.rows` shows `t-1 done`, active worktree removed. Postconditions: 22 SSH tags total (3 each S1–S6, 4 on S7); S3/S4 claim epoch 2; S6 R1 `closed`; S7 seven product/test files changed. S2 screenshot exists and is >100 bytes (content not visually inspected — not proven it shows `hello`).

## Disagreements

1. **S1 10 vs 9.** Sol splits evidence/decisions (`advance --input`) and scope (`advance --commit --input`) into two invocations. Batched `advance --commit --input` with `{evidence, decisions, scope}` succeeds (exit 0, `NEXT adlc proof`), so the split is not required. Batching is the documented R64 precedent. Sol's 10 is achievable but not minimal; minimal following README/NEXT is 9. Sol's split path was not re-run here (not proven it still yields exactly his exits, but his transcript is consistent).
2. **S6 15 vs 13.** Sol keeps two authored/harness failures counted: a failed repair-proof (quoting error) and a refused `approve` (resume driver missing askpass). This recount ran clean first try: one repair-prove (exit 0), one merge `approve` (exit 0). The two extra counts are real invocations in Sol's transcript (correctly counted there), but they are avoidable harness errors, not product-required steps. Minimal clean S6 is 13. The exact causes of Sol's two failures were not reproduced here (not proven beyond ADR's labels).

No other disagreements. In particular: S3 refused `take` (exit 5 `claim.held`), S5 killed prove (SIGKILL, counted) + retry, S6 `node -e` repro (exit 1) + refused `advance` (exit 3 `review.repair`), and S2 `msedge --headless --screenshot` are all counted here, matching Sol.

## Findings

No blocker, major, or minor. Attacks attempted, all held:

- **Gate hiding:** `review --stage code --advance` runs the ordinary `advance` after submission (`src/cli.ts`). With an open major it returns the advance refusal (`review.repair`, exit 3, stage stays `build`, `gates.verify` unset) — proven by existing test `R72.review-advance` and consistent with this recount's S6 (major review without `--advance` → refused `advance` → repair → clean `review --advance` → `land`). No human answer, Brief, or merge stop is combined away: `land` still stops `land.merge` (exit 4) and needs human `approve` in every scenario.
- **Unasked push/delete:** `handoff --commit` pushes only the scoped checkpoint commit (asked for by `--commit`) plus the normal handoff session release; note validation runs before the checkpoint, so a missing `-m` commits nothing. `env down --rm` deletes only the session worktree (asked for by `--rm`), refuses on tracked dirt / non-disposable files (`env.rm-kept`) and on unpushed tips (`env.rm-unpushed`), keeps the branch, and `--force` is human-only with a force-purpose tag. `review --advance` pushes only the normal review + gate session commits. Nothing pushes evidence, deletes branches, or force-pushes without the flag that names it.
- **Work loss:** S3/S4 checkpoint `partial-from-A` verified on origin after `handoff --commit` and present after `take` on machine B. Checkpoint refuses outside-scope / protected / `.adlc/` paths before releasing the claim (claim stays held, work stays uncommitted). S5 killed between checkpoint commit and push resumes with the retry prove (exit 0) and merges `hello`. Detached `handoff --commit` refuses `advance.cwd` with the branch unchanged (existing test).
- **Checkpoint exactness:** `checkpoint()` (`src/session.ts`) commits exactly the `status --porcelain -z -uall` paths filtered by scope/tasks/openspec minus protected/`.adlc/`; ignored files (e.g. `.adlc/evidence/` via `.gitignore`) are untouched and uncommitted, which is why S2-style evidence does not trip the scope guard. Not proven for exotic filenames (spaces/newlines) beyond the existing suite.

Not proven (rather than assumed): deliberate live-GitHub enforcement (ADR 0039 disclaims it); S2 PNG pixels show `hello` (size-only check here); force-tag audit consumption (signed at `env down --force`, no in-repo verifier — enforcement is at sign time via the human key); `env down --rm` behavior if its trailing `status` read itself threw (not observed; status is read-only).

## Folds vs `docs/council/usability-folds-spark.md`

`ff69662` covers four of the six folds (two as explicit-flag variants of the proposed auto-folds):

| Fold | Proposal | In `ff69662`? |
|---|---|---|
| F1 `env down --rm` pushes unpushed evidence | +12/+3 | No — still refuses `env.rm-unpushed`. Remains (decided R73.2). |
| F2 `ticket new --start` auto-submits gather | +18 | No — still needs manual `advance`. Remains. |
| F3 `env down` syncs first | +8 | Yes (pre-existing): mutating commands fetch in `loadConfig` + reconcile in `claim.sync`; the included status comes from this invocation's sync. |
| F4 `handoff --commit` checkpoints | +22 | Yes: shares advance's scoped `checkpoint()` (no pathspec; commits tracked + in-scope untracked, refuses protected/`.adlc/`/out-of-scope). |
| F5 clean review auto-continues | +10/+12 | Yes as explicit `--advance` (same one-invocation count as auto; gates executed, refusal prints `advance` path). |
| F6 endpoints print end state | +8/+10 | Yes: `env down --rm` embeds `status` (with `stale` + rows); `take` already returns worktree + full session meta (stage/state/claim epoch), sufficient to continue without a trailing read. |

Remaining for a future pass: F1, F2. NOT proposed (coarse drive verbs, Brief skip, `take --clone`, cross-stop approval batching) stays correctly unbuilt.

## Leanness

`git show ff69662 --stat`: 26 files, +950/−217. Runtime (capped) delta per ADR 0039 module table: 5,419 → 5,479 (+60), cap raised 5,420 → **5,480**. Growth: `host.ts` +32 (shell parser), `session.ts` +17 (authority + shared checkpoint), `approval.ts` +14 (human/force records + `authorize`), `claim.ts` +7, `land.ts` +7, `env.ts` +5, `review.ts` +5, `cli.ts` +1; offsets: `stages.ts` −14 (checkpoint moved out), `status.ts` −12 (HTML table → escaped JSON), `contracts.ts` −2 (`Problem` alias, `refuse` default cmd, `removed+status` human line).

Every line reads paid for: `humanRecord`/`authorize`/purpose branches are the signed-authority core; `shellCommands` (~25 lines, depth-4, quote/prefix/shell/`-c` handling) is the entire accident guard with residuals documented; `checkpoint` sharing deletes a near-copy; `cli.json`/`entities.json` move static tables out of capped runtime; `confirmApproval`/`baseHistory` refactors shorten. No dead code, speculative options, or duplicated helpers found; `authorize` is reused at all five authority writers. Lean: −0 lines possible. The 60-line raise was the authorized maximum and the implementation (5,479/5,480) leaves 1 line headroom.

## Transcripts (counted steps only)

Notation: `adlc …` = `node <ff69662>/dist/cli.js … --json`; `approve` steps ran with the `terminal.mjs` typed-yes adapter (the `yes` is part of the approve, not a separate count). Setup (bare init, first clone, bootstrap commit/push, stub install) and postcondition reads (`git show …`, `count:false`) are excluded per §3a. `TICKET` = the unchanged ticket body (in raw rows).

### S1 — 9

1. `adlc ticket new "New greeting" --size xs --body TICKET --start` → 0. NEXT `cd "…/S1/a.wt/t-1" && adlc next t-1 --card`.
2. `adlc advance t-1 --input -` (Brief) → 4 `brief.approval`. NEXT `adlc approve t-1`.
3. `adlc approve t-1` (human) → 0. NEXT `adlc next t-1 --card` (why: gather — submit with advance).
4. `adlc advance t-1 --commit --input -` (evidence+decisions+scope, batched) → 0. NEXT `adlc proof t-1`.
5. `adlc advance t-1 --commit --prove` → 0. NEXT `adlc advance t-1`.
6. `adlc review t-1 --stage code --input - --advance` (findings []) → 0. NEXT `adlc land t-1`.
7. `adlc land t-1` → 4 `land.merge`. NEXT `adlc approve t-1`.
8. `adlc approve t-1` (human) → 0. NEXT `adlc env down t-1 --rm`.
9. `adlc env down t-1 --rm` (from primary) → 0, `data.status.rows` has `t-1 done`. NEXT `adlc status t-1`.

### S2 — 10

1–4 as S1 (ticket, Brief advance → 4, approve, batched advance). 5. `msedge --headless … --screenshot=…/.adlc/evidence/t-1/greeting.png file://…/src/ui.html` → 0. 6. `adlc advance t-1 --commit --prove` → 0. 7. `adlc review … --advance` (findings [], AC2 cite greeting.png) → 0. 8. `adlc land t-1` → 4. 9. `adlc approve t-1` → 0. 10. `adlc env down t-1 --rm` → 0 done.

### S3 — 13

1–4 as S1. 5. `git clone <bare> b` → 0. 6. `adlc take t-1` (from b) → 5 `claim.held`. NEXT `adlc status t-1` (why: ask holder to handoff). 7. `adlc handoff t-1 --commit -m "A checkpoint: …"` (from A, with `src/app.cjs=partial-from-A` uncommitted) → 0. NEXT `adlc status t-1`. 8. `adlc take t-1` (from b) → 0 (epoch 2). Postcondition (excluded): `git show HEAD:src/app.cjs` contains `partial-from-A`. 9. `adlc advance t-1 --commit --prove` → 0. 10. `review … --advance` → 0. 11. `land` → 4. 12. `approve` → 0. 13. `env down --rm` → 0 done.

### S4 — 12

As S3 minus the refused take: 1–4 base, 5. `git clone`, 6. `handoff --commit`, 7. `take` (epoch 2, checkpoint preserved), 8. prove, 9. review `--advance`, 10. land → 4, 11. approve, 12. cleanup done.

### S5 — 10

1–4 as S1. 5. `adlc advance t-1 --commit --prove` → killed at `git push` hang point (SIGKILL + `taskkill`, counted). 6. `adlc advance t-1 --commit --prove` (retry) → 0. 7. `review … --advance` → 0. 8. `land` → 4. 9. `approve` → 0. 10. `env down --rm` → 0 done. No lost work: retry merges `hello`.

### S6 — 13

1–4 as S1 (batched). 5. `adlc advance t-1 --commit --prove` → 0 (with `LANG===zz` crash planted). 6. `node -e require("./src/app.cjs")` with `LANG=zz` → 1 (reproduced). 7. `adlc review t-1 --stage code --input -` (major, no `--advance`) → 0. NEXT `adlc advance t-1`. 8. `adlc advance t-1` → 3 `review.repair`. NEXT `adlc proof t-1`. 9. Repair (`src/app.cjs=hello`, regression + locale tests) + `adlc advance t-1 --commit --prove` → 0. 10. `adlc review … --input - --advance` (`closed:[R1]`) → 0. 11. `land` → 4. 12. `approve` → 0. 13. `env down --rm` → 0 done. R1 `closed` on main.

### S7 — 13

1. `adlc ticket new … --size m --body TICKET --start` → 0. 2. `adlc wait t-1 --reason reserved -q "Size m needs the human interview"` → 4. NEXT `adlc approve t-1 -m "Answer"`. 3. `adlc approve t-1 -m "H1: scope is greeting, no network"` (human) → 0. 4. `adlc advance t-1 --input -` (Brief citing H1) → 4 `brief.approval`. 5. `adlc approve t-1` (human, Brief) → 0. 6. `adlc advance t-1 --commit --input -` (evidence+decisions) → 0. 7. `adlc review t-1 --stage plan --input -` (findings []) → 0. 8. `adlc advance t-1 --input -` (scope) → 0. 9. `adlc advance t-1 --commit --prove` → 0. 10. `review --stage code --advance` → 0. 11. `land` → 4. 12. `approve` → 0. 13. `env down --rm` → 0 done.

First S7 attempt failed at step 4 (`brief.human-interview`, exit 3) because the Brief did not cite H1; fixed by adding `H1` to the Brief Problem line (matching Sol's driver), cleaned, and re-ran green. The failed draft is not counted (setup, not a scenario step).
