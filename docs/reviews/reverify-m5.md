# M5 independent re-verification — e8cb55d

Frozen `e8cb55d` (`bootstrap`), Windows / Node 26.13.1. Review-owned clone and probe repositories only; no tests or source edits in the main checkout or its worktrees. The main checkout receives only this report. No delegation, real database, Docker workload, GitHub write, or live SSH server was used.

**Verdict: do not ship.** The 13 original Sol reproductions are repaired, but the claimed filesystem invariant and reliable remote recovery do not hold. New cases: **1 blocker, 5 major, 2 minor**. Spark D7 remains open and T2 partly open (9/11 Spark minors closed).

Evidence root **R**: `C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/reverify-m5/repo`.
`manual-transcript.jsonl` records exact argv, cwd, explicit environment, output and exit codes. `rerun-*.log` rerun the six original, unchanged attack scripts copied from the earlier review; `attack-new.log`, `attack-more.log`, `attack-offline.log`, `attack-launcher.log`, `attack-mid-lock.log`, `last-manual.log`, `verify-d7.log` and `finish-checks.log` contain extensions. Probe data is disposable review-owned text, including files named `*.sqlite`.

## Earlier Sol findings

“Fixed” here means the **original reproduction** no longer demonstrates its original defect; the new attacks below are separate qualifications.

| ID | Original severity | Status now | Evidence on e8cb55d |
|---|---|---|---|
| S1 | blocker | Fixed differently | R1: listed `node_modules` junction is unlinked, removal exits 0, outside `data.sqlite` remains `IMPORTANT`. Unlisted and tracked-behind-link cases refuse even with force. RV1 still breaks the stronger invariant. |
| S2 | blocker | Fixed | R2: symlink `.adlc.env` refuses 3 `env.linked`; outside bytes remain `ORIGINAL DATA`. Hard-linked descriptor is replaced with a new inode, preserving its outside alias. |
| S3 | major | Fixed original reproduction | R3: inside-worktree `--rm` refuses 3 `env.rm-inside` before deletion; branch, stash, files and registration survive. Outside retry succeeds. Other partial failures remain: RV2/RV8. |
| S4 | major | Fixed differently | Original online A→B handoff/take: stale A `env up` refuses 5; `down` intentionally remains local/unfenced per ADR 0016. Key is now the second positional. Offline fencing is incomplete (RV3). |
| S5 | major | Fixed differently | R5: O'Brien path is backtick-quoted; production `parseEnv` and create/stop hooks receive the complete path. Deliberately not sh-sourceable, as ADR 0016 documents. |
| S6 | major | Fixed | R6: human `--force` refuses 3 `env.rm-kept` for unlisted `db/retained.sqlite`; bytes survive. Force can discard tracked edits after retained data is removed. Agent force refuses 8. |
| S7 | major | Fixed original reproductions | Dirty B preserves draft; version mismatch retains install NEXT; unframed JSON banner cannot crash parser; error data reports the actual published holder. Lost ACK and quoted NEXT remain broken (RV4/RV6). |
| S8 | major | Fixed | Original create-hook barrier/bind race: first up fails EADDRINUSE; second up reallocates while competitor still owns old block. `not-a-port` is replaced; a successfully started block remains stable. |
| S9 | major, pre-existing | Fixed | Exact forged `git config adlc.machine b` agent proof refuses 5 `proof.machine`; cannot advance through the machine gate. Real B proof records B/epoch 2. Physical host attestation remains the documented §15 limit. |
| S10 | minor | Fixed differently | R10 returns an implemented `node -e` common-exclude repair. `env.unignored-refusal-next-recovers` executes it and subsequent up succeeds. Original script's hard-coded `doctor --fix` is no longer the printed repair. |
| S11 | minor | Fixed original reproduction | Original second-SSH exit 255 returns 7 `handoff.spawn`, preserves B's claim and prints the launch command. A successful shell ACK still does not prove executable launch (RV5). |
| S12 | minor | Fixed differently | Collision fixture now owns clone name `port-collision`; original two-file invocation passes 11/11 with the shorter temp parent. It still asserts next-block arithmetic; isolation removes the reported cross-test collision. |
| S13 | minor | Fixed | `-V` alias and NUL/control path refuse before release; SSH delimiter precedes destination. Positive quoted path/agent argv still work. Alias shell metacharacters remain unsafe in NEXT (RV6). |

