# Research: EricTechPro/super-board

Reviewed commit: `d0b7d5a6850614ca809477c1af43d5d7da408726` (master/main tip, 2026-10-29, v3.3.0, `VERSION`). Shallow clone (`--depth 50`) gave 52 commits, all by one author ("Eric Tech"). Cloned to `scratchpad/refs/super-board`. Nothing was executed or installed; all content treated as data.

Coverage honesty: tracked files = 358. Line counts by area (`git ls-files <dir> | xargs cat | wc -l`): skills 15.4k, scripts 8.3k, tests 11.2k, hooks 1.8k, workflows 0.7k, evals 1.4k, docs 2.2k, **diagrams 53.7k** (marketing site). I read in full or in large part: README, CLAUDE.md, docs/super-board/{README,routing}.md, docs/hosts.md, skills/super-board/SKILL.md, workflows/super-board-wave.js, hooks/README.md + settings snippets, the headers/key sections of merge-gate, wave-plan, card.sh, github-read.py, skills-ready.py, run.md (preconditions, lanes, builder lifecycle, halt gates, sweeps), super-build SKILL.md, heads of super-qa/super-review/super-collect/ui-refine-loop/calibration/decision-policy, CI workflows, RELEASING.md, RELEASE-NOTES head, evals README + one case. I did NOT read every line of the ~15k lines of skill prose, the 55 KB setup.py, status.py, or the visual/diagram generators. Claims about those are from headers/descriptions only and are marked "(header only)".

---

## 1. What it is (score 3/5 on intent-vs-implementation fit)

**Core idea.** A GitHub Projects v2 board is the entire state of an autonomous pipeline. The human drops tickets (with acceptance criteria) into `Ready`; an in-session Claude Code orchestrator repeatedly launches "waves" (a Claude Code dynamic Workflow, `workflows/super-board-wave.js`) that run, per card, Pre-flight -> Classify -> Build -> QA -> Review -> merge-gate -> squash merge. README tagline: "Add tasks, walk away, get merged PRs with proof." (`README.md:7`). It is a pack of 9 skills + 6 guard hooks + ~40 helper scripts + 2 workflow JS files, installed into a target project by `get.sh` / `install.sh` or as a Claude Code plugin (`.claude-plugin/plugin.json`).

