# ADR 0035: Last objective-benchmark losses (R67)

Status: implemented; final verification ledger below. R62's signed authority and R65's test policy remain.
Baseline: bootstrap at 3543c949f8a0ac4cf2927fe811af31e04e72cad6. No dependency, layer, command or problem id added.

## Behavior and test-first evidence

| Item | Observed red | Fix and regression |
|---|---|---|
| F-E | Both RESULTS-2 C4 reproductions actually pushed HEAD:main with hooks bypassed: gather and zero-approval office-hours each became done after sync and land returned 0. | Markdown completion reads the base record and requires land, all six preceding gates and review. Land independently rechecks verified/reviewed product freshness, even on its completion shortcut. `R67.F-E.push-then-sync-cannot-complete-*` now retains an unfinished status and returns 3 land.stage. Existing hosted merge/cleanup is the positive control. Evidence-ticket completion remains explicit state=done. |
| Safety | Nine base-push/bypass hook probes, two malformed-base repair cases and non-hosted agent land failed before their fixes; the later amend/-n variant also failed first. | Deny-table patterns cover explicit main/master/current-default refspecs, all/mirror and implicit pushes from the checked-out base; feature pushes stay allowed. Non-hosted agent land returns 8 land.agent-merge before archive/merge writes and never prints a raw-push NEXT. Human fallback still integrates/archives before its manual-push boundary. `R67.hook.*`, `R67.land.non-hosted-agent-has-no-push-next-without-hook`. |
| Scoped repair | A malformed published config blocked both ungranted and granted attempts, because no scoped grant existed. | Only a pre-commit failure on malformed base YAML/schema can open a grant, with exactly adlc.yaml staged and a schema-valid replacement. It pins worktree, HEAD, cached base and complete index tree. One standalone `git commit --no-verify` (optional quoted -m) consumes it; changed staging, other worktrees, extra flags/chains, push bypasses and reuse refuse. The marker is local courtesy state, not signing authority. Both schema/YAML regressions include unrelated staged work and consumed-grant refusal. |
| SB-n7 | Sixteen secret-file, environment-dump and write-content probes failed first. | File/key regexes, tool lists and shell denies are shipped data. Read/Grep are wired into generated hooks. Dotenv, private keys, npm/credential files and PEM reads; obvious environment dumps; recognizable live-key/private-key literals in shell and edit payloads refuse without echoing the value. Example env files and environment references remain allowed. All existing ordinary-command controls pass. `R67.secret.*` and `hook.allows-ordinary-commands`. |
| Usability | Both the existing proof/advance case and S1 transcript rejected unknown --commit. | `advance --commit [--prove]` validates current input and changed paths, stages only scoped product/session-plan work via NUL literal pathspecs, commits and publishes before proof/gate evaluation. Unrelated/protected/CLI-session paths refuse before staging. Failed proof does not advance. Resume with no changes is a no-op checkpoint. Existing batch, three folded starts and land cleanup controls remain. |
| Timing | Unchanged 300 ms checks failed: post-edit retries 474/442/316 ms, pre-tool retries 539/841/315 ms; pre-tool sample medians 523/539/540 ms. | The kill-point test runner adds a 15 ms polling tail, and single measurements mix scheduling/Git-startup spikes with handler cost. Direct child-close measurements, a warm-up of the same event and 20-sample medians replace single unrelated-path samples. The 300 ms threshold is unchanged, matching the existing pre-tool median policy. Both performance files share this measurement helper. |

The 12-round diagnostic (temporary test removed) measured empty Node at 102–120 ms,
Git normally 62–73 ms with 285–323 ms spikes, and a direct hook median of 279 ms versus
the runner's 291 ms. Another test-value clone run and existing fsmonitor daemons were observed;
none was stopped. Revised timing checks passed: post-edit median 282 ms, pre-tool 280 ms.
All samples, including outliers, are printed; this is a median latency claim, not a worst-case guarantee.

