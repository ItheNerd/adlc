# ADR 0028: Simplification pass 3; publish-first init and ticket drop outcomes

Accepted, 2026-11-12. Code baseline: `fdb745d` on `bootstrap`. The checkout also contains `8390308`, which only adds release notes; that commit is preserved. Runtime source falls from **5,258 to 5,198** non-blank lines. R60's mandatory **5,200** ceiling is restored; the preferred 5,150 target is missed by 48. No dependency or import layer is added. The catalogue stays at 303 lines; no runtime logic was moved into templates to meet the cap.

## Rulings and scope

- **F6:** a fresh init drafts and validates config/owned files, then prints commit, push and `doctor --fix`. The tickets branch is neither created nor pushed before publication. Both already-published init and doctor fix share one branch installer, preserving an existing local branch and using non-force pushes. The doctor probe reports the successful push rather than its older ref snapshot. The packed regression `init.publish-before-tracker` failed first on the premature remote branch; it now executes the exact NEXT after one init and ends with doctor exit 0 and config on the tickets branch. README and the packed smoke follow that NEXT.
- **F20:** deferring leaves the ticket open and returns it to the ready backlog, subject to readiness, blockers and admission. The existing blocked session, claim/epoch, admission reservation and human approval to resume are preserved. Cancellation sets ticket status dropped (GitHub closes the issue), appends the reason in a ticket Cancellation entry and human session answers, and preserves the terminal session branch. Session publication precedes the tracker edit: a conflicting tracker edit refuses without overwriting it; repeating drop reconciles the two records. `drop.ticket-fate` failed first on the missing ready row, and now proves defer, dependency blocking and cancellation/reason for both adapters. The test also proves that all four ticket sections stay unchanged and that repeating cancellation with a heading-like reason leaves the ticket readable. Both preservation cases were observed red before their fixes: reason text had entered Verification, and a heading-like reason could make the ticket unreadable. A fixed Cancellation heading and a prefixed `Reason:` data line prevent both. Existing human-only, terminal, claim and defer/resume tests remain unchanged.

DESIGN §5 now states these two drop outcomes explicitly, §10 states the publication sequence, and §11 matches the measured caps. The old defer/resume contract is retained rather than creating a new session namespace or deleting a branch.

## Before and after

| Module | Before | After | Cap |
| --- | ---: | ---: | ---: |
| claim.ts | 281 | 264 | 270 |
| cli.ts | 194 | 194 | 200 |
| config.ts | 201 | 197 | 200 |
| contracts.ts | 439 | 427 | 430 |
| env.ts | 317 | 317 | 320 |
| git.ts | 317 | 312 | 320 |
| host.ts | 312 | 310 | 310 |
| land.ts | 349 | 348 | 350 |
| proc.ts | 111 | 111 | 120 |
| proof.ts | 235 | 232 | 240 |
| review.ts | 216 | 215 | 220 |
| session.ts | 303 | 294 | 300 |
| setup.ts | 534 | 534 | 540 |
| stages.ts | 532 | 533 | 540 |
| status.ts | 372 | 363 | 370 |
| tracker/github.ts | 229 | 231 | 240 |
| tracker/index.ts | 77 | 77 | 80 |
| tracker/markdown.ts | 239 | 239 | 240 |
| **Total** | **5,258** | **5,198** | **5,200** |

Every per-module cap is the measured size rounded up to ten. Raising the GitHub adapter cap to 240 buys actual issue closure/reopening for F20; the total cap falls by 100. The 900-line shipped-prose cap and 303-line catalogue cap are unchanged.

## Main simplifications

1. **Claim commands:** remove private start/handoff forwarding interfaces. Their command handlers own the same locked writes and preflight sequence; take remains shared by recovery and its command. This removes 17 lines without changing the claim fence, admission, dirty-tree or lost-ack rules.
2. **Contracts:** share handler/input types and check-name tokenization instead of parallel type/parse definitions; normalize evidence borders once and combine equivalent glob-segment checks. All schema, section-injection, cite and literal-scope guards remain.
3. **Session:** one AC-id schema and one gate/approval context replace repeated definitions. Neither serialized state nor trust-boundary checks change.
4. **Status:** one packet constructor serves triage/session cards; commands are a plain exported definition array as for other owners. A redundant ticket-status condition is removed because readiness already emits its warning. Latest-gate ranking uses a linear maximum instead of sorting.
5. **Git:** use awaited stat results consistently for directory validation and sync age; preserve missing-directory refusals, absent timestamps and clock-skew clamping.

