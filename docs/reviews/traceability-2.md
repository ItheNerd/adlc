# Traceability re-audit — cc0bd7f (2026-11-12)

Frozen source: `cc0bd7fa2cb22066c37ab563ae0c241674a5ba1d`, cloned from the requested repo into `C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/trace2-sol`, branch `audit/traceability-2`. This audit ran no tests and changed no source in the main checkout; its only write there is this report.
Evidence: `C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/trace2-evidence` (five original JSON reports/logs, exhaustive file/acceptance coverage and before/after verdict ledger); `C:/Users/Jay/AppData/Local/Temp/adlc-trace2-hand` (retained temp repos, installed tarball, observations.json, transcript.jsonl, README script and variant artifacts). Drivers are sibling trace2-hand*.mjs files. H ids refer to direct installed-CLI probes, not suite assertions.
Inputs re-read: previous traceability audit; R59; ADR 0024; GOAL; all 18 brief requirements; baseline and addendum; comparative §3; current owners/cards/templates/tests and relevant DESIGN promises. Historical requirement ids/denominators are preserved: A=43, B=18, C=141, D=281. D is the prior atomic acceptance/doctor/command/exit/extension/limit inventory; additional §9 prose defects remain explicit below rather than changing its denominator.
R59 is binding: RECIPE = host/adopter procedure; JUDGEMENT = honestly assigned to cards/reviewer; CUT-BY-RULING = deliberately absent/deferred v1 feature; OWNER-ONLY = project-owned implementation or live owner conformance. None means observed implementation. Instruction-delivery tests never prove agent behavior. MET below means the ruled mechanism, within its stated trust boundary.

Harness stops are retained, not counted as product failures: the suite builder removed the original dist tarball (repacked outside dist); after the stub merged a PR, a later fixture-config push correctly refused non-fast-forward (merged origin/main and resumed, preserving fixture work). No suite test was rerun or assertion hidden.

**Observed verification.** `npm ci --ignore-scripts`, build and npm pack completed in the clone. Full suite ran once in five disjoint file groups, sequentially in foreground, with maxWorkers=3 and short owned ADLC_TEST_TMPDIR. All original reports are retained; no failing assertion was overlaid away.

| Group | Files | Passed | Failed | Skipped |
|---|---:|---:|---:|---:|
| 1 | 10 | 335 | 0 | 0 |
| 2 | 10 | 67 | 0 | 0 |
| 3 | 16 | 207 | 0 | 0 |
| 4 | 13 | 144 | 0 | 1 |
| 5 | 10 | 74 | 0 | 0 |

Coverage audit: **59/59 current test files**, no duplicate or missing file; **827 passed, 1 skipped**. The skip is live.github-land and provides no proof. Budget/layers/guardrails passed; runtime 5,199/5,200, shipped agent prose 262/900, refusal catalogue 299/300. Contributor check/typecheck/format and generated-table checks are recorded in checks.log. Windows / Node 26.13.1 only; real hosts/GitHub/SSH, hosted CI, Node 24, Linux/macOS, submodules and publishing were not exercised.
The installed tarball’s README supplied all six setup→ticket→manual gates→merge→cleanup shell blocks verbatim (H01; only expected init/human exits are handled by the harness). Cleanup succeeded and the directory was gone (H02). A separate fresh repo followed init --yes and its printed NEXT to doctor exit 0, with warnings allowed (H03–05). An evidence ticket completed without product changes or a PR (H50–67). Neither local bare pushes nor stubs establish hosted conformance.

**Totals, before → after.** All statuses sum to the fixed denominator.

