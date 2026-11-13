# ADR 0034: Spark parity review fixes

Status: implemented; finding regressions pass, with one existing host-sensitive timing failure below. Review: [parity-spark](../reviews/parity-spark.md).
Contract: ADRs 0031/0032 and R62/R65. No new runtime dependency, problem id, layer or cap.

## Findings and test-first evidence

Existing coverage was checked before editing. Extend the existing packed-CLI tests and tables;
do not add another full-ticket flow or prune tests (R65).

| Finding | Observed failing regression before the fix | Root-cause change | Net core lines |
|---|---|---|---:|
| F1 blocker, F6 minor | `ticket.new-start-folds-start`: first ticket succeeds; both second and third fail `ticket.missing`. Soft assertions ensure the third actually runs. Distinct file scopes avoid admission conflicts. | A successful `Git.accepted` push clears cached tree listings when it updates the remote ref. Every subsequent reader of that handle sees the published ticket. | +1 |
| F2 major | Existing `hook.deny.*` table extended: all 13 split/reversed flags, mid-path parent, plain sudo, native del/rd/rmdir, PowerShell del/rd/ri/rm alias, Recurse-only and git -C probes were allowed before the change. Final exact-reproduction checks also showed targetless `del -Recurse -Force` and `Remove-Item -Recurse` allowed; both failed before their data correction. | Data rows widen rm flag/path matching, include plain sudo rm, native recursive deletion and common Remove-Item aliases, and allow git -C before reset. Targetless Recurse/Force prompts are denied too. Recursive external PowerShell deletion does not require Force; forced scoped git clean remains denied. No matcher-engine change. | 0 |
| F3 major | `status.isolates-corrupt-session-with-recovery-duplicate-brief`: status fails; duplicate-plan remains a running row. | `readSession` validates every known section using the shared section list. `loadSession` classifies duplicate sections as `session.invalid` inside the existing per-record isolation. Status retains the healthy ticket and recovery command; metrics and HTML stay readable. | +1 |
| F4 minor | `land.rm-removes-clean-worktree`: invocation from the session's src subdirectory removes the worktree instead of refusing. | Remove the process-wide chdir. Create the cleanup Git handle at the primary checkout without changing the caller's cwd, so the existing down/within guard refuses `env.rm-inside`. Outside-worktree cleanup still passes. | -1 |
| F5 minor | Existing batch/resume flow: `--prove` at office-hours and gather reports `proof.none` instead of the ordinary input error. | Run proof selection only at build/verify; other stages retain their normal gate and NEXT. The build proof positive control remains. | 0 |
| N1 nit | Reorder `inputSchemas` alphabetically: existing `advance.batch-stops-at-first-failure` reports `gather.input` instead of `grill.input`. | Look up each field by stage key; compose examples by stage key in lifecycle order. Keep the reordered table as the regression condition. Simplify the batch continuation to the same lookup. | +1 |

Core is **5,348 -> 5,350 / 5,350** nonblank lines, net **+2**. The removal of chdir and
the simpler continuation pay for additions; no module ceiling changes. Final changed module sizes:
git 323/330, land 366/370, session 312/320, stages 565/570; contracts stays 433/440.
F6 shares F1's regression rather than adding a duplicate. No finding skipped.

## Contract clarification and limits

DESIGN section 15 explicitly calls the destructive-shell deny table an **accident guard, not a
security boundary** (R62), describes the covered forms, and retains other sudo options, wrappers,
computed commands, scripts and raw filesystem access as residuals. Signed approvals and base CI
remain authoritative. Ordinary in-worktree deletion stays allowed; the existing 60-plus ordinary
command control is preserved and extended with scoped split flags, sudo, native commands and aliases.
Long rm flags and path-first syntax have additional table-driven coverage.

DESIGN section 15 also records proof's build/verify scope and caller-cwd cleanup refusal.
S1 moves to the primary checkout before cleanup, still **17 commands** including separate git
add/commit/push calls. It asserts the saved session-worktree path is gone.

## Verification and environment

All commands run in the foreground and are awaited. Tests and the commit use a fresh isolated
HOME/USERPROFILE/GIT_CONFIG_GLOBAL under the task's prescribed fix-parity-home directory.
Putting the repositories there initially failed Git fixture setup with Filename too long;
a short drive mapping alone did not help because Git canonicalizes bare-origin paths.
The test harness now accepts optional `ADLC_TEST_HOME`, separating its isolated home from its
short scratch-repository path; the default remains unchanged. No user Git configuration changed.

