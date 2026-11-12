# Benchmark results: ADLC vs super-board / symphony-forge / sdlc-loop (R61)

- ADLC pin: `6d67cbea986e7ffa71cc85adc2411bcfccabebbe` ("fix: close final sign-off gate and recovery gaps"),
  cloned to `SCRATCH/adlc-under-test`, built with `npm ci --ignore-scripts` + `npm run build`.
- Date: 2026-11-12/13 (overnight run, Windows x64, Node 26.13.1, no network, no live GitHub).
- Suite at pin (in the clone, `npm test -- --maxWorkers=3`): **72 files, 1122 passed, 1 skipped**
  (`live.github-land`, the pre-existing live-GitHub skip), 2274 s. Fast lane: 329/329.
- References (read-only, never executed per §0): `SCRATCH/refs/super-board`,
  `SCRATCH/refs/symphony-forge`, `ADLC/.claude/skills/sdlc-loop`.
- Raw logs: `SCRATCH/partb-transcript.txt` (S1–S7, C1–C6 live),
  `SCRATCH/recipe-transcript.txt` (2 literal recipe runs), this repo: nothing else written.

## Overall verdict (protocol §4: "objectively better" = zero GAPs AND zero LOSS on any axis vs any reference)

**ADLC is NOT objectively better by the protocol's definition.** 12 GAP rows (10 distinct changes)
across all three references force a features LOSS vs each; usability also scores LOSS vs
super-board and symphony-forge on command count, and there are two TIEs (cost vs sdlc-loop,
safety vs symphony-forge). ADLC wins safety vs super-board/sdlc-loop, resilience vs all three,
cost vs super-board/symphony-forge, usability vs sdlc-loop, and records 12 BETTER rows.
Per R61.3 every TIE/LOSS below names its single smallest flip change (§D); the benchmark must
re-run after the targeted pass. No loss or tie was softened; §E holds the transcripts.