| Set | Before | After |
|---|---|---|
| A baseline (43) | 28 MET / 15 PARTIAL | 37 MET / 2 RECIPE / 4 JUDGEMENT |
| B brief (18) | 12 MET / 6 PARTIAL | 15 MET / 2 PARTIAL / 1 JUDGEMENT |
| C adopted/adapted (141) | 94 MET / 41 PARTIAL / 2 MISSING / 3 RECIPE / 1 CUT-BY-RULING | 102 MET / 4 PARTIAL / 1 MISSING / 8 RECIPE / 15 JUDGEMENT / 5 CUT-BY-RULING / 6 OWNER-ONLY |
| D spec inventory (281) | 250 MET / 30 PARTIAL / 1 CUT-BY-RULING | 269 MET / 1 PARTIAL / 1 RECIPE / 2 CUT-BY-RULING / 8 OWNER-ONLY |

**Every changed verdict.** Unchanged PARTIAL/MISSING rows follow separately. Grouped D ids retain their original atomic counts.

| id | before | after | evidence |
|---|---|---|---|
| B1 | PARTIAL | RECIPE | R59/6; README Scheduled intake; cards/intake.md; H35 (delivery, no scheduler execution) |
| B4 | PARTIAL | MET | readiness in contracts.ts; ticket.incomplete-body-not-ready; H36 whitespace-only Outcome refused |
| B7 | PARTIAL | MET | admission.solo_labels; admission.solo-labels-from-config; H38 custom schema-change label refused |
| B16 | PARTIAL | MET | stages.ts:uncovered; brief.omitted-ticket-criterion-refused; H10–14, H48b V10 cannot cover V1 |
| B18 | PARTIAL | JUDGEMENT | R59/11; templates/guides.yaml project-map; guide.project-map-template; H07 loads adopter map |
| B22 | PARTIAL | JUDGEMENT | R59/8; DESIGN §15 and cards/build.md; configured green checks do not prove appropriate new tests |
| B23 | PARTIAL | JUDGEMENT | R59/8; DESIGN §15 and cards/verify.md; H60–62 proves file validation only |
| B26 | PARTIAL | MET | templates/checks.yml, host.ts ci; ci.hook-runs-configured-checks; H46 fails scan seam, H47 passes |
| B27 | PARTIAL | MET | same runnable configured-check seam; H46–47; stack setup/dependency checks remain adopter configuration |
| B28 | PARTIAL | MET | land.ci and doctor scan/preview names; doctor.audit-required-scan-and-preview; H26–28, H45 |
| B29 | PARTIAL | JUDGEMENT | R59/10; DESIGN §15, README Weekly review; status.metrics-top-reasons-next; stamp H54 now correct |
| B32 | PARTIAL | MET | setup.ts rows/areas effort; doctor.rows-carry-effort; H44 JSON effort fields |
| B41 | PARTIAL | MET | status.ts card criteria prefix; card.ticket-criteria-shown-first; H09 |
| B44 | PARTIAL | MET | markdown tracker source default; intake.source-defaults-needs-review; H31–34 |
| B45 | PARTIAL | RECIPE | R59/6 + R44; DESIGN §15 assigns since cursors to host; intake recipe/card H35 |
| O8 | PARTIAL | JUDGEMENT | R59/8; deterministic profiles/coverage retained; test choice, test-first and GUI execution are judgement |
| O12 | PARTIAL | MET | cli.ts metadata + scripts/command-docs.mjs; docs.command-table-generated; H42–43, H74 |
| O14 | PARTIAL | MET | init/NEXT and native cleanup; readme.quickstart-literal-windows; packed README H01–06, H30, H76 |
| O17 | PARTIAL | MET | All 43 baseline rows have R59-scoped dispositions; 37 mechanisms, 2 recipes, 4 judgements; not independent agent conformance |
| C3 | PARTIAL | JUDGEMENT | R59/6,10; deterministic duplicate/admission guards pass; ambiguity/size judgement in triage card (§15) |
| C4 | PARTIAL | RECIPE | R59/6; host source tooling + intake card, README scheduling; H31–35; no built polling claim |
| C7 | PARTIAL | RECIPE | README complete-body evidence recipe; evidence.done-without-pr; H50–67 (no product change or PR) |
| C17 | PARTIAL | JUDGEMENT | R59/11; proposed project-map guide; guide.project-map-template; maps remain judgement (§15) |
| C20 | PARTIAL | JUDGEMENT | R59/11; cards/grill.md glossary/ADR instructions; §15 explicitly judgement |
| C21 | PARTIAL | JUDGEMENT | R59/11; cards/gather.md scratch prototype instruction; §15 explicitly judgement |
| C39 | PARTIAL | JUDGEMENT | R59/10; orchestrate stranded/human sweep instructions; §15 makes no behavioral guarantee |
| C40 | PARTIAL | MET | roles.*.start selected in status.ts:card; card.size-starts-rung; H09 explorer xs starts rung 1 |
| C45 | PARTIAL | OWNER-ONLY | R59/16; generated host files/stub guards pass; actual Claude/Codex sessions unverified (§15) |
| C46 | PARTIAL | OWNER-ONLY | R59/3; ADR 0024 ledger 3 explicitly leaves resource implementations project-owned; argv seam is not fairness proof |
| C49 | PARTIAL | JUDGEMENT | R59/10; skills/adlc/SKILL.md host continuation loop; §15 judgement, no owned runner/evaluation |
| C51 | PARTIAL | MET | generated flags/exits, hook exemption, internal bug envelope; H42–43, H74; closing-docs tests pass |
| C68 | PARTIAL | JUDGEMENT | R59/11; cards/gather.md puts prototypes outside worktree; §15 judgement, no artifact-production claim |
| C71 | PARTIAL | JUDGEMENT | R59/10; cards/verify.md hypotheses before summary; §15 judgement; delivery is not performance |
| C72 | PARTIAL | JUDGEMENT | R59/10; cards/verify.md fresh bounded second opinion; §15 judgement |
| C76 | PARTIAL | JUDGEMENT | R59/10; verify spotted-findings follow-up instruction; §15 judgement |
| C81 | PARTIAL | MET | persisted V ids + Brief coverage/revision checks; closing.test.ts; H10–14, H48b |
| C82 | PARTIAL | JUDGEMENT | R59/8; build card lowest effective test ladder; §15 judgement |
| C83 | PARTIAL | JUDGEMENT | R59/8; test-first request remains judgement; §15; green proof is not a red-first receipt |
| C84 | PARTIAL | MET | proof.ts check/config/expanded argv cmd hash; proof.command-change-stales; H63 timeout, H85 changed basename expands argv differently |
| C91 | PARTIAL | MET | tracker/github.ts ciRead only pass; land.skipped-required-check-refused; H26 skipping, H27 unknown bucket refused |
| C93 | PARTIAL | RECIPE | R59/3,8; README Browser performance recipe over configured perf check/trace; no driven browser claim |
| C94 | PARTIAL | JUDGEMENT | R59/8; verify desktop/375px/console instructions; §15 judgement |
| C95 | PARTIAL | MET | configured risk/profile/security-axis seam + CI checks; review.axis-configured, verify.profile-union; H46–47; no owned scanner |
| C99 | PARTIAL | CUT-BY-RULING | R59/15 explicitly cuts draft/ready choreography; DESIGN §15 |
| C101 | PARTIAL | CUT-BY-RULING | R59/15 explicitly cuts writing-format enforcement; DESIGN §15; merge method remains configurable |
| C112 | PARTIAL | OWNER-ONLY | R59/3; ADR 0024 ledger 3 leaves services project-owned; env hooks/ports do not prove database or cookie isolation |
| C114 | PARTIAL | OWNER-ONLY | R59/3; ADR 0024 ledger 3 leaves resource implementation project-owned; no CPU/RAM implementation claimed |
| C116 | PARTIAL | OWNER-ONLY | R59/16; ADR 0024 Unverified explicitly includes submodules; no conformance fixture credited |
| C120 | PARTIAL | CUT-BY-RULING | R59/14 cuts durable log artifacts; local overwritten logs honestly disclosed in ADR 0024 |
| C121 | PARTIAL | RECIPE | R59/18; README raw-facts + gh latency recipe; H77–78 empty/running/skew; no owned timing/token consumer |
| C122 | PARTIAL | JUDGEMENT | R59/10; README Weekly review + land friction instructions; §15 judgement |
| C126 | PARTIAL | RECIPE | R59/6; source adapters belong to host tooling; intake recipe H35; no core adapter implementation claimed |
| C131 | PARTIAL | JUDGEMENT | R59/11; project-map proposed template + human-authored glossary/ADRs; H07; §15 judgement |
| C132 | PARTIAL | MET | existing adoption/NEXT checks pass; migration explicitly deferred by ADR 0024; H03–06, H48 |
| C135 | MISSING | CUT-BY-RULING | R59/4 removes v1 behavioral cards/nightly promise; DESIGN §§11,13,15 list future work |
| C136 | PARTIAL | OWNER-ONLY | R59/16; actual hosted OS/Node matrix and live provider remain unverified; live.github-land skipped |
| C138 | PARTIAL | MET | release guard + green checks before publish; release.guard-refuses-bad-tag-version-ancestry; H71–73 prerelease/build variant |
| D12/M0/unproven | PARTIAL | OWNER-ONLY | R59/16; all five manual probes remain unexecuted here; acceptance-ledger.json records absence, not passes |
| D12/M2·0/unproven | PARTIAL | MET | gate.skill-stamp-current-host passes; H54 repository Codex copy beats home and Claude copies |
| D12/M4/unproven | PARTIAL | OWNER-ONLY | R59/16; live.github-land is the sole suite skip; hosted behavior unproved |
| D5/ticket,status,start,regress,review,take,split,drop,env,land | PARTIAL | MET | docs.command-table-generated + whole-suite command tests; H08, H26–43, H64a–d |
| D5/next,handoff,wait,approve,hook | PARTIAL | MET | generated definitions/help include flags/shared exits and explicit hook exemption; H09, H13–14, H40–43, H64a–d |
| D5/exit 1 | PARTIAL | MET | json.internal-error-envelope passes; H74 injected init write failure remains exit 1 + JSON + NEXT |
| D16.5 | PARTIAL | RECIPE | R59/6; host scheduling/filtering/since cursor explicitly outside core (§15); H35 intake delivery |
| D16.11 | PARTIAL | OWNER-ONLY | R59/16; real host adapter conformance explicitly unverified (§15), no stub counted as live proof |
| D16.12 | PARTIAL | CUT-BY-RULING | R59/17 + ADR 0024 defer migration until v2; DESIGN §16 honest; H48 refuses unknown major |
| D15.4 | PARTIAL | OWNER-ONLY | R59/16; real GitHub witness name/provenance behavior unverified (§15); stub CI tests pass |
| D15.17 | PARTIAL | MET | §15 now says decoded file only, never captured GUI action; ui.signature-only-image-refused; H60–62 |
| D15.24 | PARTIAL | MET | tracker/github.ts overflow warning; tracker.github.list-overflow-warns; H69–70 1001 long issues/PRs |

