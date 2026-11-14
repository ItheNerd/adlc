# ADLC v1 feature proposal (Spark, design sub-agent)

Status: FINAL. Branch `bootstrap`. READ-ONLY on code except this file; no tests run (per brief).
Commit: filled at commit time.

## Method + inputs read

All inputs read in full: [software-factory-baseline.md](/C:/Users/Jay/.t3/projects/adlc/docs/research/software-factory-baseline.md) + [addendum](/C:/Users/Jay/.t3/projects/adlc/docs/research/software-factory-baseline-addendum.md) (B1–B55), [brief.md](/C:/Users/Jay/.t3/projects/adlc/docs/wiki/brief.md) (#1–#18), [traceability-3.md](/C:/Users/Jay/.t3/projects/adlc/docs/reviews/traceability-3.md), [comparative-report.md](/C:/Users/Jay/.t3/projects/adlc/docs/research/comparative-report.md), [sdlc-loop-essence.md](/C:/Users/Jay/.t3/projects/adlc/docs/research/sdlc-loop-essence.md), [RESULTS-6-opus](/C:/Users/Jay/.t3/projects/adlc/docs/benchmark/RESULTS-6-opus.md) / [RESULTS-6-spark](/C:/Users/Jay/.t3/projects/adlc/docs/benchmark/RESULTS-6-spark.md) Part A, both [rulings](/C:/Users/Jay/.t3/projects/adlc/docs/wiki/decisions/2026-11-11-build-rulings.md) files (R1–R78), [README](/C:/Users/Jay/.t3/projects/adlc/README.md), [DESIGN](/C:/Users/Jay/.t3/projects/adlc/docs/design/DESIGN.md) §§1–16, [super-board](/C:/Users/Jay/.t3/projects/adlc/docs/research/super-board.md) + [symphony-forge](/C:/Users/Jay/.t3/projects/adlc/docs/research/symphony-forge.md) research notes, `budget.test.ts`, `status.ts`, `setup.ts` (search hits), `cards/intake.md`, `templates/ci.yml`, `templates/checks.yml`. sdlc-loop skill: not opened (essence study + research note already cover it; avoids touching `.claude/`). Refs clones: not opened (research notes are the RO record; nothing executed anywhere).

## Budget frame (measured, not assumed)

- Core: **5,640 / 5,640 non-blank lines — zero headroom** (`budget.src`, R77/ADR 0043). Every core line below needs a simplification pass + ADR (R50 process). Task brief said 5,600; the test enforces 5,640.
- Prose: **269 / 900** — ~630 lines free. Card/guide/recipe work is nearly free.
- `examples/` + `templates/` are **outside the core cap** (R64). That is where most of this proposal lives.
- Live collision note: Sol is editing `src/` (R77/R78: `claim.ts`, `approval.ts`, `host.ts`, `baseline.test.ts`). Packages below touch `config.ts`, `stages.ts`, `setup.ts` + new files only, and must rebase onto Sol's landing.

## 1. Capability table

Legend: exists-now cites are `file:line` read this run. "Non-op?" = can it ship as config slots/checks/argv with no forced tool (brief #6/#9)? Lines = approx non-blank core / examples+templates+recipe. Verdict: BUILD (in top 8), LATER (honest gap, not top 8), CUT (stays out, ruling cited).

### A. Today's partials: recipe / judgement / seam-only (traceability-3 §A)

| ID | Capability | Who needs it | Exists now | Non-op? | Smallest design | Lines core/ex | Risk | Verdict |
|---|---|---|---|---|---|---|---|---|
| B1/B45 | Scheduled intake with since-cursor | Teams with chat/tracker firehoses | `cards/intake.md:1-28` one-shot; README "Scheduled intake" cron/routine/CI recipe; rerun idempotent via `--source` (`tracker/markdown.ts:147-150`) | Yes — host scheduler + `intake.sources` hints | Keep recipe; add `examples/import/import.mjs` (gh search/CSV → `ticket new --source`) so backlog onboarding isn't one-by-one | 0 / 80 | Import spam; mitigated by `needs-review` default | BUILD (#5) |
| B22 | Right tests for the change (not just named checks) | Every team (brief #8) | `cards/build.md` test ladder; gate checks every task names a configured check (`stages.ts` plan gate) | Yes — judgement via slots | No new mechanism: wire `tdd`/`diagnosing-bugs` as guides + 1 build-card trigger line (essence restores 1/E12–E16, ~5 prose). Proving judgement is impossible (R59/8) | 0 / 0+5 prose | Guide wiring is unilateral (R63 withdrawn only covers slot defaults) | LATER (essence restores; 25 prose lines, no package needed) |
| B23 | Real GUI driving, not just a screenshot file | Teams with UI ACs | `cards/verify.md` instructs; `review.ts` validates decodable PNG/JPEG 1KiB–20MiB; `examples/browser-verify/check.mjs` runnable Playwright harness | Yes — project owns the scenario | Keep; add CI-template comment showing a headed-browser job for the `perf`/`e2e` check | 0 / 8 tmpl | None; judgement stays (R59/8) | LATER (fold into #3) |
| B29 | Rule promotion backed by data | Factory owners (brief #1) | `status.ts:228-288` top-5 regress reasons + finding titles + promote-rule NEXT; land-card friction ticket | Yes | Keep; add `examples/trends/snapshot.mjs` (weekly facts → delta page) so "top reason" becomes a trend, not a point sample | 0 / 70 | Snapshot storage is the project's | LATER |
| B26 | Secret scanning that actually runs | Every team; compliance | Seam: `setup.ts:481-482` drafts gitleaks check only if installed; `doctor.json:131` warns; `hook ci` runs configured checks; hook secret-literal rows are accident guards (R69) | Yes — any scanner as a check | (a) Doctor `gap`→`warn` stays; add push-protection audit for github tracker (see #7). (b) `templates/checks.yml` commented `gitleaks` job so CI scans even when local lacks it | 15 / 12 | gh API surface grows; offline → `unknown` (pattern exists) | BUILD (#7 + template bit) |
| B28 | Preview/staging before production | Teams with deployable apps | Seam: commented job `templates/checks.yml:37-44`; `land.ci` names it; `setup.ts:393` name-matches `preview\|staging\|deploy` | Yes — deploy is the project's | Keep seam; no core provisioning (R45). Preview *correctness* (URL posted, smoke passed) stays a project check | 0 / 0 | Provisioning in core would be opinion (brief #9) | CUT for core; seam stands |

### B. What a real team expects (gap analysis)

| ID | Capability | Who needs it | Exists now | Non-op? | Smallest design | Lines core/ex | Risk | Verdict |
|---|---|---|---|---|---|---|---|---|
| N1 | Human-stop notifications | Every team — waits dominate wall time (bench M3; Forge 1h54 waits) | `status --human`; nothing pushes | Yes — argv, project picks channel | `notify: {on_wait: [argv with {key}]}` in config; `wait`/stop paths run it ≤5s, failures to stderr only, never change the exit | 15 / 60 (`examples/notify`, Slack/Discord/ntfy) | Secret in argv → pass webhook via env; spam → only on fresh stop, not re-poll | BUILD (#1) |
| N2 | Release automation for adopters | Every team shipping | Repo's own `release.yml`; README green-tag recipe; `land.method` squash/merge | Yes — template the project owns | `templates/release.yml`: tag → needs full-suite status on that SHA → provenance publish; version from one source | 0 / 60 | Template rot; doctor row optional LATER | BUILD (#2) |
| N3 | Fast, cheap CI (cache, matrix, slow-last) | Every team — verification is the bottleneck (baseline Part 3) | `templates/checks.yml` single job, no cache; B33 left out as TO | Yes — comments, project edits | Commented cache + matrix + `e2e`-after-fast job split in `templates/checks.yml` | 0 / 25 | Stale action pins; pin + renovate note | BUILD (#3) |
| N4 | Dependency/security audit checks | Every team (B27 names "dependency checks"; nothing provides one) | Nothing — no `audit` hit in `src/`/`templates/` | Yes — name-match audit like preview | Doctor warn "no `*audit*|*deps*|dependabot`-like required check" (mirror `setup.ts:393`) + README recipe (npm/pip/cargo one-liners as checks) | 6 / 10 | Name-match is heuristic (honest: it already is for preview) | BUILD (#4) |
| N5 | Backlog/tracker import | Teams adopting with existing issues | Intake card is one-by-one; `--source` dedupes | Yes | `examples/import/import.mjs` (see B1 row) | 0 / 80 | Dupes → dedupe by source URL | BUILD (#5) |
| N6 | Flaky-test data (quarantine decisions) | Teams with red CI they don't trust | `proof.ts` records exit/ms per check; no aggregation | Yes — display only, gates untouched | `examples/flakes/flakes.mjs`: per-check pass rate over session history from git; prints "quarantine candidates" + ticket NEXT | 0 / 70 | Never auto-quarantine (gate-weakening); human moves check out of profile | BUILD (#6) |
| N7 | Server-side secret push protection audit | Teams that can't afford a leaked key (DESIGN §15 row: secrets reach the branch before verify) | Host push protection mentioned in §15; not checked | Partial — github-only, skipped for markdown | Doctor row: `gh api secret-scanning/push-protection` enabled? gap if off/unknown-offline | 15 / 0 + test | More gh surface; consistent with R69 structural enforcement | BUILD (#7) |
| N8 | Dependency-update tickets (renovate-lite) | Teams without a bot budget | Nothing | Yes | `examples/maintenance/outdated.mjs`: `npm outdated --json` → `needs-review` tickets, rerun-safe via `--source adlc:outdated:<pkg>` | 0 / 60 | Noise → monthly schedule + minor-only flag | BUILD (#8) |
| N9 | Metrics trends dashboard | Eng leads | `status --html` static page (`status.ts:313`, `report.html`); raw facts JSON (R56) | Yes | `examples/trends` (see B29 row); core web board stays cut (comparative SKIP) | 0 / 70 | Same as B29 | LATER |
| N10 | Cost/usage ledger per ticket | Budget owners | `concurrency.gate` + `examples/usage` (`used_percent`, `resets_at`); `status --ready` shows pause | No stable host API exists | Record gate pauses in facts (2 lines?) — rejected: no token source; hosts don't expose spend uniformly | — | Would be fake precision | CUT (token budgets cut R23; gate suffices) |
| N11 | Linear/Jira adapters | Teams not on GitHub/markdown | `tracker/github.ts` (310) + markdown (240); `adapters` registry one line (`tracker/index.ts`); Linear explicitly cut (R9) | Adapter = code per tracker | `src/tracker/linear.ts` (~250) + docs; needs API token story | 250 / 0 | 250 core lines at zero headroom for one vendor; API drift | CUT for v1 (first post-v1 adapter; interface ready per DESIGN §16) |
| N12 | Multi-repo orchestration | Orgs with split repos | `machines` + ssh per clone; one repo per `adlc.yaml`; machine-wide registry cut (R20) | Cross-repo refs need identity scheme | Recipe: one factory per repo, link via `sources:` URLs; `blocked_by` stays same-tracker | 0 / 6 recipe | Cross-repo `blocked_by` would touch tracker+claim (~80, risky) | CUT (recipe only) |
| N13 | Release evidence pack (audit export) | Regulated teams | Session files + proof rows + signed tags all in git; no exporter | Yes | `examples/evidence/export.mjs`: per-release AC→proof→review→tag pack from git history | 0 / 90 | Read-only; safe | LATER |
| N14 | Stale/sweep automation (parked, aging waits) | Teams at scale | `status` shows wait-age; wave example parks refusals; SB-style sweeps absent | Yes | `examples/sweep/sweep.mjs` over `--json`: label stale, nudge holders; never steals (R7: steal is human) | 0 / 50 | Automation near ownership → read/label only, no takes | LATER |
| N15 | CODEOWNERS/reviewers integration | Teams with owned areas | Human merge default; gh handles PR reviewers | gh owns it | Nothing — document "assign reviewers in GitHub" | 0 / 2 | Duplicating gh is reinvention (brief #6) | CUT |
| N16 | Coverage/mutation thresholds as gates | Coverage-driven shops | AC coverage gate (`stages.ts:217-223`); no % thresholds | Thresholds are opinion | Nothing — comparative §4 #8: no evidence blanket thresholds are needed | 0 / 0 | Would punish honest small diffs | CUT |
| N17 | Changelog generation | Teams releasing | Squash merges; no generator | Yes | Fold into N2 template: `gh release create --generate-notes` | 0 / 3 | Free with N2 | BUILD (with #2) |
| N18 | Signed-commit / DCO mode | DCO shops | Signed tags bind authority (R62); commits unsigned | n/a | Nothing — tags already exceed DCO's guarantee | 0 / 0 | Redundant | CUT |

### C. Deferred rulings check (R56 + cut list — do these stay cut?)

| Item | Ruling | Revisit? |
|---|---|---|
| Dynamic plugin loader, config-defined stages, config-defined ticket kinds | R56 NOT BUILT 3–0 (weakens safety) | No — stays cut |
| Stacked tasks on unmerged bases | R73.3 CUT, ADR 0040, re-affirmed run 6 | No — stays cut; overlap + `blocked_by` sequence the work |
| Daemon/watcher, agent runner | R12, R44 (host scheduler instead) | No — stays cut |
| Token budgets | R23; `concurrency.gate` is the mechanism | No — stays cut (see N10) |
| Owned secret scanner, file-size cap | R33 | No — stays cut (B26 seam + N7 instead) |
| GitHub Projects board, Linear adapter | Cut list; R9 | No for v1 (see N11) |
| Draft→ready PRs, writing-format policy | R59/15 | No — stays cut |
| Durable log artifacts | R59/14 (CI holds output) | No — stays cut |
| Behavioral card evals (`test:cards`) | R59/4 (needs live model) | No for v1 — stays cut |
| Config migration | R59/17 (deferred until schema v2) | No — stays cut |
| Custom web board / trends / in-host pane | Comparative §3 SKIP | No for core (N9 example instead) |
| App starters, CRUD generators, consultancy flows, marketing site | Comparative §3 SKIP | No — never factory core |
| Gain/Work/Harm scoring | R14 categorical instead | No — stays cut |
| TTL leases, custom merge lock, checkpoint cmd, TOON/JSONL/SQLite/DAG, PreCompact | Cut list / R7 / R16 / R34 | No — stays cut |
| UI-refinement loop, crawler bootstrap, legacy dispatcher, title-floor severities, auto UI init | Comparative §3 SKIP | No — stays cut |
| `land --watch`, `sync`, `checkpoint` verbs | Folded (R43 etc.) | No — stays folded |

## 2. Adversarial notes (what I refused to propose)

1. **Quarantine-as-bypass is cut.** Auto-skipping a red check would undo R13/R30. N6 ships data only; the human moves the check out of a profile in a reviewed PR. A "flaky" label that auto-passes is bloat with a safety cost.
2. **Cost ledger is cut.** No host exposes spend uniformly; a ledger would be fake precision. The usage gate (pause/queue) solves the real failure mode (plan exhaustion) without pretending to account tokens (R23 stands).
3. **Multi-repo `blocked_by` is cut.** ~80 risky lines across tracker+claim for a feature most teams solve with one repo per factory + links. Recipe only.
4. **Linear adapter is cut for v1.** 250 core lines at zero headroom for one vendor. The `adapters` registry keeps it a clean later PR (DESIGN §16).
5. **Preview provisioning in core is cut.** Per-ticket envs exist (`env up`, §8); production deploys are the project's pipeline (R45). The seam (commented job + `land.ci` + name audit) is the honest shape.
6. **Behavioral evals stay cut.** They need a live model + budget (R59/4); a fake offline version would be theater.
7. **Nothing here adds a command, stage, or lifecycle branch.** R11/R56 hold: fixed stages, config/argv/skills extension only. New surface = 1 config key (`notify`), 2 doctor rows, templates, examples.

## 3. Top 8 ranked (gain per line) + work packages

| Rank | Item | Core / ex+tmpl | Why this rank |
|---|---|---|---|
| 1 | N1 human-stop notifications (`notify.on_wait` + `examples/notify`) | ~15 / ~60 | Waits dominate wall time; a push notification is the cheapest latency cut in the factory |
| 2 | N2+N17 adopter release template (`templates/release.yml` + `--generate-notes`) | 0 / ~63 | Every team needs safe releases; recipe-only today; zero core |
| 3 | N3 CI template hardening (cache/matrix/slow-last comments) | 0 / ~25 | CI is the bottleneck; multiplies every ticket; zero core |
| 4 | N4 dependency-audit doctor row + recipe | ~6 / ~10 | Closes the literal B27 "dependency checks" gap; mirrors the existing preview audit |
| 5 | N5/B1 backlog import (`examples/import`) | 0 / ~80 | Unblocks adoption for teams with existing issues |
| 6 | N6 flake-rate visibility (`examples/flakes`) | 0 / ~70 | Data for quarantine calls without touching gates |
| 7 | B26/N7 push-protection audit (doctor row, github only) | ~15 / 0 | Structural cover for the §15 secrets-before-verify gap (R69 direction) |
| 8 | N8 maintenance intake (`examples/maintenance`) | 0 / ~60 | Renovate-lite for teams without bots; rerun-safe via `--source` |

**Core total: ~36 lines** (needs ~36 lines of simplification + one ADR per R50; prose/recipes/templates free). Test lines extra (~100–150 across three new test files, following existing stub patterns).

### Package A — "Ship safely" (no src; templates + recipes + 2 examples)

- Files: `templates/release.yml` (new), `templates/checks.yml` (cache/matrix/e2e comments, B23 browser-job comment), `README.md` (release + deps-audit + maintenance recipes), `examples/import/*`, `examples/maintenance/*` (new dirs).
- Ranks covered: #2, #3, #5, #8.
- Touches no `src/`, no shared test files. New tests: `test/examples-adopt.test.ts` (new file).

### Package B — "Never miss a human stop" (config + stages + 1 example)

- Files: `src/config.ts` (`notify` key + zod + templating), `src/stages.ts` (run `on_wait` argv on fresh stop only, ≤5s, stderr-only failure), `examples/notify/*` (Slack/Discord/ntfy script), `test/notify.test.ts` (new).
- Rank covered: #1. Layer check: `stages → config` already allowed (DESIGN §11 L4). Module caps: `config.ts` 210→220, `stages.ts` 590→600 via the package ADR.
- Disjoint from A and C (no shared files).

### Package C — "Trust the checks" (setup + 1 example)

- Files: `src/setup.ts` (deps-audit warn row mirroring `:393`; push-protection gap row for github tracker with `unknown`-offline), `templates/doctor.json` (2 rows: fix text + effort), `examples/flakes/*`, `test/doctor-rows.test.ts` (new).
- Ranks covered: #4, #6, #7. Layer check: no new edges (`setup` already reads config/git/host). Cap: `setup.ts` 530→550 via the package ADR.
- Disjoint from A and B. Rebase note: R78's temp-dir guard may also touch `setup.ts`/helpers — land after Sol, or coordinate the hunk.

### Integration (director, after packages land)

- One ADR raising the three module caps + the 5,640 total by the net (≤ +40), citing R50.
- DESIGN §11 table + §15 (notify is best-effort, not authority; push-protection audit limits) + §16 (`notify` extension row) — single doc commit to avoid conflicts.
- `npm test` green incl. `budget`/`layers` (packages must keep their own files green; final full run once, R65/R71).

## 4. What stays cut (summary)

Stacking (R73.3), daemon/runner (R12), token budgets + cost ledger (R23), dynamic plugins/custom stages/custom kinds (R56), draft PRs (R59/15), owned scanner (R33), Linear/Projects board (cut list/R9), web board (SKIP; static HTML + trends example instead), starters/consultancy/marketing (SKIP), G/W/H scoring (R14), quarantine-as-bypass (gate-weakening), multi-repo `blocked_by` (recipe only), preview provisioning in core (R45), card evals (R59/4), durable logs (R59/14), coverage thresholds (§4 #8), CODEOWNERS/DCO duplication (brief #6).

## Inputs checklist

- [x] baseline B1–B37 + addendum B38–B55
- [x] brief #1–#18
- [x] traceability-3 (B1/B45 recipe; B22/B23/B29 judgement; B26/B28 seam; brief #8 judgement)
- [x] comparative-report (all verdicts; §4 #8, §3 SKIPs honored)
- [x] sdlc-loop-essence (E12–E16 → LATER prose restores, not packages)
- [x] RESULTS-6 Part A (0 GAP both counters; F25 CUT legitimate; M4/M1 readings)
- [x] R56 deferred + R73 stacking + full R1–R78 cut list
- [x] README + DESIGN §§1–16; budget measured 5,640/5,640 core, 269/900 prose