The unchanged `attack-remote.mjs` stops at its old assertion that B has taken after an SSH failure: reclamation now leaves A holding, so the script's direct B take refuses and its subsequent `git show adlc/t-1` cannot run. The remaining remote cases were rerun independently through real two-clone flows and the original PATH stubs; this abort is not reported as an executed remainder.

## Earlier Spark minors and claimed nits

| ID | Original severity | Status now | Evidence |
|---|---|---|---|
| D1 | minor | Fixed | Same inside-worktree refusal and working outside retry as S3. |
| D2 | minor | Fixed | Ready executable absent → 7 `env.hook-missing`, NEXT `adlc env up t-1`; installing the stub makes proof succeed. |
| D3 | minor | Fixed differently | One link-refusing `dotenv()` in env serves up/down/proof via the ADR 0018 same-layer edge. Remote log path is now a distinct shell expression; the duplicated local SSH launcher log is gone. |
| D4 | minor | Fixed | `up --rm`, `up --force`, and `down --force` without rm refuse 2 `env.flags`; agent `down --rm --force` refuses 8. |
| D5 | minor | Fixed | Up returns `data.key` and its human state line names the ticket. Its named test is weak: the key also appears in NEXT (mutation result below). |
| D6 | minor | Fixed | Missing descriptor with configured ready hook refuses 3 `env.not-up`; NEXT up creates it and proof succeeds. Start/take route to up when hooks/checks require it. |
| D7 | minor | Still open, changed refusal | Exact unknown-key up now exits 3 `session.missing`, NEXT `adlc start t-999`, which again refuses because the ticket does not exist. The fixed helper is bypassed by up's earlier session load; only down's unpublished miss reaches status. Check missing published session before loading it and print status. Named regression tests only published down. |
| C1 | minor | Fixed | Omitting hooks parses to three empty arrays; ordinary start/up succeed. |
| T1 | minor | Fixed | Named common-exclude recovery and behind-origin removal tests pass; reverting their respective runtime fixes makes them fail. |
| T2 | minor | Partly open | New tests cover command/flags/no-worktree/missing hook/remote failure/no-agent/force. ADR explicitly leaves dedicated `env.ports`, `env.stop-failed`, `handoff.ssh` and `~/` tests deferred; no such new dedicated regression was found. Stop failure was manually exercised. |
| T3 | minor | Fixed differently | Global 240 s timeout replaced 90 s; both remote tests finish in the original two-file invocation. No timeout was widened for this review. |
| N1 | nit | Fixed | Invalid target message lists configured machines. |
| N2 | nit | Fixed | Agent configuration refusal names `adlc.yaml`. |
| N3 | nit | Fixed | Handoff help describes remote take/spawn. |
| N4 | nit | Fixed | `disposable` appears in the DESIGN glossary. |
| N5 | nit | Fixed | Source/DESIGN explicitly make `.adlc.env` ADLC-owned and prohibit hook appends. |

## Newly reported findings

These are new review cases, not claims that every defect was introduced by this fix pass. RV1–RV5 expose incomplete repairs/pre-existing behavior; RV6 includes the new NEXT renderer, RV7 concerns the new atomic writer, and RV8 is an existing Git-failure recovery shape.