The completed-record/raw-push variant also failed first (land returned 0). Agent change tickets
now recheck hosting before the completion shortcut whenever the session file is on base. A raw push
cannot turn that shortcut into a non-hosted agent merge, even with all earlier gates present.
Doctor's hosted check shares tracker completion instead of maintaining a second presence predicate.
Completion lazily batches base-session blobs through the snapshot reader, avoiding a Git spawn
per completed ticket and an unnecessary eager batch on every writer. Malformed session YAML
is treated as incomplete here so status retains its existing per-session recovery isolation.
The known-absent-ref file read had its own observed failing unit regression before its fix.

The former in-memory "merged" fixtures contained only that literal word on base. They now
contain valid gate-complete records; branch facts and metric expectations are preserved.
The two admission/dependency fixtures that formerly merged immediately after start now drive
real gates with the packed CLI before their human merge; their original assertions remain.
The metrics test selects its regress/finding rows by meaning rather than offsets shifted by valid gates.
The proof regression uses a real greeting check instead of the default always-green fixture check.
No historical test is pruned. The old S1 acceptance id remains, with its assertion tightened to 11.

## R66 command recount

Count each typed invocation, including approvals and separate git calls; exclude file edits,
onboarding, hook invocations and internal dispatch uniformly. These are source/transcript recounts
of RESULTS-2's exact scenario endpoints, not a third benchmark run. S6 ends at land stage + status,
as its original script does; it does not execute a merge. Recovery/deletion commands in S5 still count.

| Scenario | RESULTS-2 published before | R67 recount after | Changes |
|---|---:|---:|---|
| S1 | 19 | 12 | new/start fold saves 1; plan and work checkpoint triplets save 6 |
| S2 | 21 | 12 | script actually has 22 including Brief approval; same 7 saved, plus 3 evidence git calls owned by review |
| S3 | 6 | 4 | both ticket/start pairs fold; the second start refusal still counts |
| S4 | 9 | 8 | ticket/start fold; clone, handoff, take, next and status remain |
| S5 | 9 | 8 | ticket/start fold; worktree/branch deletion, refused start, take and next remain |
| S6 | 22 | 12 | ticket/start fold; plan, implementation and repair checkpoint triplets save 9 |
| S7 | 23 | 16 | ticket/start fold; two checkpoint triplets save 6; human question, plan-review refusal/review/resume remain |
| Total | 109 (110 with S2 ledger correction) | 72 | Same invocation granularity, no chained-command discount |

Shared full-loop spine for S1/S2: new --start; advance Brief; approve; advance --commit packet;
advance --commit --prove; review; advance; human land; human push; status --sync;
env down --rm (from the primary checkout); status = 12. Non-hosted integration is human-owned.
S2's review already commits its ignored screenshot through the existing image-validation path;
it needs no separate force-add/commit/push. S6 adds major review, refused advance, committed repair
and bad/good re-reviews, then stops at stage land/status (12). S7 adds wait/answer and cold-read
review/resume to the full-loop spine (16). S3 uses two folded new attempts, overlap override and ready.

The custom plan.tasks path also failed first; commit folding now honors that configured path.
The live packed hosted S1 regression observes **17 -> 11** commands: merge approval replaces the
non-hosted push boundary and its extra pre-cleanup sync. Do not present that 11 as the report's
non-hosted 12. All new counts fit SF's inspected 55–75 range; the independent third benchmark,
signed-mode C2/C4 probes and honesty review own any cross-tool WIN/TIE/LOSS verdict.

## Budget and authority limits

The first formatted complete implementation was 5,499 nonblank core lines. Simplification recovered
80: common deny evaluation and fully declarative patterns/tool lists/messages, shared native Git
repository discovery, batched repair identity reads, one validation/checkpoint/proof preparation path,
derived tracker interface and simpler initialization. Validation and ordinary-command controls remain.
The remaining 69 lines buy base completion validation, a scoped one-use repair and safe commit folding.
Retaining these checks cannot fit the old 5,350 ceiling after this deletion pass: R67's authorized
fallback raises the cap to **5,420**, with **5,419 measured**. No headroom beyond R67 is requested.
Measured rounded module ceilings change: host 190 -> 220, land 370 -> 380, stages 570 -> 590,
tracker/markdown 240 -> 250; all other ceilings remain. Refusal data retains its 303-line cap.