**Every still-open requirement and smallest closing change.**

| id / name | verdict | mechanism/test gap and smallest change |
|---|---|---|
| C65 Required skill readiness; C128 skill provenance; D10.6 slot readiness | PARTIAL | F2: stamp resolver is fixed, but doctor examines first installed-host metadata; DESIGN still promises human routing and content-lock drift. Inspect each detected host’s metadata; remove the unsupported human-route/content-hash promises in §7 (name-only lock is allowed by ADR 0024). Add the two-host disabled-metadata regression. |
| C67 OpenSpec boundaries; C96 semantic/bookkeeping closure | PARTIAL | F1: proof stales correctly, but reproof lets the old review pass semantic spec edits. Apply the narrowed bookkeeping comparison to review/land freshness; add review→semantic edit→reproof→refusal, with task-box/archive controls. |
| C139 Self-dogfood | MISSING | At this commit docs/dogfood contains PLAN.md only; no RUN.md, own session/review or completion receipt. Execute the approved real-ticket no-push plan, record the pinned bootstrap exception and actual stops/receipts; keep hosted follow-up owner-only. Fixture flows are not self-dogfood. |
| O9 Best reference features | PARTIAL | Aggregate depends on C65,C67,C96,C128,C139; close those rows, then re-audit. No extra subsystem needed. |
| O15 Repository develops itself | PARTIAL | Tests/toolchain/release/docs exist; real own-ticket execution is absent (C139). Run and record it; live card evaluation is explicitly cut from v1, not this gap. |