| ID | Severity | Frozen file:line | Reproduction and observed impact | Smallest fix |
|---|---|---|---|---|
| RV1 | blocker | `src/env.ts:204` | Pause real wrapped `git merge-base --is-ancestor` after entries/link validation; rename `node_modules/sub` and substitute a junction to outside containing the same `data.sqlite`; resume. Exit **0**, outside file deleted, worktree unregistered. `TOCTOU-delete` in `attack-new.log`. No product source instrumentation. | Never delete remembered leaf paths through mutable ancestors. Use atomic quarantine plus deletion that cannot traverse reparse points, or handle-relative no-follow filesystem operations. Rechecking cached `lstat` alone cannot close the race. |
| RV2 | major | `src/env.ts:188`, `:204` | Stop hook requires ADLC_KEY/PORT_BASE. Lock disposable file with `FileShare.None`, then rm: stop succeeds, descriptor is deleted, file deletion fails 7. After unlocking, the printed retry fails 3 `env.stop-failed` because env is now empty. Repeated with the lock acquired **after** validation at the real Git barrier (`mid-removal-unlocked-retry`); same result. Ordinary no-hook retry succeeds. | Preserve recovery variables outside the deletion set until worktree removal succeeds, and use them for retries. |
| RV3 | major | `src/env.ts:103`, `:291` | B legitimately takes with human `--steal`; A's fetch is stubbed unavailable before its tracking ref changes. Agent-mode up succeeds on **both** A/epoch 1 and B/epoch 2 while published holder is B. `offline-holder-fence` in `attack-offline.log`. | Refuse stale/offline **up** before hooks; keep local down available offline. |
| RV4 | major | `src/env.ts:261`, `src/claim.ts:388` | SSH rule `builtin:true, code:255` performs real B take/up then loses ACK. Error data correctly says B holds epoch 20, but NEXT is local `adlc handoff ... --to b`; executing it returns 5 because A is no longer holder. No work lost. `lost-ack-NEXT`. | After refetch, route NEXT to the actual remote holder's status/env/launch recovery when that holder already took; retry local handoff only after successful local reclaim. |
| RV5 | major | `src/env.ts:271`, `:278` | Configure remote agent `does-not-exist-m5-review`. Handoff exits **0**, `spawned:true`; B holds claim, but agent log says `nohup: failed to run command ... No such file or directory`. `remote-agent-missing`. | Resolve/check the remote executable before ACK and return a positive child-start acknowledgement; report launch failure with a remote retry. |
| RV6 | major | `src/env.ts:248` | Dirty remote worktree under `work trees O'Brien`: replacing remote NEXT's double quotes with single quotes causes POSIX `unexpected EOF` (exit 2), draft intact. Accepted alias `b;echo${IFS}INJECTED` is interpolated unquoted into NEXT; executing it with the stub PATH prints **INJECTED** locally. `dirty-quote-recheck-exact-remote` / `hostile-alias-real-PATH`. | Quote destination and complete remote command as separate shell arguments; do not rewrite quotes inside an existing command. Apply the same quoting to handoff retry machine/note fields. |
| RV7 | minor | `src/env.ts:77` | Interrupt after exclusive sibling-temp write but before rename (preload seam, exit 92). Retry up succeeds but leaves `.adlc.env.<hex>.tmp`; rm refuses it as unlisted. Existing temp-path symlink is safely refused with EEXIST and outside bytes preserved. `temp-interruption` / `temp-up-retry`. | Clean partial writes in finally and recover known owned stale regular temp files on rerun without following links. |
| RV8 | minor | `src/env.ts:208` | Without core.longpaths, 303-character disposable layout leads Git removal to fail after unregistering/deleting tracked contents. Printed same rm retry returns `env.no-worktree`; residual long directories remain and take cannot simply reattach an occupied path. Outside junction target/main Git survive. `globs-long-success` / `longpath-retry`. | Inspect registration after Git-removal failure and print a recovery for the surviving owned directory, rather than promising an idempotent registered-worktree retry. |

## Regression discrimination

**27 independent hunk mutations completed: 24 detected, 3 survived; all 25 named M5/deferred-integration regression tests exercised, zero missing and zero setup/build errors.** The survivors are below; every other tested hunk made its named regression fail.

Each mutant starts from pristine e8cb55d source, changes one recorded hunk, rebuilds, runs the named test(s) from their actual test file, then restores every runtime source file. CLI tests use that mutant's build; console test imports the mutant proc. Focused `-t` selection avoids unrelated scenarios, with the complete files checked in the baseline. Exact diffs, build logs, test JSON and stdout are in `R/mutations/`; `summary.json` records every result. No mutation was applied to the main checkout.

| Named regression | Reverted fix which it fails to detect | Result / missing assertion |
|---|---|---|
| `env.write-never-follows-linked-dotenv` | Replace atomic put with direct `writeFile(path,text)` while retaining link preflight | **Still passes**. It tests early refusal, not hard links or a destination swapped after preflight. |
| `env.flags-and-human-output` | Remove `key` from up's returned data | **Still passes**. `stdout` still contains t-1 in NEXT, so the assertion does not check the state line. |
| `env.no-worktree-next-takes-a-published-session` | Always recommend take on a missing worktree | **Still passes**. No unpublished-miss case is exercised. |

