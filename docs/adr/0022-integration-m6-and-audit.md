# ADR 0022: Integrating M6 and completing the readiness audit

Accepted, 2026-11-12. Completes DESIGN section 10, integrates ADRs 0013-0021,
and applies [audit-spark](../reviews/audit-spark.md). R58's runtime hard cap remains
5,200 non-blank source lines. The aspirational 5,050 target was not reached.

## Integration and readiness

Merged `m6` (`4a7a595`) into `bootstrap` (`6151fc0`) as `3ea065c` with no textual
conflicts. Both fix-round-2 safety rules and M6 behaviour remain: link-safe removal,
precise program/argument hook denials and review-tree binding. Configured protected
commands contribute predicates to the same deny table. The 72-command allow list
runs with sample protected commands configured, alongside positive denial cases.

Doctor metadata lives in `templates/doctor.json`; keyed callbacks perform the checks.
Completed Node/Git floors, working/base-config comparison, clone/machine identity,
remote tracker/auth access, optional guard recommendations, env-root placement and
writability, Windows long paths, OpenSpec >=1.17 <2, remote CLI compatibility,
agent permission-mode warnings and unpublished local branches. Tests detect broken
conditions, execute printed command fixes against isolated fixtures, and recheck;
manual policy repairs edit/publish configuration before rechecking. Installer and
remote-command effects are simulated, not claims of installing host software.

Unreachable SSH, unavailable GitHub/auth and unparseable tool versions are `unknown`
with reasons. A non-hosted markdown repository with no unmerged change at land skips
hosted protection/witness checks with warnings; actual landing and GitHub trackers
still require them. Independent protection and witness checks retain independent
results. `doctor --ci` remains offline. Interactive init validates tracker and
human/agent merge answers before writes; `--yes` takes markdown/human defaults.

## Audit dispositions

| Finding | Resolution |
| --- | --- |
| F1 | Every refusal goes through the catalogue, including the six missing ids, dynamic CI/human/input ids and explicit alternate handoff exits. Catalogue has its own measured 290-line ceiling; guards reject uncatalogued constructors/codes. |
| F2 | Editing a body requires four nonempty headings before mutation; refusal prints `adlc ticket edit <key> --body -`. New-ticket skeleton semantics stay intact. |
| F3 | Reads use cached refs without fetch, publish, adoption or scope-stop writes. `status --sync` refreshes explicitly; JSON exposes sync age and older/unknown snapshots get one human line. Writers fetch first. Scope drift inspection points at `advance`, which creates the durable stop. Approval rechecks and refuses unfenced drift. |
| F4 | Retained the 300 ms limit. Lazy owner/review imports and payload-only early decisions reduce common hook work; all emitted JS chunks ship in the tarball. |
| F5 | `status --metrics` is implemented and documented as built. |
| F6 | Terminal sessions use `session.terminal`. |
| F7 | Land composes the verify gates and their actionable NEXT. |
| F8 | Stale pending-command skill text was removed on M6. |
| F9 | README describes the complete lifecycle, adoption order and manual quickstart. |
| F10 | Hosted checks skip honestly for eligible local/evidence-only repositories; enforced when needed. |
| F11 | Kept the exact `requires` pin; documented publish-config/install-version sequence. Minimum-version semantics would weaken the compatibility contract and need a separate migration, so that suggestion is deferred. |
| F12 | Admission explains that tickets without `files` run alone. |
| F13 | Retained exact cross-spawn pin; comment names `_parse` upgrade verification. |
| F14 | Removed unreachable milestone refusal and its catalogue entry (delete/merge list). No other deletion was supported by the audit. |
| F15 | Missing individual slots and the whole slot table default to `builtin`. |
| F16 | Spec records actual host-to-review and other legal dependency edges. |
| F17 | Unreadable/missing `-C` gets `git.repository` before any git spawn. |
| F18 | Test README explains historical milestone/fix files, helpers and placement for new tests. |
| F19 | Gather card/example use the same claim. |
| F20 | Snapshot precedes config lookup, batches base config and tickets, and caches fetched tips/objects. Kept proof's before/after HEAD/dirty/holder checks: caching across a subprocess would hide the movement they detect. |

The unnumbered nits are documented: transport staleness versus parked refs, the
three ref movers' distinct jobs, and a complete ADR index. No dependency was added.
Metrics derive all aggregates in one pass over the facts, keeping existing aggregate behaviour, and use raw
facts as the extension point. PR facts use one validated GitHub list and a map;
failed/malformed responses cannot masquerade as a PR. The unused-export guard now
resolves namespace/dynamic imports and destructuring using TypeScript symbols,
with a regression proving an unrelated unused export remains detectable.

## Size and spec

DESIGN is the current product contract, folding ADRs 0013-0021 into sections 5-16
and retaining one-line links in its decision log. The real tracker interface is
listed, not a fictional adapter API. No new module/layer or weakened assertion.
Per-module ceilings are measured non-blank size rounded up to ten; setup's growth
buys the missing readiness checks/questions, while other changes record actual
integration sizes. Independent total remains binding.

| Module | Lines | Cap |
| --- | ---: | ---: |
| claim.ts | 318 | 320 |
| cli.ts | 180 | 180 |
| config.ts | 189 | 190 |
| contracts.ts | 386 | 390 |
| env.ts | 285 | 290 |
| git.ts | 328 | 330 |
| host.ts | 306 | 310 |
| land.ts | 341 | 350 |
| proc.ts | 114 | 120 |
| proof.ts | 206 | 210 |
| review.ts | 228 | 230 |
| session.ts | 319 | 320 |
| setup.ts | 521 | 530 |
| stages.ts | 557 | 560 |
| status.ts | 369 | 370 |
| tracker/github.ts | 224 | 230 |
| tracker/index.ts | 84 | 90 |
| tracker/markdown.ts | 240 | 240 |