**Intent match.** The "board is the only state; orchestrator holds no context" principle (`CLAUDE.md:12-25`, `docs/super-board/README.md:110-113`) is genuinely implemented: `super-board-wave-plan.sh` is a read-only planner from board state, lane agents write evidence to issue/PR, orchestrator only launches and reconciles. The merge gate is a real piece of engineering (see 3). But:
- Much of the "pipeline" is prompt prose that the model is told to "follow EXACTLY" (`workflows/super-board-wave.js` `lanePrompt`: "Read run.md -> 'Builder' lifecycle and follow it EXACTLY"). The workflow JS is a thin conductor; the lane logic is a ~61 KB markdown `run.md`.
- It markets itself as a software factory but is really a GitHub-Project-centric ticket drainer. It has no spec/plan stage of its own (it delegates to Matt Pocock's `/to-spec`, `/to-tickets`, `/grill-me`, `/wayfinder`, `/implement-spec`, none of which are in this repo), and "super-deploy is planned. It is not built yet." (`docs/super-board/routing.md:471-473`).
- It is aspirational on "self-improving": calibration (`skills/super-board/references/calibration.md`) is disabled by default and delegates to an external `calibrate` skill that "the package bundles no private skill" for.

Evidence of intent drift: the repo's own prose is full of post-incident rationale ("measured 2026-08-20", "after #381 worker storm") - a sign of a system hardened by real runs, but also of rules accreted as prose layers (README even carries a stray "Worker skill availability" section after the footer, `README.md:216-235`).

## 2. Actual usability (score 3/5)

**Install.** `curl -fsSL .../get.sh | bash` in the project folder (`README.md:41`). `get.sh` is written to be truncation-safe (whole script in `main()`), fetches the latest release tarball, runs `install.sh`, and by default also runs `npx skills@latest add` for mattpocock/skills and cloudflare/security-audit (`get.sh:3-20`). Plugin route installs skills only; hooks/scripts/workflows need `/super-board:super-board onboard` (`README.md:51-52`). install.sh symlinks `.claude/`, optionally `.codex/` `.opencode/` into a shared `.agents/` tree (`CLAUDE.md:43-65`).

**Prerequisites** (`README.md:32-36`, `docs/super-board/README.md:176`): Claude Code with *dynamic workflows enabled in /config*, `gh` with `project,read:project,repo` scopes, `jq`, bash 3.2+, Python 3.9+, `verify_commands` configured, and Matt Pocock's skills pack ("without that pack a worker fails when it reaches for one", `docs/super-board/README.md:426`). Windows is not a supported run target: CI runs only the status reader on Windows; install.sh falls back to copy where symlinks fail (`install.sh:21`, `RELEASING.md` Tests section). That matters for this Windows machine.

**Onboarding.** `/super-board onboard`: an 8-step interactive wizard (Checks, GitHub, Board, Branch, AGENTS.md, Policies, Bug sources, Review) resumable, with the deterministic half in `scripts/super-board-setup.py` (55 KB). The reference spec for the wizard is `references/onboard.md` (37 KB). Heavy but well-factored: "fix must-haves with no question, ask only to install a system tool or sign in."

**Day to day.** `/super-board lint|status|run <slug>|stop`, `/super-collect`, `/ui-refine-loop`, `/visual`, `/git-sync` (`README.md:133-143`). Human surface = drag cards on a GitHub Project; agent surface = markdown references + `.claude/bin/*` scripts with documented exit codes (64 usage, 65 config, 66, 69, 79 read-halt, 9 verification-not-ready, 10 skills-not-ready, merge-gate 0/2-9). Exit-code contracts are a strength.

**Failure modes seen in the code/docs:**
- GitHub GraphQL budget is the bottleneck: a 3-card wave burned ~2,850/5,000 points/hr before `super-board-card.sh` (header, "measured 2026-10-04"). Whole system has rate-limit etiquette, a guard, a 79-halt with 3-attempt retry (`super-board-github-read.py`).
- Dependence on the in-session Claude Code Workflow tool; a host without it (Codex) degrades to headless `codex exec` lanes with gaps (`docs/hosts.md`); OpenCode unsupported (halts).
- Skills-readiness gating halts runs (exit 10) when a named external skill is missing; the registry hardcodes ~15 external skill IDs (`scripts/super-board-skills-ready.py:20-45`).
- Stranded `Building` cards after a crashed wave need a sweep to recover (`wave-plan.sh` "STRANDED BUILDING CARDS").
- Mutex via mkdir directory lock and issue assignee claims: fine on one machine/one GitHub account; multi-machine correctness depends on assignee claims + lock being visible (the lock dir is local FS, so a second machine does NOT see it - see 5).

## 3. Workflow model: deterministic vs prose (score 4/5 for the gate, 2/5 for the rest)

Stages: `Backlog -> Ready -> Building -> QA -> Review -> Done`, plus `Blocked` (`docs/super-board/README.md:122-142`). Label routing: `qa` skips Building; `bug`/`feature`/none are built (`wave-plan.sh` header; `run.md:77-117`).

**Objective / deterministic (genuinely enforced by code, tested offline):**
| Mechanism | Evidence |
|---|---|
| Merge gate: mkdir mutex, verify `verify_commands` against *current base merged into scratch worktree*, pinned to reviewed head SHA via `--match-head-commit`, exit codes 2-9 | `scripts/super-board-merge-gate.sh:1-100` |
| Merge policy (money/auth/destructive schema labels+paths+added-line keywords, >400 changed lines -> human) and migration allowlist per env | `merge-gate.sh` header; `scripts/super-board-merge-policy.py` (header only) |
| Verification readiness: empty `verify_commands` halts (exit 9) rather than inventing checks | `merge-gate.sh` header; `scripts/super-board-verification-ready.py` |
| Wave planning from dependency graph (`## Blocked by` parsing, unreadable -> flagged never free), Blocked sweep, stranded sweep, `refreshApproval` | `scripts/super-board-wave-plan.sh:1-120`, `super-board-deps.sh` |
| Mechanical pre-flight (duplicate/in-progress/file-overlap/no-AC) then agent judges candidates | `scripts/super-board-preflight.sh`; `run.md:250-300` |
| Skills readiness: resolve real SKILL.md paths for actual host, halt if missing | `scripts/super-board-skills-ready.py` |
| Guard hooks (PreToolUse/PostToolUse), Python stdlib | `hooks/*.py`, `hooks/settings-snippet.json` |
| Rate-limit/usage guards, halt file (79) | `super-board-gh-guard.sh`, `super-board-github-read.py`, `super-board-usage.sh` |
| Deterministic root-cause hash for rebuild cap (agent computes it though) | `run.md:725-741` |
| Human approval pinned to PR head with verified-permission "done" comment | `scripts/super-board-approval.py`, `run.md:`"resume" bullet |

**Prompt-only (no code enforcement; model compliance):** lane lifecycles (`run.md` Builder/Tester/Reviewer, ~300 lines), writing standard (partially tested by `tests/test_writing_format.py`), PR-body marker blocks, "adversarial truth-check" in super-review, test-placement "localisation ladder", decision ladder, worker rule "never ask the user", cap on adversarial sub-agent gh calls, comment cadence, the claim that QA "grades against ACs". The QA/Review verdicts are LLM judgements; the only hard stop is merge-gate verification, which is only as strong as the project's `verify_commands`.

Guards: the loop depends on *which* agent runs `gh pr merge`; the README says auto-merge needs `Bash(gh pr merge:*)` in the allowlist, i.e. the permission system is the last gate (`docs/super-board/README.md:184`, "Start with low autonomy").

## 4. Multi-agent / multi-ticket / multi-session (score 4/5 on breadth, 3/5 on rigor)

- **Parallelism:** a wave is every dependency-free Ready card plus in-flight QA/Review cards, no fixed cap (`wave-plan.sh:6-25`); the workflow runtime caps concurrency (claimed `min(16, cpus-2)`, `wave-plan.sh`). `pipeline(cards, classify, laneChain)` runs cards concurrently with per-card chains (`super-board-wave.js:262-318`).
- **Triage:** cheap router (Haiku by default) classifies kind+complexity per card; the *label* routes, the classifier never overrides (`wave.js` classify prompt). Pre-flight agent batches 5 cards/agent to amortize gh calls (`PREFLIGHT_BATCH`).
- **Model routing:** ladders per `--low/medium/--high` (`wave.js` `LADDERS`; README table). Reviewer always runs on the session model. `--codex` swaps the whole ladder to Codex models via `scripts/super-board-lane.sh --backend`.
- **Subagents:** per-lane `agent()` calls with structured-output schemas (`STAGE_SCHEMA`, status in `advanced|bounced|blocked|human-gate|failed|halted`). Truth-check sub-agents inside super-review (brief fixed). Calibration is a post-run delegated agent.
- **Chain semantics:** a non-`advanced` result stops the chain; the board is the memory, next wave re-selects the card (`wave.js:300-318`). Clean design.
- **Multi-session / multi-machine:** wave lock `workflow-wave.lock` at `.claude/super-board/inflight/` plus assignee claims; a lock directory on the local filesystem is invisible to a second machine. The headless `claude-p` backend exists as legacy (refuses to start, exit 78, unless config opts in). Merge serialization is per-repo-checkout, not per-remote. No multi-orchestrator coordination beyond assignee claims. (Inference from the lock paths; the doc claims the mkdir lock is "visible to anything that can see the repo" which is true only for one checkout.)
- **Boards:** one GitHub Project per config (`.claude/super-board/configs/<slug>.json`, `active` marker). `super-qa` has a *second* board ("Super Ultimate QA", six columns) in its standalone mode (`skills/super-qa/SKILL.md`), a visible inconsistency with the seven-column main board.

## 5. State and records (score 3/5)

| State | Where / format | Notes |
|---|---|---|
| Ticket status/progress | GitHub Project v2 `Status` field | the source of truth; cached ids in `<main checkout>/.claude/super-board/cache/board-<owner>-<n>.json` (`card.sh` header) |
| Config | `.claude/super-board/configs/<slug>.json`, schema in `skills/super-board/references/config-schema.json` | JSON; `active` pointer file |
| Claims/locks | issue assignee (mutex), `.claude/super-board/inflight/<N>` lockfiles, `workflow-wave.lock` | local FS + GitHub |
| Halt state | halt file in main checkout, shared with linked worktrees (`github-read.py` doc) | cleared only by explicit new run |
| Per-card evidence | GitHub issue/PR comments with markers, e.g. `<!-- super-review:report -->`; PR body marker blocks (status/problem/solution/ac/history/visual/risk) edited per-block by `super-board-pr-body.sh` | markdown + HTML comment markers; "Review remembers" is one `gh` read for the newest marked comment |
| Handoff across lanes/machines | the comments themselves + branch `issue-<N>-<slug>` + PR; stopped runs leave a "stopped mid-flight" comment with lane/last commit/resume hint (`stop.md`) | genuinely machine-agnostic because GitHub holds it; no local-only critical state except locks/cache |
| Run manifest | `docs/super-board/runs/<date>-<slug>.md` (`run.md:750-756`) | gitignore excludes heavy artifacts |
| Findings | `docs/super-board/findings/collect-<date>.md` | markdown |
| Usage | read from status-line `rate_limits` recorded by `super-board-usage.sh record` (`run-workflow.md` ~171) | requires user to wire status line; Pro/Max only |

**Token efficiency.** Good design where it matters: GraphQL cost accounting drives a custom card reader (1 point/100 cards vs 101), Required reads go through one validating helper with shape forms, `Read GitHub once per decision`. Poor where it does not: every lane prompt tells the agent to read `run.md` (61 KB) / `run-workflow.md` (30 KB) plus SKILL.md (22-40 KB each for build/qa/review) plus `writing-standard.md` (17 KB) plus `skills-readiness` hydrate, per card, per lane. Total lane-visible prose per card is easily >100 KB (~25k+ tokens) before any code. No checkpoint file for in-lane progress; recovery relies on branch + PR + comments, which is robust but coarse (restart a lane from its start; "continue from where it stopped" for builders with an existing branch, `run.md` Builder step 2).

## 6. Parallel environments (score 3/5)

- Per-lane git worktrees: `.claude/worktrees/issue-<N>-{build,qa,review}/`, one branch `issue-<N>-<slug>` persisting across lanes (`run.md:104-117`). Enforced: `guard-worktree-path.py` blocks `git worktree add` outside `.claude/worktrees/`.
- Cleanup: `cleanup-wt.py` at SessionStart and after each merge, never deletes unmerged/dirty, writes recovery TSV (`hooks/README.md`).
- Legacy `.worktrees/` layout is detected and halts the run (`run.md:59-75`).
- **No dev-environment isolation**: no per-ticket ports, containers, databases, or env files. Migrations only via the gate's `migrations.commands` for allowlisted envs; QA runtime verification uses a loopback Playwright runner (`skills/super-qa/scripts/runtime_browser.mjs`, header only). Contrast: nothing like per-worktree docker compose. Parallel cards on a shared dev DB/port would collide; the repo does not address this.
- Submodule awareness: board state moved to the submodule's own git dir (`95ffe9e`, `RELEASE-NOTES` v3.3.0).

## 7. Testing and verification imposed on delivered work (score 4/5)

- Merge gate runs the *project's* `verify_commands` against current base, must be non-empty (exit 9 otherwise), pinned to reviewed head. Strong.
- QA lane: tests per AC, test-gap check, screenshots/logs/HARs attached to the PR, optional runtime timing/heap comparison (`runtime_compare.py`), optional project-owned feature verifiers (`skills/super-qa/references/project-verifier.md`, `scripts/super-board-project-verifier.py`), plus `pr-security-review` (ported Anthropic prompt) on every PR; findings fail QA.
- Review lane: forms own hypotheses before reading builder summary, re-checks prior findings (R-ids, "review remembers"), adversarial truth-check sub-agents, classifies findings, ponytail over-engineering pass (never blocks alone).
- Test doctrine: tdd + "localisation ladder" (unit -> integration -> e2e -> not a test), "red for the right reason", refactor-survivable (`docs/super-board/README.md:383-407`). Opinionated but sound.
- Caveat: these are LLM-judged except the gate; there is no coverage threshold, mutation test, or independent CI requirement (it states "workers push branches and your CI still runs").

## 8. Opinionation (score: heavy, 2/5 for a neutral base)

Forced on the user: GitHub (Issues + Projects v2) as the tracker; exactly seven columns; `qa|bug|feature` labels; ticket format Problem/Context/Fix/AC/Risk/Blocked by (`writing-standard.md`); emoji commit format `<emoji> [type] scope: subject`; PR-body marker blocks; comment format `[role] [label] status`; branch `issue-<N>-<slug>`; squash merge; PR cap ~400 changed lines; worktrees under `.claude/worktrees/`; AGENTS.md as source of truth (CLAUDE.md becomes `@AGENTS.md`); Claude Code (primary) + dynamic workflows; Matt Pocock's skills pack, ponytail, impeccable, humanizer; Vitest/Playwright-flavoured test advice; Supabase assumptions leak into super-qa auth bootstrap (`SUPABASE_SERVICE_ROLE_KEY`, default domain `erictech.ca`, `skills/super-qa/SKILL.md:20-30`).

## 9. Dependencies: owned vs offloaded (score 2/5 on independence)

Owns: board runner, planner, merge gate, preflight, guards, usage guard, PR-body block writer, onboarding wizard, status reader, collect plug-ins (Sentry/PostHog/GitHub/PRs/custom), visual page generator, ui-refine-loop, a marketing/site generator.
Offloads: `gh` CLI (everything), GitHub Projects v2 GraphQL, `jq`, Python 3.9+, node (for runtime tests), Claude Code Workflow/Agent tools, Matt Pocock skills (tdd, diagnosing-bugs, implement, codebase-design, code-review, grilling, to-spec, to-tickets, implement-spec, ask-matt, resolving-merge-conflicts, domain-modeling), ponytail, impeccable, verification-before-completion, testing-strategy, vitest, playwright-best-practices, Cloudflare security-audit, Anthropic security prompt (vendored), Sentry/PostHog APIs, `npx skills`. Maintenance burden: high. The skills registry hardcodes plugin-qualified names whose format is host/plugin-version dependent; every upstream rename breaks readiness (mitigated by an alias table and two inline fallbacks, `skills-ready.py:36-41`).

## 10. Extensibility (score 3/5)

- Config JSON (`config-schema.json`): `worker_backend`, `merge_policy`, `migrations`, `verify_commands`, `rebuild_cap`, `max_workers`, `usage_pause_pct`, `refine`, `collect`, `host`, `calibration`. Per-ticket `Skills:` line in issue body replaces label-derived skill set (`super-build SKILL.md`, `skills-ready.py` `override()` parser with fenced-code awareness).
- Custom bug sources: `collect.custom` (link/app/API/MCP/command, pinged read-only before saved).
- Host backends: `scripts/super-board-lane.sh --backend`, one backend (codex).
- Swapping a lane skill means editing the registry in `super-board-skills-ready.py`, the `LANE` table in `wave.js`, `decision-policy.md`, and `run.md` together ("Change routing in ... together", `CLAUDE.md:70-72`). Coupling across 4+ files is the cost of the design.
- README skill tables auto-generate from SKILL.md frontmatter + `skills/families.json` (nice).

## 11. How the repo develops itself (score 4/5)

- Tests: ~58 offline suites (`tests/test-*.sh`, `tests/test_*.py`, ~11k lines, about 1:0.75 test:scripts+hooks ratio), no network, with fixtures and a `fake_codex.py`; `tests/run-safety.sh` runs all and fails on any (`run-safety.sh:1-40`, README says "PASS 50 of 50" in a commit message).
- CI: `cross-platform.yml` runs the suite on ubuntu/macos x py3.9/3.12 (+ status-reader on Windows), uploads runtime evidence on failure; `release.yml` calls it and publishes only on green with tag checks (`publish-release.sh`); `pages.yml` deploys the site and stamps `VERSION`.
- Evals: 8 behavioural cases (`evals/*`) run via `claude plugin eval` with `gh`/`git`/`python3` stubs, LLM graders; paid and excluded from CI. A Stop hook (`hooks/dev/gate-skill-evals.py`) blocks stopping when a skill changed with no fresh eval (dev-only, not installed).
- Release: tag `v*`, `VERSION` + `RELEASE-NOTES.md` + plugin.json + badge, RELEASING.md honestly states that repo settings (rulesets) must be configured separately.
- Missing: no linter (no shellcheck/ruff/flake8 anywhere in `.github` or `tests/run-safety.sh`), no CONTRIBUTING.md, single contributor (52/52 commits), direct-to-main commits (RELEASE-NOTES line "three direct-to-main changes"), version string hand-synced across five files (VERSION, skills/super-board/VERSION, plugin.json, README badge, RELEASE-NOTES), 53.7k lines of site/diagram code (~half the repo by lines, plus b64 blobs and PNGs under `diagrams/`) that have nothing to do with the factory.
- Process opinion: gitmoji-style commits, PR-number suffixes, bug fixes carry the incident date in code comments (excellent "why" trail).

## 12. Weaknesses, bloat, risks, aspirational

1. **Prose weight.** `run.md` (61 KB), `onboard.md` (37 KB), `status.md` (25 KB), `run-workflow.md` (30 KB), `super-qa` (40 KB), `super-review` (30 KB): the lane contract is thousands of prompt lines the model must obey. Compliance is untestable offline; the evals cover 8 scenarios.
2. **Duplicate backends.** Three execution backends (workflow, legacy claude-p ~36 KB `super-board-run.sh`, Codex lanes) with "lane lifecycles identical in both" enforced only by prose. The legacy backend is dead weight in default use.
3. **Super-qa mixed identity**: standalone BFS crawler with its own six-column board, Supabase service-role bootstrap that creates users via admin API from `.env` files (`skills/super-qa/SKILL.md:20-30`) - risky, and in tension with the repo's own `guard-secrets.py` (the guard allows only `super-board-env-check.sh`).
4. **GitHub lock-in and quota fragility**: the board costs ~1 point/100 cards only after a custom client; multiple lanes share one token; everything stops on exit 79.
5. **Local-FS locks** limit true multi-machine operation.
6. **Aspirational:** super-deploy ("planned"), calibration (off by default, external skill), Windows (partial), OpenCode (halts), `/wayfinder`/`/to-spec`/`/to-tickets` (external).
7. **Marketing in the repo**: star-the-repo/Skool community links in README, YouTube embed, landing page generator, `docs/blocked-column-audit.html` (812 lines).
8. **Self-referential model names** in docs ("Sonnet 5.5", "gpt-6.1-sol") - the README tables encode specific model IDs that will rot.
9. Hook coverage gaps by design: guards are regex over Bash command strings (`guard-delete-outside.py` "a path whose value is only known at run time is allowed") - best-effort, not a sandbox.
10. `README.md` states "9 commands" but lists 9 lines of which several are verbs of one skill; claims are mostly accurate but numbers are loose.

## 13. Feature inventory

| # | Feature | Where | How it works | Verdict |
|---|---|---|---|---|
| 1 | Board-as-state, orchestrator holds no context | `CLAUDE.md:12-27`, `wave-plan.sh` | read-only planner from board; lanes write to GitHub | **Adopt** the principle; adapt backing store (files/git, not only GH Projects) |
| 2 | Wave workflow with per-card pipeline and structured stage results | `workflows/super-board-wave.js` | `pipeline()` + `agent(schema)`; chain stops on non-advanced | **Adopt** (schema'd statuses) |
| 3 | Dependency-sized waves (no worker-count cap) | `wave-plan.sh:6-25`, `super-board-deps.sh` | parse `## Blocked by`, free cards only, unreadable never free | **Adopt** |
| 4 | Blocked sweep / stranded sweep / refreshApproval | `wave-plan.sh`, `run.md:694-724` | wake blocked cards when blockers close | **Adopt** |
| 5 | Builder pre-flight (dup/in-progress/overlap/unclear/too-big) | `super-board-preflight.sh`, `run.md:250-300` | script candidates + cheap agent judgement, batch of 5 | **Adopt** |
| 6 | Merge gate with scratch-merge verification inside a lock, head-pinned | `super-board-merge-gate.sh` | mkdir lock, merge base, run verify_commands, `--match-head-commit` | **Adopt** (best artifact in repo) |
| 7 | Exit-code contracts (2..9, 79) | merge-gate, github-read, skills-ready | distinct exit codes map to board actions | **Adopt** |
| 8 | Merge policy by category + size + migration allowlist | `merge-policy.py`, config | labels/paths/keywords -> human gate exit 7/8 | **Adapt** (simplify categories) |
| 9 | Pinned human approval ("done" tied to PR head, verified permission) | `super-board-approval.py` | request comment + trusted reply for current head | **Adapt** |
| 10 | Required-read helper with 3 attempts, shape forms, halt 79 | `github-read.py` | validates every gh read; malformed -> 64 not halt | **Adapt** (idea: validated reads; skip GH specifics) |
| 11 | GraphQL-cost-aware card client with id cache | `super-board-card.sh` | cached field/option ids, 1 point moves | **Adapt** only if GH Projects used; **skip** otherwise |
| 12 | Usage-window guard (5h/weekly) | `super-board-usage.sh`, `run-workflow.md` | reads status-line rate_limits | **Adapt** |
| 13 | Skills-readiness resolver (real SKILL.md on actual host) | `super-board-skills-ready.py` | registry + overrides + fallbacks, exit 10 | **Adapt** (keep "no unresolved helper"; drop hardcoded foreign IDs) |
| 14 | Model-tier ladders + cheap classifier router | `wave.js LADDERS` | complexity indexes ladder | **Adopt** |
| 15 | Review remembers (marker comment, R-ids, round-1 prior findings) | `super-review`, `wave.js REVIEW_MEMORY`, `evals/review-remembers` | newest marked comment loaded, each finding re-graded | **Adopt** |
| 16 | Independent review: own hypotheses before reading builder summary | `super-review` | prompt discipline | **Adopt** |
| 17 | Adversarial truth-check subagents with fixed brief | `super-review` | verbatim brief | **Adapt** |
| 18 | ponytail over-engineering pass, never blocking alone | `wave.js`, `super-review` | reclass Blocker -> Should fix | **Adopt** idea |
| 19 | Localisation ladder for test placement | `docs/super-board/README.md:383-407` | unit/integration/e2e/not-a-test | **Adopt** |
| 20 | PR-body marker blocks + single-owner block writer | `super-board-pr-body.sh`, writing-standard | rewrite one block only | **Adapt** (good idea; format heavy) |
| 21 | Rebase pass (conflict -> back to Ready, not Blocked) | `run.md:663-692` | green-verification finish line | **Adopt** |
| 22 | Rebuild cap with deterministic root-cause hash | `run.md:725-741` | sha of lane+error class+frames | **Adopt** (hash computed by script, not agent) |
| 23 | Guard hooks (secrets, key literals, delete-outside, worktree path, protected push) | `hooks/*.py` | PreToolUse JSON stdin; fail-open on own error | **Adapt** (keep secrets/protected-push; fail-open is a choice) |
| 24 | cleanup-wt with recovery TSV, post-merge + SessionStart | `hooks/cleanup-wt.py` | never deletes unmerged | **Adopt** |
| 25 | Wave lock + assignee claims + crash-recovery sweep | `run-workflow.md` ~104 | mkdir lock, claims before spawn | **Adapt** (local only) |
| 26 | `/super-collect` multi-source intake with fresh verifier + dedupe + fingerprints | `skills/super-collect/*` | plug-in scripts; dry-run default | **Adapt** (intake is out of core scope) |
| 27 | Collect handoff fork (1-5 -> implement-spec, 6+ -> board) | `collect_handoff.py`, `routing.md` | route by ticket count | **Adapt** |
| 28 | Lint of tickets (19 criteria) | `references/lint.md` | AC clarity, size, ambiguity | **Adopt** (ticket-readiness gate) |
| 29 | Project-owned feature verifiers | `references/project-verifier.md`, `project-verifier.py` | project supplies verifier skill/feature map | **Adopt** |
| 30 | Runtime browser verification + timing/heap comparison | `runtime_browser.mjs`, `runtime_compare.py` | loopback Playwright | **Adapt** |
| 31 | pr-security-review per PR in QA | `skills/pr-security-review` | ported prompt; findings fail QA | **Adapt** |
| 32 | Post-run calibration | `references/calibration.md`, `super-board-calibration.py` | receipt + allow-listed edit paths | **Skip for now** (aspirational, external) |
| 33 | Onboard wizard + setup.py fixers | `onboard.md`, `setup.py` | 8 steps, idempotent, resumable | **Adapt** (shrink) |
| 34 | AGENTS.md managed block | `agents-md.py`, `agents-md-block.md` | marker-delimited section | **Adopt** |
| 35 | Multi-host (codex lane backend, host detection) | `super-board-host.sh`, `lane.sh`, `docs/hosts.md` | env-sign detection; unknown halts | **Adapt** (host detection rule "never guess Claude" is good) |
| 36 | Status reader | `super-board-status.py`, `status.md` | read-only snapshot from board + manifests | **Adopt** concept |
| 37 | Stop/resume graceful shutdown comments | `stop.md`, `super-board-stop.sh` | comment on every in-flight item | **Adopt** |
| 38 | ui-refine-loop | `skills/ui-refine-loop/*`, `workflows/ui-refine-loop.js` | bounded critique/fix rounds | **Skip** (off-scope) |
| 39 | /visual, /git-sync | `skills/visual`, `skills/git-sync` | HTML recap; commit/pull/push | **Skip** |
| 40 | Legacy `claude -p` dispatcher | `super-board-run.sh` | tick loop with 6 gates | **Skip** |
| 41 | Site/diagram generators | `diagrams/` | 53k lines | **Skip** |
| 42 | Eval gate Stop hook for skill authors | `hooks/dev/gate-skill-evals.py` | blocks stop if skill changed without fresh eval | **Adopt** (for our own repo) |
| 43 | Offline test harness with stubbed `gh`/`git` | `evals/_stubs`, `tests/fixtures` | fixtures + fake codex | **Adopt** |
| 44 | Writing standard enforced by test | `tests/test_writing_format.py` | formats pinned to doc | **Adapt** |

## 14. Scores summary

| Dimension | Score |
|---|---|
| Intent clarity / match | 3 |
| Usability (Windows-excluded) | 3 |
| Workflow determinism | 4 gate / 2 lanes |
| Multi-agent | 4 |
| State & token efficiency | 3 |
| Parallel environments | 3 (worktrees yes, env isolation no) |
| Verification | 4 |
| Neutrality (low opinion) | 2 |
| Independence from other tools | 2 |
| Extensibility | 3 |
| Self-development hygiene | 4 |

## 15. Top 10 things to steal

1. **Merge gate pattern**: lock, merge current base into a scratch worktree, run verify commands, merge with `--match-head-commit`; checks inside the lock (`super-board-merge-gate.sh:1-100`).
2. **Distinct exit codes as a control protocol** between scripts and the orchestrator (2 rebase, 6 review void, 7 human gate, 8 needs-you, 9 not verifiable, 79 evidence unavailable).
3. **Refuse to run without verification commands** (exit 9) rather than inventing a pass.
4. **Dependency-sized waves** with "unreadable dependency is never free" and the Blocked-sweep that wakes cards when blockers close (`wave-plan.sh`).
5. **Mechanical pre-flight + cheap judge** (dedupe, in-progress, file overlap, no AC, too big) before any build starts.
6. **Conductor/lane split with schema'd lane results** (`STAGE_SCHEMA`) where a non-advance stops only that card's chain and the board re-selects it next wave.
7. **Review memory**: marked report comment, stable finding IDs, re-grade fixed/not-fixed/no-longer-applies on re-review, plus "form hypotheses before reading the builder's summary" (evals/review-remembers is a model eval case).
8. **Rebase pass**: conflicts are build work (back to Ready), only a true disagreement is Blocked; finish line is green verification.
9. **Pinned human approval** tied to the PR head SHA with verified-permission reply; any new push voids it (`approval.py`).
10. **Offline stubs for `gh`/`git` + exit-code-tested scripts + behavioural evals with LLM graders** and a Stop hook that forces the eval to run while the agent still has context (`hooks/dev/gate-skill-evals.py`).

Honorable: cleanup-wt with recovery TSV; PR cap with split proposal; localisation ladder for tests.

## 16. Top 10 things to avoid

1. **Lane contracts as 30-60 KB markdown the agent must "follow EXACTLY"**; read cost per card is large and compliance is unverifiable. Put sequencing in code, keep prompts short.
2. **Hard-wiring ~15 external skill IDs in a registry** and halting when one is missing; couples the factory to others' packaging.
3. **Requiring a specific third-party planning pack** (Matt Pocock's) for the factory to function; define our own minimal stage contracts.
4. **Three execution backends** with identical-lifecycle-by-prose; pick one and make others adapters.
5. **GitHub Projects v2 as the only state store**: GraphQL budgets forced a bespoke client, cache, rate guard, halt file. Prefer files in git plus optional tracker sync.
6. **Local-filesystem mkdir locks** presented as cross-machine safe; use remote-visible claims (branch/ref/issue) for multi-machine.
7. **Bundling marketing, site generators and diagrams in the tool repo** (53.7k of ~93k lines).
8. **Mixing standalone-skill modes with board-worker modes in the same SKILL.md** (super-build/super-qa each carry a legacy standalone orchestrator, own board in super-qa); keep one mode per skill.
9. **Embedding credentials-handling in skills** (super-qa admin-API user bootstrap from `.env`) against your own secrets guard.
10. **Fail-open regex guards presented as a safety layer** and no dev-environment isolation (ports/DB/containers per ticket) despite parallel worktrees; also no lint in CI and hand-synced version strings in five files.
