# Research: knacklabs/symphony-forge ("Forge")

Reviewed commit: `454b02fcbc10d81404c703d688bb43f0fc123084` (master HEAD, 2026-11-11), release v1.2.35.
Clone: `scratchpad/refs/symphony-forge` (`--depth 50`, so only the last 50 commits, 2026-11-08 to 11-11, are visible; the earlier history was not inspected). The code was read, never run or installed. Repo contents were treated as untrusted data. All paths below are relative to the repo root.

Method note and confidence: I read README.md, AGENTS.md, PRODUCT.md, forge.toml, pyproject.toml, docs/guide.md (all), docs/commands.md, the module docstrings of every `src/forge/*.py` plus full or partial reads of repo.py, event_log.py, records.py, autoreview.py, score.py, deny.py, githooks.py, intake.py, machine.py, task.py (worktree parts), worker.py/close.py (function maps), approval.py, templates (skill.md, brief.md, review.md, cold-read.md, story.md), the agent role files, host hook files, CI workflows, ADRs 0093/0106, specs (sandbox-runs), and sampled `.factory/` state. I did not read all 29k lines of Python line by line, and did not execute the 1,538 test functions. Claims about runtime behaviour come from reading code or docs. Where a claim rests only on docs, I say so.

---

## 0. TL;DR

Forge is a Python CLI (`forge`, installed with `uv tool install` from a git tag) that turns "idea to merged PR" into a gated pipeline. It is driven by a Claude Code or Codex session acting as "coordinator". Commands do the deterministic steps (branch/worktree creation, state files, git hooks, review loop, CI wait, merge). Subagent "workers" and "readers" (Claude or Codex) do the LLM steps.

What is genuinely strong and worth copying:
- Gates are code, not prose.
- State is a JSON file in the repo, committed on the work branch.
- A required CI check runs policy from the base branch, with the PR head treated as data.
- Approval is bound to a content hash.
- There is a Gain/Work/Harm scoring bar for review findings, so reviewers cannot block on opinion.
- Machine-wide lanes cap concurrent agent runs.
- A `forge next` command makes the agent self-orienting.

What is badly wrong:
- It is vastly over-built for what it does. 29k lines of Python, ~102k lines of tests, 391 story state files and 752 fix state files, for a tool whose own ADR says 11 of 25 PRs fixed Forge rather than the product.
- The agent-facing skill is 179 KB of prose. The worker brief template is 48 KB. The guide is 47 KB.
- It is bound tightly to the author's own stack (Knack Labs, Mainline deploy, Nx/pnpm and FastAPI starters, shadcn, impeccable, Codex plus Claude plus a pinned third-party "Autoreview" helper).
- Its principles claim "Forge shrinks over time" while the repo has removed the total-lines cap after raising it five times.
- A tiny settings change took five rounds and about 1.5 hours in the sampled PR (section 7.4).

---

## 1. What it is: intent versus implementation

**Core idea** (README.md "Where it comes from"). Forge is OpenAI's Symphony spec ("assign work, agents do it") made into a tool. It differs from the spec in three ways:
- Claude Code or Codex can be the coordinator.
- Truth lives in the repo, not an issue tracker.
- It imposes gates: one plan approval, an automatic review, green tests.

**Intent, stated in README.md and AGENTS.md "Forge's 13 principles".** Each change runs as: story doc, independent "cold read", one human approval, per-task worktree, worker build, code review plus CI, merge. The human does three things: approve, choose, merge. 13 principles state design constraints, e.g. "gates check outcomes, never rituals" (3), "one home per fact" (2), "forge shrinks over time" (6), "same result from any agent" (9), "slow is a bug" (10), "measure the factory" (13).

**How cleanly the code matches the intent** — Score **3/5**.

Matches well:
- The pipeline described in the README exists as real commands (`src/forge/cli.py` ROUTES: start, story new, read, task start, fix start, work, close, merge, land).
- Refusals are centralised. Each module has a REFUSALS table of (problem, next command), and `repo.refuse` prints "Next:" (`src/forge/repo.py:42-96`). This directly implements principles 3 and 4.
- State is in git as promised: `.factory/stories/<KEY>/story.json`, `.factory/stories/<KEY>/tasks/<TASK>.json`, `.factory/fixes/<name>.json` (`repo.state_path`, `src/forge/repo.py:1108`).
- Principle 9 (thin host adapters) is real: `src/forge/sync.py` generates `.claude/*` and `.codex/*` from one source, and tests such as `tests/test_trim_skills.py` pin copies as equal.