Runtime total: **5,195 / 5,200**. Catalogue: **281 / 290**, separately counted.
Shipped agent prose: **253 / 900**. Metrics were simplified before broader cleanup;
the 5,050 aspiration is deferred rather than removing behaviour or weakening tests.

## Measurements and verification

All commands run in the foreground, sequentially. Windows 11, Node 26.13.1,
Git 2.54.0.windows.1; local bare origins and scripted service fixtures.

Before/after hook medians are 20-run isolated measurements, separate from suite load:
PostToolUse **239 -> 222.5 ms**, PreToolUse **237.5 -> 222 ms**. Individual
samples can exceed 300 ms; the threshold was not raised. Final isolated threshold
checks passed first attempt: PostToolUse **223 ms <300**, 100-branch status
**997 ms <5,000**, **5 git invocations**, no fetch, one object batch.

Before PostToolUse samples: 254,302,238,239,237,254,240,222,221,219,319,254,237,222,239,239,239,224,303,238.
Before PreToolUse samples: 240,236,237,335,253,253,222,222,239,303,236,239,239,382,222,223,238,222,223,224.
After PostToolUse samples: 208,239,319,222,221,223,223,222,208,206,304,224,208,223,223,220,206,224,335,206.
After PreToolUse samples: 224,208,207,221,222,336,207,237,224,221,222,221,299,238,221,222,223,206,205,222.

Ordinary status/next invocation ceilings were lowered to 6 and mutation ceilings to 26. Observed git calls: status 5, next 4, ticket list/show 4 each, doctor 13, guide loading 7; all reads had zero fetches and zero ref writes. Writers and explicit `status --sync` retain their first fetch. The final complete suite runs are recorded below.

`npm ci --ignore-scripts`, check, lint, format check, typecheck, fast suite
(312 tests), build, pack and packed-bin smoke passed. The packed smoke installed
all chunks offline, checked the LF shebang/zero runtime dependencies, and exercised
init/ticket/start/next. Smoke repo retained at
`C:/Users/Jay/AppData/Local/Temp/adlc-packed-rkG9m5`.

Literal README manual walkthrough installed the tarball into an isolated npm prefix
and used a fresh `app` repo with a pushed demo greeting/test. It executed the README
blocks unchanged (only installation selected the documented prerelease tarball),
including self-attestation before publication, all stage inputs, plan/task edits,
proof, review and verify. Expected exits: initial init 3, Brief stop 4, local-only
land 7 with `NEXT: gh auth status`. No intervening undocumented repair. Evidence:
`C:/Users/Jay/AppData/Local/Temp/adlc-readme-final-yzz17_b1/walkthrough.log`.
The first harness attempt referenced a tarball removed by smoke's subsequent build;
repacking fixed that harness ordering before any walkthrough commands ran.

Diagnostic runs are not counted as the two final green suites: initial full run
764.92 s (34 failures) and targeted regression run 411.03 s (4 failures) exposed
old implicit-fetch/write expectations, newly strict edit fixtures, missing dynamic
catalogue ids, stale claim classification and doctor fixture/independence issues.
Those were corrected without dropping assertions. A focused repair test exposed
Git Bash selecting its bundled SSH before the test stub; the printed-fix harness
now explicitly preserves its fixture bin first. Its rerun passed.

Live GitHub/SSH, hosted merge/CI, Claude/Codex execution, Linux/macOS, Node 24,
npm publishing and independent different-model review remain unverified here.
The opt-in live GitHub test is intentionally skipped without its credentials.

Pre-final validation suites passed 775 tests with one opt-in live skip in 777.97 and 796.20 seconds, without observed retries/timeouts. Final inspection then consolidated all metric aggregates into one facts pass (the earlier version only partitioned facts once). The final full runs below supersede those timings for the committed source.


## Final full-suite pair

Both runs use the final 5,195-line runtime source and unchanged assertions/thresholds.
All 53 files passed in each run; no retries, timeouts or intermittent failures were observed.

| Run | Passed | Failed | Skipped | Total | Duration |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 775 | 0 | 1 | 776 | 809.18 s |
| 2 | 775 | 0 | 1 | 776 | 822.27 s |

The single skip is `live.github-land: real gh replies parse`, gated on live credentials.
JSON reports are retained at
`C:/Users/Jay/AppData/Local/Temp/adlc-m6-integration-20261112-final1.json` and
`C:/Users/Jay/AppData/Local/Temp/adlc-m6-integration-20261112-final2.json`.
Run 1's threshold observations were hook 222 ms and status100 1,090 ms; run 2's
were hook 221 ms and status100 1,021 ms. These suite observations do not replace
the isolated 20-run medians above.

After the pair, documentation-only consistency corrections name warning states,
structured read data, hosted-check area grouping and writer-only publication.
The packed-smoke comment now matches hosted-check skipping. No runtime source changed.

## Separate local review follow-ups

The pre-existing untracked `m6-opus.md` and `m6-spark.md` reports are separate from
this task's requested `audit-spark.md` findings. They were scanned for awareness,
not validated or applied as an additional review round. Their reported remaining
issues include guide-only missing-skill readiness severity, repairs at land without
GitHub, per-command help, ticket-reader discovery, review before a Brief and
PowerShell empty-label repair. The protected-command finding is covered by this
integration. The local reports remain unchanged and untracked; a fresh independent
review of the combined diff remains outstanding.