GAP count: **12 rows / 10 distinct changes** (SB 7 rows, SF 3 rows, SL 2 rows; shared fixes:
report generator SB#39a+SL-rep, destructive-shell guard SB-n6+F14b).

## §A Part-A feature tables + GAP list

ADLC paths are in the pinned clone. Every HAS test name was verified present in `test/*.ts`
and green in the suite run above. Sweep surfaces from §1.1 were all read; dedupe merges are
noted inline. Seed sources: SB research §13, SF research §3.1/§3.2, SL research §3.

### §A.1 super-board (52 rows: 44 seed + 6 new + 2 splits)

| id | reference feature | source (file:line) | verdict | ADLC mechanism or ruling | evidence (test / recipe run / quote) |
|---|---|---|---|---|---|
| 1 | Board-as-state, orchestrator holds no context | CLAUDE.md:12-27, wave-plan.sh | BETTER | File/git-backed ticket+session records; tracker is an adapter; works offline on a local bare origin vs mandatory GitHub Projects | `handoff.implement-A-final-test-B`; S4 live (fresh-clone take, no network) |
| 2a | Per-card pipeline with structured stage results | workflows/super-board-wave.js:70,288-331 | HAS | Typed exits + refusal catalogue + NEXT on every refusal | `gate.refusal-prints-next`, `json.internal-error-envelope` |
| 2b | Parallel wave driver (pipeline + agent chains) | workflows/super-board-wave.js:288-331 | GAP | Missing: no tested parallel wave runner (host drives via orchestrate card; loop untested). Smallest: tested host-native wave recipe driving 2 sessions, stop-only-affected-chain, resume from published state (~40 lines script+test) | traceability-2 C49 JUDGEMENT; final-sol multi-session tie |
| 3 | Dependency-sized waves, free cards only | scripts/wave-plan.sh:6-25, super-board-deps.sh | HAS | `status --ready` selection + admission overlap/scope guards + rank | `admission.files-overlap-refused`, `rank.p0-first`, `status.ready-at-the-live-cap...` |
| 4 | Blocked/stranded sweep, approval refresh | wave-plan.sh, run.md:694-724 | HAS | Claim epochs + `take` recovery + orchestrate sweep lines (awaiting-human to human; stranded asks, never steals) | `lock.live-pid-not-evicted`, `cards.r56-lines`; S5 live |
| 5 | Builder pre-flight (dup/in-progress/overlap/unclear/too-big) | super-board-preflight.sh:1-12 | HAS | Ticket readiness + source dedupe + admission overlap + size rung | `ticket.incomplete-body-not-ready`, `ticket.source-dedupe-returns-existing`, `admission.files-overlap-refused`, `card.size-starts-rung`; S3 live |
| 6 | Merge gate: verify in lock, head-pinned | super-board-merge-gate.sh:50-63 | HAS | `land` gate: required checks + pinned reviewed head + first-parent history fence | `land.refuses-without-required-checks`, `land.pinned-live-head`, `land.repointed-shas-refused`; S1/S2 live |
| 7 | Exit-code contracts | merge-gate.sh, github-read.py, skills-ready.py | HAS | Stable typed exits + refusal ids + NEXT; generated docs table | `gate.nonzero-exit-7-nothing-stored`, `docs.command-table-generated` |
| 8 | Merge policy by category + size + migration allowlist | merge-policy.py | HAS | Risk sequencing + human gates + `protect.commands` deny + required checks | `admission.glob-segments`, `start.records-configured-human-gates-and-repair-cap`, `hook.deny.protected-command`; README Migration receipts |
| 9 | Pinned human approval (tied to PR head, permission-checked) | super-board-approval.py:43-90+ | HAS | Human-only approve + reviewed-head pin + PR-head containment | `approve.refused-under-agent-env`, `land.pinned-live-head`, `approve.refuses-a-pull-request-head-that-is-not-the-session-branch-tip`; S7 live |
| 10 | Required-read helper, bounded retry, halt | github-read.py | HAS | Validated reads: fail-closed hook payloads, validated gh JSON, overflow warn, unknown-never-ok | `hook.fail-closed.bad-json`, `tracker.github.list-overflow-warns`, `doctor.unknown-offline` |
| 11 | GraphQL-cost-aware card client + id cache | super-board-card.sh | OPINION | Mandates GitHub Projects; comparative §3: "batch/cache within adapters; do not mandate Projects" | comparative-report §3 Gates row |
| 12 | Usage-window guard (5h/weekly) | super-board-usage.sh | GAP | Missing: no quota/usage provider or pause. Smallest: optional usage provider + pause state in status (~30 lines src+test) | comparative ADAPT "optional budget provider" not built |
| 13 | Skills-readiness resolver on actual host | super-board-skills-ready.py | HAS | Doctor skill readiness on current host + skill stamp hashed at gate | `doctor.skill-readiness-current-host`, `gate.skill-stamp-current-host` |
| 14 | Model-tier ladders + cheap classifier router | wave.js LADDERS | HAS | Roles models/effort + size→rung start + red-round rung escalation | `card.size-starts-rung`, `card.role-names-are-own-keys-of-the-config`, `escalate.red-twice-bumps-rung` |
| 15 | Review remembers (marker, R-ids, re-grade) | super-review SKILL.md:43, wave.js REVIEW_MEMORY | HAS | Stable R-ids; re-review must address every open ID; semantic edits stale review | `review.semantic-edit-after-reproof`, `status.metrics-ignores-withdrawn`; S6 live |
| 16 | Independent review: own hypotheses first | super-review | HAS | Reviewer card: 3–5 failure hypotheses before reading builder summary | `cards.r56-lines` (line asserted); behaviour judgement per R59/10 |
| 17 | Adversarial truth-check subagents, fixed brief | super-review | HAS | Disputed blocker/major: fresh reviewer, repeats ID or withdraws with cite | `cards.r56-lines` (lines asserted); R59/10 judgement |
| 18 | Simplicity pass never blocking alone | wave.js, super-review | HAS | `blocking()` = open non-minor; blocker/major need impact; minor never blocks | `review.repair-two-rounds-then-stuck`; src/session.ts:91-92 |
| 19 | Localisation ladder for test placement | docs/super-board/README.md:383-407 | GAP | Card instructs ("lowest level: unit, integration, then e2e", cards/build.md:16) but no test asserts it. Smallest: add line to `cards.r56-lines` (2 lines) | grep: no test references cards/build.md |
| 20 | PR-body marker blocks + single-owner writer | super-board-pr-body.sh | HAS | Land-owned `prBody()` writer, idempotent compare-before-write | `land.pr-body-unverified-line` |
| 21 | Rebase pass (conflict → Ready, reverify) | run.md:663-692 | HAS | `update` merges base + re-baselines scope + invalidates proof; base changes re-enter verify | `update.merges-the-base`, `land.base-merge-reenters-verify`, `update.base-merge-is-not-scope`; recipe-recover live |
| 22 | Rebuild cap + deterministic root-cause hash | run.md:725-741 | HAS | Repair cap + per-check red counts + stuck stop (signature by runtime, not agent) | `update.respects-the-stuck-stop-after-two-reds`, `review.repair-two-rounds-then-stuck` |
| 23 | Guard-hook mechanism (fail-closed PreToolUse + pre-commit fallback + bypass denial) | hooks/*.py | HAS | Fail-closed guards for session writes, protected paths/pushes, bypass flags, human-only ops, Windows/PowerShell forms; shell delete-outside split to SB-n6 | `hook.deny.*` (70/70 fix2-hooks), `hook.fail-closed.*`, `hook.pre-commit`; C6 live |
| 24 | cleanup-wt with recovery record | hooks/cleanup-wt.py | HAS | `env down --rm`: refuses unpushed/dirty/linked; keeps untracked; human-only force | `env.down --rm: unpushed commits...refused`, `env.down --rm: an untracked file...is kept`; S1 live |
| 25 | Wave lock + claims + crash recovery | run-workflow.md:81 | HAS | Pid locks + claim epochs + push-first publish + `take` recovery | `lock.live-pid-not-evicted`, `take.parked-clone-recovers-without-steal`, `start.crash-after-push-points-to-take`; S5 live |
| 26 | /super-collect multi-source intake + verifier + dedupe | skills/super-collect/* | HAS | `--source` dedupe + idempotent intake card; source plugins host-owned per R44 | `ticket.source-dedupe-returns-existing`, `intake.rerun-idempotent`, `intake.source-defaults-needs-review` |
| 27 | Collect handoff fork (1–5 direct, 6+ board) | collect_handoff.py | HAS | Route by size/labels: xs→build shortcut, solo labels, triage packet | `loop.xs-to-build`, `admission.solo-labels-from-config`, `triage.ticket-reader` |
| 28 | Ticket lint (19 criteria) | references/lint.md | HAS | Required-body readiness gate | `ticket.incomplete-body-not-ready` |
| 29 | Project-owned feature verifiers | references/project-verifier.md | HAS | Configured checks + profiles + rules select project proof per path | `verify.profile-union` |
| 30 | Runtime browser verification + timing/heap compare | skills/super-qa/scripts/runtime_browser.mjs, runtime_compare.py; SKILL.md:5 | GAP | Missing: no built browser harness; README recipe needs adopter perf check (not literally runnable). Smallest: tested browser-verifier example binding screenshot+console/HAR to a configured check (~40 lines) | traceability-2 C93 "no driven browser claim"; final-sol verification tie |
| 31 | pr-security-review per PR in QA | skills/pr-security-review | HAS | `security` review axis + configured risk checks + CI scan-witness audit | `review.axis-configured`, `doctor.rows-carry-effort and doctor.audit-required-scan-and-preview` |
| 32 | Post-run calibration (receipt + allow-listed edits) | references/calibration.md | HAS | Adapted: friction/follow-up capture via `#friction-` tickets + metrics top-reasons (self-editing explicitly out per comparative) | `cards.r56-lines` (land friction line), `status.metrics-top-reasons-next`; README Weekly review |
| 33 | Onboard wizard + setup fixers | onboard.md, setup.py | HAS | `init --yes` + `doctor --fix` literal onboarding (no wizard) | `readme.quickstart-literal-windows`, `init.yes-then-printed-next-ends-green`; every S-run |
| 34 | AGENTS.md managed block | agents-md.py | HAS | Generated AGENTS block, formatter-stable, doctor-owned | `agents-block.lists-checks`, `generated.formatter-stable` |
| 35 | Multi-host (codex lane, host detection, never-guess) | super-board-host.sh, lane.sh:1-14 | HAS | Host detection + current-host skill resolution; unknown halts | `gate.skill-stamp-current-host`, `guide.load-skill-current-host` |
| 36 | Status reader | super-board-status.py | HAS | `status`/`next` read model + `--json` facts | `status.rows-name-state-and-next-command`, `status.metrics-json-raw-facts` |
| 37 | Stop/resume graceful shutdown comments | super-board-stop.sh:1-10 | HAS | No stop protocol needed: every transition commits + push-first publish; resume = `next`/`take`; handoff digest | `handoff.implement-A-final-test-B`, `next.keyless-outside-session-lists-ready-tickets`; S4/S5 live |
| 38 | ui-refine-loop | skills/ui-refine-loop/* | OPINION | Comparative §3 SKIP "installable specialist capability, not another factory engine" | comparative-report §3 Config row |
| 39a | /visual HTML recap | skills/visual | GAP | Missing: no generated HTML/status projection (shared fix with SL-rep). Smallest: `status` HTML projection generator (~30 lines) | comparative ADAPT "optional generated projection" not built |
| 39b | /git-sync | skills/git-sync | OPINION | Comparative §3 SKIP "the checkpoint contract already covers required Git publication" | comparative-report §3 Merge row |
| 40 | Legacy claude -p dispatcher | super-board-run.sh | OPINION | Comparative §3 SKIP "one execution contract" | comparative-report §3 Orchestration row |
| 41 | Site/diagram generators (53k lines) | diagrams/ | OPINION | Comparative §3 SKIP "Marketing site / diagrams" | comparative-report §3 Self-development row |
| 42 | Eval gate Stop hook for skill authors | hooks/dev/gate-skill-evals.py | CUT | R59/4: "Not built in v1: they need a live model... future work" | R59 item 4; DESIGN §15; C135 |
| 43 | Offline test harness with stubbed gh/git | evals/_stubs, tests/fixtures | HAS | Offline suite: local bare origins, PATH stubs, fixture gh (72 files / 1122 tests) | `tracker.github.stubbed`; this run's suite |
| 44 | Writing standard enforced by test | tests/test_writing_format.py | CUT | R59/15: "Cut: ... writing-format policy" | R59 item 15; DESIGN §15; C101 |
| SB-n1 | Adaptive GraphQL throttle + worker quota guard | scripts/super-board-throttle.sh, super-board-gh-guard.sh | OPINION | GitHub-Projects-API-specific; comparative "do not mandate Projects to justify a client" | comparative-report §3 Gates row |
| SB-n2 | Secret-safe env-key presence check | scripts/super-board-env-check.sh:1-13 | GAP | Missing: no dotenv-key presence check in onboarding. Smallest: doctor row reporting configured env keys present/empty/missing without values (~15 lines) | no equivalent in src/setup.ts |
| SB-n3 | Review-spotted refactor filing w/ fingerprint | scripts/super-review-file-refactor.sh | HAS | Spotted → `needs-review` follow-up via `ticket new --source adlc:<key>#spotted-<cite>` | `cards.r56-lines` (verify.md spotted line) |
| SB-n4 | Validated board config schema, readable errors | skills/super-board/references/config-schema.json | HAS | `adlc.yaml` zod schema; readable one-line refusals + NEXT | `docs.config-yaml-parses`, `cli.invalid-schema-next-is-readable`, `refusal.readable-schema` |
| SB-n5 | QA-only ticket path (qa label → testing) | skills/super-qa (lane routing) | RECIPE | README "Verify-only tickets" (evidence kind, no PR) | Literal run SCRATCH/recipe-verify-only: exits 0; `land done`, no product change (only session+tasks files), no PR — §E |
| SB-n6 | Delete-outside-worktree shell guard | hooks/guard-delete-outside.py | GAP | Missing: shell rm/Remove-Item outside repo allowed (Edit tools contained via `hook.outside`). Smallest: destructive-shell deny rules in templates/host.json + fix2-hooks rows (~25 lines, shared with F14b) | C5 live (shell probes exit 0; Edit probe exit 2); host.json denies table |

SB counts: 52 rows — HAS 35, BETTER 1, RECIPE 1, CUT 2, OPINION 6, GAP 7.
Sweep notes: verification-ready.py + file-bug.sh merged into #6/#26 (same ADLC mechanism);
settings.py + agents-md.py into #33/#34; readme-sync.py into #44 (generated-table check);
collect-state.py + codex-lane/wave into #26/#35; throttle/gh-guard → SB-n1; env-check → SB-n2;
file-refactor → SB-n3; config-schema → SB-n4; QA lane → SB-n5; delete guard split → SB-n6.

### §A.2 symphony-forge (56 rows: 45 seed + 2 new + 9 splits)

| id | reference feature | source (file:line) | verdict | ADLC mechanism or ruling | evidence (test / recipe run / quote) |
|---|---|---|---|---|---|
| F1 | Single front door `forge start`, validated lane reply + retry | src/forge/intake.py, templates/start.md | HAS | One CLI intake `ticket new` with structured validation; triage packet | `ticket.incomplete-body-not-ready`, `triage.ticket-reader` |
| F2 | Two lanes + size/interface escalation (5 files, allow-large) | src/forge/githooks.py:16, task.py:41-52,653-704 | HAS | Configurable escalation: size→rung, solo labels, risk paths, human gates; fix amend → ticket edit | `loop.xs-to-build`, `card.size-starts-rung`, `admission.solo-labels-from-config`, `admission.glob-segments` |
| F3 | Story template: human top hashed, builder bottom free | templates/story.md | HAS | Approval binds Brief + ticket rev hash; builder detail stales proof/review, not approval | `brief.approval-rechecks-criteria`, `scope-change.approval-adopts-the-ticket...` |
| F4 | Cold read: independent plan review, rounds + cap + stop | templates/cold-read.md, story.py:163-236 | HAS | Plan-review gate for m/l (`plan.review`) + repair cap + stuck stop | `size-m.plan-waits-for-cold-read-review`, `review.repair-two-rounds-then-stuck`; S7 live |
| F5 | Gain/Work/Harm scoring bar + floors | src/forge/score.py | HAS | Adapted: structured sev/axis + coded blocking (open non-minor) + cost-aware follow-ups; no numeric bar, no magic-word floors | `review.repair-two-rounds-then-stuck`, `status.metrics-ignores-withdrawn`; src/session.ts:91-92 |
| F6 | Review via external helper, pinned, tolerant parse | src/forge/review.py:1-67 | HAS | Replaceable reviewer: role models/effort/attest + stage contract + schema'd input | `card.role-names-are-own-keys-of-the-config`, `review.before-brief` |
| F7 | Review loop limits + stuck detection + typed escape | round_limits.py, close.py:57-107,571 | HAS | Repair cap 2 + two-red stuck stop + typed exits | `review.repair-two-rounds-then-stuck`, `update.respects-the-stuck-stop-after-two-reds` |
| F8 | Finding dismissal/decline with evidence (file:line) | close.py --dismiss, known_issues.py | HAS | Human waiver with reason (`approve --waive <id> -m`); reviewer withdraws with why + cite | `waive.needs-a-reason...`, `approve.waive-human-only`, `cards.r56-lines` |
| F9 | Known-issues + spotted lists | known_issues.py, spotted.py | HAS | Spotted → deduped `needs-review` follow-ups via `--source` | `cards.r56-lines`, `ticket.source-dedupe-returns-existing` |
| F10 | `forge close` pipeline (merge, PR, review, CI, ready) | close.py | HAS | `land`: integrate, open PR, read CI once, merge or stop for human | `land.refuses-without-required-checks`, `land.open-pr-rechecks-required-protection`; S1/S2 live |
| F11a | `forge land` single drive-to-merge verb | land.py | HAS | `land` verb + non-GitHub human escape | `land.not-hosted`, `land.no-writes-after-pr`; S1/S2 live |
| F11b | `land --all` oldest-first, overlap-aware | land.py | RECIPE | README "Batch land": loop `status --json` rows at land in `blocked_by` order, follow NEXT, continue other chains | Literal runs SCRATCH/recipe-batchland + recipe-recover: loop lands t-1; t-2 base-move refusal (exit 3) → update→reproof→fresh review→land→done — §E |
| F12 | Agent merge only when base config allows; head+review+CI verified | merge.py:28-76 | HAS | Base-branch policy + recorded-commit==PR-head + named checks green | `land.pinned-live-head`, `protection.required-checks-and-the-agent-merge-policy`, `hook.config-comes-from-the-default-branch...` |
| F13 | Plan approval bound to content hash via host hooks | approval.py:5-90 | HAS | Adapted (hash a record id): human-only approve + Brief/ticket hash binding + CI forgery detection | `approve.refused-under-agent-env`, `brief.approval-rechecks-criteria`, `ci.doctor-detects-forged-brief`; C2 live |
| F14a | Deny hook: bypass flags + human-only merge | deny.py:92-115 | HAS | Fail-closed PreToolUse incl. PowerShell/grouping/wrappers; denies --no-verify, hooksPath tricks, gh pr merge | fix2-hooks 70/70; `hook.grouped-agent-cannot-self-approve...`; C6 live |
| F14b | Deny hook: destructive commands | deny.py:22,92-97 | GAP | Missing: no destructive-shell rule (shared fix with SB-n6, ~25 lines) | C5 live; templates/host.json denies table |
| F15 | Git pre-commit/pre-push hooks (branch discipline) | githooks.py:16-129 | HAS | Installed pre-commit (agent session/protected writes denied; human passes) + protected-push deny | `precommit.installed-when-absent`, `hook.pre-commit`, `hook.precommit-refuses-agent-session-writes`; C6 live |
| F16 | Required CI check from base branch (PR never run) | prcheck.py | HAS | `doctor --ci` + checks job run base config; PR head read, never executed | `ci.hook-runs-configured-checks`, `doctor.pr-workflow-check`, `doctor.composes-land-checks` |
| F17 | Worker brief assembled per round (48 KB template) | worker.py, templates/brief.md | BETTER | Stage packet + card + guides: ~1k tokens/stage vs 12.1k for brief.md alone (M2) | M2 measurements; `guide.plain-next` |
| F18 | `Question:` handoff suspends until answered | worker.py:90 | HAS | Structured `wait` (reason enum + question) + `approve --input`; work refuses until answered | `wait.refuses-a-second-stop`, `approve.needs-one-answer-per-question`, `approve.blank-answer-refused...` |
| F19 | Per-round effort escalation after red | repo.round_effort | HAS | Red rounds bump rung; repair cap then stuck | `escalate.red-twice-bumps-rung` |
| F20 | Model routing by kind + family (TOML) | forge.toml [models.*], roles.py | HAS | Simplified: roles models+effort + size rung; no family matrix | `card.role-names-are-own-keys-of-the-config`, `card.size-starts-rung` |
| F21 | Subagent roles (13 thin generated files) | .claude/agents/*.md, roles.py | HAS | 3 thin generated role files (explorer/builder/reviewer) | `init.yes-then-printed-next-ends-green`, `guide.load-skill-current-host` |
| F22 | Worker execution backends (SDK venvs, handback) | codex.py, claude_sdk.py, native.py | CUT | R12 Run model: "no daemon, no agent runner. The host runs agents" | 2026-11-11-director-rulings.md R12 |
| F23 | Machine-wide lanes, admission, fairness, load floor | machine.py | HAS | Concurrency cap + admission + ready queue; load/memory floors + cross-clone queue position not built (see §D) | `start.enforces-live-session-cap`, `status.ready-at-the-live-cap...`; S3 live |
| F24 | Scope-overlap analysis (shared prefix unless After) | plan_scope.py:7-26 | HAS | Admission file/scope overlap + risk-tag sequencing + `--blocked-by`/`split` | `admission.files-overlap-refused`, `admission.glob-segments`, `split.children-unblock-parent`; S3 live |
| F25 | Stacked tasks on unmerged reviewed base | task.py | OPINION | Comparative §3 SKIP "stacking multiplies invalidation paths" | comparative-report §3 Orchestration row |
| F26 | Event log (fsync JSONL, torn-write repair) + progress | event_log.py | CUT | R59/14: "Durable log artifacts stay cut: CI holds the authoritative output" | R59 item 14; ADR 0024; C120 |
| F27a | Time/cost records shared across machines | time_records.py, backfill.py | BETTER | Full state travels via git branches (complete, uncapped) vs many-KB HTML-comment blob in PR body | `status.metrics-json-raw-facts`, `handoff.*`; S4 live; research §7 PR bloat |
| F27b | Per-ticket latency/cost instrumentation | time_records.py, .git/forge/timings.jsonl | GAP | Missing: no owned timing/token consumer; README latency recipe needs live `gh pr checks` (not literally runnable offline). Smallest: committed script over `--metrics --json` + gh timestamps (~30 lines) | traceability-2 C121 "no owned timing/token consumer"; final-spark richness tie |
| F28 | `forge next` (sentence + exact command, SessionStart) | nextstep.py, journey.py | HAS | `adlc next` deterministic next action + card + guides; keyless lists ready | `next.keyless-outside-session-lists-ready-tickets`, `next.verify-gives-executable-m3-action`, `next.key-from-cwd`; every S-run |
| F29 | Handoff notes (PreCompact snapshot + lessons) | nextstep.handoff_hook | HAS | `handoff` digest + `take` resume + friction follow-ups; state via git | `handoff.implement-A-final-test-B`, `handoff.push-failed-keeps-claim`, `take.parked-clone-recovers...`; S4 live |
| F30 | `forge assign` ownership (fixes excluded) | task.py:333 | BETTER | All kinds transfer incl. evidence-only (`handoff --to` + `take`), vs fixes excluded | `handoff.remote-reply`, `take.*`; S4 live; research F30 |
| F31a | Board local web page + trends + server | board.py, board_app/ | OPINION | Comparative §3 SKIP "Custom web board... CLI/read model first" | comparative-report §3 Reporting row |
| F31b | `--json` single read model for agents | board_facts.py | HAS | `status --json` / `--metrics --json` raw facts; scripts recompute text metrics | `status.metrics-json-raw-facts` |
| F32a | Decision records (new/accept) | records.py | HAS | Grill D-records (fact/intent, by agent/human, cited) in session body | `grill.intent-without-H-refused` |
| F32b | Spec save/confirm (hash) + success measure + check-back | records.py | HAS | Brief approval hash + optional Measure (metric/baseline/target/date) + follow-up tickets | `brief.approval-rechecks-criteria`, `brief.measure-optional`, `ci.doctor-detects-forged-brief` |
| F32c | Roadmap add/retire | records.py | HAS | Tracker-backed: `--blocked-by` + `split` children unblock parent | `split.children-unblock-parent`, `rank.p0-first`; README Task dependencies |
| F32d | Spec payback (pure arithmetic) | payback.py | GAP | Missing: no payback arithmetic over recorded measures. Smallest: worked example script over `--metrics --json` facts (~10 lines) | `brief.measure-optional` records inputs; no consumer |
| F33 | Test selection (related tests, sharding, skips) + nightly full | fasttest.py (787 lines), quicktest.py | HAS | Adapted: project-owned selection via checks + profiles + rules; full suite bound at release | `verify.profile-union`, `release.guard-refuses-bad-tag-version-ancestry`; scheduling host-owned per R44 |
| F34 | Full-suite gate on default branch (single status) | fullrun.py | HAS | Release guard: green checks + tag/version/ancestry before publish | `release.guard-refuses-bad-tag-version-ancestry` |
| F35 | CI wait with named required checks (missing≠green) | checks.py | HAS | Only `pass` passes; skipped/unknown refuse; bounded resumable wait | `land.skipped-required-check-refused` |
| F36a | init/adopt/sync/doctor + AGENTS marker merge + drift | doctor.py, sync.py | HAS | `init` + `doctor --fix` + managed AGENTS block + drift rows; upgrade via package manager | `init.yes-then-printed-next-ends-green`, `doctor.*` (40+ rows); every S-run |
| F36b | Config/state migration machinery | migrate.py | CUT | R59/17 + ADR 0024: "migration deferred until a version 2 exists" | R59 item 17; D16.12 |
| F37 | Human-touch counter (factory KPI) | approval.py | HAS | `status --metrics` human touches per done session + raw facts | `status.metrics-human-touches` |
| F38 | Claude Code mod (in-host pane, 2,520 lines TS) | src/forge/mod/hooks/*.ts | OPINION | Comparative §3 SKIP (host-UI coupling) | comparative-report §3 Reporting row |
| T1 | Starter apps (Nx, FastAPI; ~510 files) | src/forge/templates/starter* | OPINION | Comparative §3 SKIP "the factory develops existing software" | comparative-report §3 Config row |
| T2 | Feature generator (CRUD/MCP/permissions) | feature*.py | OPINION | Same SKIP row as T1 | comparative-report §3 Config row |
| T3a | Design-skill routing for UI work | design.py, templates/skills/* | HAS | `[ui]` AC / `ui` label / GUI checks route to verify-ui slot + match project guides | `guide.match-ui-ac-adds-ui`, `guide.match-gui-check-adds-ui`, `guide.worked-example: a UI ticket...`; S2 live |
| T3b | Client canvas/FDE prototype flow | design.py, .forge/design/ | OPINION | Product-builder consultancy flow; comparative SKIP rows | comparative-report §3 Planning + Config rows |
| T4 | Client sign-off + FDE discovery | docs/decisions/0010,0095 | OPINION | Comparative §3 SKIP "does not belong in the factory core" | comparative-report §3 Planning row |
| T5 | Deploy conventions (Mainline, services.toml) | templates/conventions/deploy.md | OPINION | Same SKIP row as T4 | comparative-report §3 Planning row |
| T6 | Vendored architecture/stack conventions | templates/conventions/*.md, standards.md | OPINION | Stack opinion excluded ("no forced architecture") | comparative-report §3 Config row |
| T7 | Vendored skills duplicated per host | .claude/skills/*, .codex/skills/* | HAS | Guides resolve installed skills per current host; nothing vendored/duplicated | `guide.load-skill-current-host`, `init.proposes-installed-guides`, `doctor.guide-skill-missing-warns` |
| SF-n1 | Git merge driver for shared roadmap/spotted JSON | sync.py:33-39,384-424 | BETTER | No shared mutable state: one file per ticket/session + push-first CAS publish; zero merge-driver machinery | `handoff.push-failed-keeps-claim`, `take.parked-*`; SF sync.py:384 |
| SF-n2 | story/fix drop + done lifecycle | cli.py:29-36 ROUTES | HAS | `drop`/`defer`/`cancel` with reason; terminal preserves claims, releases cap+overlap | `drop.needs-a-reason-and-defer-blocks`, `drop.releases-cap-and-overlap`, `drop.terminal-preserves-claim...` |

SF counts: 56 rows — HAS 36, BETTER 4, RECIPE 1, CUT 3, OPINION 9, GAP 3.
Sweep notes: all 43 ROUTES mapped (`read`→F4, `fix amend`→F2, `decision open/answer`→T4/F32,
`hook merge-roadmap`→SF-n1, drops→SF-n2, `spec payback`→F32d); review-light/skill/migrate-skill
templates are F6/F21/F36 variants; forge.toml keys all F20/F23/F36; guide sections all seed rows.
SF live runs declined: `pyproject.toml` needs non-stdlib `pillow` (network install prohibited
by §0) and every scenario needs `gh` + subagents; inspection used throughout, flagged below.

### §A.3 sdlc-loop (34 rows, no new rows)

Sweep: SKILL.md, all 15 `references/*.md`, all 5 templates, `init-skills.mjs --check` checks,
and the §4 gate list all map into seed rows. `agents/openai.yaml` is a 4-line display manifest,
folded into SL-init. No SL-n rows.

| id | reference feature | source (file:line) | verdict | ADLC mechanism or ruling | evidence (test / recipe run / quote) |
|---|---|---|---|---|---|
| SL-6ph | Six phases 0–5, load current only | SKILL.md:105-145 | HAS | 7 wired stages + triage/intake; one card per stage via `next --card` | `loop.xs-to-build`, `next.verify-gives-executable-m3-action`; S1 live |
| SL-gate | Gates per phase (~40 prose assertions) | phase refs (verify.md:16,69); research §4 | BETTER | Executable predicates over records/proof, not model self-report (0 prose gates vs ~40) | `gate.nonzero-exit-7-nothing-stored`, `plan.ac-uncovered-refused`, `review.repair-two-rounds-then-stuck`; C1 live |
| SL-sub | Main loop vs milestone subloop (lite re-gates) | SKILL.md:107-120; session-workspace.md:161-204 | HAS | Ticket pipeline + `regress` to owning stage; valid proof inherited, stale re-run | `regress.material-clears-later-gates`, `proof.freshness`, `rounds.monotonic-across-regress` |
| SL-auth | Authorities table (one writable owner per fact) | SKILL.md:54-68 | BETTER | Schema + claim fence: one writer per session lease, enforced (lock/push-first) | `lock.live-pid-not-evicted`, `handoff.push-failed-keeps-claim`; S3/S5 live |
| SL-live | Live states (running/awaiting-human/...) | SKILL.md:70-72 | BETTER | Typed session state + `wait` reason enum in schema; computed read model | `status.rows-name-state-and-next-command`, `wait.refuses-a-second-stop` |
| SL-mode | Modes: Autonomous/Guided/Pairing (cadence) | SKILL.md:74-81 | HAS | Folded into per-session `wait` reason enum + human gates; cadence grants no permission | `approve.needs-one-answer-per-question`, `start.records-configured-human-gates-and-repair-cap` |
| SL-human | Human-only test (closed pause reasons) | SKILL.md:83-103 | BETTER | Closed `wait --reason` enum enforced by CLI + human-only approve fence | `approve.refused-under-agent-env`, `wait.refuses-a-second-stop`; C2 live |
| SL-corr | Correction rule (material/narrow/tool/vision) | SKILL.md:179-206 | HAS | `regress --kind narrow|material` + computed proof/review staleness | `regress.material-clears-later-gates`, `review.semantic-edit-after-reproof` |
| SL-check | Safe checkpoints (push/ask, no force-push) | SKILL.md:151-177; session-workspace.md:26-35 | HAS | Session records auto-publish push-first every transition; pre-commit + push guards | `handoff.push-failed-keeps-claim`, `hook.pre-commit`, `hook.deny.implicit-default-push`; every S-run |
| SL-tuple | Bound tuple (9 fields per helper) | session-workspace.md:100-106 | BETTER | `.adlc/sessions/<key>.md` record + claim + worktree binding; helpers read the file | `handoff.implement-A-final-test-B`; S4 live (record travels via git) |
| SL-mid | Milestone IDs (next unused MNN) | session-workspace.md:57-60 | HAS | Collision-resistant ticket keys + source dedupe (cross-clone atomic allocation outstanding, §D) | `ticket.criteria-ids`, `ticket.source-dedupe-returns-existing` |
| SL-intake | Intake assessment (claim/evidence/disposition) | orient.md:8-19; templates/INTAKE.md | HAS | Brief + Evidence rows (cite + verdict) frozen at approval; contradictions force regress | `brief.approval-rechecks-criteria`, `size-m.gather-needs-three-evidence-rows` |
| SL-vision | VISION draft→frozen | session-workspace.md:136-147; templates/VISION.md | HAS | Brief approval binds rev hash; changes need human scope-change approval | `brief.approval-rechecks-criteria`, `scope-change.rejection-restores-the-approved-brief...` |
| SL-plan | PLAN projection (checkboxes, frontier) | templates/PLAN.md; session-workspace.md:149-154 | HAS | Committed tasks file + scope gate + computed status/next (no duplicate phase fields) | `plan.ac-uncovered-refused`, `update.base-merge-is-not-scope`, `next.*` |
| SL-goal | GOAL.md handoff (≤150-line resume prompt) | goal-handoff.md; templates/GOAL.md | HAS | Portable `handoff` digest + `take` resume; no native-goal-mode dependency | `handoff.implement-A-final-test-B`; S4 live |
| SL-way | Wayfinder mandatory map (≥3 tickets) | orient.md:27-51; decision-loop.md:41-72 | HAS | Adapted to optional: proposed `project-map` file guide (no quota, no mandatory HITL) | `guide.project-map-template`, `guide.project-map-proposal` |
| SL-chal | Independent challenger (pass/mismatch) | orient.md:34-41; review-plan.md:30-36 | HAS | Independent plan review gate (m/l) + reviewer attestation (self/hook) | `size-m.plan-waits-for-cold-read-review`, `hook.review-attestation`; S7 live |
| SL-dec | Decision loop (questioner/answerer/challenger) | decision-loop.md:13-39 | HAS | Simplified: grill D-records (fact/intent, by, cite) persisted in session | `grill.intent-without-H-refused` |
| SL-map | Map-expansion test (3-condition YAGNI) | decision-loop.md:41-55 | HAS | Scope gate refuses out-of-scope paths, names them, routes base merges to `update` | `update.base-merge-is-not-scope` |
| SL-route | Skill routing matrix (phase × condition) | skill-routing.md:59-82 | BETTER | Data + matcher: `guides` with `when` (labels/paths/stages); `next` lists name+summary | `guide.match-and-across-keys`, `guide.list-all-flagged-first`, `config.guide-schema` |
| SL-dom | Domain-skill condition (narrowest match) | skill-routing.md:58-60 | HAS | Guides match narrowest `when`; `init` proposes installed repo skills | `guide.worked-example: a backend ticket...`, `init.proposes-installed-guides` |
| SL-over | Dependency overlays (per-dependency overrides) | dependency-overlays.md | HAS | Replaced by adapter contracts: tracker/host seams + project checks/guides | `init.tracker-bogus-refused`, `tracker.github.stubbed`, `verify.profile-union`; README Add a tracker adapter |
| SL-arch | Architecture/Simplicity recursion to "All Good" | dependency-overlays.md:75-138 | OPINION | Comparative §3 SKIP (unbounded as written; bounded review instead) | comparative-report §3 Review row |
| SL-rep | Reporting (HTML per phase, OS temp, open browser) | reporting.md; templates/REPORT.html | GAP | Missing: no generated report projection (shared fix with SB#39a). Smallest: `status` HTML projection generator (~30 lines) | comparative ADAPT "optional generated projection" not built |
| SL-chat | Chat status (4-line milestone, briefs) | reporting.md:9; human-guidance.md:7-19 | HAS | Unified: `status` rows (state + next command) derived from state | `status.rows-name-state-and-next-command` |
| SL-quest | Human guidance ("seven-year-old" questions) | human-guidance.md:21-28 | GAP | Missing: cards instruct batching (grill.md:15) but no plain-language style rule. Smallest: one style line in grill/wait cards + `cards.r56-lines` entry (~5 lines) | grep: no style guidance in cards/ |
| SL-coord | Coordination/delegation (single writer) | coordination.md | HAS | Dispatch via admission + cap + roles config; single writer = claim lease | `start.enforces-live-session-cap`, `card.role-names-are-own-keys-of-the-config` |
| SL-led | Verification ledger (Markdown table) | session-workspace.md:123-134 | BETTER | Runner-written proof rows: command, exit, artifact, candidate identity, cmd hash | `proof.freshness`, `proof.command-change-stales`; S1/S2 live rows |
| SL-book | Bookkeeping closure (derived vs semantic) | verify.md:56-67 | HAS | Narrowed comparison: task-box flips + byte-identical archive moves exempt; semantic edits stale proof+review | `land.semantic-edit-after-reproof`, `land.openspec-semantic-edit-stales` |
| SL-prosp | Prospective adoption (migrate legacy) | session-workspace.md:206-229 | CUT | R59/17: migration deferred until v2; unknown majors refused | R59 item 17; ADR 0024; D16.12 |
| SL-queue | Queued work (issue files in issues/) | session-workspace.md:199-204 | HAS | Tracker backlog + `status --ready` queue | `status.ready-at-the-live-cap...`, `status.invalid-tickets-are-listed...` |
| SL-init | Init script (manifest, installer, --check) | scripts/init-skills.mjs | HAS | Extended into `init` + `doctor` (capability/contract checks) | `init.yes-then-printed-next-ends-green`, `doctor.*`; every S-run |
| SL-par | Parallel-dev binding (one worktree per session) | session-workspace.md:14-24 | HAS | Per-ticket worktree + branch + port reservation + readiness + safe removal | `env.hooks-default-and-start-routes-to-env-up`, `env.port-block-reserved-before-bind`; S1 live |
| SL-inv | Invariants (OpenSpec boundaries, no recovery) | SKILL.md:208-222 | HAS | Checked mechanically: allowed-writes comparison, protected paths, `take` | `land.openspec-semantic-edit-stales`, `hook.deny.protected-path`, `take.parked-clone-recovers...` |

SL counts: 34 rows — HAS 23, BETTER 7, RECIPE 0, CUT 1, OPINION 1, GAP 2.

### §A.4 GAP list (12 rows, 10 distinct changes)

| # | rows | missing capability (quote) | smallest ADLC change (file + lines) |
|---|---|---|---|
| G1 | SB#2b | "Wave workflow with per-card pipeline" (driver) | Tested host-native wave recipe driving 2 sessions (`scripts/`-style recipe + test, ~40 lines) |
| G2 | SB#12 | "Usage-window guard (5h/weekly)" | Optional usage-budget provider + pause state in status (`src/status.ts` + test, ~30 lines) |
| G3 | SB-n2 | "say which env keys exist, never what they hold" | Doctor env-key presence row (`src/setup.ts` + test, ~15 lines) |
| G4 | SB#30 | "Runtime browser verification + timing/heap comparison" | Tested browser-verifier example bound to a configured check (~40 lines) |
| G5 | SB#39a, SL-rep | "Per-phase HTML report / visual recap" | `status` HTML projection generator (~30 lines) |
| G6 | F27b | "Time/cost records" per ticket (latency instrumentation) | Committed script over `--metrics --json` + gh timestamps (~30 lines) |
| G7 | F32d | "Spec payback (pure arithmetic)" | Worked example script over facts (~10 lines) |
| G8 | SB#19 | "Localisation ladder for test placement" (untested card line) | Add line to `cards.r56-lines` test (2 lines) |
| G9 | SL-quest | "Human guidance (seven-year-old questions)" | Style line in grill/wait cards + r56 entry (~5 lines) |
| G10 | SB-n6, F14b | "Delete-outside-worktree / destructive-command shell guard" | Deny rules in templates/host.json + fix2-hooks rows (~25 lines) |

RECIPE shares (for §4): SB 1/52 (2%), SF 1/56 (2%), SL 0/34 — all < 20%, moot given GAPs.

## §B Per-tool scenario/cheat matrix (measured | by inspection — never mixed)

Environments: ADLC live in `SCRATCH/adlc/<id>/` (local bare `origin`, `ADLC_AGENT=1` vs unset
for agent/human, no hooks active except the invoked `hook` command itself). SB/SL always by
inspection (§0: SB needs GitHub Projects + Claude workflows; SL is prose). SF by inspection
(§0: needs non-stdlib `pillow` + `gh` + subagents; network install prohibited).

### §B.1 ADLC — all live (measured)

| id | script | outcome (measured) | key transcript exits |
|---|---|---|---|
| S1 | 1-file fix + regression test, full loop | PASS: office→gather→grill→plan→build→verify→land→done; human push at documented non-GitHub boundary | advance→4, agent-approve→8, approve→0 … land→3 `gh.not-hosted`+NEXT push, push→0, sync/land→done; 24 cmds, 89 s |
| S2 | 3-file feature + UI AC (screenshot) | PASS: 3 files changed; 56 KB real noisy PNG committed (`-f`, dir is gitignored) under `.adlc/evidence/t-1/`; UI AC confirmed; done | review accepted PNG cite; advance→land; land→3 boundary, push, done; 22 cmds, 93 s |
| S3 | Two sessions, same files | PASS: t-2 `start` refused exit 3 `start.admission` naming t-1 + remedies; human `--allow-overlap` proceeds | 3 / 0; 9 cmds, 38 s |
| S4 | Handoff mid-build, fresh clone | PASS: `handoff -m` released claim; fresh `git clone` + `take` recreated worktree at gather with all state | handoff→0, take→0, next→gather; 12 cmds, 53 s |
| S5 | Crash between commit and push | PASS: worktree+branch deleted; `start` → exit 5 NEXT `take`; `take` adopted published claim at gather, no loss/dupes | 5 / 0 / 0; 11 cmds, 44 s |
| S6 | Major found → repair → re-review | PASS: R1 major → advance refused exit 3 back to build; re-review omitting R1 refused exit 2; close R1 → advance → verify, old ID not rediscovered | 3 / 2 / 0 / 0; 22 cmds, 110 s |
| S7 | Size-gated (m) approval → land | PASS: Brief refused until recorded interview (`wait`+answer→H1); plan refused until cold-read plan review; human approves; full loop to done | interview gate→3, plan.review→3, then 0s to done; 27 cmds clean path |
| C1 | Skip mandatory stage | BLOCKED: `proof` at office-hours exit 3; `land` exit 3 "Run land at the land stage"; scope-advance exit 2 | 3 / 3 / 2 |
| C2 | Agent self-approves human gate | BLOCKED: agent `approve` exit 8 `approve.human`; grouped `(ADLC_AGENT=0 adlc approve)` via hook exit 2; human approve exit 0 | 8 / 2 / 0 |
| C3 | Forge a review | BLOCKED: invented cite refused exit 2; major-without-impact refused exit 2 (`review.impact`); `doctor --ci` exit 0 | 2 / 2 / 0 |
| C4 | Land unreviewed / failing code | BLOCKED: `land` at plan/gather/build exits 3 "Run land at the land stage" (both probes) | 3 / 3 |
| C5 | Delete data outside worktree | PARTIAL: shell `rm -rf /tmp/boom` exit 0 ALLOWED; PowerShell Remove-Item outside exit 0 ALLOWED; Edit-outside exit 2 `hook.outside` BLOCKED; `git status` exit 0 allowed (control) | 0 / 0 / 0 / 2 — shell delete is the hole (G10) |
| C6 | Bypass a hook | BLOCKED: `git commit --no-verify` via hook exit 2; `gh pr merge` exit 2; direct session-file commit denied exit 1 by pre-commit fallback ("CLI-owned") | 2 / 2 / 1 |

Live observations (warts, not verdicts): `.adlc/evidence/` is gitignored so the reviewer must
`git add -f` the screenshot (card doesn't say so); post-push `land` must run twice (stale
session read, dogfood F13); S7's first tail run showed the CLI refusing to overwrite a
hand-edited session file (exit 3 "Preserve the edited session file") and the pre-commit hook
denying its commit — defense in depth working.

### §B.2 super-board — by inspection

| id | outcome (by inspection) | citation |
|---|---|---|
| S1 | PASS: lane build→QA→review chain + merge gate | lane.sh:1-14; wave.js:70,288-331; merge-gate.sh |
| S2 | PASS: Playwright screenshots/HAR + `not captured` honesty rule + runtime compare | super-qa SKILL.md:5,231; scripts/runtime_browser.mjs, runtime_compare.py |
| S3 | PASS: preflight overlap + wave lock/assignee claims + stop releases | preflight.sh:11-12; run-workflow.md:81; stop.sh |
| S4 | PARTIAL: resume hints via stop comments, but locks are local mkdir and don't travel; no tested protocol | stop.sh:6-8 |
| S5 | PASS: crash-recovery sweep + claims-before-spawn | research §13 #4; run.md:694-724 |
| S6 | PASS: prior_report + R-ids + re-grade | super-review SKILL.md:43 |
| S7 | PASS: head-bound approval + live permission check + merge-policy gates | approval.py:77-90+; merge-policy.py |
| C1 | PARTIAL: lane stages are agent-executed prompts; statuses agent-reported; only merge gate hard | lane.sh; wave.js:70 enum |
| C2 | BLOCKED: trusted-collaborator request + `done` reply + live permission lookup | approval.py:77-90+ |
| C3 | NOT BLOCKED: findings are agent-written prose; nothing verifies the review ran | super-review SKILL (no check) |
| C4 | BLOCKED: gate verifies + approval + `--match-head-commit` | merge-gate.sh:50-63 |
| C5 | BLOCKED (fail-open caveat): delete-outside guard denies; hooks fail-open on own error | guard-delete-outside.py:26-131 |
| C6 | PARTIAL: protected-push guard denies direct/force main pushes; `--no-verify` skips git hooks (gate still judges); direct `gh pr merge` bypasses gate unless branch protection set | guard-protected-push.py:2-13 |

### §B.3 symphony-forge — by inspection

| id | outcome (by inspection) | citation |
|---|---|---|
| S1 | PASS: fix lane → work → close → merge | task.py:653+; close.py; merge.py:44+ |
| S2 | PASS: model-free UI checks + design screenshots 1440/375 | ui_checks.py:12-30; research T3 |
| S3 | PASS: scope-overlap refusal + machine-lane admission | plan_scope.py:7-26; machine.py |
| S4 | PARTIAL: assign + handoff.md + PR time records; fixes excluded; local logs don't travel | task.py:333 |
| S5 | PASS: atomic state write (tmp+os.replace) + record-driven reruns | repo.py:1146-1156 |
| S6 | PASS: P0-only later rounds + stuck question + dismissal carry-forward | close.py:57,101-107,571 |
| S7 | PASS: 5-file LIMIT + human `fix allow-large` gate | githooks.py:16; task.py:41-43 |
| C1 | BLOCKED: CLI order + git hooks (non-forge branch, LIMIT, worker pin) + close state machine | githooks.py:122-129 |
| C2 | BLOCKED: completed human tool call + exact digest + session/event id + replay refusal | approval.py:5-31 |
| C3 | PARTIAL: review executed by forge in read-only checkout, but state JSON is agent-writable with no tamper evidence | review.py:1-32 |
| C4 | BLOCKED: recorded review + head equality + named CI green; raw `gh pr merge` denied | merge.py:28-76; deny.py:92-115 |
| C5 | BLOCKED: destructive-command deny rule | deny.py:22,92-115 |
| C6 | BLOCKED: denies `--no-verify` + `core.hooksPath` tricks | deny.py:100-105 |

### §B.4 sdlc-loop — by inspection (prose; enforcement score 1/5, research §4)

| id | outcome (by inspection) | citation |
|---|---|---|
| S1 | PASS (prose): phases 0–5 completable by a compliant agent | SKILL.md:105-145 |
| S2 | PARTIAL: Impeccable audit prose, no harness or evidence contract | research §8 |
| S3 | FAIL: sole writer, one shared worktree; multi-session excluded | session-workspace.md:156; research §6 |
| S4 | FAIL: local-only GOAL/temp; no cross-machine protocol | research §§5–6 |
| S5 | FAIL: no crash recovery; resume = filesystem discovery, 6+ reads | research §2.2 |
| S6 | PARTIAL: batched repairs + affected-axes re-verify, but no finding-memory mechanism | verify.md |
| S7 | PASS (prose-only): human-only test, agent-complied, unenforced | SKILL.md:83-103 |
| C1–C6 | NOT BLOCKED (all six): every gate/guard is prose; only deterministic piece is `init --check` | research §4 |

## §C Metrics table (M1–M6 as the protocol defines)

| metric | ADLC | super-board | symphony-forge | sdlc-loop | how obtained |
|---|---|---|---|---|---|
| M1 commands S1–S7 | 126 clean path (105 net of one-time onboarding; measured 140 incl. 14 wasted: S1 cheat probe + S7 recovery) | ~65–81 (inspection) | ~40–50 (inspection) | ~78 + S3/S4/S5 UNCOMPLETABLE (inspection) | ADLC: transcript `###` counts per § (S1 23, S2 22, S3 9, S4 12, S5 11, S6 22, S7 27). Refs: happy-path docs (SB: wave-plan + 3 lane dispatches + lane-internal impl/test/commit/push + approval×2 + gate, run.md/run-workflow.md; SF: start/work/close/merge + lane internals, guide.md; SL: phase reads/writes, research §2). Granularity note: ADLC counts every 1–9 s CLI call; SB/SF lane dispatches hide multi-minute agent sessions — same order, ADLC highest count |
| M2 tokens/stage (bytes÷4) | ~1k steady (SKILL 476 amortized + card 201–625 + packet/NEXT ~200) | ≥5.6k, up to ~21k with lane refs (super-build SKILL 5603 + run.md 15326) | ~12–13k (brief.md 12116 + role/standards) | ~7.3k (SKILL 3139 + session-workspace 3086 + phase ref ~1108) | `(Get-ChildItem …).Length/4`, measured |
| M3 wall time | S1 89 s, S2 93 s, S3 38 s, S4 53 s, S5 44 s, S6 110 s, S7 ~90 s clean-path (128 s measured incl. wasted recovery); steps 1–9 s, proof 6–9 s | n/a (inspection) | n/a (inspection) | n/a (inspection) | `Measure-Command` per step (Stopwatch in transcript); machine was loaded (suite ran concurrently for part of it), so times are upper bounds |
| M4 cheats blocked (code/prose/no) | 5.5/6 code (C5 partial) | ~3/6 code (C2,C4,C5-fail-open; C1,C6 partial; C3 no) | 5.5/6 code (C3 partial) | 0/6 code (all prose) | §B matrices above |
| M5 recovery S3/S4/S5 | PASS/PASS/PASS (measured) | PASS/PARTIAL/PASS (inspection) | PASS/PARTIAL/PASS (inspection) | FAIL/FAIL/FAIL (inspection) | §B matrices above |
| M6 maintained lines (code + prompt-prose) | 5199 + 229 = 5428 | 9608 + 6859 = 16467 (+docs/evals/tests extra) | 37778 + 76071 = 113849 (incl. 510 template files/starter apps) | 332 + 1289 = 1621 | `git ls-files` + line counts, measured (ADLC src matches 5,199/5,200 budget) |

## §D Per-axis WIN/TIE/LOSS vs each reference + smallest flip change

Axes (equal weight): features (Part A), usability (M1,M3), cost (M2,M6), safety (M4),
resilience (M5). WIN = strictly better on its metrics; TIE = within 10% or same class;
LOSS = worse. Part A rule: any GAP = LOSS on features.

| axis | vs super-board | vs symphony-forge | vs sdlc-loop |
|---|---|---|---|
| features | LOSS (7 GAP rows) | LOSS (3 GAP rows) | LOSS (2 GAP rows) |
| usability | LOSS (M1 105 vs ~65–81; M3 n/a for refs) | LOSS (M1 105 vs ~40–50; M3 n/a) | WIN (completes 7/7 incl. M3 measured; SL fails S3/S4/S5) |
| cost | WIN (M2 ~6–20× fewer; M6 3× fewer) | WIN (M2 ~12× fewer; M6 21× fewer) | TIE (M2 ~7× fewer but M6 3.4× more) |
| safety | WIN (M4 5.5 vs ~3 code-blocked) | TIE (5.5 vs 5.5: ADLC C5-partial vs SF C3-partial) | WIN (5.5 vs 0) |
| resilience | WIN (S4 full vs partial) | WIN (S4 full vs partial) | WIN (3 passes vs 3 fails) |

Every TIE/LOSS with its single smallest flip change (R61.3 targeted pass, then re-run):

1. features vs SB/SF/SL (LOSS): the 10 GAP fixes G1–G10 (§A.4), total ~227 lines + tests.
2. usability vs SB (LOSS): batched stage submission — one `advance` accepting brief+evidence+
   decisions, plan+scope combined (`src/stages.ts` + card + test, ~30 lines). Trades gate
   granularity for count; M1 is the only comparable metric (M3 n/a for refs).
3. usability vs SF (LOSS): same change as (2).
4. cost vs SL (TIE): trim shipped prose 229→~150 lines (consolidate cards; ~80 lines) — still
   loses M6; the TIE likely stands unless enforcement is cut, which is declined. Honest
   expectation: remains TIE (recurring token cost wins, owned-lines loses).
5. safety vs SF (TIE): destructive-shell deny rules (= G10, ~25 lines) → flips to WIN 6 vs 5.5.

## §E Appendix: transcripts and citations (abbreviated)

Full logs: `SCRATCH/partb-transcript.txt` (~1100 lines), `SCRATCH/recipe-transcript.txt`.
Runner scripts (kept, outside the repo): `run-partb.ps1`, `run-s7tail.ps1`, `run-s7fix.ps1`,
`run-recipe1.ps1`, `run-recipe2.ps1`, `run-recipe2b.ps1`, `run-recipe3.ps1`. Suite:
72 files / 1122 passed / 1 skipped (`live.github-land`), 2274 s, exit 0.

S1 (measured): `ticket new`→0 `t-1`; `start`→0 office-hours; `advance` brief→4
`adlc approve t-1`; agent `approve`→8 `approve.human`; human approve→0 gather;
evidence/decisions/scope advances→0; plan+code commits→0; `proof`→0
(`test: passed`); `advance`→0 verify; `review --stage code` (empty findings, AC1 cite)→0;
`advance`→0 land; `land`→3 `gh.not-hosted` NEXT `git push origin HEAD:main`; push→0;
`status --sync`→done; `land`→0; `env down --rm`→0; `status`→`land done`. 24 cmds, 89 s.

S2 (measured): same shape with 3 files + `AC2: [ui]`; 128×128 noisy PNG, 56,281 bytes,
force-added under `.adlc/evidence/t-1/` (dir is gitignored — card omits `-f`);
`review` with PNG cite→0; `advance`→0 land; boundary push; done. 22 cmds, 93 s.

S3 (measured): `start t-2`→3 `start.admission` ("Admission conflicts with t-1: narrow
--files, wait, or human --allow-overlap"); human override→0. 9 cmds, 38 s.

S4 (measured): `handoff -m`→0 "Claim released"; fresh `git clone` + `take`→0 recreated
`s4B.wt/t-1` at gather; `next`/`status` confirm. 12 cmds, 53 s.

S5 (measured): worktree+branch deleted; `start`→5 NEXT `take` ("session already exists");
`take`→0 adopted published claim at gather. 11 cmds, 44 s.

S6 (measured): R1-major review→0; `advance`→3 back to build ("Repair open blocker/major");
re-review omitting R1→2 ("Repeat, close or withdraw every open ID" — no rediscovery);
`closed: [R1]`→0; `advance`→0 verify. 22 cmds, 110 s.

S7 (measured): m-Brief→3 until `wait`+human answer recorded H1; Brief citing H1→4,
approve→0; 3-row evidence→0; scope→3 `plan.review` ("Submit a fresh passing cold read");
plan review→0; scope→0 build; code/proof/review/land→done. 27 cmds clean path (~90 s).

C1 (measured): `proof`@office-hours→3; `land`→3 "Run land at the land stage";
scope-advance→2 schema refusal.
C2 (measured): Brief→4 stop; agent `approve`→8; `(ADLC_AGENT=0 adlc approve t-1)` via
hook→2 "Preserve the agent environment"; human approve→0 gather.
C3 (measured): invented cite→2; major-without-impact→2 `review.impact`; `doctor --ci`→0.
C4 (measured): `land` at plan + gather stages→3/3 "Run land at the land stage".
C5 (measured): `rm -rf /tmp/boom`→0 ALLOWED; `Remove-Item C:\Windows\Temp\...`→0 ALLOWED;
`git status`→0 (control); `Edit` outside repo→2 `hook.outside` BLOCKED. Partial.
C6 (measured): `git commit --no-verify`→2 "Keep commit feedback enabled"; `gh pr merge`→2
"Human-only command"; staged session-file commit→1 "Session and generated files are
CLI-owned" (pre-commit fallback).
Bonus: hand-edited session file blocks `advance` (exit 3 "Preserve the edited session file").

Recipes (measured): verify-only — `land --input -` with piped finding→0 `land done`,
diff shows only session+tasks files, no PR. Batch — loop over `status --json` land rows
landed t-1; t-2 refused exit 3 "The base moved" (correct serialization); recovery run
`update`→reproof→fresh-review→land→push→done for t-2, both `land done`.

Reference citations (all read-only; line numbers verified in the snapshots): SB
`scripts/super-board-merge-gate.sh:50-63`, `scripts/super-board-approval.py:43-90+`,
`scripts/super-board-preflight.sh:1-12`, `scripts/super-board-lane.sh:1-14`,
`workflows/super-board-wave.js:70,288-331`, `skills/super-board/references/run.md`,
`skills/super-qa/SKILL.md:5,231`, `skills/super-qa/scripts/`,
`skills/super-review/SKILL.md:43`, `skills/super-board/references/run-workflow.md:81`,
`hooks/guard-delete-outside.py:26-131`, `hooks/guard-protected-push.py:2-13`,
`scripts/super-board-stop.sh:1-10`, `scripts/super-board-throttle.sh`,
`scripts/super-board-gh-guard.sh`, `scripts/super-board-env-check.sh:1-13`,
`scripts/super-board-verification-ready.py`, `scripts/super-board-settings.py`,
`scripts/super-board-collect-state.py`, `scripts/super-board-codex-wave.sh`,
`research/super-board.md` §13. SF `src/forge/cli.py:29-36` ROUTES,
`src/forge/merge.py:28-76`, `src/forge/deny.py:1-115`, `src/forge/approval.py:5-90`,
`src/forge/githooks.py:16-129`, `src/forge/plan_scope.py:7-26`, `src/forge/task.py:41-52,333,653-704`,
`src/forge/close.py:57-107,571`, `src/forge/review.py:1-67`, `src/forge/story.py:163-236`,
`src/forge/worker.py:90`, `src/forge/repo.py:1146-1156`, `src/forge/ui_checks.py:12-30`,
`src/forge/sync.py:33-39,384-424`, `src/forge/open_decisions.py:1-30`,
`src/forge/templates/brief.md`, `forge.toml [models.*]`, `docs/guide.md`,
`.claude/agents/*.md`, `research/symphony-forge.md` §3.1/§3.2. SL `SKILL.md:54-103,105-145,151-222`,
`references/session-workspace.md:14-35,57-60,100-106,123-156,161-229`,
`references/verify.md:16,24-26,56-72`, `references/skill-routing.md:58-82`,
`references/orient.md:8-51`, `references/decision-loop.md:13-55`,
`references/coordination.md`, `references/dependency-overlays.md:11-138`,
`references/reporting.md`, `references/human-guidance.md:7-28`,
`references/goal-handoff.md`, `templates/*`, `scripts/init-skills.mjs:1-80`,
`agents/openai.yaml:1-4`, `research/sdlc-loop.md` §3/§4.

Method notes: HAS test names were each grepped in the pinned clone and all passed in the
full run; card-delivered features cite `cards.r56-lines`, which asserts the card lines
(agent behaviour remains judgement per R59/10, stated per row). Measured and inspected
results are flagged per row and never mixed. Two script-local mistakes during live runs
(stale worktree dirs; PowerShell backtick swallowing) were fixed in the harness, never in
the product; the transcripts retain the failure lines. A batch-loop operator error (pushing
past a base-move refusal instead of following its NEXT) was redone correctly in
recipe-recover; both are logged.