Also: stage handlers live in their stage table, built-in approvals use their existing keyed table directly, the selected host is one name instead of a one-element array, slot defaults use an exhaustive enum record, and shell/edit guards share their owned/protected/main-checkout checks. Land's unreachable no-op gate is removed: advance refuses at land before looking it up. No test was weakened or deleted; status tests only stop invoking a removed zero-argument factory. Invocation-count assertions and all import layers remain.

The soft target was not reached. Further speculative interfaces, moving schemas/metadata out of source, and formatting tricks were rejected; the total currently has two spare lines. Land/update keep different merge recovery paths, and claim/status keep their different corrupt-record handling. This is an explicit limit, not a higher budget.

## Mutation sample

Forty first-order guard deletions/inversions across all fourteen changed runtime modules. Each mutant was applied to this checkout, its covering tests ran in the foreground, and its captured original bytes were restored and SHA-256 checked before the next mutant. Packed cases built/installed the mutated CLI; unit cases exercised the owner interfaces. Infrastructure failures do not count as kills.

First run: **39 killed, one survivor** (#13). Added `plan.check-list-delimiters`: repeated/trailing separators preserve the configured check names, and an unconfigured name still refuses. The same empty-token-filter deletion now fails that assertion. The directory and sync-age tests have valid-directory and past-stamp controls; their mutants were reapplied as well. Final sample: **40/40 killed**, every restoration verified. The branch-installer mutants are reapplied after its final shared-helper extraction.

| # | Module | Guard changed | First | Final | Covering assertion |
| ---: | --- | --- | --- | --- | --- |
| 1 | contracts.ts | catalogue assertion | killed | killed | brief.approval-rechecks-criteria: a changed draft cannot omit a ticket criterion |
| 2 | contracts.ts | dropped is terminal | killed | killed | status.ready-excludes a ticket with a dropped session |
| 3 | contracts.ts | path stays within root | killed | killed | config.env-root-inside-repository-refused |
| 4 | contracts.ts | duplicate sections | killed | killed | sections.refuse-headings-and-duplicates |
| 5 | contracts.ts | section heading injection | killed | killed | sections.refuse-headings-and-duplicates |
| 6 | contracts.ts | Brief needs an AC | killed | killed | brief.rejects: no acceptance criterion |
| 7 | contracts.ts | evidence column count | killed | killed | evidence.rejects: five cells |
| 8 | contracts.ts | evidence claim nonempty | killed | killed | evidence.rejects: empty claim |
| 9 | contracts.ts | evidence ids unique | killed | killed | evidence.rejects: duplicate id |
| 10 | contracts.ts | intent answered by human | killed | killed | contracts.decisions |
| 11 | contracts.ts | scope literal segment | killed | killed | contracts.scope |
| 12 | contracts.ts | glob backslash refused | killed | killed | scope.rejects: src\x/lib/** |
| 13 | contracts.ts | check names omit empty tokens | survived | killed | plan.check-list-delimiters: repeated and trailing delimiters preserve the named checks |
| 14 | contracts.ts | cite backslash refused | killed | killed | cite.rejects-backslash-path |
| 15 | stages.ts | running state required | killed | killed | regress.refused-during-a-human-stop |
| 16 | stages.ts | one answer per question | killed | killed | approve.needs-one-answer-per-question |
| 17 | stages.ts | drop reason required | killed | killed | drop.needs-a-reason-and-defer-blocks |
| 18 | stages.ts | policy approval direction | killed | killed | approve.no-needs-a-reason-and-never-advances |
| 19 | stages.ts | scope rejection ticket revision | killed | killed | scope-change.rejection-restores-the-approved-brief-and-needs-an-unchanged-ticket |
| 20 | stages.ts | regress cannot advance | killed | killed | regress.refuses: forward |
| 21 | stages.ts | wait reason human ownership | killed | killed | wait.refuses-cli-reasons-and-empty-questions: stuck ["Help"] |
| 22 | stages.ts | defer/cancel cannot approve Brief | killed | killed | approve.brief-with-disposition-defer-refused |
| 23 | claim.ts | start needs-review stop | killed | killed | start.refuses a needs-review ticket before it writes |
| 24 | claim.ts | start blocker complete | killed | killed | start.refuses a ticket blocked by open work before it writes |
| 25 | git.ts | directory validated before spawn | killed | killed | repository.missing-directory-refuses-before-git |
| 26 | git.ts | sync age clamps clock skew | killed | killed | sync-age.missing-stamp-and-clock-skew |
| 27 | config.ts | config version literal | killed | killed | config.rejects: schema version 2 |
| 28 | config.ts | config unknown keys | killed | killed | config.rejects: unknown top-level key |
| 29 | config.ts | protected paths literal | killed | killed | config.rejects: protected path without a literal segment |
| 30 | session.ts | session/ticket key match | killed | killed | session.rejects: key differs from ticket.ref |
| 31 | session.ts | session state/wait consistency | killed | killed | session.rejects: awaiting-human without a wait |
| 32 | review.ts | verify reviewer independence | killed | killed | verify-gate.review-row: a self-attested row |
| 33 | proof.ts | proof must pass | killed | killed | proof.fresh: a red row |
| 34 | status.ts | ready queue preflight warnings | killed | killed | status.ready-excludes a ticket unsized |
| 35 | setup.ts | F6 create missing tracker after publish | killed | killed | init.publish-before-tracker (F6): one init and its NEXT commands finish with doctor green |
| 36 | setup.ts | F6 must publish draft before doctor | killed | killed | init.publish-before-tracker (F6): one init and its NEXT commands finish with doctor green |
| 37 | host.ts | shared edit protection | killed | killed | hook.deny.protected-path |
| 38 | tracker/github.ts | F20 issue closes/reopens | killed | killed | drop.ticket-fate (F20): github defers to the ready backlog or cancels with a reason |
| 39 | cli.ts | human-only dispatch | killed | killed | policy.human-only: drop exits 8 under ADLC_AGENT=1 (H2) |
| 40 | land.ts | land stage and worktree | killed | killed | land.refused-before-the-land-stage-outside-the-worktree-and-while-stopped |

## Verification

Windows, Node 26.13.1, npm 11.20.0. All commands run in the foreground and are awaited. No push of this checkout; test origins are disposable local bare repositories.

| Command / area | Observed result |
| --- | --- |
| `npm ci --ignore-scripts` | Pass; 99 packages, zero audit vulnerabilities |
| `npm run check`, `lint`, `fmt -- --check`, `typecheck` | Pass on the final source/tests; no warnings |
| `npm run test:fast` | 329 passed in 11 files (6.54 s); includes budget, layers and guardrails |
| `npm test -- --maxWorkers=3` | Full suite once: 71 files, 1,053 tests, 1,051 passed / 1 skipped / 1 failed in 1,938.01 s. All five serialized performance tests passed. No timeout failures |
| Full-run failure and correction | The unchanged `advance.dispatches-through-plain-stage-table` source-regex test rejected the redundant explicit type annotation on `stageGates`. Removed that annotation; the complete `m1-review` file then passed all 19 tests (135.31 s), including invocation counts. No assertion changed |
| Final packed flows | F6 and F20 passed for both adapters, with ticket-section preservation, repeated heading-like cancellation reasons and terminal/defer controls. The literal README walk passed through merge and cleanup. Git-directory/timestamp checks were moved from in-process tests to the packed CLI to follow Q5; all seven flow cases have passing final results. The new timestamp fixture initially assumed FETCH_HEAD existed; allowing an already-absent stamp fixed that setup error, and its targeted rerun passed |
| Mutation sample | 40/40 unique guard mutants killed. One initial survivor got a pure consumer-level regression. Changed setup guards, drop/adapter guards and both packed-CLI Git guards were reapplied after their final changes; every reversal was byte/hash checked |
| Performance project alone, final source | 5/5 passed (127.66 s). Status over 100 branches: 1,231 ms and 5 git invocations; post-edit no match: 231 ms; both 20-sample hook checks and lock eviction stress pass |
| `npm run build`, `npm run pack` | Pass; Node 24 target; 44-file npm tarball |
| `npm run smoke:packed-bin` | Pass; offline installation, LF shebang, zero install-time dependencies; actual installed bin runs version/help, one init, published config, doctor fix, ticket new, start and next |

Final coverage is **1,052 passed / one intentionally skipped live-GitHub test**, combining the one full run with the corrected affected-file/case reruns; this is not a claim that the first full invocation exited zero. The source remained at 5,198 lines for the final performance, contributor and packed-smoke checks. No test was weakened or deleted: the two filesystem tests retain their behaviours and positive controls through the actual CLI, while the only new fast-lane case exercises the pure task parser.

The README runner executes its six published shell blocks verbatim in Git Bash against an installed tarball and local bare origin, with the GitHub interaction stubbed; it asserts done and removed worktree. It passed on the final runtime source. Packed smoke retained `C:/Users/Jay/AppData/Local/Temp/adlc-packed-KVHDAw` for inspection. Test reports and mutation logs were retained under the run's `%TEMP%/adlc-pass3` evidence directory; no generated evidence is added to source.


Independent review is left to the directing agent; this implementation sub-agent started no delegates. Live GitHub/Claude/SSH, Linux, macOS, Node 24 and publishing are not verified by local fixture runs.