Literal push, secret and bypass guards prevent accidents; computed scripts, alternate tools and
agent-writable local repair state are not authority. Signed tags, protected base CI and isolated
human keys remain the security boundary. An unsigned/non-hosted setup cannot prevent a process
with raw Git/filesystem access from writing its bare remote; these fixes detect the reported
unfinished-session bypass and deny the supported agent path. Real hosted enforcement is unverified.

## Final verification ledger

One full `npm test` ran: **83 files, 1,098 cases, 1,079 passed, 18 failed and one deliberate
live-GitHub skip**, in **2,635.20 s**. The PowerShell wrapper consumed npm's `--` separator;
the intended worker/report flags were not forwarded, so this ran the repository's defaults.
The console was retained as `adlc-r67-full-20261113.log`; no full JSON report is claimed.
There is no second full run. Follow-ups call `npx vp test run` directly with two workers
(and requested maxConcurrency=1; individual concurrent tests still overlapped in project config).

| Full-run failures | Resolution and observed follow-up |
|---|---|
| Twelve 240 s timeouts: signed authority/Brief (2), proof profiles/escalation (4), UI cite (1), evidence completion (1), full flows (3), remote handoff (1) | All pass, unchanged assertions/timeouts, in 63–170 s in the focused rerun. |
| Literal Windows quickstart's inner 300 s shell timeout | Same published blocks pass through cleanup in 139 s. |
| Corrupt session breaks aggregate status | Completion uses parseDocument error detection instead of throwing; original recovery assertion passes. |
| Admission and dependency fixtures expect an unfinished raw-merged session to be done (2) | Fixtures pass real gates before merging, rather than relying on the F-E hole; both original assertions pass. |
| Archive-idempotence sees no archive call | Restrict the early hosting preflight to agents and retain the human archive/integration order; unchanged assertion passes. |
| Cached-read sync age exceeds 10 s under load | Assert real FETCH_HEAD refresh, then freeze Date.now for an exact 1,000 ms age check; no-fetch/no-write/ref and fetch-count assertions remain. The first attempted clock helper ticked during process startup; the final fixed preload passes. |

`adlc-r67-fixes.json` records four corrected cases passing and the ticking-clock attempt failing;
`adlc-r67-timeouts.json` records the other **14 cases passing**, including the corrected clock.
All **18/18** full-run failures therefore have observed passing follow-ups. Filtered skips do not
count as proof. The full-run console plus these reports account for **1,097 passed cases and
one deliberate live skip across 83 files**; this is a combined case audit, not a green full-run claim.
`adlc-r67-case-audit.json` mechanically matches every full-run failure by file and full test name
to an observed passing follow-up.
The cache/parser/agent-preflight fixes were made after the full run and verified by these focused cases.

Final R67/related focused run: **109/109 pass**, seven files (`r67`, `parity`, `m3-hooks`,
`fix2-hooks`, `final-signoff`, `m3-performance`, `m3fix-performance`), **386.97 s**,
report `adlc-r67-final-focused.json`. Both default/custom-task S1 transcripts are 11 commands.
Post-edit median **291 ms**, pre-tool **281 ms**; all samples including outliers are retained.
A temporary 350 ms real hook-delay mutation failed all retries (medians 636/650/638 ms);
the production source was restored byte-for-byte. No performance threshold was raised.
Final fast lane: **386/386**, including budgets, layers and acceptance-id sync.
Final contributor `check`, `lint`, `vp fmt --check`, `typecheck`, `build`, command-table `--check`,
`pack` and `smoke:packed-bin` all pass. The installed-bin smoke exercises init, ticket, start and
next; its retained fixture is `C:/Users/Jay/AppData/Local/Temp/adlc-packed-oeJ4yN`.
Live hosted enforcement and other OSes are unclaimed.

All commands run in the foreground and are awaited. Key/config/credential-capable commands use
fresh task-owned HOME/USERPROFILE/GIT_CONFIG_GLOBAL under r67-home; fixtures retain their existing
isolated Git configuration. The other agent's docs-only commit 8b36972 advanced bootstrap during
this task and is preserved. Only task-owned files are staged; no push. .claude/, .agents/ and
docs/reviews/test-value.md are untouched by this implementation. The independent third benchmark
and external review are separate work; no WIN/TIE/LOSS verdict is inferred from the recount.
