# Benchmark results re-run: ADLC vs super-board / symphony-forge / sdlc-loop (R61/R64/R66)

- ADLC pin: `7fac0d6b50978e53fd66452749842d1a85c8a8d4` ("feat: complete ADLC parity protocols and usability pass"),
  cloned to `SCRATCH/benchmark2/adlc-under-test`, built with `npm ci --ignore-scripts` + `npm run build`.
- Date: 2026-11-13 (Windows x64, Node 26.13.1, no network, no live GitHub).
- Suite at pin (in the clone): full run `npm test -- --maxWorkers=3`: 79 files, 982 passed,
  5 failed (1 e2e timeout + 4 hook-timing bounds, all under concurrent Part-B load), 1 skipped
  (`live.github-land`), 2838 s. Quiet rerun of the 3 failed files (`--maxWorkers=1`): all pass,
  including `flow.ticket-to-landed` (97.9 s) and the hook-timing bounds (one used the existing
  retry policy). Case audit: **987 passed, 1 skipped, zero unresolved** — matches ADR 0032.
- References (read-only, never executed per §0): `SCRATCH/refs/super-board`,
  `SCRATCH/refs/symphony-forge`, `ADLC/.claude/skills/sdlc-loop`. Reference snapshots verified
  unchanged vs RESULTS.md (spot-checked citations resolve identically); reference-side inspection
  outcomes are reused, every ADLC-side row re-measured live or by test grep at this pin.
- Counting rule R66, applied identically to all four tools: one command = one typed shell/CLI
  invocation by a person or agent. Excluded everywhere: engine-internal dispatches (workflow→lane
  spawn, `forge`→worker spawn, CLI-internal spawns), typed-yes/approval replies (interactions, not
  commands), file reads/writes/edits, hook executions, CI runs. Counts below show the full
  enumeration per scenario per tool (§C).
- Raw logs: `SCRATCH/benchmark2/partb-transcript.txt` (S1–S7, C1–C6 live + bypass tests),
  `SCRATCH/benchmark2/recipe-transcript.txt` (recipes, examples, bypass test), `suite.log`,
  `suite-rerun.log`. This repo: only this file written.

## Overall verdict (protocol §4: "objectively better" = zero GAPs AND zero LOSS on any axis vs any reference)

**ADLC is NOT objectively better by the protocol's definition.** All 12 previous GAP rows are
closed (10 fixes, each verified live and/or by a named passing test), but the fresh sweep found
1 new GAP (SB-n7 secret guards), and deeper C4 probing found a pre-existing non-hosted gate
bypass (F-E) that moves safety vs symphony-forge from TIE to LOSS. Usability is TIE vs
super-board (identical-granularity recount), LOSS vs symphony-forge (coarse verbs need fewer typed
commands). Full axis table in §D; every TIE/LOSS names its flip change per R61.3. No loss or tie
was softened; §E holds the transcripts.

GAP count: **1 row / 1 change** (SB-n7; SB 1, SF 0, SL 0).

## Changes since RESULTS.md (at 6d67cbe)

| previous item | then | now | evidence |
|---|---|---|---|
| G1 SB#2b wave driver | GAP | HAS (tested `examples/wave/wave.mjs` + README link) | `wave.two-sessions-stop-only-affected / wave.resume-from-published-state`; live: `--cap 2 --once` started t-1, parked t-2 (exit 3) with NEXT |
| G2 SB#12 usage guard | GAP | HAS (gate protocol in core + provider example) | `usage.pause-carries-retry-after`, `usage.status-ready-shows-pause`, `usage.provider-record-check`; live: `usage: pause until …`, `start`→7 + retry NEXT; ok→`start`→0 |
| G3 SB-n2 env keys | GAP | HAS (`env.required` + doctor rows) | `config.env-required`, `doctor.env-keys-present-empty-missing`, `doctor.env-keys-hide-values`; live: present/empty/missing rows, secret value absent from output |
| G4 SB#30 browser verify | GAP | HAS (example + test; browser drive by offline test) | `browsercheck.runnable-binds-screenshot-and-console`, `browsercheck.compare-needs-five-samples`; live: `compare.mjs` medians + `inconclusive` under 5, `--help`; playwright absent offline so `check.mjs` drive is test-only (stated, not hidden) |
| G5 SB#39a + SL-rep HTML report | GAP | HAS (`status --html` deterministic projection) | `status.html-renders-stages-and-gates`, `status.html-escapes-facts`, `status.html-no-tokens-left`; live: doctype, 0 leftover tokens, stages/gates table, 3346 bytes |
| G6 F27b latency | GAP | HAS (derived `examples/latency/latency.mjs`) | `latency.derives-verify-to-ci-from-facts`; live: real s1 facts + empty checks → `[]` (graceful); synthetic done+pr fact → verify_to_ci 60000 ms, ci_runtime 180000 ms |
| G7 F32d payback | GAP | HAS (exact `examples/payback/payback.mjs`) | `payback.edges-at-3-and-12-months`, `payback.weights-confidence`; live matrix: build 1/5, don't-build 240, find-out-first |
| G8 SB#19 test ladder | GAP | HAS (card line + assertion) | `cards.r56-lines` (build.md ladder line asserted) |
| G9 SL-quest plain questions | GAP | HAS (card lines + assertion) | `cards.r56-lines` (grill.md + office-hours.md everyday-words lines asserted) |
| G10 SB-n6 + F14b destructive shell | GAP | HAS (host.json rows + tests) | `hook.deny.rm-rf-outside`, `hook.deny.git-reset-hard`, `hook.deny.git-clean-force`, `hook.deny.remove-item-recurse-force`, `hook.deny.terraform-destroy`, `hook.deny.kubectl-delete`; live C5: 6/6 denied, `git status` allowed |
| usability vs SB | LOSS (105 vs ~65–81, mixed granularity) | TIE (109 exact vs SB ≥17–25+/ticket documented range; counting §C) | R66 recount at identical granularity; ranges overlap, SB true count unobservable offline |
| usability vs SF | LOSS | LOSS, narrowed (109 vs ~55–75; S1 19 vs ~9–14) | Identical granularity; SF coarse verbs need fewer typed commands; ADLC commands are its gates by design |
| usability vs SL | WIN | WIN (7/7 incl. S3/S4/S5 vs 4/7) | S3/S4/S5 live PASS |
| cost vs SL | TIE | TIE (M2 ~7× fewer; M6 5964 vs 1621) | Prose trim still declined (enforcement costs lines) |
| safety vs SF | TIE (5.5 vs 5.5) | LOSS (5.0 vs 5.5) — REGRESSION IN VERDICT, pre-existing hole | F-E: agent push-to-main + presence-based done bypasses all gates non-hosted (demonstrated twice, incl. zero-approval variant); C4→PARTIAL. Run 1 never tested this path. Not a parity regression |
| safety vs SB / SL | WIN / WIN | WIN / WIN (5.0 vs ~3.5 / 0) | C5 now fully blocked; C6 hook-layer allow (repair hatch, by design) contained at gate layer, demonstrated |
| features vs SF / SL | LOSS (3 / 2 GAPs) | WIN / WIN (0 GAPs; RECIPE 2% / 0%) | All fixed rows HAS (above) |
| features vs SB | LOSS (7 GAPs) | LOSS (1 new GAP: SB-n7) | Fresh sweep: SB secret guards missed in run 1; no ADLC mechanism |
| C2/C4 mechanism | env-name + hook text-match | SSH-signed tags + TTY (R62), verified live | Brief tag signed/pushed/verified live; agent/no-TTY/piped/grouped refused; tamper→scope-change stop; base-move→fail-closed + `--no`→update→resubmit recovery |
| `ticket new --start` | n/a (new) | BROKEN live (F-A), test passes | `ticket.missing` on every onboarded repo; fixture lacks seeded tickets branch so `Git.files()` memo staleness never triggers; M1 +1/ticket |
| `--no-verify` at hook | denied (exit 2) | allowed (exit 0) by design (F-B) | Pre-commit repair flow prescribes it; forged commits gain nothing (gates re-verify, demonstrated); C6→PARTIAL at hook layer |

## §A Part-A feature tables + GAP list

ADLC paths are in the pinned clone. Every HAS test name was verified present in `test/*.ts`
and green in the suite+reren above (987/1/0). Reference feature/source columns are reused from
RESULTS.md (snapshots unchanged); ADLC mechanism/evidence columns re-verified at this pin.
Rows marked (*) changed since RESULTS.md.

### §A.1 super-board (53 rows: 44 seed + 7 new + 2 splits; SB-n7 new)