Observed checks before the final full run:

- Fast lane: **13 files, 385 passed**; budget, layers and spec sync included.
- Focused four-file run: **77 passed, 2 assertion defects** (wrong stage-error name and checking
  the primary checkout instead of the saved worktree path). Both test assertions corrected.
- Corrected parity rerun: **6/6 passed**, including all shortcuts, batch resume, post-push land,
  three folded starts and the 17-command S1 transcript. The other 73 focused cases already passed.
- Contributor formatting/lint/type checks, build and generated command-table check passed.

One full run used `npm test -- --maxWorkers=6 --reporter=default --reporter=json
--outputFile=C:/Users/Jay/AppData/Local/Temp/adlc-parity-fixes-full.json`:
**82 files / 1,061 cases in 2,255.47 s: 1,051 passed, nine failed, one deliberate skip**.
All parity cases passed in that run. The failures and their focused follow-up are:

| Area | Full-run failure | Follow-up, unchanged limits |
|---|---|---|
| Signed authority / signed Brief | Two 240 s timeouts | Both pass with two workers, 100 s / 139 s |
| CI UI evidence | 240 s timeout | Pass, 109 s |
| Two ticket-to-land flows | Two 240 s timeouts | Both pass, 169 s / 205 s |
| Cached read audit | Sync age 10.110 s against 10 s | Pass at lower worker count; no fetch/write assertions changed |
| Single pre-tool hook | Above 300 ms | Pass, 286 ms |
| Twenty-sample pre-tool median | Above 300 ms | Final candidate passes, 285 ms median |
| Single post-edit hook | Above 300 ms | Still fails; also fails on unchanged HEAD as below |

The nine-case recheck used two workers (and requested maxConcurrency=1): **seven pass, two
timing failures**. A temporary archive of unchanged HEAD **72449e7** reproduced both remaining
timing failures with the same test-home setup and no runtime edits: post-edit **477/1,429/494 ms**;
pre-tool medians **570/587/491 ms** (each limit remains 300 ms). Another test run and 140 fsmonitor
daemons were observed during diagnosis; none were stopped. This establishes baseline reproduction,
not a precise attribution of the machine's timing variation or a claim of a new performance win.

Final diff review added four exact targetless probes. The two PowerShell probes failed before the
final data correction; the native del/rd controls already passed. The final hook/ordinary-command
files pass **56/56** in 74.69 s. Final fast lane passes **385/385**. A final two-case timing check
passes the pre-tool median but fails post-edit (472/535/300.388 ms); one post-edit-only recheck still
fails (548/1,754/664 ms). No timeout, assertion or performance threshold was weakened.

Case audit across the full report and focused reports: **82/82 current files accounted for,
1,065 current cases: 1,063 passed, one deliberate live-GitHub skip, one unresolved existing
post-edit timing failure**. No filtered skip is counted as proof. Runtime source is unchanged
since the full run; the final deny data and its four added cases have the focused proof above.
The full suite is **not claimed green** on this machine. All requested finding regressions pass;
the outstanding timing failure also reproduces on the unchanged baseline.

Reports are in the OS temp directory: `adlc-parity-fixes-full.json`, `adlc-parity-fixes-recheck.json`,
`adlc-parity-fixes-baseline-performance.json`, `adlc-parity-fixes-final-hooks.json`,
`adlc-parity-fixes-final-performance.json`, `adlc-parity-fixes-post-edit.json` and
`adlc-parity-fixes-case-audit.json`. Only one full suite ran; subsequent runs were focused.
Final `check`, `lint`, formatting check, TypeScript check, build and generated command-table check
all pass. Automatic approval review rejected temporary-baseline removal with "blocked by policy".
The labeled diagnostic copy remains at `C:/Users/Jay/AppData/Local/Temp/adlc-parity-base-069515`;
no deletion fallback is attempted and no other process is stopped.

Only task-owned paths are staged. No push; `.claude/`, `.agents/` and the benchmark agent's
`docs/benchmark/RESULTS-2.md` and `docs/reviews/test-value.md` are untouched. Live providers, hosted GitHub and other OSes are not
claimed; the full suite includes the existing deliberate live-GitHub skip.