**R59 ledger re-run (all 22 items).**

| # | resulting disposition | observed basis / untested variant |
|---|---|---|
| 1 | MET | Persisted V ids and submission/approval/revision coverage tests pass; H10–14 omissions/drops; H48b proves V10 cannot accidentally satisfy V1. H09 starts packet with criteria. Semantic adequacy remains judgement. |
| 2 | MET | Only pass passes; H26 skipped and H27 unknown buckets refuse; H28 pass reaches human merge. H22/H28 PR body discloses non-UI reviewer-only AC; resulting merge need not equal PR head id. |
| 3 | MET at configured-check seam; OWNER-ONLY implementations | H46 configured scanner failure exits 2; H47 passes. Doctor warns on absent scan/preview names; env-ready scans need their own job (named suite test passes). H45 explicit land.ci names are CLI-required witnesses, not proof of hosted deployment or scanning. No owned service/resource/scanner claim credited. |
| 4 | CUT-BY-RULING | DESIGN §§11,13,15 explicitly make live behavioral card/nightly evaluations future work; no absent test:cards counted as implementation. |
| 5 | MISSING | Only dogfood PLAN.md exists at cc0bd7f; follow-up is not execution. |
| 6 | MET + RECIPE | H31–36 source review default, agent removal deny, dedupe, incomplete body; H38 custom configured solo label. Poll/filter/schedule/cursor is honestly host-owned. |
| 7 | MET + RECIPE | Packed literal README and printed NEXT onboarding pass; invalid tracker H06 refused; evidence-only H66 done; cleanup H30 works; H75 missing-descriptor refusal and H76 recovery record variant. |
| 8 | JUDGEMENT | §15 and build/verify cards explicitly distinguish test choice/test-first/GUI actions from mechanical receipts. H60–62 is file validation, never driven-app proof. |
| 9 | PARTIAL (resolver fixed) | H54 stamps current Codex repository content over Claude/home alternatives; gate.skill-stamp-current-host passes. F2 leaves readiness metadata and §7 promises unresolved; plugins explicitly unsupported. |
| 10 | JUDGEMENT | Orchestrate/verify/land and skill instructions cover sweeps, hypotheses, opinions and continuation; §15 says behavior is judgement, no live evaluation claimed. |
| 11 | JUDGEMENT; proposed guide delivered | templates/guides.yaml proposes project-map; H07 loads an adopter-created map. Glossary, ADR, map and scratch prototype creation remains judgement (§15). |
| 12 | MET | Optional size→start rung is validated data; H09 xs explorer starts at configured rung 1, beyond the closing unit’s l builder case. |
| 13 | PARTIAL | Named semantic-proof tests and H23 correctly stale proof. H24→H25 defeats the broader closure: after reproof, the old review still permits land (F1). |
| 14 | MET identity; CUT-BY-RULING durable artifacts | H63 timeout stales identity. H64c preserves proof across clones with the same t-key basename (same expanded argv); H85 worktree rename changes {repo}, stales proof, and H86–87 refresh successfully. Logs remain local/overwritten, as explicitly allowed. |
| 15 | CUT-BY-RULING | Draft-ready choreography and writing-format enforcement explicitly cut in §15. Normal PR behavior remains covered. |
| 16 | OWNER-ONLY | Real hosts/GitHub, platforms, submodules and manual M0 probes remain honestly unverified; sole live-GitHub suite test skipped. |
| 17 | MET effort; CUT-BY-RULING migration | H44 every detail row has effort; schema v2 H48 refuses. ADR 0024/§16 defer migration until a v2 exists. |
| 18 | RECIPE | H77 reads actual facts; H78 performs README timing calculations with stubbed empty/running/skew replies. No built timing consumer or token instrumentation claimed. |
| 19 | MET offline guard | Named release test passes; H71 prerelease+build tag succeeds, H72 wrong build metadata fails, H73 matching tag off main fails. Publish is after guard/checks/tests. No publishing run claimed. |
| 20 | PARTIAL documentation reconciliation | Command table/flags/exits/hook exception/internal envelope pass (H42–43,H74). Generated table tests do not inspect stale §7/§9/§13 prose or verify-card format instructions (S6,S7,S10,S12). |
| 21 | MET mechanisms / §15 limit | H60 signature-only and H61 corrupted final PNG chunk refuse; H62 real PNG succeeds. H69–70 1001 long issue/PR records warn without truncation. §15 honestly says decoded file only; stale §9 wording remains item 20. |
| 22 | Audit completed; aggregate goal incomplete | This independent frozen-clone rerun closes the audit action, not O9/O15 or F1/F2. R59 dispositions are not relabelled behavioral MET. |