Contradicts or drifts:
- **"Forge shrinks over time" (principle 6) versus reality.** ADR `docs/decisions/0106-no-total-python-cap.md` says the lines ceiling "had to be raised five times in two weeks" and was then removed. The earlier ADR `0093-lean-forge-rebuild.md` justified a rebuild because the old Forge was 47k lines and "11 of the last 25 merged pull requests fixed Forge rather than the product". The rebuilt Forge is now 29,176 lines of Python (`wc -l src/forge/*.py`) plus ~102k lines of tests. 752 `.factory/fixes/*.json` records exist, and the visible fix names are overwhelmingly about Forge's own machinery (e.g. `close-reruns-failed-tests-once`, `cap-vitest-jest-workers`, `board-json-under-5s`, `codex-hook-trust`).
- **"Gates check outcomes, never rituals" versus ritual-like constraints.** One example is the exact-string approval digest of plan sections (`src/forge/approval.py`, AGENTS.md "A story is approved through Plan Mode: exit Plan Mode with the text ... unchanged"). Another is a unique test-name regex per rule (`tests/test_rules.py::test_4_one_test_per_rule`, requires `test_<n>_<rule>`).
- **README advertises `forge ask`.** It is absent from `ROUTES` in `src/forge/cli.py`, from `docs/commands.md`, and from the guide. The skill says to use the `explorer` subagent instead. The README is stale on this point.
- **Several stated-as-confirmed features are future work.** `docs/specs/sandbox-runs.md` is `status: confirmed` and says "The owner chose to build it in full". I found no remote-sandbox executor in `src/forge` (the "sandbox" hits are Codex's `sandbox_mode`). PRODUCT.md says "Later, Mainline hosts the same board for a whole team". The guide and skill say "Build now and Later at sign-off are planned, not available".
- **The 21-command ceiling claimed in AGENTS.md.** `ROUTES` has 45 entries; 11 are `hook ...`, leaving about 34 user-visible commands (counted by script, so approximate).

---

## 2. Actual usability

Score **2/5** for a new adopter outside Knack Labs, **4/5** for the author's own team.

### Install and onboarding (README.md "Get started", docs/guide.md "Install")
Prerequisites: `git`, `gh` (signed in), `uv`, Python 3.11+, and Claude Code and/or Codex. Codex is needed for canvas sign-off even in Claude-only projects (README). The Autoreview helper must be installed separately from `https://github.com/openclaw/agent-skills` at the pinned commit `ce14dcca09b3affb922ddcca11465619e67f5114` (`src/forge/review.py:32`, doctor hint at `src/forge/doctor.py:29`). Forge refuses to review if the helper is not exactly that pin (`review.py:797-803`).

Install is `uv tool install --python 3.11 "git+https://github.com/knacklabs/symphony-forge@v1.2.35"`. It is pinned per repo: every state-changing command refuses if the installed version differs from `forge.toml`'s `version` (`repo.check_pin`, `src/forge/repo.py:953`). That is correct for reproducibility, but it adds upgrade friction.

New repo: `forge init` (creates `forge.toml`, docs skeleton, `AGENTS.md` block, host hook files, git hook shims, first commit, branch protection). Existing repo: `forge migrate` (old Forge layout) or an adoption path in `init.py`. Each new clone needs `forge sync` then `forge doctor`, because git hooks are not committed (docs/guide.md "Every clone").

### Day-to-day
Human surface: talk to the agent ("what's next?", "build this"). The agent runs `forge next`, `forge start`, `forge work`, `forge close`, `forge land`, `forge merge`. Human touches should be three: approve plan, choose, merge. `forge board` is a read-only local web page (`src/forge/board_server.py`, bound to 127.0.0.1 with a per-run token, per docs/guide.md).

Agent surface:
- The `.claude/skills/forge/SKILL.md` (179,318 bytes), AGENTS.md block, and a SessionStart hook that prints `forge next`.
- A PreToolUse deny hook.
- A PostToolUse approval hook.
- A PreCompact hook that writes `.git/forge/handoff.md`.

### Failure modes observed in the repo's own evidence
- A PR with "Done when: With an optional forge.toml setting, the generated workflow has no scheduled full suite..." took 5 rounds. Wall time was about 5,320 seconds, of which waiting for CI was 2,264 s, reviewing 1,323 s, building 261 s, and 986 s was "unknown". CI "gave up running" three times (`git log -1 454b02f` body, forge:time-record). A one-setting change costing 1.5 hours and five rounds is a usability red flag.
- Windows-specific fixes appear repeatedly (`windows-stdin-bytes`, `windows_suite_retries`, `canvas-phone-check-on-windows`), so non-Mac platforms get less polish. The sampled PR's recorded process paths are macOS.
- The 90-minute CI wait and the 10-minute close wait caps (guide, `0092` ADR) show known slowness.
- The agent must follow a refusal's "Next:" line. That is good (self-healing), but it depends on the agent reading a 179 KB skill to know the rest.
- Reviews are done by an external black box (Autoreview). If it is not at the pinned version, or Claude is not signed in, close stops (`autoreview.py:attempt` raises "Claude is not signed in").

---

## 3. Feature inventory

Legend: **F** = software-factory feature (orchestration, gates, tickets, sessions, verification, recording). **T** = project-template-generator or product-builder feature (out of scope for the requester; listed only to be explicit). Verdict: Adopt / Adapt / Skip.

### 3.1 Software-factory features (F)

| # | Feature | Where | How it works | Verdict and why |
|---|---|---|---|---|
| F1 | Single front door `forge start "<idea>"` | `src/forge/intake.py`, `templates/start.md` | A session-owned explorer subagent replies in a strict line format (`Lane: fix\|plan\|discovery\|later` + required fields). `_reply` validates the exact key set and returns one retry on a malformed reply. Then `act()` creates a fix, a story, asks a discovery question, or appends to `plans/ideas.md` | **Adapt.** LLM triage with a strictly validated schema and one retry is a good pattern. Drop the 5-code-file/interface lane heuristic as hard-coded policy; make it configurable |
| F2 | Two lanes: Story (plan doc, cold read, approval) versus Fix (one-line why + done-when) | `githooks.py` (`LIMIT = 5`), `task.py`, `story.py`, `forge.toml` `interfaces` globs | Pre-commit counts changed non-test, non-doc, non-generated files; over 5 or touching an `interfaces` glob forces promotion (`forge story new --from-fix`) or a human `fix allow-large` | **Adapt.** Size-triggered escalation is good and deterministic. The threshold and the interface globs should be per-repo config |
| F3 | Story doc template with human-visible top and agent-only "For the builders" bottom | `templates/story.md`, `story.py` | Approval hash covers only "What changes for you" + "Done when". Detail below `## For the builders` can change without re-approval | **Adopt.** Splits human-decision text from builder detail cleanly, and the hash only covers what the human actually approved |
| F4 | Cold read (independent plan review) with rounds and round cap | `templates/cold-read.md`, `story.py`, `round_limits.py`, notes in `plans/<KEY>.read.md` with frontmatter (reader, read_hash, round, passed) | Fresh reader agent reads the doc, emits numbered notes with a score line. Forge applies the bar. Default 2 rounds. At the limit it stops with "one more round, split or accept?" and waits for `--resolve` with a reason | **Adopt** the idea (a different agent reviews the plan, the loop is bounded, the stop is explicit). **Adapt** the notes format |
| F5 | Gain/Work/Harm scoring bar and Harm floors | `score.py` (`LINE`, `FLOORS`, `bar()`), README "How Forge weighs a note" | Reviewer scores each finding 1-5 on three axes. `bar()` is a pure function: Harm>=4 or Gain==5 blocks; Gain 4 (or Gain 3 + Harm 3) fixes now if Work<=2, else follow-up; Gain 1-2 is recorded, not fixed. Regex floors raise Harm to 4 for "security", "data loss", "migration". `Case: rare` never blocks | **Adopt** (strongest idea in the repo). It turns review from "reviewer opinion" into a deterministic triage. **Adapt:** the floors keyed on the word "migration" in a title (`score.py FLOORS`) are brittle |
| F6 | Review via external helper ("Autoreview"), pinned and treated as black box | `review.py`, `autoreview.py`, `templates/review.md` | Forge builds a review prompt from templates (task/fix/promote/functional-check/rules blocks), runs the helper in a read-only checkout, parses `findings`, `scope_rejected_findings`, `review_status`. Retries once if incomplete. Saves results into the item state JSON and the PR | **Adapt.** Black-box adaptation with "read only used fields, tolerate new ones" is sound. Pinning to a commit of someone else's skill is a fragile dependency (see section 11) |
| F7 | Review loop limits and stuck detection | `round_limits.py`, `close.py` (`stuck_round`, `stuck_stop`), README "When a loop stops" | Task gets 2 review rounds, fix 1. From round 2 only P0s in normal use are new findings; earlier findings are re-checked. Same P0 for two worker rounds triggers a "stuck" question to the owner with options switch/same/narrow/split. Exit status 3 means "needs a choice" | **Adopt.** Bounded loops with typed human escapes are exactly what an SDLC loop needs |
| F8 | Finding dismissal and decline with evidence | `close.py` `--dismiss <n> --because "<file:line> reason"`, `score.DECLINED`, `known_issues.py` | Dismissal needs a file:line citation. Worker may decline a finding "not worth the code" in a commit message. Dismissals carry forward to later reviews | **Adopt.** Forces evidence for overriding a gate; makes settled findings stay settled |
| F9 | Known-issues and "spotted" lists | `known_issues.py`, `spotted.py`, `plans/spotted/*.json`, `plans/spotted.json` | Below-bar findings and out-of-scope things workers notice are written into one file per change in review commits | **Adapt.** Good idea (don't lose findings). 324 files under `plans/spotted/` shows it grows unboundedly without a pruning story |
| F10 | `forge close` pipeline | `close.py` (1,200 lines, at the per-file cap) | Fetch default branch, trial-merge only on conflict, push, open/update PR as draft, run review rounds, wait for named CI checks, mark PR ready. Skips tests for docs-only | **Adapt.** The sequence is right. The implementation at 1,200 lines with many special cases is the opposite of what to copy |
| F11 | `forge land` (build, close, fix round, merge) and `land --all` | `land.py` | Chains existing commands in-process. `--all` runs every item in close oldest-first, several at once up to machine agent places, with a topological wait for items sharing files | **Adapt.** A single "drive to merge" verb is user-friendly. `--all` with overlap-aware ordering is useful |
| F12 | `forge merge` (agent merge only when default branch's forge.toml says `merge = "agent"`) | `merge.py`, `deny.py` blocks raw `gh pr merge` | Verifies clean recorded review, recorded commit equals PR head, all named checks green; squash merge; cleans branch/worktree; archives Codex chats. Setting is read from the default branch, so a branch cannot grant itself permission | **Adopt** the "permission is read from the base branch" trick. Gate merges behind a verb the agent cannot bypass |
| F13 | Plan approval bound to content hash via host hooks | `approval.py`, `.claude/settings.json` PostToolUse `ExitPlanMode\|AskUserQuestion`, `.codex/hooks.json` `request_user_input`, `.factory/stories/*/story.json` `approval{hash,event,session,runtime,at,by}` | Hook parses the tool call result, requires a completed call, exact digest, runtime/tool match, stable session+event id, replay refusal, exactly one story waiting for that digest | **Adopt the principle** (approval is recorded by a host hook from a real human tool call, not by the agent saying so). **Adapt:** requiring the whole plan text verbatim is fragile; hash a record id instead |
| F14 | Deny hook before every Bash command | `deny.py`, host hook `PreToolUse Bash` | Shell-aware tokenisation (shlex with operators, recurses into `sh -c`, `eval`, `$(...)`). Blocks destructive commands, `--no-verify`, `gh pr merge`. Exit code 2 blocks | **Adopt** (small, objective, fail-closed on unparsable payload). 253 lines |
| F15 | Git pre-commit and pre-push hooks | `githooks.py`, shims in the shared git hooks dir | pre-commit: only Forge-started branches may commit; fixes limited to 5 code files; workers may not edit `forge.toml` (env `FORGE_WORKER`). pre-push: default branch is PR-only; release tags must point at the latest default-branch commit | **Adopt.** Local, deterministic enforcement of branch discipline. Coexists with husky (`.pre-forge` chaining) |
| F16 | Required CI check `forge-pr-check` that runs from the base branch | `prcheck.py`; template in forge.yml | Policy and config come from the base checkout; PR head is read through git and never run or imported (docstring). Posts a commit status | **Adopt.** Prevents a PR from weakening its own gates |
| F17 | Worker brief (assembled per round) | `worker.py` `_brief`, `templates/brief.md` (48 KB), `delegation.md`, `standards.md` | Fills story/task/fix, Scope, tests-first, functional check, fix-round findings, coordinator note, pending question, standards | **Adapt.** Assembling a per-round brief from structured state is right. 48 KB is not; it contains templates of everything |
| F18 | `Question:` handoff from worker | `worker.py`, guide "Notes, worker questions" | Final message ending in a `Question:` paragraph is captured; further `work` and `close` refuse until `forge work --note "<answer>"` | **Adopt.** A tiny, objective protocol for agent-to-human questions |
| F19 | Per-round effort escalation | `repo.round_effort`, guide "After a red close test..." | After a red test, blocking finding, or failed required check, the next round uses at least high (Codex) / xhigh (Claude), same thread, same model | **Adopt** (cheap first round, escalate on failure) |
| F20 | Model routing by task kind and family | `forge.toml [models.*]`, `repo.models`, `roles.py`, `sync.py` writes `.claude/agents/*.md` and `.codex/agents/*.toml` | Kinds: build, fix, lite, explore, grill, design, review. Per family (codex/claude) model + effort + subagent model/effort. Defaults in code. `forge.local.toml` overrides only tools/workers/models | **Adapt.** Route by kind and escalate by failure is good. The family and fallback matrix is complicated |
| F21 | Subagent roles (13) | `.claude/agents/*.md`, `.codex/agents/*.toml`, generated by `roles.py` | architect, coder, debugger, explorer, fixer, frontend, performance, planner, reader, refactorer, security, tester, worker. Each is a 400-900 byte role prompt; the host uses them as native subagents | **Adopt** the idea of thin generated role files; most roles are tiny. Do not copy 13; need maybe 5 |
| F22 | Worker execution backends | `codex.py`, `codex_turn.py`, `claude_sdk.py`, `claude_turn.py`, `native.py` | Codex via a pinned SDK in its own venv (`~300 MB`, never imported into Forge). Claude via Agent SDK in a separate env, falling back to native background subagent. A native read hands out a role plus prompt; the session runs a subagent, then `forge handback` records the result | **Adapt.** The "driver process is isolated from the tool" pattern is good. The handback protocol (session must remember to call `forge handback`) is a source of stuck items |
| F23 | Machine-wide lanes (agents and tests), admission control | `machine.py`, `forge lanes --json`, `forge stop` | Half the cores for agents, half for tests; one test run at a time; first come first served; queue place printed; load/memory floor (`LOAD_LIMIT 1.5`, `MEMORY_FLOOR`); dead runs free their place; waiting runs ordered by whether other work waits on them. `forge stop` is person-only | **Adopt** (concurrency cap and fairness across repos). **Adapt:** simplify to one lock plus N slots |
| F24 | Dependency/ownership analysis between tasks | `plan_scope.py`, README/guide on Scope overlap | The plan check refuses two tasks whose Scope paths share a prefix up to the first wildcard unless linked by After. Test paths are exempt | **Adopt.** Deterministic anti-collision for parallel tasks |
| F25 | Stacked tasks ("parts that build on reviewed work") | `task.py` (`base_not_built`), `forge.toml stack` | A task may start on an unmerged reviewed task if its After/Scope waits on it; re-reviewed after the base merges | **Skip initially.** Real complexity for a niche gain |
| F26 | Event log (`events.jsonl`) and live progress files | `event_log.py`, `repo.record_event`, `.git/forge/events.jsonl`, `.git/forge/progress/<run>.json`, `.git/forge/timings.jsonl` | Append-only JSONL with fsync, truncation of a torn last line, a file lock; progress coalesced to one per 10 seconds | **Adopt** the append-only + torn-write-repair design for local telemetry |
| F27 | Time/cost records shared across machines through the PR body | `time_records.py`, `backfill.py`; the PR body contains `<!-- forge:time-record {...} -->` and `<!-- forge:history {...} -->` | Embeds JSON of events/timings into an HTML comment in the PR description so other machines can rebuild the board from GitHub | **Adapt with care.** Clever way to share without a server. The sample PR body shows the comment blob can reach many KB (see section 7) |
| F28 | `forge next` | `nextstep.py`, `journey.py`, hook `context` | Reads every story's worktree (or default branch once landed), each task and fix, spec check dates, scheduled failures, and prints one sentence plus the exact next command. Also runs at SessionStart so the agent self-orients | **Adopt.** This is the single most reusable idea. Session start prints state and next action |
| F29 | Handoff notes | `nextstep.handoff_hook` writes `.git/forge/handoff.md` (Current state + "Decisions and lessons"); guide "Hand over" copies lessons into committed `docs/handover.md` (<=30 lines) | PreCompact hook snapshots state. State between machines travels via git/GitHub, not files | **Adopt** (PreCompact snapshot + a small committed lessons file) |
| F30 | `forge assign` and ownership | `task.py`, `forge assign <KEY> <login>` | Reassign story/task to a GitHub login so another machine continues. Fixes cannot be reassigned | **Adapt.** Basic multi-human handoff; no tracker integration |
| F31 | Board (local web page, `--json`) | `board.py`, `board_facts.py`, `board_server.py`, `board_graph.py`, `board_trends.py`, `src/forge/board_app/`, `PRODUCT.md`, 58 files in `docs/board-screens`, 15 in `docs/board-design` | Computes per-item state from worktrees, remote branches, default branch, and `gh`. Live page on 127.0.0.1 | **Skip** the web UI (heavy: `board.py` 1,200 lines, `board_facts` 617, `time_records` 850). **Adopt** `--json` as the single read model for agents |
| F32 | Spec and decision records with success measure | `records.py`, `docs/specs/*.md`, `docs/decisions/*.md`, `forge spec save/confirm/measure`, `forge decision new/accept`, `roadmap add/retire`, `payback.py` | Specs need `## Success measure` (Metric/Baseline/Target/Check date); confirm stores `confirmed_hash`; `roadmap add` re-checks the hash. `forge spec payback` is a pure arithmetic function | **Adapt.** Hash-bound confirmation and a measured-outcome check-back are good. The roadmap JSON (`plans/roadmap.json`) duplicates what an issue tracker does |
| F33 | Test selection (related tests only) | `fasttest.py` (787 lines), `quicktest.py`, `docskip.py`, `.forge/review-tests.py`, `scripts/smoke_select.py`, `forge test --change/--pytest/--full` | Maps a diff to related tests for pytest/vitest/jest, shards across CI jobs (`groups`, `{group}`/`{groups}`), nightly full run, docs-only and test-only skip rules | **Adapt.** Related-test selection plus a nightly full run is a good tradeoff. This implementation is big and pytest-centric |
| F34 | Full-suite gate on default branch used by release and sign-off | `fullrun.py`, forge-next.yml | GitHub commit status `forge-full-suite` is the single record | **Adopt** (one home for the result) |
| F35 | CI wait with named required checks | `checks.py` | Polls `gh` for every check on the head; named checks must exist and succeed; unnamed checks may be skipped/neutral; GitHub API errors become "not green yet" | **Adopt** |
| F36 | Upgrade/migrate flows | `upgrade.py`, `migrate.py`, `doctor.py`, `sync.py` | `forge upgrade <release>` makes a fix, bumps the pin, installs, regenerates files, closes. `forge sync` merges into AGENTS.md between `<!-- forge:begin -->` markers; preserves user content outside markers. `forge doctor [--fix]` | **Adapt** the marker-block merge into AGENTS.md and the generated-file drift check. Skip the migrate machinery |
| F37 | Human-touch counter | `approval.py` (counts every answered question) | Counts human interactions per item as a factory KPI (principle 13) | **Adopt** (cheap, meaningful metric) |
| F38 | Claude Code "mod" (pane and event log inside the host) | `src/forge/mod/hooks/*.ts` (2,520 lines of TS), `.claude-plugin/marketplace.json` | A Claude Code plugin that shows board/machine views in the host UI | **Skip.** Host-UI coupling; high maintenance |

### 3.2 Project template and product-builder features (T) — not the requester's focus

| # | Feature | Where | Notes |
|---|---|---|---|
| T1 | Starter apps (TypeScript Nx/pnpm monorepo; Python/FastAPI) | `src/forge/templates/starter` (1.4 MB), `starter-python` (1.4 MB); ~510 template files | `forge init --starter` |
| T2 | `forge task feature` feature generator (CRUD, MCP tools, permissions, history) | `feature.py`, `feature_api.py`, `feature_python*.py`, `feature_tests.py`, `feature_schema.py` (about 5,000 lines) | Generates per-feature code for the starters |
| T3 | Design pipeline (canvas, impeccable, emil-design-eng, shadcn, `support.js` screenshots at 1440 and 375 px) | `design.py`, `.forge/design/`, `ui_checks.py`, `app_baseline.py`, `templates/design`, `templates/skills/*` | Client-facing prototype flow |
| T4 | Client sign-off and FDE discovery | `docs/decisions/0010-client-signoff.md`, `0095-prototype-before-stories.md`, `.claude/skills/forge/fde.md`, `prototype-signoff.md` | A consultancy workflow (salesperson to FDE to client sign-off) |
| T5 | Deploy conventions (Mainline, `services.toml`) | `templates/conventions/deploy.md`, `app_baseline.validate services` | Platform-specific |
| T6 | Conventions and standards for architecture | `templates/conventions/*.md`, `standards.md` (25 KB) | Opinionated stack rules (see section 10) |
| T7 | Vendored skills (security-audit, simplified-technical-english, test-audit, agents, database, app-baseline) | `.claude/skills/*`, `.codex/skills/*`, duplicated 1:1 | 16+ files duplicated per host |

---

## 4. Workflow model: stages, gates, guards

### 4.1 Stages (from README.md, AGENTS.md, guide)
1. **Intake:** `forge start` (LLM explorer picks lane).
2. **Plan (story only):** `forge story new` creates branch + worktree + `plans/<KEY>.md`.
3. **Cold read:** `forge read <KEY>` (loop, 2-round default).
4. **Human approval:** hash-bound hook.
5. **Task start:** `forge task start <KEY>/<TASK>` creates a branch and worktree.
6. **Build:** `forge work` (worker, tests first).
7. **Close:** review rounds, CI wait, ready.
8. **Merge:** `forge merge` or the human.
9. **Release:** version bump fix, full run, tag, Windows run.

### 4.2 Objective (deterministic) versus prompt-only

| Gate | Enforcement | Evidence |
|---|---|---|
| No commits on default branch | Git pre-commit hook + deny hook + `repo._work_branch` | `githooks.py:pre_commit`, `repo.py:1185` |
| No push to default branch | pre-push hook; branch protection set by `forge init` | `githooks.py REFUSALS push_default` |
| No `--no-verify`, no destructive commands, no `gh pr merge` | PreToolUse hook | `deny.py` |
| Fix size limit (5 code files / interface) | pre-commit | `githooks.py LIMIT = 5` |
| Human approval recorded | PostToolUse hook, hash and replay guard | `approval.py` |
| Plan structural checks (Scope overlap, shape) | `forge read` / forge-pr-check | `plan_scope.py`, `story.py` |
| Cold-read passes | Score bar applied by code | `score.bar` |
| Review blocks | Score bar + priority; round limits; stuck detection | `score.py`, `close.py` |
| Tests green | `forge test` and CI check named in `checks` | `checks.py` |
| PR policy (story doc present, state valid, branch naming) | `forge-pr-check` from base | `prcheck.py` |
| Agent-merge permission | Read from default branch `forge.toml` | `merge.py`, guide "Merging a ready item" |
| Worker may not edit forge.toml | pre-commit with `FORGE_WORKER` env | `githooks.py REFUSALS worker_settings` |
| Version pin | CLI check on state-changing commands | `repo.check_pin` |

Prompt-only (not enforced by code):
- Plain-English style, no emoji, no commentary, three-line reports (AGENTS.md "Rules").
- "Never ask the human whether it is a story or a fix", "Run long forge work in the background and keep watching".
- Test-first behaviour of workers. `brief.md` instructs a failing test first; in practice, the only code check is the close-time test and review outcome. (Codex builders must write a failing test is the title of a fix file, `.factory/fixes/codex-builders-must-write-a-failing-test.json`, and I did not trace a deterministic check.)
- Standards (11 client-app principles, the "ladder").
- The 13 principles themselves, which are partly enforced by `tests/test_rules.py` (one test per rule, file size caps, command count) only for Forge's own repo.

**Skeptical read:** the repo's strongest enforcement is at commit/push/PR boundaries and the `forge` commands, as it claims in ADR 0093 ("Forge commands enforce the order of steps. The repo's git hooks enforce... The PR checks are the backstop. Host hooks do only three things"). But a lot of behaviour that matters (does the worker actually do TDD, does the reader actually read cold, is the explorer's lane choice right) rests on prompts.

---

## 5. Multi-agent, multi-ticket, multi-session; triage; orchestration; routing

- **No daemon.** Everything is CLI commands run by the coordinator session or by CI. The closest thing to an orchestrator is `forge land --all` (`land.py`), a foreground process (the docs say to run it "in the background") that ties up one repo ("only one run works in a repo at a time", `land.py REFUSALS one_run`).
- **Multi-ticket:** stories, tasks within stories, and fixes are all items with state files; many can run at once, throttled by machine lanes (F23) and file-overlap ordering (`plan_scope.py`, `land.py` waits for older changes touching the same files).
- **Ticket triage:** only the intake LLM step (F1) and the human "Make it a story/fix", "Do it later" table (AGENTS.md). There is no external tracker. `plans/ideas.md` is a one-line-per-idea backlog. `forge decision open` lists open client questions.
- **Multi-session:** session identity is recorded by `native.session()` (`family:id`) and approvals. State is shared between sessions through git and `.git/forge/` (shared by all worktrees via `git rev-parse --git-common-dir`, `repo.forge_dir`). A repo registry per machine (`%APPDATA%/forge/repos`) lets one chat approve stories in several repos (`machine.remember`).
- **Subagents:** 13 role files per host (`.claude/agents`, `.codex/agents`). The coordinator hands `reader`, `explorer`, `worker` work to native subagents or to SDK-driven turns. `forge handback` ties a native subagent's final message back to Forge state.
- **Model routing:** `forge.toml [models.<kind>.<family>]` plus defaults in `repo.py` (Claude cold read defaults to Opus high; build defaults Sonnet low; explore Haiku high; review GPT terra max). Escalation by failure is in `repo.round_effort`. Design work has a Claude-then-Codex fallback.
- **Parallel work limit:** half the cores for agents, one test run at a time. The repo's own spec records that on 2026-10-11 the laptop hit load 211 and items waited 107 hours in total (`docs/specs/sandbox-runs.md` Why), which led to the planned (unbuilt) remote-sandbox overflow.

Score for multi-agent/multi-ticket support: **3/5**. Strong local concurrency control and conflict avoidance, but no scheduler, no external ticket integration, and coordinator-bound.

---

## 6. State and records

| Record | Where | Format | Committed? | Notes |
|---|---|---|---|---|
| Item state (story, task, fix) | `.factory/stories/<KEY>/story.json`, `.factory/stories/<KEY>/tasks/<TASK>.json`, `.factory/fixes/<name>.json` | JSON, `indent=2, sort_keys=True`, atomic write (tmp + `os.replace`) | Yes, on the work branch | Fields: branch, status, steps[{step, at}], review{commit, findings[], dismissals[], status, tree/branch_diff hashes}, approval{hash,...}. Sampled: `.factory/fixes/accept-skip-review-decision.json` |
| Story plan and cold-read notes | `plans/<KEY>.md`, `plans/<KEY>.read.md` (markdown + YAML frontmatter) | MD | Yes | 391 `.factory/stories` files, ~320 under `plans/` |
| Specs, decisions | `docs/specs/*.md`, `docs/decisions/NNNN-*.md` | MD + frontmatter | Yes | `confirmed_hash` bound |
| Roadmap, spotted list, ideas | `plans/roadmap.json`, `plans/spotted.json`, `plans/spotted/*.json`, `plans/ideas.md` | JSON/MD | Yes | custom git merge driver (`hook merge-roadmap`) for roadmap and spotted |
| Event history | `.git/forge/events.jsonl`, `.git/forge/progress/*.json`, `.git/forge/timings.jsonl`, `.git/forge/work-<item>.log`, `.git/forge/handoff.md` | JSONL/JSON/MD | **No** (inside `.git`, shared by worktrees) | Principle 2: "history in git, review and tests in the PR, current state in .factory" |
| Time/cost summary | PR body HTML comments `forge:time-record`, `forge:history` | JSON in comment | In GitHub | Rebuildable from events; lets another machine show time; see 7.4 |
| Machine lanes | machine-wide file/registry read by `machine.entries()` | JSON/CSV | No | cross-repo |
| Machine repo registry | `%APPDATA%/forge/repos` (Windows) or `$XDG_CONFIG_HOME/forge/repos` | text, one path per line | No | |
| Human approval | story.json `approval` | JSON | Yes | `by: "human-via-Claude"`, hook event id, session id, runtime |
| Token usage | events (`run end` has input/cached/output/reasoning tokens) | JSONL | No | recorded from Codex/Claude streams (`autoreview.spent`, `repo.claude_tokens`) |

**What it looks up and when:** `forge next` reads all worktrees and branches and, where needed, GitHub via `gh`; `forge board` reads local worktrees, remote Forge branches, the default branch and `gh` (board.py docstring). A `repo.command_cache()` context memoises git/gh reads within a command (`cli.main`, `repo.py:97-140`).

**Token efficiency** — Score **1/5**:
- The Forge skill (`.claude/skills/forge/SKILL.md`) is 179,318 bytes (roughly 45k tokens). `src/forge/templates/brief.md` is 48,463 bytes. `docs/guide.md` is 47,556 bytes. `standards.md` is 25,342 bytes. `run-reference.md` is 29,557 bytes.
- The skill is duplicated for both hosts (`.claude/skills/forge/SKILL.md` and `.codex/skills/forge/SKILL.md`), as are all vendored skills.
- Mitigation exists in principle. `forge next` is short, and the worker brief only inlines the story/task parts. But I did not find any size budget test for the skill or brief. A test named `test_trim_skills.py` pins pre-trim hashes, which keeps copies equal and says nothing about size.
- The guide's own text shows the prose-patching habit: sentences like "New repos get this at init; existing repos get it after upgrading Forge and running `forge sync`" repeat dozens of times, because AGENTS.md "Review rules" mandates that every change state what new and existing client repos get.

**Checkpointing and resume:** every command is re-runnable ("a rerun continues from what the records show", `land.py` docstring). State is in committed JSON, and `forge upgrade` says "running it again picks up where it stopped". Torn writes are handled in `event_log._append`. This is a real strength.

**Git/remote sync:** work branches are pushed by `close`; `forge assign` publishes the plan; the board reads remote branches. No other sync service.

**Cross-machine handoff:** guide "Hand over": push everything, copy lessons into `docs/handover.md`, `forge assign`, and on the new machine run `forge next` which "makes the checkout from GitHub". Machine-local `.git/forge/` logs do not travel; time records travel via PR body comments.

---

## 7. Parallel environments (worktrees, dev env isolation, per-ticket setup)

Score **2/5**.

- **Worktrees:** yes, per story, per task, per fix. `git worktree add` in `task.py` (lines ~116, 254-269, 361, 467, 864); folder is `<repo>-<name>` next to the main checkout (`task.py:229`). `forge merge` removes the item's worktree if clean, and leaves it in place with a message if dirty (guide "Merging a ready item").
- **Dev environment isolation:** I found none beyond the filesystem. No port allocation, no per-worktree database or compose project, no dependency install step, no env file handling in `src/forge/*.py` (greps for docker/compose/.env/port returned nothing relevant outside the starter generator and `services.toml` validation). The one concession is `FORGE_TEST_CPUS` and `PYTEST_XDIST_AUTO_NUM_WORKERS` in `machine.worker_env`, which caps test parallelism per run, plus the machine-wide test lane (one test run at a time). The starter's `compose.test.yml` exists, but that is generated-app territory (T).
- **Per-ticket setup:** state file, branch, worktree. Nothing project-specific (dependency install, seed data) is configured.
- **Remote sandboxes:** designed (`docs/specs/sandbox-runs.md`, confirmed spec with 10 acceptance criteria, includes a Mainline relay and GitHub App) but not implemented in `src/forge` as far as I found. Treat as aspirational.

### 7.4 The cost of the process, from the repo's own record
The sampled HEAD commit (`454b02f`, "A repo with its own nightly test workflow still runs Forge's nightly...") has a Forge-generated body with: Round 1 review blocked (11 min) with P1 findings, including "Close refuses because the generated guide copies are stale (`src/forge/templates/skill.md`)", then rounds 2-5 mostly waiting on CI that "gave up running" or failed. Total about 5,320 s, with only about 2,070 s working and 2,264 s waiting for CI. Lesson: a gated loop is only as fast as its slowest external gate, and generated-file drift (skill copies) generates its own failures.

---

## 8. Testing and verification imposed on delivered work

Score **3/5**. Strong gates, but heavy and prose-defined.

- **Tests first, tests required:** `templates/brief.md` "Tests first" and "Functional check" sections; AGENTS.md "Tests for Forge". Close refuses without a green related-test run or CI check.
- **Related-test selection** (`fasttest.py`, `quicktest.py`, `docskip.py`): close runs the change's related tests once in the repo's own environment. The nightly full run covers the rest. A green full run on the latest default-branch commit gates release tags and client sign-off (guide "Closing").
- **Review as verification:** an LLM review by a different model, scored by the bar (F5-F7), with a "Not done: <Done-when item>" P1 finding for any unmet Done-when (`templates/review.md`, `review.py`). This is a good mapping from acceptance criteria to review.
- **Functional check:** a section in brief and review templates for hands-on verification. Not machine-checked beyond review.
- **UI checks:** `ui_checks.py` and `.forge/design/ui-checks.js` run model-free design checks; `support.js` renders screens at 1440 and 375 px using Chrome. Template-generator-adjacent.
- **CI jobs:** `forge.yml` has a `docs-check` job, `tests` shards (6 groups), and `forge-pr-check`. `forge-next.yml` runs the full suite on Linux, macOS and Windows. `starter-smoke.yml` smoke-tests the starters; `codex-smoke.yml` runs real-Codex tests only with `FORGE_LIVE_CODEX=1`.
- **Forge's own test discipline:** `tests/test_rules.py` enforces one test per rule, no `class Test*`, no `import forge` (tests run the CLI as a subprocess), 1,200-line file cap. 1,538 test functions across about 800 test files (`grep -c "^def test"`). The "one test per rule" requirement is intriguing but produces a very large number of narrowly-named test files (e.g. `tests/test_workers_run_related_tests_once.py`).
- **Not imposed:** no mutation testing, coverage threshold, property tests, or contract-level acceptance tests derived from specs (other than rules-to-tests mapping inside Forge's own repo).

---

## 9. Opinionation

Score (1 = unopinionated, 5 = very opinionated): **5/5**. The requester asked not to dwell on architecture opinions, so this is a short list of what Forge forces.

Process:
- Two lanes only, with a hard 5-code-file threshold.
- One plan approval by a human via Plan Mode (Claude) or `request_user_input` (Codex).
- Squash merges; PR-only default branch; branch protection set by Forge.
- Review through the Autoreview helper and the Gain/Work/Harm bar.
- Agent communication style (plain English, no emoji, three-line reports).
- Claude AND Codex both expected for some flows (canvas sign-off needs Codex even in a Claude-only project).
- Python 3.11 and `uv` for Forge itself; GitHub and `gh` are mandatory (no GitLab/other).

Stack (client apps, template-generator side): Nx/pnpm TypeScript or FastAPI, shadcn, MCP server inside the API, Mainline deploy, INR currency defaults (guide fde notes). These are out of scope for the requester's goal but they leak into the "factory" skill and review rules (the `score.normalise` function raises a floor for titles starting "Constitution:", "shadcn:", "Module tables:", "Database:", "Agents:", all stack-specific, inside the generic scoring module).

---

## 10. Dependencies: owns versus offloads; maintenance burden

Offloads to existing tools (good):
- `git` (worktrees, hooks, trial merges), `gh` (PRs, checks, statuses, branch protection, workflows), GitHub Actions (CI), `uv` (install/run).
- Claude Code and Codex as the agent runtimes; Claude Agent SDK and Codex SDK (pinned, in isolated envs).
- Autoreview (third-party skill, pinned to a commit).

Owns (heavy):
- The whole state machine, records, board, machine scheduler, plan/doc linting, test selection, CI workflow generation (`prcheck.py` embeds YAML text; `sync.py` generates workflow, hooks, role files, AGENTS.md block), upgrade/migration, and the starters.
- Windows/macOS/Linux process handling (e.g. `tasklist` parsing for `Runner.Worker.exe` in `machine.busy_runners`, `codex.GROUP`, console encoding fixes in `cli.main`).
- An undocumented-Codex-SDK dependency: Forge probes the SDK's own Python (about 300 MB) and drives it through JSON on stdin (`codex_turn.py`). Fixes such as `codex-hook-trust`, `codex-trust-parent`, `a-codex-turn-that-fails-because-the-mode` show high ongoing breakage from tracking Codex.
- Third-party boundary rule: principle 7 "Adapt to third parties, never mirror them... pin versions". The pinned Autoreview commit and pinned Codex SDK follow that rule but need manual bumps.
- No Linear/Jira integration: it explicitly rejected the issue tracker as source of truth (README table).

Maintenance burden: Score **1/5** (very high). One committer (all 50 visible commits by Ravi Kiran Vemula), a release roughly every day or two (`git log` shows 5 "Release v1.2.x" commits in 50 commits), and each release must re-pass a Linux/macOS/Windows matrix. 752 fix records show the rate at which the system needs repair.

---

## 11. Extensibility and configuration

Score **2/5**.

- **Configuration:** `forge.toml` (TOML). Keys seen in the repo's own file (`forge.toml`): `version`, `repo`, `workers`, `merge`, `test`, `fast_test`, `checks`, `interfaces` (globs), `[models.<kind>.<family>]`. Documented elsewhere: `tools`, `groups`, `runner`, `stack`, `sample_data`, `cold_read_rounds`, `task_review_rounds`, `always_test`, `added_work_min_gain`. Per-user overrides: `forge.local.toml`, limited to `tools`, `workers`, `[models]` (`repo.REFUSALS local_key`). Humans are told never to edit it by hand: the agent edits it in a fix.
- **Swapping steps/skills:** not really supported as an extension point. Skills are shipped templates copied by `forge sync` and regenerated; local edits outside `forge:begin`/`forge:end` blocks in AGENTS.md survive, edits to generated skills are overwritten and flagged by `forge doctor` as drift. Review rules a repo can add under `## Review rules` in AGENTS.md (read from the default branch by the review). That is the main extension point.
- **No plugin API for custom gates or stages.** Adding a stage means editing Forge's Python.
- **Host adapters:** Claude and Codex only. The hook shape is data-driven in `githooks.HOSTS`, so a third host is plausible but not designed for.

---

## 12. How the repo develops itself

- **Dogfooding:** Forge's own changes go through Forge (`AGENTS.md` "Building Forge": "every change is dogfooded on Forge itself"); `.factory/` in the repo holds Forge's own fixes and stories.
- **Tests:** pytest with xdist, split, timeout and rerun plugins (`pyproject.toml` dev group). CI shards into 6 groups using a committed `.test_durations` file (README "Contributing").
- **Lint/type:** no ruff/mypy config in `pyproject.toml` for Forge itself (client starters have them). `tests/test_rules.py` acts as the structural lint.
- **CI:** four workflows (forge.yml, forge-next.yml, starter-smoke.yml, codex-smoke.yml), about 650 lines.
- **Release:** manual checklist (guide "Releasing Forge"): bump `__version__` in a fix, run Linux and Windows full workflows, tag the merge commit, verify tree equality with `git diff --quiet vX.Y.Z origin/main`, install from the tag. Versioning: semver-like tags v1.2.35; no changelog file found (release notes are PR/commit bodies).
- **Contributor docs:** a 10-line "Contributing" section in README; AGENTS.md "Building Forge" is the real contributor guide. Commit messages are full-sentence problem statements, e.g. `454b02f`.
- **Process overhead:** `plans/` has 324 spotted-finding files; `.factory/` 1,143 JSON state files; 55 ADRs including seven on the Python line cap (0094-0106).

---

## 13. Weaknesses, bloat, risks, aspirational-only

1. **Bloat and self-service work.** 29k LOC Python + 102k LOC tests (`wc -l`) for a coordinator CLI. A large fraction of fixes are Forge repairing Forge. The principle that "every story removes at least as much process as it adds" is not borne out by the line count or ADR 0106.
2. **Token cost.** 179 KB skill, 48 KB brief template, 47 KB guide, duplicated per host. No budget check.
3. **Over-specified prose that doubles as spec.** The guide reads as an accretion of fix notes ("New repos get this at init; existing repos get it after upgrading..." repeated). Readers and agents must parse hundreds of conditional sentences.
4. **Aspirational features documented as confirmed:** sandbox runs (spec confirmed, not built), team-hosted board on Mainline, "Build now / Later at sign-off", `forge ask` (README only).
5. **Mixed domain.** The factory is tangled with a consultancy product pipeline (client sign-off, FDE, Mainline, INR defaults, shadcn floors in `score.normalise`). Extracting the generic loop would mean untangling `story.py` (1,187 lines), `nextstep.py` (1,193), `close.py` (1,200), `review.py` (1,196), which are at the per-file cap, a sign that code is padded up to a limit rather than designed.
6. **Brittle text-protocol gates.** Approval needs verbatim plan text; scoring parses `Gain n, Work n, Harm n` with regex; replies from explorer/reader/worker are line-format parsed (`intake._reply`, `score.LINE`, `Question:`, `Spotted:` lines). Each needs retries and special cases. The failure list in `.factory/fixes` (e.g. `a-review-once-returned-a-finding-title-e`, `a-not-done-finding-that-quotes-one-sente`) shows this surface keeps breaking.
7. **Single-point dependencies:** `gh`, GitHub Actions, a pinned third-party Autoreview commit, Codex SDK internals, uv. CI flakiness is called out in many fixes (`dd7da16` "The CI step that installs uv fails often on a GitHub server error"; `f5c4f8e` "Half of Forge's pull request CI runs are cancelled").
8. **Weak on dev-env isolation** (section 7).
9. **Single-maintainer, daily-release cadence** with a pinned-version-per-repo model: upgrade debt for adopters, and "an install during a close can mix two releases" (guide "Upgrading a repo").
10. **Danger-full-access by design:** `sync.FULL_ACCESS = {"sandbox_mode": "danger-full-access", "approval_policy": "never"}` (`src/forge/sync.py:121`) and Claude settings pre-allow Bash/Edit/Write/WebFetch/WebSearch (`githooks.ALLOW`). Safety relies on the deny hook, git hooks, and the CI check from the base branch, and ADR `0081-full-access-for-forge-managed-codex-chats.md` accepts that. The deny hook is a string-tokenising best effort, not a sandbox.
11. **Unverified claims.** Metrics like "human touches per story target three or fewer" and "close in minutes, CI under 5 minutes" (principles 8, 10) are stated, and `docs/specs/sandbox-runs.md` shows measured item times (median 10.3 h on a bad day, 1.9 h later), so the target is not being met.
12. **Cannot confirm:** whether the system works end to end for a stranger. I did not run anything, and the only third-party signal is the author's own repo history.

---

## 14. Scorecard (1-5, higher is better unless noted)

| Dimension | Score | Why |
|---|---|---|
| Idea clarity and fit to stated intent | 3 | Pipeline exists as claimed; principles drift (shrinking, command ceiling, `forge ask`) |
| Usability for a new team | 2 | Heavy prerequisites, pinned helper, daily releases, agent must absorb a huge skill |
| Usability for the author's team | 4 | `forge next`, refusals with next steps, self-healing reruns |
| Objective gating | 4 | Hooks, CI-from-base, score bar, round limits, hash-bound approval |
| Multi-agent / multi-ticket | 3 | Lanes, overlap checks, `land --all`; no scheduler or tracker |
| State and records | 4 | JSON in git, atomic writes, append-only events; PR-body telemetry is clever but bulky |
| Token efficiency | 1 | 179 KB skill, 48 KB brief |
| Parallel environments | 2 | Worktrees only; no env isolation; sandbox unbuilt |
| Verification imposed | 3 | Related tests + review + CI; no coverage/contract tests |
| Extensibility | 2 | Config only; no pluggable gates or stages |
| Self-development hygiene | 3 | Dogfooded, big test suite, CI matrix; no lint config, manual release |
| Simplicity / maintainability | 1 | 29k + 102k LOC, 752 repair fixes, at-cap files |
| Opinionation (high = very opinionated) | 5 | Process, tools, and stack |

---

## 15. Top 10 things to steal

1. **`forge next` pattern.** A single deterministic command that reads all item state and prints one sentence plus the exact next command, and a SessionStart hook that runs it (`src/forge/nextstep.py`, `.claude/settings.json`). Make every loop resumable from cold.
2. **Refusal-as-instruction.** Every refusal names the real problem and the next command (`repo.refuse`, per-module `REFUSALS` tables). Agents recover without reading prose.
3. **Gain/Work/Harm bar as pure code** (`src/forge/score.py`): reviewers score, code decides block, fix-now, follow-up or live-with; rare-case findings never block; hard floors for security, data loss, migration.
4. **Bounded loops with typed human escapes**: round limits, stuck-P0 detection, exit code 3 and `--resolve more|split|accept --reason` (`close.py`, `round_limits.py`, README "When a loop stops").
5. **Gate policy runs from the base branch**: `forge-pr-check` reads config and policy from the base and treats the PR head as data (`prcheck.py`); agent-merge permission is read from the default branch (`merge.py`).
6. **Approval bound to a content hash, recorded by a host hook** from a real human tool call, with session/event ids and replay protection (`approval.py`); splitting a plan doc into a human-approved top and a free-edit "For the builders" bottom (`templates/story.md`).
7. **Item state as small JSON in the repo**, one file per item, atomic writes, with append-only event telemetry kept outside git with torn-write repair (`repo.write_state`, `event_log.py`).
8. **Deny hook plus git hook shims** for the objective guards: no default-branch commits, no `--no-verify`, no raw merge, fix size cap, workers cannot edit config (`deny.py`, `githooks.py`). Chain existing husky hooks rather than replacing them.
9. **Overlap-aware parallelism**: refuse a plan whose tasks' Scope paths overlap unless ordered by After, and have `land --all` hold back changes that touch the same files as an older in-flight change (`plan_scope.py`, `land.py`). Plus a machine-wide admission lane with queue position and load/memory floor (`machine.py`).
10. **Cheap first round, escalate on failure; LLM triage with strict reply schema.** Per-kind model routing with effort raised after a red test or blocking finding on the same thread (`repo.round_effort`), and the `intake._reply` pattern (fixed keys, one retry, then refuse) for any LLM decision that code must act on.

## 16. Top 10 things to avoid

1. **A 179 KB skill, a 48 KB worker brief, a 47 KB guide.** Keep agent-facing instructions small and let commands print just-in-time guidance. Add a size budget test.
2. **Duplicating every skill and role per host in the repo** (`.claude/skills/*` and `.codex/skills/*`). Generate at sync time or load from one source.
3. **Prose that restates policy as "new repos get X, existing repos get Y" in every rule.** Version the behaviour in code and tests, not in repeated guide sentences.
4. **Verbatim-text approval and regex-parsed LLM output as load-bearing gates** (`Gain n, Work n, Harm n`, `Question:`, `Spotted:`, `Lane:`). Prefer structured output (JSON schema or tool-call results) over line formats and retries.
5. **Treating a third-party skill as a pinned black box that must match one commit** (`review.py:AUTOREVIEW_PIN`). Own the review prompt or make the reviewer interface swappable.
6. **Tracking an unstable SDK's internals** (Codex SDK in a 300 MB side environment, trust files, hook trust, fast mode). Prefer one stable CLI/SDK contract and accept fewer backends.
7. **Putting domain rules into generic modules** (`score.normalise` floors for "shadcn:", "Constitution:", "Module tables:"; consultancy sign-off inside the gate path). Keep the loop generic and let projects add review rules as data.
8. **A web board, an in-host TypeScript pane and 1,200-line files** to display state. Emit one JSON read model and let a thin viewer (or the terminal) render it.
9. **Counting rules, tests and commands as the quality metric, then raising the cap** (ADRs 0094-0106, one test file per rule, 752 fix records). Measure outcomes: cycle time, human touches, share of PRs fixing the factory itself (their own principle 13, which they did not appear to publish results for).
10. **No dev-environment isolation and no external ticket integration.** Worktrees without per-ticket ports/DB/env, and a bespoke roadmap/ideas/spotted file zoo, leave the two hardest practical problems for a multi-ticket factory unaddressed while the repo grows machinery elsewhere.

---

## Appendix: file and evidence index

- Intent and claims: `README.md`, `AGENTS.md` (13 principles, 4 simplicity principles), `PRODUCT.md`, `docs/guide.md`, `docs/commands.md`, `docs/decisions/0093-lean-forge-rebuild.md`, `0106-no-total-python-cap.md`
- Orchestration: `src/forge/cli.py` (ROUTES, 45 entries), `intake.py`, `task.py`, `worker.py`, `close.py`, `land.py`, `merge.py`, `machine.py`, `native.py`, `codex*.py`, `claude_*.py`, `roles.py`
- Gates: `score.py`, `review.py`, `autoreview.py`, `round_limits.py`, `approval.py`, `deny.py`, `githooks.py`, `prcheck.py`, `checks.py`, `plan_scope.py`, `docskip.py`, `fasttest.py`
- State and records: `repo.py`, `event_log.py`, `records.py`, `time_records.py`, `backfill.py`, `known_issues.py`, `spotted.py`, `.factory/**`, `plans/**`
- Templates (agent surface): `src/forge/templates/{skill,brief,cold-read,review,story,start,run-reference,delegation,handover}.md`, `.claude/agents/*.md`, `.codex/agents/*.toml`, `.claude/settings.json`, `.codex/hooks.json`, `.forge/hooks.sh`
- Template generator (T): `src/forge/templates/{starter,starter-python,conventions,design,skills,skeleton}`, `feature*.py`, `design.py`, `app_baseline.py`, `ui_checks.py`
- CI and release: `.github/workflows/{forge,forge-next,starter-smoke,codex-smoke}.yml`, `pyproject.toml`, `docs/guide.md` "Releasing Forge", `.claude-plugin/marketplace.json`
- Self-tests: `tests/test_rules.py`, `tests/test_trim_skills.py`, about 800 other test files, `tests/fixtures/*`