## Console, launch lifetime and platform boundary

The supplied Win32 probe measured **`visible=False`** at e8cb55d (`GetConsoleWindow` + `IsWindowVisible`), not an inferred windowsHide flag. Reverting only the hidden-node launcher produced **`visible=True`** and the console regression failed for that exact assertion; source was then restored.
Manual `start t-2 --spawn` returned while its .cmd child was still running; later log contained `BEGIN` then `SURVIVED-CLI`, under the clone's common Git directory outside the worktree. Literal quotes, semicolon, ampersand, `$HOME`, `%PATH%` and the ticket key arrived as argv, with ADLC_AGENT=1. The JSON launcher payload is parsed, not evaluated. Inherited Node/shell environment remains trusted caller configuration under §15; arbitrary NODE_OPTIONS is not an isolation guarantee.
Six further launches measured parent handles **223 → 223**. All 12 recorded child/launcher PIDs were gone at final check; a transient exit-in-progress PID in the initial 400 ms sample also disappeared. No persistent leak/zombie observed in this sample. POSIX branch is unchanged by inspection; native Linux/macOS Node execution was not available (only Docker Desktop's WSL distro, without node). Git-for-Windows sh exercises remote POSIX quoting, not native POSIX process lifetime.

## Other attack outcomes and honest-user flows

- Nested junction inside a disposable directory, a junction chain, and a disposable hard link remove only local entries; outside bytes survive. Symlink-chain dotenv refuses; hard-linked dotenv replacement preserves outside alias. These static controls do not rescue RV1's race.
- Globs including root-shaped entries and `.git/**` did not cause deletion of the worktree's parent or common Git directory. Mixed-case cwd works. The long-path failure and registration loss are explicitly RV8; normal supported core.longpaths fixture passes with a short temp parent.
- Interrupted halfway after deleting `node_modules/a.txt`: b.txt and registration remain; same rm retry without a stop hook finishes 0. A locked no-hook removal similarly finishes on retry. RV2 describes the configured-hook exception.
- Hostile ticket `t-1;echo BAD` refuses 2 before hooks; forged descriptor key/port are regenerated; hook stdout `EVIL=1` is never parsed into dotenv; newline/both-quote machine values refuse `env.value`. Hook argv metacharacters remain literal.
- Normal up/down from both main checkout and session worktree work with spaces and apostrophe in env.root. Inside rm refuses before change; the printed outside-context retry removes the worktree. Human force discards tracked changes while retaining the unlisted-file gate; agent force refuses 8.
- SSH unreachable and pre-take/version/dirty refusals reclaim A; env-up or launch failure after real take leaves B. Error envelopes name the published holder. Framed codes 2/3/4/5/7/8 propagate; framed 1/127/255 and every unframed shell/SSH code tested (1/2/3/4/5/7/8/127/255) map to 7 as ADR 0016 specifies. RV4 covers lost ACK. RV3 is the stale local belief case; no two holders were published.

## Commands and limits

`git clone <main> <R>` → `git checkout e8cb55d` → local branch `review/reverify-m5`; `npm ci --ignore-scripts` and `npm run build` passed. All launched test/manual commands ran in foreground executors and were awaited; only the CLI's explicitly tested detached agents detached.
Baseline: six requested M5/integration files, **38 pass / 1 fixture failure** from a deeply nested temp root (`$GIT_DIR too big` before long-path scenario). Repeating the original two M5 files with short `ADLC_TEST_TMPDIR=C:/Users/Jay/AppData/Local/Temp/m5r-tests` gives **11/11 pass**. Union: **39/39 selected tests observed passing**, no timeout changes. Reports: `baseline.json`, `baseline-short.json`.
Final restoration audit: clone HEAD remains e8cb55d; tracked runtime/test/config diff is empty. Restored build exits 0 and its SHA-256 exactly matches the pristine pre-mutation CLI: `afe86fc748b843351bd9643ac161c2ada7a85c085e924eb5cb35435456427034`. `verification-audit.json` confirms all 27 mutants and all 25 named regressions were accounted for.
No full 629-test repository rerun, live SSH transport/Docker/Claude, native POSIX, Node 24, or full 600-second hook expiry was claimed. The exact original remote script abort and the synthetic crash seam are disclosed above.