**Defeated closing claims and reproductions.**

F1 — MAJOR, pre-existing exemption incompletely closed (ledger 13; C67,C96). In nexts.wt/t-1, after a clean code review at verify, add and commit openspec/specs/security/spec.md with changed policy. `adlc advance t-1` correctly refuses proof.stale (H23). Run `adlc proof t-1`, then `adlc advance t-1`: it reaches land with the original review.sha (H24–25). Land/approval subsequently merge the fixture (H28–29). review-before-after.json records identical old/new review identity. This variant was absent from the named closing tests, which prove stale test rows, not stale reviews after refreshing those rows.
Root: src/review.ts:54 and src/land.ts:25 still use contracts.ts:283 product(), which drops every openspec/** path; proof.ts:57 alone has the narrowed semantic comparison. Reuse the semantic/bookkeeping check for reviews and land. No source mutation or private-field forgery was needed.
F2 — MINOR, surviving skill-readiness/documentation gap (ledger 9/20; C65,C128,D10.6). Install enabled .claude/skills/probe and disable-model-invocation: true in .agents/skills/probe, with both stub hosts present and CLAUDECODE empty. Doctor reports skill probe resolves (H49), while the packet still dispatches an explorer (H52); the correct Codex hash is stamped (H54). setup.ts:324 picks the first found host, and :336 checks only that copy’s flag. Changing installed Codex content while retaining the lock name also produces no content-drift warning (H68): ADR 0024 allows name-only checking, but DESIGN §7 still promises content comparison and human routing.
F3 — MINOR, item 20’s all-mismatches-fixed claim defeated by passing documentation tests plus the installed CLI. DESIGN §9 still says all openspec/** is exempt, describes a 24-byte PNG/JPEG/GIF/WebP signature check, and says image presence proves an unseen step cannot pass. Actual H23/H60–62 refute those contracts; cards/verify.md also advertises GIF/WebP, but contracts.ts:304 permits PNG/JPEG only. The generated command table is correct; its green drift check cannot establish surrounding prose consistency. Correct §7/§9/§13 and the card in the same ADR-backed spec correction.
No newly introduced runtime regression was established. F1/F2 are surviving pre-existing gaps, not attributed to the concurrent main-checkout host.ts edit. All 20 previously MET spot checks below passed; newly narrowed supported image formats have stale instructions, recorded as F3.

**S1–S13 re-check.**

| mismatch | result at cc0bd7f |
|---|---|
| S1 | Mechanism fixed: V mapping/revision/approval and criteria-first packet pass. Minor leftover prose: §4 says one-to-one seeding and §7 calls packet paths-only, while merged-id ACs and criterion text are allowed. |
| S2 | Fixed: definition-derived generation and explicit hook protocol exemption (§5). |
| S3 | Fixed: actual flags plus shared exits are generated; --input is present for approve/handoff; unknown flags refuse (H42–43). |
| S4 | Fixed: YAML examples parse and plan defaults builtin, OpenSpec optional. |
| S5 | Fixed: GUI-context timing and ordinary/card/guide disclosure forms are clarified; guide tests pass. |
| S6 | PARTIAL: host stamp resolver fixed and plugins unsupported; wrong-host readiness metadata, claimed human routing and claimed lock content comparison remain (F2). |
| S7 | PARTIAL: stderr/local logs corrected and cmd identity built, durable artifacts cut; §9 row shape/freshness prose omits cmd and still exempts all OpenSpec. Actual review freshness also remains broad (F1). |
| S8 | Fixed: only pass, non-UI Unverified disclosure and reviewed-head versus resulting merge wording. |
| S9 | Fixed: draft-time ticket branch creation/order documented; printed NEXT reaches green; bogus tracker refused fresh/configured. |
| S10 | PARTIAL: flat tests and future card evaluations documented; §13 CI row still unqualifiedly promises own doctor --ci PR runs from M4, but only ci.yml/release.yml exist. Self-dogfood is explicitly pending elsewhere. |
| S11 | Fixed to ruled scope: metrics by axis, raw-facts latency recipe, no built duration consumer; effort field exists. |
| S12 | PARTIAL: README now explicitly assigns Codex ADLC_AGENT bootstrap to user; §15 file-only decoding limit is honest. §9 and verify card still advertise obsolete image contracts/formats (F3). |
| S13 | Fixed by ADR 0024/§16: migration deferred; markdown x-* scalars enforced; GitHub literal scalar body metadata explicitly recorded. |

**20 previously MET regression spot checks.** Passing suite assertions plus owner/source inspection; no live-provider inference. Exact matching assertions are retained in coverage.json.

| prior id | passing named check |
|---|---|
| B2 | ticket.source-dedupe-returns-existing |
| B5 | start.no-verification-refused |
| B6 | admission.files-overlap-refused |
| B8 | rank.p0-first |
| B9 | split.children-unblock-parent |
| B10 | cap.max-live-sessions |
| B11 | loop.xs-to-build |
| B12 | gate.nonzero-exit-7-nothing-stored |
| B14 | hook.deny.main-checkout-edit |
| B19 | hook.deny.protected-path |
| B20 | hook.post-edit-feedback |
| B21 | precommit.installed-when-absent |
| B24 | land.requires-gh |
| B25 | land.refuses-without-required-checks |
| B30 | proof.freshness |
| O4 | handoff.implement-A-final-test-B |
| C24 | fences.stale-document-and-foreign-claim-cannot-write |
| C31 | gate.refusal-prints-next |
| C109 | lock.live-pid-not-evicted |
| O18 | guide.list-all-flagged-first |

**Final verdicts.**

A baseline: PASS against R59-disposed scope — 37 MET, 2 RECIPE, 4 JUDGEMENT; not a claim that all original agent behavior was independently observed.
B owner brief: NOT COMPLETE — O9 and O15 remain PARTIAL; O8 is JUDGEMENT; 15 MET.
C reference features: NOT COMPLETE — C65,C67,C96,C128 PARTIAL and C139 MISSING; 102 MET; ruled recipes/cuts/judgements/owner work remain explicitly separate.
D spec promises: NOT COMPLETE — D10.6 PARTIAL and S6/S7/S10/S12 prose/correctness mismatches remain; 269 MET in the unchanged 281-item inventory.