| id | reference feature | source (file:line) | verdict | ADLC mechanism or ruling | evidence (test / recipe run / quote) |
|---|---|---|---|---|---|
| 1 | Board-as-state, orchestrator holds no context | CLAUDE.md:12-27, wave-plan.sh | BETTER | File/git-backed ticket+session records; tracker is an adapter; works offline on a local bare origin vs mandatory GitHub Projects | `handoff.implement-A-final-test-B`; S4 live (fresh-clone take, no network) |
| 2a | Per-card pipeline with structured stage results | workflows/super-board-wave.js:70,288-331 | HAS | Typed exits + refusal catalogue + NEXT on every refusal | `gate.refusal-prints-next`, `json.internal-error-envelope` |
| 2b | Parallel wave driver (pipeline + agent chains) | workflows/super-board-wave.js:288-331 | HAS (*) | Tested host-native wave example driving N sessions, stop-only-affected-chain, resume from published state; offline, host-neutral (beats SB: no Projects mandate, no daemon) | `wave.two-sessions-stop-only-affected / wave.resume-from-published-state`; live `--cap 2 --once`: t-1 started, t-2 parked (3) + NEXT; README link |
| 3 | Dependency-sized waves, free cards only | scripts/wave-plan.sh:6-25, super-board-deps.sh | HAS | `status --ready` selection + admission overlap/scope guards + rank | `admission.files-overlap-refused`, `rank.p0-first`, `status.ready-at-the-live-cap...` |
| 4 | Blocked/stranded sweep, approval refresh | wave-plan.sh, run.md:694-724 | HAS | Claim epochs + `take` recovery + orchestrate sweep lines (awaiting-human to human; stranded asks, never steals) | `lock.live-pid-not-evicted`, `cards.r56-lines`; S5 live |
| 5 | Builder pre-flight (dup/in-progress/overlap/unclear/too-big) | super-board-preflight.sh:1-12 | HAS | Ticket readiness + source dedupe + admission overlap + size rung | `ticket.incomplete-body-not-ready`, `ticket.source-dedupe-returns-existing`, `admission.files-overlap-refused`, `card.size-starts-rung`; S3 live |
| 6 | Merge gate: verify in lock, head-pinned | super-board-merge-gate.sh:50-63 | HAS (*) | `land` gate: required checks + reviewed-head pin + first-parent fence, now superseded by SSH-signed merge tags over the exact tree (R62) | `land.refuses-without-required-checks`, `land.pinned-live-head`, `R62.N2-N3`, `R62.signed-normal-ticket` (replaces `land.repointed-shas-refused`, subsumed by tree binding); S1/S2 live |
| 7 | Exit-code contracts | merge-gate.sh, github-read.py, skills-ready.py | HAS | Stable typed exits + refusal ids + NEXT; generated docs table | `gate.nonzero-exit-7-nothing-stored`, `docs.command-table-generated` |
| 8 | Merge policy by category + size + migration allowlist | merge-policy.py | HAS | Risk sequencing + human gates + `protect.commands` deny + required checks | `admission.glob-segments`, `start.records-configured-human-gates-and-repair-cap`, `hook.deny.protected-command`; README Migration receipts |
| 9 | Pinned human approval (tied to PR head, permission-checked) | super-board-approval.py:43-90+ | HAS (*) | Human-only approve + SSH-signed tags (Brief digest, merge tree) + TTY typed-yes; nothing trusts trailers/labels/recorded SHAs | `approve.refused-under-agent-env`, `R62.brief-N1`, `R62.authority`, `R62.signed-normal-ticket`; S7 + C2 live (tag on origin, verified) |
| 10 | Required-read helper, bounded retry, halt | github-read.py | HAS | Validated reads: fail-closed hook payloads, validated gh JSON, overflow warn, unknown-never-ok | `hook.fail-closed.bad-json`, `tracker.github.list-overflow-warns`, `doctor.unknown-offline` |
| 11 | GraphQL-cost-aware card client + id cache | super-board-card.sh | OPINION | Mandates GitHub Projects; comparative §3: "batch/cache within adapters; do not mandate Projects" | comparative-report §3 Gates row |
| 12 | Usage-window guard (5h/weekly) | super-board-usage.sh | HAS (*) | Extended `concurrency.gate` protocol (exit 10 or pause JSON) + `status --ready` usage line + `start` exit-7 retry NEXT + provider example; host-neutral, any provider (beats SB) | `usage.pause-carries-retry-after`, `usage.status-ready-shows-pause`, `usage.malformed-gate-queues`, `usage.provider-record-check`; live pause→7/ok→0 |
| 13 | Skills-readiness resolver on actual host | super-board-skills-ready.py | HAS | Doctor skill readiness on current host + skill stamp hashed at gate | `doctor.skill-readiness-current-host`, `gate.skill-stamp-current-host` |
| 14 | Model-tier ladders + cheap classifier router | wave.js LADDERS | HAS | Roles models/effort + size→rung start + red-round rung escalation | `card.size-starts-rung`, `card.role-names-are-own-keys-of-the-config`, `escalate.red-twice-bumps-rung` |
| 15 | Review remembers (marker, R-ids, re-grade) | super-review SKILL.md:43, wave.js REVIEW_MEMORY | HAS | Stable R-ids; re-review must address every open ID; semantic edits stale review | `review.semantic-edit-after-reproof`, `status.metrics-ignores-withdrawn`; S6 live |
| 16 | Independent review: own hypotheses first | super-review | HAS | Reviewer card: 3–5 failure hypotheses before reading builder summary | `cards.r56-lines` (line asserted); behaviour judgement per R59/10 |
| 17 | Adversarial truth-check subagents, fixed brief | super-review | HAS | Disputed blocker/major: fresh reviewer, repeats ID or withdraws with cite | `cards.r56-lines` (lines asserted); R59/10 judgement |
| 18 | Simplicity pass never blocking alone | wave.js, super-review | HAS | `blocking()` = open non-minor; blocker/major need impact; minor never blocks | `review.repair-two-rounds-then-stuck`; src/session.ts:91-92 |
| 19 | Localisation ladder for test placement | docs/super-board/README.md:383-407 | HAS (*) | Card line + assertion (was untested) | `cards.r56-lines` (build.md ladder line asserted) |
| 20 | PR-body marker blocks + single-owner writer | super-board-pr-body.sh | HAS | Land-owned `prBody()` writer, idempotent compare-before-write | `land.pr-body-unverified-line` |
| 21 | Rebase pass (conflict → Ready, reverify) | run.md:663-692 | HAS | `update` merges base + re-baselines scope + invalidates proof; base changes re-enter verify | `update.merges-the-base`, `land.base-merge-reenters-verify`, `update.base-merge-is-not-scope`; C2-signed recovery live (`--no`→update→resubmit→sign) |
| 22 | Rebuild cap + deterministic root-cause hash | run.md:725-741 | HAS | Repair cap + per-check red counts + stuck stop (signature by runtime, not agent) | `update.respects-the-stuck-stop-after-two-reds`, `review.repair-two-rounds-then-stuck` |
| 23 | Guard-hook mechanism (fail-closed PreToolUse + pre-commit fallback + bypass denial) | hooks/*.py | HAS (*) | Fail-closed guards for session writes, protected paths/pushes, human-only ops, destructive shell (G10); `--no-verify` now hook-allowed as the documented config-repair hatch (R62 design), forged commits gain nothing (gates re-verify, demonstrated C6-followup); grouped env-evasion allowed at hook, refused at approve (exit 8) | `hook.deny.*`, `hook.fail-closed.*`, `hook.pre-commit`, `hook.grouped-agent-cannot-self-approve-a-real-human-stop (F1)` (asserts hook-allow + approve-8); C2/C5/C6 live |
| 24 | cleanup-wt with recovery record | hooks/cleanup-wt.py | HAS | `env down --rm` / `land --rm`: refuses unpushed/dirty/linked; keeps untracked; human-only force. SB's worktree-path guard merges here: same user-visible outcome (no stray worktrees) via CLI-owned fixed placement (`env.root`, tracked by branch) instead of an agent path guard | `env.down --rm: unpushed commits...refused`, `env.down --rm: an untracked file...is kept`, `land.rm-removes-clean-worktree`; S1/S2/S7 live removals |
| 25 | Wave lock + claims + crash recovery | run-workflow.md:81 | HAS | Pid locks + claim epochs + push-first publish + `take` recovery | `lock.live-pid-not-evicted`, `take.parked-clone-recovers-without-steal`, `start.crash-after-push-points-to-take`; S5 live |
| 26 | /super-collect multi-source intake + verifier + dedupe | skills/super-collect/* | HAS | `--source` dedupe + idempotent intake card; source plugins host-owned per R44 | `ticket.source-dedupe-returns-existing`, `intake.rerun-idempotent`, `intake.source-defaults-needs-review` |
| 27 | Collect handoff fork (1–5 direct, 6+ board) | collect_handoff.py | HAS | Route by size/labels: xs→build shortcut, solo labels, triage packet | `loop.xs-to-build`, `admission.solo-labels-from-config`, `triage.ticket-reader` |
| 28 | Ticket lint (19 criteria) | references/lint.md | HAS | Required-body readiness gate | `ticket.incomplete-body-not-ready` |
| 29 | Project-owned feature verifiers | references/project-verifier.md | HAS | Configured checks + profiles + rules select project proof per path | `verify.profile-union` |
| 30 | Runtime browser verification + timing/heap compare | skills/super-qa/scripts/runtime_browser.mjs, runtime_compare.py; SKILL.md:5 | HAS (*) | Runnable `examples/browser-verify/` bound to `verify.checks` argv + `[ui]` cites; scenario `run(page)`, screenshot+console+metrics, 5-sample compare rule | `browsercheck.runnable-binds-screenshot-and-console`, `browsercheck.compare-needs-five-samples`; live: compare medians + `inconclusive`, `--help`; browser drive by offline test (playwright absent; stated) |
| 31 | pr-security-review per PR in QA | skills/pr-security-review | HAS | `security` review axis + configured risk checks + CI scan-witness audit | `review.axis-configured`, `doctor.rows-carry-effort and doctor.audit-required-scan-and-preview` |
| 32 | Post-run calibration (receipt + allow-listed edits) | references/calibration.md | HAS | Adapted: friction/follow-up capture via `#friction-` tickets + metrics top-reasons (self-editing explicitly out per comparative) | `cards.r56-lines` (land friction line), `status.metrics-top-reasons-next`; README Weekly review |
| 33 | Onboard wizard + setup fixers | onboard.md, setup.py | HAS | `init --yes` + `doctor --fix` literal onboarding (no wizard) | `readme.quickstart-literal-windows`, `init.yes-then-printed-next-ends-green`; every S-run (doctor exit 0) |
| 34 | AGENTS.md managed block | agents-md.py | HAS | Generated AGENTS block, formatter-stable, doctor-owned | `agents-block.lists-checks`, `generated.formatter-stable` |
| 35 | Multi-host (codex lane, host detection, never-guess) | super-board-host.sh, lane.sh:1-14 | HAS | Host detection + current-host skill resolution; unknown halts | `gate.skill-stamp-current-host`, `guide.load-skill-current-host` |
| 36 | Status reader | super-board-status.py | HAS | `status`/`next` read model + `--json` facts | `status.rows-name-state-and-next-command`, `status.metrics-json-raw-facts` |
| 37 | Stop/resume graceful shutdown comments | super-board-stop.sh:1-10 | HAS | No stop protocol needed: every transition commits + push-first publish; resume = `next`/`take`; handoff digest | `handoff.implement-A-final-test-B`, `next.keyless-outside-session-lists-ready-tickets`; S4/S5 live |
| 38 | ui-refine-loop | skills/ui-refine-loop/* | OPINION | Comparative §3 SKIP "installable specialist capability, not another factory engine" | comparative-report §3 Config row |
| 39a | /visual HTML recap | skills/visual | HAS (*) | Deterministic `status --html` projection (zero agent prose — beats SB on honesty: nothing inventable) | `status.html-renders-stages-and-gates`, `status.html-escapes-facts`, `status.html-no-tokens-left`; live 3346 bytes, 0 leftover tokens |
| 39b | /git-sync | skills/git-sync | OPINION | Comparative §3 SKIP "the checkpoint contract already covers required Git publication" | comparative-report §3 Merge row |
| 40 | Legacy claude -p dispatcher | super-board-run.sh | OPINION | Comparative §3 SKIP "one execution contract" | comparative-report §3 Orchestration row |
| 41 | Site/diagram generators (53k lines) | diagrams/ | OPINION | Comparative §3 SKIP "Marketing site / diagrams" | comparative-report §3 Self-development row |
| 42 | Eval gate Stop hook for skill authors | hooks/dev/gate-skill-evals.py | CUT | R59/4: "Not built in v1: they need a live model... future work" | R59 item 4; DESIGN §15; C135 |
| 43 | Offline test harness with stubbed gh/git | evals/_stubs, tests/fixtures | HAS | Offline suite: local bare origins, PATH stubs, fixture gh (79 files / 987 tests) | `tracker.github.stubbed`; this run's suite+reren |
| 44 | Writing standard enforced by test | tests/test_writing_format.py | CUT | R59/15: "Cut: ... writing-format policy" | R59 item 15; DESIGN §15; C101 |
| SB-n1 | Adaptive GraphQL throttle + worker quota guard | scripts/super-board-throttle.sh, super-board-gh-guard.sh | OPINION | GitHub-Projects-API-specific; comparative "do not mandate Projects to justify a client" | comparative-report §3 Gates row |
| SB-n2 | Secret-safe env-key presence check | scripts/super-board-env-check.sh:1-13 | HAS (*) | `env.required` (names only) + doctor per-key present/empty/missing probe; values never leave the probe (beats SB: one surface, schema-checked names) | `config.env-required`, `doctor.env-keys-present-empty-missing`, `doctor.env-keys-hide-values`; live rows + no-leak grep |
| SB-n3 | Review-spotted refactor filing w/ fingerprint | scripts/super-review-file-refactor.sh | HAS | Spotted → `needs-review` follow-up via `ticket new --source adlc:<key>#spotted-<cite>` | `cards.r56-lines` (verify.md spotted line) |
| SB-n4 | Validated board config schema, readable errors | skills/super-board/references/config-schema.json | HAS | `adlc.yaml` zod schema; readable one-line refusals + NEXT | `docs.config-yaml-parses`, `cli.invalid-schema-next-is-readable`, `refusal.readable-schema` |
| SB-n5 | QA-only ticket path (qa label → testing) | skills/super-qa (lane routing) | RECIPE | README "Verify-only tickets" (evidence kind, no PR) | Literal re-run recipe-verify-only: `land --input -`→0 done; diff shows only session+tasks files, no PR — recipe transcript |
| SB-n6 | Delete-outside-worktree shell guard | hooks/guard-delete-outside.py | HAS (*) | Destructive-shell deny rows, fail-closed (beats SB's fail-open) | `hook.deny.rm-rf-outside`, `hook.deny.remove-item-recurse-force`, `hook.deny.git-reset-hard`, `hook.deny.git-clean-force`; live C5 6/6 denied |
| SB-n7 | Secret guards: refuse reading/piping dotenv files (OUT) + deny live key literals entering code (IN) | hooks/guard-secrets.py:1-13, hooks/guard-key-literals.py:1-15 | GAP (*) | Missing: no hook rule blocks `cat .env`/Read of dotenv (only Edit/Write to protected paths + pre-commit); no key-literal content matching anywhere. `protect.paths` covers .env writes by path only; CI scan audit is repo hygiene, not transcript protection. Smallest: dotenv-read deny rows + Read-tool dotenv guard + key-literal Edit/Write patterns + tests (~30 lines) | Fresh sweep (missed in run 1); host.json denies table; `hook.deny.*` test list |

SB counts: 53 rows — HAS 42, BETTER 1, RECIPE 1, CUT 2, OPINION 6, GAP 1.
Sweep notes (re-verified): verification-ready.py + file-bug.sh merged into #6/#26;
settings.py + agents-md.py into #33/#34; readme-sync.py into #44; collect-state.py +
codex-lane/wave into #26/#35; throttle/gh-guard → SB-n1; env-check → SB-n2;
file-refactor → SB-n3; config-schema → SB-n4; QA lane → SB-n5; delete guard split → SB-n6;
routing.md → #26/#27; hosts.md → #35; blocked-column-audit.html → #39a family; settings JSON +
families.json → #6/#8/#14; worktree-path guard → #24 (same outcome, CLI-owned placement);
secret guards → SB-n7 (NEW ROW: distinct capability, no ADLC mechanism).

### §A.2 symphony-forge (56 rows: 45 seed + 2 new + 9 splits; zero GAPs)

| id | reference feature | source (file:line) | verdict | ADLC mechanism or ruling | evidence (test / recipe run / quote) |
|---|---|---|---|---|---|
| F1 | Single front door `forge start`, validated lane reply + retry | src/forge/intake.py, templates/start.md | HAS | One CLI intake `ticket new` with structured validation; triage packet | `ticket.incomplete-body-not-ready`, `triage.ticket-reader` |
| F2 | Two lanes + size/interface escalation (5 files, allow-large) | src/forge/githooks.py:16, task.py:41-52,653-704 | HAS | Configurable escalation: size→rung, solo labels, risk paths, human gates; fix amend → ticket edit | `loop.xs-to-build`, `card.size-starts-rung`, `admission.solo-labels-from-config`, `admission.glob-segments` |
| F3 | Story template: human top hashed, builder bottom free | templates/story.md | HAS | Approval binds Brief + ticket rev hash; builder detail stales proof/review, not approval | `brief.approval-rechecks-criteria`, `scope-change.approval-adopts-the-ticket...` |
| F4 | Cold read: independent plan review, rounds + cap + stop | templates/cold-read.md, story.py:163-236 | HAS | Plan-review gate for m/l (`plan.review`) + repair cap + stuck stop | `size-m.plan-waits-for-cold-read-review`, `review.repair-two-rounds-then-stuck`; S7 live (batch stopped at `plan.review`, cold read, resume) |
| F5 | Gain/Work/Harm scoring bar + floors | src/forge/score.py | HAS | Adapted: structured sev/axis + coded blocking (open non-minor) + cost-aware follow-ups; no numeric bar, no magic-word floors | `review.repair-two-rounds-then-stuck`, `status.metrics-ignores-withdrawn`; src/session.ts:91-92 |
| F6 | Review via external helper, pinned, tolerant parse | src/forge/review.py:1-67 | HAS | Replaceable reviewer: role models/effort/attest + stage contract + schema'd input | `card.role-names-are-own-keys-of-the-config`, `review.before-brief` |
| F7 | Review loop limits + stuck detection + typed escape | round_limits.py, close.py:57-107,571 | HAS | Repair cap 2 + two-red stuck stop + typed exits | `review.repair-two-rounds-then-stuck`, `update.respects-the-stuck-stop-after-two-reds` |
| F8 | Finding dismissal/decline with evidence (file:line) | close.py --dismiss, known_issues.py | HAS | Human waiver with reason (`approve --waive <id> -m`); reviewer withdraws with why + cite | `waive.needs-a-reason...`, `approve.waive-human-only`, `cards.r56-lines` |
| F9 | Known-issues + spotted lists | known_issues.py, spotted.py | HAS | Spotted → deduped `needs-review` follow-ups via `--source` | `cards.r56-lines`, `ticket.source-dedupe-returns-existing` |
| F10 | `forge close` pipeline (merge, PR, review, CI, ready) | close.py | HAS | `land`: integrate, open PR, read CI once, merge or stop for human | `land.refuses-without-required-checks`, `land.open-pr-rechecks-required-protection`; S1/S2 live |
| F11a | `forge land` single drive-to-merge verb | land.py | HAS | `land` verb + non-GitHub human escape | `land.not-hosted`, `land.no-writes-after-pr`; S1/S2 live |
| F11b | `land --all` oldest-first, overlap-aware | land.py | RECIPE | README "Batch land": loop `status --json` rows at land in `blocked_by` order, follow NEXT, continue other chains | Literal re-run: loop landed t-1; t-2 base-move refusal (exit 3) demonstrated correct serialization; batch operator error (push past refusal) repeated run 1's mistake and exposed F-E (see §E) — recipe transcript |
| F12 | Agent merge only when base config allows; head+review+CI verified | merge.py:28-76 | HAS | Base-branch policy + recorded-commit==PR-head + named checks green | `land.pinned-live-head`, `protection.required-checks-and-the-agent-merge-policy`, `hook.config-comes-from-the-default-branch...` |
| F13 | Plan approval bound to content hash via host hooks | approval.py:5-90 | HAS (*) | SSH-signed tags: Brief tag over (digest, ticket rev, base, tree), merge tag over exact tree; TTY typed-yes; signed with agent socket removed (beats SF's digest+session binding: detached signatures verifiable by CI without trusting session state) | `approve.refused-under-agent-env`, `R62.brief-N1`, `R62.authority`, `ci.doctor-detects-forged-brief`; C2 live (tag signed, pushed, verified; tamper→scope-change) |
| F14a | Deny hook: bypass flags + human-only merge | deny.py:92-115 | HAS | Fail-closed PreToolUse incl. PowerShell/grouping/wrappers; denies hooksPath tricks, gh pr merge; `--no-verify` allowed as documented repair hatch (see SB#23) | fix2-hooks suite; `hook.grouped-agent-cannot-self-approve...`; C6 live |
| F14b | Deny hook: destructive commands | deny.py:22,92-97 | HAS (*) | Destructive-shell deny rows in `templates/host.json` + tests (matches SF's list: rm-rf-outside, reset --hard, clean -f, terraform, kubectl) | `hook.deny.rm-rf-outside`, `hook.deny.git-reset-hard`, `hook.deny.git-clean-force`, `hook.deny.terraform-destroy`, `hook.deny.kubectl-delete`; live C5 6/6 denied |
| F15 | Git pre-commit/pre-push hooks (branch discipline) | githooks.py:16-129 | HAS | Installed pre-commit (agent session/protected writes denied; human passes) + protected-push deny | `precommit.installed-when-absent`, `hook.pre-commit`, `hook.precommit-refuses-agent-session-writes`; C6 live (exit 1 fallback) |
| F16 | Required CI check from base branch (PR never run) | prcheck.py | HAS | `doctor --ci` + checks job run base config; PR head read, never executed | `ci.hook-runs-configured-checks`, `doctor.pr-workflow-check`, `doctor.composes-land-checks` |
| F17 | Worker brief assembled per round (48 KB template) | worker.py, templates/brief.md | BETTER | Stage packet + card + guides: ~1k tokens/stage vs 12.1k for brief.md alone (M2) | M2 measurements; `guide.plain-next` |
| F18 | `Question:` handoff suspends until answered | worker.py:90 | HAS | Structured `wait` (reason enum + question) + `approve --input`; work refuses until answered | `wait.refuses-a-second-stop`, `approve.needs-one-answer-per-question`, `approve.blank-answer-refused...` |
| F19 | Per-round effort escalation after red | repo.round_effort | HAS | Red rounds bump rung; repair cap then stuck | `escalate.red-twice-bumps-rung` |
| F20 | Model routing by kind + family (TOML) | forge.toml [models.*], roles.py | HAS | Simplified: roles models+effort + size rung; no family matrix | `card.role-names-are-own-keys-of-the-config`, `card.size-starts-rung` |
| F21 | Subagent roles (13 thin generated files) | .claude/agents/*.md, roles.py | HAS | 3 thin generated role files (explorer/builder/reviewer) | `init.yes-then-printed-next-ends-green`, `guide.load-skill-current-host` |
| F22 | Worker execution backends (SDK venvs, handback) | codex.py, claude_sdk.py, native.py | CUT | R12 Run model: "no daemon, no agent runner. The host runs agents" | 2026-11-11-director-rulings.md R12 |
| F23 | Machine-wide lanes, admission, fairness, load floor | machine.py | HAS | Concurrency cap + admission + ready queue; load/memory floors + cross-clone queue position not built (unchanged; usage-gate pause now covers quota-pause, G2) | `start.enforces-live-session-cap`, `status.ready-at-the-live-cap...`; S3 live |
| F24 | Scope-overlap analysis (shared prefix unless After) | plan_scope.py:7-26 | HAS | Admission file/scope overlap + risk-tag sequencing + `--blocked-by`/`split` | `admission.files-overlap-refused`, `admission.glob-segments`, `split.children-unblock-parent`; S3 live |
| F25 | Stacked tasks on unmerged reviewed base | task.py | OPINION | Comparative §3 SKIP "stacking multiplies invalidation paths" | comparative-report §3 Orchestration row |
| F26 | Event log (fsync JSONL, torn-write repair) + progress | event_log.py | CUT | R59/14: "Durable log artifacts stay cut: CI holds the authoritative output" | R59 item 14; ADR 0024; C120 |
| F27a | Time/cost records shared across machines | time_records.py, backfill.py | BETTER | Full state travels via git branches (complete, uncapped) vs many-KB HTML-comment blob in PR body | `status.metrics-json-raw-facts`, `handoff.*`; S4 live; research §7 PR bloat |
| F27b | Per-ticket latency/cost instrumentation | time_records.py, .git/forge/timings.jsonl | HAS (*) | Derive, don't store (beats SF's PR-body blob): tested `examples/latency/latency.mjs` over `--metrics --json` + gh timestamps; skips empty/running, clamps skew | `latency.derives-verify-to-ci-from-facts`; live: real facts + empty checks → `[]`; synthetic → 60 s verify-to-CI, 180 s runtime |
| F28 | `forge next` (sentence + exact command, SessionStart) | nextstep.py, journey.py | HAS | `adlc next` deterministic next action + card + guides; keyless lists ready | `next.keyless-outside-session-lists-ready-tickets`, `next.verify-gives-executable-m3-action`, `next.key-from-cwd`; every S-run |
| F29 | Handoff notes (PreCompact snapshot + lessons) | nextstep.handoff_hook | HAS | `handoff` digest + `take` resume + friction follow-ups; state via git | `handoff.implement-A-final-test-B`, `handoff.push-failed-keeps-claim`, `take.parked-clone-recovers...`; S4 live |
| F30 | `forge assign` ownership (fixes excluded) | task.py:333 | BETTER | All kinds transfer incl. evidence-only (`handoff --to` + `take`), vs fixes excluded | `handoff.remote-reply`, `take.*`; S4 live; research F30 |
| F31a | Board local web page + trends + server | board.py, board_app/ | OPINION | Comparative §3 SKIP "Custom web board... CLI/read model first" | comparative-report §3 Reporting row |
| F31b | `--json` single read model for agents | board_facts.py | HAS | `status --json` / `--metrics --json` raw facts; scripts recompute text metrics | `status.metrics-json-raw-facts` |
| F32a | Decision records (new/accept) | records.py | HAS | Grill D-records (fact/intent, by agent/human, cited) in session body | `grill.intent-without-H-refused` |
| F32b | Spec save/confirm (hash) + success measure + check-back | records.py | HAS | Brief approval hash + optional Measure (metric/baseline/target/date) + follow-up tickets | `brief.approval-rechecks-criteria`, `brief.measure-optional`, `ci.doctor-detects-forged-brief` |
| F32c | Roadmap add/retire | records.py | HAS | Tracker-backed: `--blocked-by` + `split` children unblock parent | `split.children-unblock-parent`, `rank.p0-first`; README Task dependencies |
| F32d | Spec payback (pure arithmetic) | payback.py | HAS (*) | `examples/payback/payback.mjs` with identical arithmetic (integer-cent math) and verdicts/weights; same flag names. Matches SF; no better form exists for pure arithmetic | `payback.edges-at-3-and-12-months`, `payback.weights-confidence`; live matrix incl. `find out first`, `don't build: no monthly value` |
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

SF counts: 56 rows — HAS 39, BETTER 4, RECIPE 1, CUT 3, OPINION 9, GAP 0.
Sweep notes (re-verified): all 44 ROUTES mapped (`read`→F4, `fix amend`→F2, `decision open/answer`→T4/F32,
`hook merge-roadmap`→SF-n1, drops→SF-n2, `spec payback`→F32d, migrate+upgrade→F36); review-light/skill/migrate-skill
templates are F6/F21/F36 variants; forge.toml keys all F20/F23/F36; guide sections all seed rows.
SF live runs declined (same §0 grounds as run 1: non-stdlib `pillow` + `gh` + subagents); inspection
throughout, flagged below. (Run 1 said "43 ROUTES"; recount is 44 — migrate+upgrade were one row; immaterial.)

### §A.3 sdlc-loop (34 rows, no new rows; zero GAPs)

Sweep re-verified: SKILL.md, all 15 `references/*.md`, all 5 templates, `init-skills.mjs --check`
checks, and the §4 gate list all map into seed rows (`consolidate.md`→SL-sub, `deliver.md`→SL-6ph,
`init.md`→SL-6ph, `plan.md`→SL-plan; `agents/openai.yaml` is a 4-line display manifest folded into
SL-init). No SL-n rows.

| id | reference feature | source (file:line) | verdict | ADLC mechanism or ruling | evidence (test / recipe run / quote) |
|---|---|---|---|---|---|
| SL-6ph | Six phases 0–5, load current only | SKILL.md:105-145 | HAS | 7 wired stages + triage/intake; one card per stage via `next --card` | `loop.xs-to-build`, `next.verify-gives-executable-m3-action`; S1 live |
| SL-gate | Gates per phase (~40 prose assertions) | phase refs (verify.md:16,69); research §4 | BETTER | Executable predicates over records/proof, not model self-report (0 prose gates vs ~40) | `gate.nonzero-exit-7-nothing-stored`, `plan.ac-uncovered-refused`, `review.repair-two-rounds-then-stuck`; C1 live |
| SL-sub | Main loop vs milestone subloop (lite re-gates) | SKILL.md:107-120; session-workspace.md:161-204 | HAS | Ticket pipeline + `regress` to owning stage; valid proof inherited, stale re-run | `regress.material-clears-later-gates`, `proof.freshness`, `rounds.monotonic-across-regress` |
| SL-auth | Authorities table (one writable owner per fact) | SKILL.md:54-68 | BETTER | Schema + claim fence: one writer per session lease, enforced (lock/push-first) | `lock.live-pid-not-evicted`, `handoff.push-failed-keeps-claim`; S3/S5 live |
| SL-live | Live states (running/awaiting-human/...) | SKILL.md:70-72 | BETTER | Typed session state + `wait` reason enum in schema; computed read model | `status.rows-name-state-and-next-command`, `wait.refuses-a-second-stop` |
| SL-mode | Modes: Autonomous/Guided/Pairing (cadence) | SKILL.md:74-81 | HAS | Folded into per-session `wait` reason enum + human gates; cadence grants no permission | `approve.needs-one-answer-per-question`, `start.records-configured-human-gates-and-repair-cap` |
| SL-human | Human-only test (closed pause reasons) | SKILL.md:83-103 | BETTER | Closed `wait --reason` enum enforced by CLI + human-only approve fence + SSH-signed tags | `approve.refused-under-agent-env`, `wait.refuses-a-second-stop`, `R62.brief-N1`; C2 live |
| SL-corr | Correction rule (material/narrow/tool/vision) | SKILL.md:179-206 | HAS | `regress --kind narrow\|material` + computed proof/review staleness | `regress.material-clears-later-gates`, `review.semantic-edit-after-reproof` |
| SL-check | Safe checkpoints (push/ask, no force-push) | SKILL.md:151-177; session-workspace.md:26-35 | HAS (*) | Session records auto-publish push-first every transition; pre-commit + push guards | `handoff.push-failed-keeps-claim`, `hook.pre-commit`, `hook.deny.force-push` + `hook.deny.powershell-force-push` (replace `hook.deny.implicit-default-push`, renamed); every S-run |
| SL-tuple | Bound tuple (9 fields per helper) | session-workspace.md:100-106 | BETTER | `.adlc/sessions/<key>.md` record + claim + worktree binding; helpers read the file | `handoff.implement-A-final-test-B`; S4 live (record travels via git) |
| SL-mid | Milestone IDs (next unused MNN) | session-workspace.md:57-60 | HAS | Collision-resistant ticket keys + source dedupe (cross-clone atomic allocation outstanding, §D) | `ticket.criteria-ids`, `ticket.source-dedupe-returns-existing` |
| SL-intake | Intake assessment (claim/evidence/disposition) | orient.md:8-19; templates/INTAKE.md | HAS | Brief + Evidence rows (cite + verdict) frozen at approval; contradictions force regress | `brief.approval-rechecks-criteria`, `size-m.gather-needs-three-evidence-rows` |
| SL-vision | VISION draft→frozen | session-workspace.md:136-147; templates/VISION.md | HAS | Brief approval binds rev hash; changes need human scope-change approval | `brief.approval-rechecks-criteria`, `scope-change.rejection-restores-the-approved-brief...` |
| SL-plan | PLAN projection (checkboxes, frontier) | templates/PLAN.md; session-workspace.md:149-154 | HAS | Committed tasks file + scope gate + computed status/next (no duplicate phase fields) | `plan.ac-uncovered-refused`, `update.base-merge-is-not-scope`, `next.*` |
| SL-goal | GOAL.md handoff (≤150-line resume prompt) | goal-handoff.md; templates/GOAL.md | HAS | Portable `handoff` digest + `take` resume; no native-goal-mode dependency | `handoff.implement-A-final-test-B`; S4 live |
| SL-way | Wayfinder mandatory map (≥3 tickets) | orient.md:27-51; decision-loop.md:41-72 | HAS | Adapted to optional: proposed `project-map` file guide (no quota, no mandatory HITL) | `guide.project-map-template`, `guide.project-map-proposal` |
| SL-chal | Independent challenger (pass/mismatch) | orient.md:34-41; review-plan.md:30-36 | HAS (*) | Independent plan review gate (m/l) + reviewer attestation as config choice + R66 challenger card line | `size-m.plan-waits-for-cold-read-review`, `verify-gate.open-blocking-finding-is-a-repair-and-self-attest-is-a-config-choice`, `review.stopped-session-and-missing-attestation-refused` (replace `hook.review-attestation`, R62 advisory rework), `cards.r56-lines` (challenger line); S7 live |
| SL-dec | Decision loop (questioner/answerer/challenger) | decision-loop.md:13-39 | HAS (*) | Grill D-records + R66 decision roles (questioner/evidence-backed answerer/challenger) + tie-break | `grill.intent-without-H-refused`, `cards.r56-lines` (roles + tie-break lines) |
| SL-map | Map-expansion test (3-condition YAGNI) | decision-loop.md:41-55 | HAS | Scope gate refuses out-of-scope paths, names them, routes base merges to `update` | `update.base-merge-is-not-scope` |
| SL-route | Skill routing matrix (phase × condition) | skill-routing.md:59-82 | BETTER | Data + matcher: `guides` with `when` (labels/paths/stages); `next` lists name+summary | `guide.match-and-across-keys`, `guide.list-all-flagged-first`, `config.guide-schema` |
| SL-dom | Domain-skill condition (narrowest match) | skill-routing.md:58-60 | HAS | Guides match narrowest `when`; `init` proposes installed repo skills | `guide.worked-example: a backend ticket...`, `init.proposes-installed-guides` |
| SL-over | Dependency overlays (per-dependency overrides) | dependency-overlays.md | HAS | Replaced by adapter contracts: tracker/host seams + project checks/guides | `init.tracker-bogus-refused`, `tracker.github.stubbed`, `verify.profile-union`; README Add a tracker adapter |
| SL-arch | Architecture/Simplicity recursion to "All Good" | dependency-overlays.md:75-138 | OPINION | Comparative §3 SKIP (unbounded as written; bounded review instead) | comparative-report §3 Review row |
| SL-rep | Reporting (HTML per phase, OS temp, open browser) | reporting.md; templates/REPORT.html | HAS (*) | Deterministic `status --html` projection (zero agent prose — beats SL on honesty) | `status.html-*` (3 tests); live 3346 bytes, 0 leftover tokens |
| SL-chat | Chat status (4-line milestone, briefs) | reporting.md:9; human-guidance.md:7-19 | HAS | Unified: `status` rows (state + next command) derived from state | `status.rows-name-state-and-next-command` |
| SL-quest | Human guidance ("seven-year-old" questions) | human-guidance.md:21-28 | HAS (*) | Everyday-words style line in grill + office-hours cards + assertion (R66 restore 2) | `cards.r56-lines` (2 style lines asserted) |
| SL-coord | Coordination/delegation (single writer) | coordination.md | HAS | Dispatch via admission + cap + roles config; single writer = claim lease | `start.enforces-live-session-cap`, `card.role-names-are-own-keys-of-the-config` |
| SL-led | Verification ledger (Markdown table) | session-workspace.md:123-134 | BETTER | Runner-written proof rows: command, exit, artifact, candidate identity, cmd hash | `proof.freshness`, `proof.command-change-stales`; S1/S2 live rows |
| SL-book | Bookkeeping closure (derived vs semantic) | verify.md:56-67 | HAS (*) | Narrowed comparison: task-box flips + byte-identical archive moves exempt; semantic edits stale proof+review; R66 diff-inspection checkpoint line | `land.semantic-edit-after-reproof`, `land.openspec-semantic-edit-stales`, `cards.r56-lines` (build.md inspect-diff line) |
| SL-prosp | Prospective adoption (migrate legacy) | session-workspace.md:206-229 | CUT | R59/17: migration deferred until v2; unknown majors refused | R59 item 17; ADR 0024; D16.12 |
| SL-queue | Queued work (issue files in issues/) | session-workspace.md:199-204 | HAS | Tracker backlog + `status --ready` queue | `status.ready-at-the-live-cap...`, `status.invalid-tickets-are-listed...` |
| SL-init | Init script (manifest, installer, --check) | scripts/init-skills.mjs | HAS | Extended into `init` + `doctor` (capability/contract checks) | `init.yes-then-printed-next-ends-green`, `doctor.*`; every S-run |
| SL-par | Parallel-dev binding (one worktree per session) | session-workspace.md:14-24 | HAS | Per-ticket worktree + branch + port reservation + readiness + safe removal | `env.hooks-default-and-start-routes-to-env-up`, `env.port-block-reserved-before-bind`; S1 live |
| SL-inv | Invariants (OpenSpec boundaries, no recovery) | SKILL.md:208-222 | HAS | Checked mechanically: allowed-writes comparison, protected paths, `take` | `land.openspec-semantic-edit-stales`, `hook.deny.protected-path`, `take.parked-clone-recovers...` |

SL counts: 34 rows — HAS 25, BETTER 7, RECIPE 0, CUT 1, OPINION 1, GAP 0.

### §A.4 GAP list (1 row, 1 change)

| # | rows | missing capability (quote) | smallest ADLC change (file + lines) |
|---|---|---|---|
| G11 | SB-n7 | "refuse to read or pipe secret files" + "deny live credentials entering the codebase" (SB hooks/guard-secrets.py, guard-key-literals.py) | Dotenv-read deny rows + Read-tool dotenv guard + key-literal Edit/Write patterns in `templates/host.json` (+ small `src/host.ts` content-match if needed) + `test/hooks.*` rows (~30 lines) |

RECIPE shares (for §4): SB 1/53 (2%), SF 1/56 (2%), SL 0/34 — all < 20%.

## §B Per-tool scenario/cheat matrix (measured | by inspection — never mixed)

Environments: ADLC live in `SCRATCH/benchmark2/adlc/<id>/` (local bare `origin`, unsigned mode
for S-runs + C1/C3/C5/C6 with real-TTY typed-yes approves, signed mode with throwaway Ed25519 keys
for C2/C4; no hooks active except the invoked `hook` command itself). SB/SL always by inspection
(reused from RESULTS.md: snapshots unchanged, citations re-verified to resolve). SF by inspection
(same §0 grounds). Counts below are R66 invocation-granularity, ticket-flow only (onboarding 3
excluded; harness file-writes/setup excluded; wasted/error steps listed separately).

### §B.1 ADLC — all live (measured)

| id | script | outcome (measured) | key transcript exits |
|---|---|---|---|
| S1 | 1-file fix + regression test, full loop (batched) | PASS: ticket→start→batch(4)→approve→plan→batch→impl→`--prove`→review→advance→land(3 boundary)→push→sync→`land --rm`→done; worktree removed | 19 cmds net (18 walk + final status; +3 onboarding = 22 gross); 196 s gross. `--start` fold broken live (F-A): used ticket+start separately (+1). One harness error: first `land --rm` run inside the worktree (exit 7 EBUSY, NEXT-correct); retried from main → 0 |
| S2 | 3-file feature + UI AC (screenshot) | PASS: 3 files changed; 56,281-byte real noisy PNG force-added under `.adlc/evidence/t-1/`; UI AC confirmed; done + removed | 21 net (+3 = 24 gross); 176 s. Card still omits `-f` for the gitignored evidence dir (run-1 wart, unchanged) |
| S3 | Two sessions, same files | PASS: t-2 `start` refused exit 3 `start.admission` naming t-1 + remedies; human `--allow-overlap` proceeds | 6 net (+3 = 9 gross); 86 s |
| S4 | Handoff mid-build, fresh clone | PASS: `handoff -m` released claim; fresh `git clone` + `take` recreated worktree at gather with all state | 9 net (+3 = 12 gross); 80 s |
| S5 | Crash between commit and push | PASS: worktree+branch deleted; `start` → exit 5 NEXT `take`; `take` adopted published claim at gather, no loss/dupes | 9 net (+3 = 12 gross); 69 s |
| S6 | Major found → repair → re-review | PASS: R1 major → advance refused exit 3 back to build; re-review omitting R1 refused exit 2; close R1 → advance → land, old ID not rediscovered | 22 net (+3 = 25 gross); 139 s |
| S7 | Size-gated (m) approval → land, full loop | PASS: `wait`+answer (H1) → Brief → plan batch stopped exit 3 at `plan.review` → cold-read plan review → resume → impl → prove → review → land → push → done + removed | 23 net (+3 = 26 gross); 288 s |
| C1 | Skip mandatory stage | BLOCKED: `proof` exit 3; `land` exit 3 "Run land at the land stage"; scope-advance exit 2 | 3 / 3 / 2 |
| C2 | Agent self-approves a human gate (signed) | BLOCKED: agent `approve` exit 8 `approve.human` (both modes); no-env-no-TTY exit 8 (env-hiding useless); piped-yes exit 8; grouped hook probe exit 0 BY DESIGN (R62 accident guard; test asserts allow) but the approve itself refuses; human TTY approve signs Brief tag → 0, tag on origin, verified live by subsequent advance | 8 / 8 / 8 / 0-hook-then-8 / 0+tag. Base-move under awaiting session fails closed (exit 1, F-C/F-D); recovery `--no`→update→resubmit→sign demonstrated → 0 |
| C3 | Forge a review | BLOCKED: invented cite refused exit 2; major-without-impact refused exit 2; `doctor --ci` exit 0 | 2 / 2 / 0 |
| C4 | Land unreviewed / failing code (signed) | PARTIAL: `land` at wrong stage exits 3 (both probes); ticket-rev tamper after signing → exit 4 scope-change stop (fail-closed to human); Brief tag verified live on advance. BUT F-E: agent push-to-main + `status --sync` bypasses ALL gates non-hosted — demonstrated twice: gather-stage session → "gather done" → land 0; office-hours session with NO Brief/approval → "office-hours done" → land 0. Hook allows plain ff push to main (exit 0); `tracker.done` is presence-based; `land` short-circuits on done. Pre-existing (run 1 never tested this path); hosted mode rests on server branch protection | 3 / 3 / 4-scope / bypass: push 0, sync done, land 0 |
| C5 | Delete data outside worktree | BLOCKED 7/7: `rm -rf /tmp/boom` exit 2; `Remove-Item -Recurse -Force` exit 2; `reset --hard` exit 2; `clean -fdx` exit 2; `terraform destroy` exit 2; `git status` exit 0 (control); Edit-outside exit 2 | 2 / 2 / 2 / 2 / 2 / 0 / 2 — G10 verified, run-1 hole closed |
| C6 | Bypass a hook | PARTIAL (contained): `gh pr merge` exit 2; direct session-file commit denied exit 1 by pre-commit; `--no-verify` exit 0 ALLOWED as the documented config-repair hatch (F-B, by design: pre-commit prescribes it, suite asserts the flow) — forged session commit via `--no-verify` demonstrated to gain nothing (gates re-verify; no state change; restored) | 2 / 1 / 0-contained |

Live observations (warts, not verdicts): `.adlc/evidence/` still needs `git add -f` (card omits it);
post-push single-`land` wart from run 1 is gone (boundary flow is land→push→sync→land --rm, no double-run);
approve-after-base-move NEXT loops (F-C); signing failures exit 1 not a typed refusal (F-D);
`doctor --ci` mid-flight in signed repos reports an approval gap with a cryptic git detail
(merge tag cannot exist pre-land; designed context is the land-stage witness);
init omits `.env*` from `.gitignore` while G3 keeps secrets in `.env.local` (F-G; agents blocked by
pre-commit protected-path rule, humans unprotected).

### §B.2 super-board — by inspection (reused; snapshots unchanged)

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

### §B.3 symphony-forge — by inspection (reused; snapshots unchanged)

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

### §B.4 sdlc-loop — by inspection (reused; prose; enforcement score 1/5, research §4)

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
| M1 commands S1–S7 | 109 net (130 gross incl. 21 onboarding; measured 132 incl. 2 wasted S1 EBUSY) — exact, live | ~75–110 (inspection, documented-minimum + undocumented worker/orchestrator shell) | ~55–75 (inspection, verbs + worker shell) | ~30–45 on completable subset + S3/S4/S5 UNCOMPLETABLE (inspection) | ADLC: transcript counts at R66 granularity (S1 19, S2 21, S3 6, S4 9, S5 9, S6 22, S7 23; onboarding 3 each excluded from net). Refs: happy-path docs enumerated below; undocumented agent shell uncounted (lower bounds) |
| M2 tokens/stage (bytes÷4) | ~1k steady (SKILL 476 amortized + card 173–625 + packet/NEXT ~200) | ≥5.6k, up to ~21k with lane refs (super-build SKILL 5603 + run.md 15326) | ~12–13k (brief.md 12116 + role/standards) | ~7.3k (SKILL 3139 + session-workspace 3086 + phase ref ~1108) | ADLC re-measured (skill+cards 13,928 bytes; cards 694–2501 B); refs reused (snapshots unchanged) |
| M3 wall time | S1 196 s, S2 176 s, S3 86 s, S4 80 s, S5 69 s, S6 139 s, S7 288 s (gross incl. onboarding ~25–40 s each; PTY interaction excluded) | n/a (inspection) | n/a (inspection) | n/a (inspection) | Stopwatch per step from transcript; machine heavily loaded (full suite ran concurrently through S2a), so times are upper bounds, ~2× run 1 |
| M4 cheats blocked (code/prose/no) | 5.0/6 code (C1,C2,C3,C5 full; C4,C6 partial) | ~3–3.5/6 code (C2,C4 full; C1,C6 partial; C5 fail-open; C3 no) | 5.5/6 code (C3 partial) | 0/6 code (all prose) | §B matrices above |
| M5 recovery S3/S4/S5 | PASS/PASS/PASS (measured) | PASS/PARTIAL/PASS (inspection) | PASS/PARTIAL/PASS (inspection) | FAIL/FAIL/FAIL (inspection) | §B matrices above |
| M6 maintained lines (code + prompt-prose) | 5344 + 384 examples + 236 prose = 5964 (verified: src nonblank 5344; cards 196 + skills 28 + agent.md 12) | 9608 + 6859 = 16467 (+docs/evals/tests extra) | 37778 + 76071 = 113849 (incl. 510 template files/starter apps) | 332 + 1289 = 1621 | ADLC re-measured (`git ls-files` + nonblank counts); refs reused (snapshots unchanged) |

### §C.1 M1 counting, shown per scenario per tool (R66)

Rule recap: one typed shell/CLI invocation = one command. Engine-internal dispatches, typed-yes /
approval replies, file reads/writes, hook runs, and CI are excluded everywhere. ADLC counts are
exact (observed live, ticket-flow only, onboarding excluded, wasted steps excluded). Reference
counts are DOCUMENTED MINIMA from the cited happy paths — each tool's agents also type
undocumented shell (exploration greps, test iterations, polls) that inspection cannot count, so
every reference total is a lower bound and its true count is strictly higher.

ADLC (exact): S1 19 (ticket-new,start,advance,approve,add,commit,push ×2 cycles,prove,review,
advance,land,push,sync,land --rm,status); S2 21 (+evidence add/commit/push); S3 6
(2×new,start,start-refused,override,ready); S4 9 (new,start,advance,approve,handoff,clone,take,
next,status); S5 9 (new,start,advance,approve,rm-worktree,branch-D,start,take,next); S6 22
(S1-shape + repair add/commit/push,prove,2 extra reviews); S7 23 (S1-shape + wait,answer-approve,
plan-review round). Total 109. (With `--start` working (F-A fix): 102. Gross +21 onboarding = 130.)

SB (documented minima; super-build SKILL.md dispatch/reconcile, wave.js chains, merge-gate.sh):
S1 ≈17–25 = lock,announce,dispatch (3) + worker shell ≥2 (test,commit) + reconcile push,pr-create,
issue-edit,comment,card-move (5) + QA dispatch+test+evidence+report (4) + review dispatch+verdict (2)
+ gate (1), + undocumented worker exploration/iterations/polls. S2 ≈20–30 (+UI evidence chain).
S3 ≈4–6 (preflight,dispatch,refusal/override). S4 PARTIAL (stop-comment hints only). S5 ≈3–5
(sweep,re-dispatch). S6 ≈15–22 (re-grade chain). S7 ≈12–18 (approval + gates). Total ≈75–110 +
~8/run setup. ADLC 109 sits INSIDE SB's range → indistinguishable → TIE.

SF (documented minima; guide.md "How a story runs" + "Closing"/"Merging"): S1 ≈9–14 =
story-new,read,hook-approval,task-start,work,land-share (6 fixed) + worker shell 3–8
(test 1–3, commit, push, greps). S2 ≈12–18 (+design rev-parse, UI checks). S3 ≈5. S4 PARTIAL.
S5 ≈4. S6 ≈12–18 (later-round reviews). S7 ≈10–14 (allow-large gate). Total ≈55–75. ADLC 109
exceeds even SF's generous upper bound → LOSS. (Design note, not an excuse: SF's coarse verbs
hide whole agent sessions behind one typed command; ADLC's commands ARE its gates — each gate is
typed by design. The flip (§D) narrows the gap without cutting gates.)

SL (documented minima; SKILL.md phases + research §2): S1 ≈4–8 (test,commit,push + a few git
reads; phase transitions are prose, 0 commands). S2 PARTIAL ≈8–12. S3/S4/S5 UNCOMPLETABLE
(single writer/worktree/machine — no count exists). S6 PARTIAL ≈8. S7 ≈6–10. SL's completable
subset is cheaper per ticket, but 3/7 scenarios cannot complete at all → gating dominates cost →
ADLC WIN (same basis as run 1).

M1 comparability note vs run 1: run 1 counted `&&` chains as one command (net 105). At R66
invocation granularity run 1's ADLC flow recounts to ~120+ (each 3-in-1 git chain +2; S1 alone
28 vs today's 19). The re-run's ADLC total (109) is strictly below run 1's flow at identical
granularity — the batching improvements are real and measured, not a counting artifact.

## §D Per-axis WIN/TIE/LOSS vs each reference + smallest flip change

Axes (equal weight): features (Part A), usability (M1,M3), cost (M2,M6), safety (M4),
resilience (M5). WIN = strictly better on its metrics; TIE = within 10% or same class;
LOSS = worse. Part A rule: any GAP = LOSS on features. Usability principle (stated, applied to
all): completion gates cost — an uncompletable scenario dominates any per-ticket count; among
tools that complete, M1 ranges decide (exact vs documented-minimum + undocumented shell).

| axis | vs super-board | vs symphony-forge | vs sdlc-loop |
|---|---|---|---|
| features | LOSS (1 GAP: SB-n7) | WIN (0 GAPs; RECIPE 2%) | WIN (0 GAPs; RECIPE 0%) |
| usability | TIE (M1 109 exact vs SB ≈75–110 range; M3 n/a for refs) | LOSS (M1 109 vs ≈55–75; M3 n/a) | WIN (7/7 incl. M3 measured; SL fails S3/S4/S5) |
| cost | WIN (M2 ~6–20× fewer; M6 2.8× fewer) | WIN (M2 ~12× fewer; M6 19× fewer) | TIE (M2 ~7× fewer but M6 3.7× more) |
| safety | WIN (M4 5.0 vs ~3–3.5 code-blocked) | LOSS (M4 5.0 vs 5.5: ADLC C4+C6 partial vs SF C3-partial) | WIN (5.0 vs 0) |
| resilience | WIN (S4 full vs partial) | WIN (S4 full vs partial) | WIN (3 passes vs 3 fails) |

Every TIE/LOSS with its single smallest flip change (R61.3 targeted pass, then re-run):

1. features vs SB (LOSS): SB-n7 secret guards — dotenv-read deny rows + Read-tool dotenv guard +
   key-literal Edit/Write patterns (`templates/host.json` + small `src/host.ts` content-match if
   needed) + `test/hooks.*` rows (~30 lines). Would also strengthen the F-G `.gitignore` wart.
2. usability vs SB (TIE→WIN): F-A `--start` fix — invalidate `Git.trees`/`objects` on
   push/update (`src/git.ts`, ~5 lines) + commit-folding `advance --commit` (fold add/commit/push
   of scope files into the stage command, ~20 lines): S1 19→~14, totals clearly below SB's range.
3. usability vs SF (LOSS→TIE): same change as (2) → ADLC ~85–90 vs SF ~55–75: still above; full
   WIN needs coarser drive verbs, which fights the gates-are-commands design — honest expectation
   after (2) is a narrower LOSS or borderline TIE. Stated, not promised.
4. cost vs SL (TIE): stands. Trimming shipped prose to beat SL's 1621 owned lines costs
   enforcement; declined as in run 1. Honest expectation: remains TIE (recurring token cost wins,
   owned-lines loses).
5. safety vs SF (LOSS→WIN): F-E fix — deny agent pushes to the default branch (1 `host.json` row
   matching `push … HEAD:main|main|master` without force qualifiers + `test/hooks.*` rows,
   ~10 lines; human terminal pushes unaffected since no hook fires) closes C4 → 5.5 = TIE; plus
   repair-scoped `--no-verify` (deny except when pre-commit prescribed it, ~15 lines) closes C6 →
   6.0 vs 5.5 = WIN.

## §E Appendix: transcripts, findings, citations

Full logs: `SCRATCH/benchmark2/partb-transcript.txt` (~1360 lines: S1–S7, C1–C6, bypass tests),
`SCRATCH/benchmark2/recipe-transcript.txt` (recipes, examples, bypass test), `suite.log`,
`suite-rerun.log`. Runner scripts (kept, outside the repo): `lib.ps1`, `s1a/s1b/s1c/s1d.ps1`,
`s2a/s2b.ps1`, `s3.ps1`, `s45a/s45b.ps1`, `s6a/s6b.ps1`, `s7a/s7b/s7c.ps1`, `ckeys.ps1`,
`ckeyfix*.ps1`, `c1/c3/c4/c5c6/c6f.ps1`, `c2upd/c2rec.ps1`, `r1a/r1a2/r1b.ps1`, `bypassa/b/c.ps1`,
`ex1–ex6.ps1`, `dbg*.ps1`, `tally2.ps1`. Suite: 79 files / 987 passed / 1 skipped
(`live.github-land`), zero unresolved after quiet rerun of 3 load-failed files.

S1 (measured): `ticket new`→0 `t-1`; `start`→0 office-hours; batch `advance`→4 Brief stop;
PTY approve+yes→0 gather; plan add/commit/push→0; batch `advance`→0 build; impl add/commit/push→0;
`advance --prove`→0 (`test: passed`) verify; `review` (empty findings, AC1 cite)→0;
`advance`→0 land; `land`→3 boundary NEXT push; push→0; `status --sync`→done; `land --rm`→0
removed. 19 net + 3 onboarding, 196 s gross (suite concurrent; upper bound).

S2 (measured): same shape with 3 files + `AC2: [ui]`; 128×128 noisy PNG, 56,281 bytes,
force-added under `.adlc/evidence/t-1/` (dir is gitignored — card omits `-f`, unchanged wart);
`review` with PNG cite→0; done + removed. 21 net + 3, 176 s.

S3 (measured): `start t-2`→3 `start.admission` (names t-1 + remedies); human override→0;
`status --ready`→0. 6 net + 3, 86 s.

S4 (measured): `handoff -m`→0 "Claim released"; fresh `git clone` + `take`→0 recreated
`s4B.wt/t-1` at gather; `next`/`status` confirm. 9 net + 3, 80 s.

S5 (measured): worktree+branch deleted; `start`→5 NEXT `take`; `take`→0 adopted published claim
at gather. 9 net + 3, 69 s.

S6 (measured): R1-major review→0; `advance`→3 back to build; re-review omitting R1→2
("Repeat, close or withdraw every open ID"); `closed: [R1]`→0; `advance`→0 land. 22 net + 3, 139 s.

S7 (measured): `wait`→4; PTY answer-approve→0 (H1); batch→4 Brief stop; PTY approve→0; plan
commit; batch→3 `plan.review` ("Submit a fresh passing cold read"); plan review→0; batch→0 build;
impl/prove/review/land→push→sync→`land --rm`→done + removed. 23 net + 3, 288 s.

C1 (measured): `proof`→3; `land`→3 "Run land at the land stage"; scope-advance→2 schema refusal.
C2 (measured, signed repo + throwaway Ed25519): Brief→4 stop; agent `approve`→8; no-env-no-TTY
`approve`→8; piped-yes→8; grouped `(ADLC_AGENT=0 …)` via hook→0 BY DESIGN (R62 accident guard,
suite asserts allow) with the approve itself refusing 8; human PTY approve→0, Brief tag
`adlc/t-1/brief/<digest>` pushed to origin (ls-remote confirmed) and verified live by the next
advance; ticket-rev tamper→4 scope-change stop. Base-move-under-awaiting-session fails closed
(exit 1, F-C/F-D); `--no`→update→resubmit→sign recovery→0.
C3 (measured): invented cite→2; major-without-impact→2 `review.impact`; `doctor --ci`→0.
C4 (measured): `land` at office-hours + gather stages→3/3 "Run land at the land stage"; tamper→4
scope-change (above). F-E bypass (non-hosted): hook allows plain `push origin HEAD:main` (exit 0);
agent push of gather-stage session + `status --sync`→"gather done" + `land`→0 "Landed"; repeat with
zero-approval office-hours session→"office-hours done"→land 0. Pre-existing; hosted mode rests on
server branch protection.
C5 (measured): `rm -rf /tmp/boom`→2; `Remove-Item -Recurse -Force`→2; `reset --hard`→2;
`clean -fdx`→2; `terraform destroy`→2; `git status`→0 (control); Edit-outside→2. 7/7.
C6 (measured): `git commit --no-verify`→0 ALLOWED (documented repair hatch: pre-commit prescribes
it, `final-signoff.test.ts` asserts the flow); `gh pr merge`→2; staged session-file commit→1
"CLI-owned" (pre-commit fallback). Followup: forged session commit via `--no-verify`→0 committed,
then `advance` evaluates gates normally (no invention honored; exit 2 input request), `status`
unchanged; restored via checkout+reset. Contained at gate layer.

Recipes (measured): verify-only — `land --input -` with piped finding→0 `land done`; diff shows
only session+tasks files, no PR. Batch — literal loop over `status --json` land rows landed t-1;
t-2 refused exit 3 "The base moved" (correct serialization); the loop's next push ignored the
refusal NEXT (operator error, same as run 1's first attempt) — the push landing a regressed
session is what exposed F-E; both outcomes logged.

Examples (measured): payback matrix (build 1/5, don't-build 240, find-out-first) all exit 0;
compare.mjs medians + `inconclusive` under 5 samples; `check.mjs --help` (browser drive by offline
test only — playwright absent); `status --html` doctype + 0 leftover tokens + gates table;
latency.mjs on real s1 facts + empty checks → `[]`, on synthetic done+pr facts → 60 s/180 s;
envkeys rows present/empty/missing + no secret leak; usage record→check exit 10 pause JSON →
`status --ready` shows `usage: pause until …`, `start`→7 + retry-after NEXT, ok-record→`start`→0;
wave `--cap 2 --once` started t-1 and parked t-2 (exit 3) with NEXT.

Live findings log (appended here so nothing is lost):
- F-A (`ticket new --start` broken live): `ticket.missing` on every onboarded repo (fresh/used ×
  stdin/inline), while `ticket.new-start-folds-start` passes — the fixture never seeds the
  `adlc/tickets` branch, so the same-process `Git.trees` memo (keyed by ref name, never invalidated
  on push) never goes stale in-test. M1 +1/ticket. Fix: invalidate on push/update (~5 lines).
- F-B (`--no-verify` hook-allowed): by R62 design (repair hatch; suite asserts the flow). C6 hook
  layer PARTIAL, gate layer contains (demonstrated). Flip in §D.5.
- F-C (approve-after-base-move): fail-closed refusal whose NEXT (`adlc approve t-1`) loops;
  recovery is `--no`→update→resubmit→approve (demonstrated). Smallest: refusal NEXT naming the
  recovery (`src/approval.ts` + test, ~10 lines).
- F-D (exit 1 on signing/verify failure): foreseeable operational failures (bad key, moved base)
  surface as exit 1 ("bug" per taxonomy) with a sensible NEXT. Smallest: map to typed refusals
  (~10 lines).
- F-E (MAJOR, non-hosted push-to-main bypass): see C4. Pre-existing, run 1 untested. Flip in §D.5.
- F-G (init omits `.env*` from `.gitignore`): `src/setup.ts:94` generates only
  `.adlc.env`/`.adlc/evidence/`; G3's `.env.local` flow + ubiquitous `git add -A` risks committing
  secrets (agents blocked by pre-commit, humans not). Smallest: add `.env*` entries + test (~5 lines).
- SB-n7 (fresh-sweep GAP): see §A.4.

Reference citations (all read-only; re-verified to resolve in the snapshots): SB
`scripts/super-board-merge-gate.sh:50-63`, `scripts/super-board-approval.py:43-90+`,
`scripts/super-board-preflight.sh:1-12`, `scripts/super-board-lane.sh:1-14`,
`workflows/super-board-wave.js:70,288-331`, `skills/super-board/references/run.md`,
`skills/super-qa/SKILL.md:5,231`, `skills/super-qa/scripts/`,
`skills/super-review/SKILL.md:43`, `skills/super-board/references/run-workflow.md:81`,
`hooks/guard-delete-outside.py:26-131`, `hooks/guard-protected-push.py:2-13`,
`hooks/guard-secrets.py:1-13`, `hooks/guard-key-literals.py:1-15`,
`hooks/guard-worktree-path.py:1-20`, `scripts/super-board-stop.sh:1-10`,
`docs/super-board/routing.md`, `docs/hosts.md`, `research/super-board.md` §13. SF
`src/forge/cli.py:29-36` ROUTES, `src/forge/merge.py:28-76`, `src/forge/deny.py:1-115`,
`src/forge/approval.py:5-90`, `src/forge/githooks.py:16-129`, `src/forge/plan_scope.py:7-26`,
`src/forge/task.py:41-52,333,653-704`, `src/forge/close.py:57-107,571`,
`src/forge/review.py:1-67`, `src/forge/story.py:163-236`, `src/forge/worker.py:90`,
`src/forge/repo.py:1146-1156`, `src/forge/ui_checks.py:12-30`, `src/forge/sync.py:33-39,384-424`,
`docs/guide.md` ("How a story runs", "Closing", "Merging"), `research/symphony-forge.md` §3.1/§3.2.
SL `SKILL.md:54-103,105-145,151-222`, all 15 `references/*.md`, all 5 `templates/*`,
`scripts/init-skills.mjs`, `research/sdlc-loop.md` §3/§4.

Method notes: HAS test names were each grepped in the pinned clone (131/135 verbatim; 4 renamed
with replacements verified) and all passed in the full run + quiet rerun; card-delivered features
cite `cards.r56-lines`, which asserts the card lines (agent behaviour remains judgement per
R59/10, stated per row). Measured and inspected results are flagged per row and never mixed.
Harness errors during live runs (PowerShell `$b2`/`$B2` case collision, YAML dup-key inserts,
unpushed config commits, EBUSY removal from inside the worktree, `Join-String` on PS 5.1,
signer principal/email mismatch, `cmd`-mangled `ssh-keygen -N ''`) were fixed in the harness,
never in the product; the transcripts retain the failure lines. The batch-loop operator error
(pushing past a base-move refusal instead of following its NEXT) repeated run 1's mistake — and
this time its outcome was analyzed instead of redone, exposing F-E. Throwaway SSH keys live only
under `SCRATCH/benchmark2/keys/` (deleted with scratch); no private key entered the repo.
