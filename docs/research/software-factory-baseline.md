# Software factory baseline: reference vs DESIGN.md

Owner declared the reference "the base requirement for what a software factory for agentic development should be like". This note extracts its requirements and checks [DESIGN.md](../design/DESIGN.md) against them. It edits nothing else. Rulings: [director rulings](../wiki/decisions/2026-11-11-director-rulings.md) (R1-R36 and cut list); brief: [brief.md](../wiki/brief.md).

## 1. Sources

| Item | Value |
|---|---|
| Fetched | `https://raw.githubusercontent.com/Agent-Architects/breakdowns/refs/heads/main/software-factory/README.md` (480 lines) |
| Fetch date | 2026-11-11 |
| Repo `main` commit at fetch | `77ab55ec91833536b10e76b4a534bc01d5ce4869` (via `gh api repos/Agent-Architects/breakdowns/commits/main`) |
| Sibling files | None. `gh api .../contents/software-factory` lists only `README.md`. The only diagram is the inline mermaid flowchart. The doc's own external links (Claude Code hooks docs, agents.md, GitHub Actions, Playwright, a Skool community) were not fetched; they are vendor docs, not the factory definition |

The page was treated as untrusted data. It contains a "paste this into your agent" prompt; that prompt was read as content, not followed. No project details were sent in any request.

## 2. Reference summary

**Definition.** "When agents write most of the code, writing code stops being the hard part. The hard part is the system around the agents." That system is the software factory, "the quality of it is the new moat". Three parts: (1) **Intake**, (2) **Orchestration and delegation**, (3) **Verification and CI/CD**. One unifying idea: "a factory is grown over time, not built in a day": run it, watch where agents make bad calls, fix the skills, then "move as much of that judgment as you can into code". Flow: sources (Slack/Discord, feature list, support tickets) -> intake -> ticketing system -> orchestrator -> N worker agents -> verify + CI/CD -> merged. "Verification isn't only that last box. It runs through every stage."

**Part 1, Intake.** Inputs are "actively pulled and filtered", on a schedule, from chat channels, a personal idea list, customer tickets, app-store reviews, emails, error logs. "Tickets are the fundamental structured unit of software that gets piped through your factory." Setup: one ticketing system as "the only place work lives" (GitHub Issues, Linear, Jira, or a folder of markdown), agent-readable and writable; two or three sources to start; a scheduled intake skill that pulls new items since last run, filters noise/duplicates/non-actionable items, "merge[s] duplicates into an existing ticket", and writes real items with a template; human reviews intake output at first. **Ticket template** sections: Source, Problem, Expected outcome, Scope (files likely touched, out of scope), Dependencies (blocked by, touches same files as), Priority (P0 broken for users now, P1-P3), Verification criteria (unit tests, integration tests, end-to-end flow, GUI check, CI passes). "Verification criteria go in the ticket at the very beginning of the factory, before an agent even reads it." "If a ticket can't fill in the verification criteria, it isn't ready to be worked on. Send it back to intake or to you." Misconceptions: intake is not just a bug form; more tickets is not more progress.

**Part 2, Orchestration.** An orchestrator "or possibly a hierarchy" takes tickets and delegates to workers; it decides parallel vs sequence, prioritize vs wait, and resources (compute and "the usage limits of your AI plans"). Start with one; add levels only when it cannot keep up. Rules to copy:
- *Parallel when*: different files and services; neither in the other's "Blocked by"; no shared contract change (schema, API shape, shared types, config); compute and plan usage left.
- *Sequence when*: blocked; same files; shared contract dependency; "migration, a dependency upgrade or a big refactor. These go alone."
- *Prioritize*: P0 first, "pause lower work if a P0 needs the capacity"; then tickets that unblock most; then priority, oldest first.
- *Wait on*: missing verification criteria; blocker not merged; anything past compute or usage limits.
- *Resources*: max workers set low; one branch/worktree per ticket; "before starting a new worker, check how much of your plan's usage is left... queue instead".
- *Worker report-back*: ticket ID and branch; which criteria passed with evidence (test output, screenshots); "anything it couldn't verify, stated plainly"; PR link. "A worker that says 'done' without evidence isn't done." The orchestrator "checks the worker's evidence against" the ticket's criteria.
- Misconceptions: more parallel is not always faster; "the orchestrator should write code too" is wrong, "its context should be the queue, not the code".

**Part 3, Verification and CI/CD.** "For most software factories, this is the bottleneck." Verification happens "at intake, in the tickets, during orchestration and during delegation". Six layers:
1. A codebase agents can verify: clear folders, `AGENTS.md`/`CLAUDE.md` (how to run the app, each test type, where things live), one command per check, small files.
2. Hooks "so agents can't write bad code": PreToolUse protects files (`.env`, `migrations/`, `.github/workflows/`), exit 2 blocks; PostToolUse lints and runs related tests on the just-edited file and returns the error to the agent. "A hook runs every time" vs instructions as "a request". Fallback: "a git pre-commit hook running the same checks works in any harness."
3. Tests at every level written by agents: unit for every unit, integration for every relevant service, e2e for the whole app; "tests written and passing" in every ticket and worker skill.
4. Verification criteria in the ticket, which the worker reads first.
5. A custom GUI verification skill driving the running app like a user: screenshot per step, check layout/text/errors/empty/loading states, console has no errors, works at mobile width, report PASS/FAIL with screenshot path, "Never report PASS on a step you didn't actually see".
6. PRs through a real CI/CD pipeline, "as comprehensive and as performant as possible". Checklist: lint and type check; unit and integration; build; e2e on the built app; secret scanning; dependency checks; required status checks in branch protection "so nothing merges red"; deploy to preview or staging before production. Speed: cache, parallel jobs, slow e2e only after fast checks, watch the slowest test file.
- Misconceptions: "CI is where verification happens"; "the agent said the tests pass" ("have a hook or CI run them"); "instructions are enough".

**Grow it over time.** Skills hold judgment (intake decides what is a ticket, orchestrator decides parallel vs sequence, worker decides done). Iterate skills, then move rules into code. Examples table: merge duplicates by source link in a script; compare "Files touched" and refuse to start the second worker; check remaining usage and queue; lint-before-finish as PostToolUse; never-touch-migrations as PreToolUse; tests-before-merge as required status checks. Loop: bad call -> fix skill -> if the rule is clear and recurs, make it code.

**Build order and checklist.** Codebase docs/commands, ticket template (use by hand a week), hooks, CI + branch protection, tests at three levels, GUI skill, orchestrator with low worker limit, intake skill, then weekly "read where agents made bad decisions, fix the skill, move one rule into code". A paste-in audit prompt tells an agent to inspect (codebase, tests, hooks, CI/CD, tickets, parallel-safe areas), say "unknown" rather than guess, and finish with a Part / What exists / Biggest gap / Effort table plus an ordered plan.

## 3. Requirements implied

Tags: **FC** = factory capability (to be met); **TO** = technology/architecture opinion (left out).

| # | Requirement | Tag |
|---|---|---|
| B1 | Intake pulls items from configured external sources on a schedule, filters noise and non-actionable items, and writes real ones as tickets | FC |
| B2 | A duplicate intake item is merged into the existing ticket (matched by source link) instead of creating a new one | FC |
| B3 | All work lives in one agent-readable, agent-writable ticketing system | FC |
| B4 | Tickets carry a structured template: source, problem, expected outcome, scope and out-of-scope, dependencies (blocked-by, touches-same-files), priority P0-P3, verification criteria | FC |
| B5 | Verification criteria exist in the ticket before any agent works on it, and a ticket without them is not ready and is sent back | FC |
| B6 | The orchestrator runs tickets in parallel only when they touch different files/services, are not blocked on each other, change no shared contract, and capacity remains | FC |
| B7 | Migrations, dependency upgrades and large refactors run alone | FC |
| B8 | Ordering is P0 first (pausing lower work if capacity is needed), then most-unblocking, then priority and age | FC |
| B9 | A ticket waits until its blockers are merged | FC |
| B10 | The number of concurrent workers is capped by configuration | FC |
| B11 | Every worker gets its own branch or worktree | FC |
| B12 | Before starting a worker the factory checks remaining compute and AI plan usage and queues instead of starting when near the limit | FC |
| B13 | A distinct orchestrator role takes tickets from the queue and delegates to workers | FC |
| B14 | The orchestrator decides and delegates but does not write code | FC |
| B15 | A worker reports ticket ID, branch, criteria passed with evidence, what it could not verify (stated plainly), and the PR link; "done" without evidence is not done | FC |
| B16 | Returned evidence is checked against the ticket's verification criteria | FC |
| B17 | Verification happens at every stage (intake, ticket, orchestration, delegation, build, PR), with CI as the last net, not the first check | FC |
| B18 | The repo's agent instructions file documents how to run the app and each kind of check, with one command per check | FC |
| B19 | A configurable set of protected files (e.g. `.env`, migrations, workflows) cannot be edited by agents; the block is enforced by hook, not request | FC |
| B20 | After each edit, lint and related tests run automatically and failures are returned to the agent immediately | FC |
| B21 | Rules that must hold are enforced by harness hook rather than instruction; where a harness has no hooks, a git pre-commit hook is the fallback | FC |
| B22 | Agents write unit, integration and e2e tests as the change warrants, and passing tests are a criterion for done | FC |
| B23 | A verification step drives the running app as a user, checks it visually and by console, and records PASS/FAIL per criterion with screenshot evidence; never PASS an unseen step | FC |
| B24 | Every change goes through a CI pipeline on a PR | FC |
| B25 | Required status checks are enforced in branch protection so nothing merges red | FC |
| B26 | Secret scanning runs on every PR | FC |
| B27 | CI can run lint/typecheck, unit/integration, build, dependency checks and e2e against the built app | FC |
| B28 | A change can be deployed to a preview or staging environment before production | FC |
| B29 | The factory supports its own evolution: bad agent calls are observable, skills are revised, and clear recurring rules are promoted from skill into code | FC |
| B30 | "Tests pass" is established by a hook or CI running them, not by the agent's say-so | FC |
| B31 | The factory can be adopted incrementally in a stated order, each step useful alone | FC |
| B32 | A repo-readiness audit inspects and reports (saying "unknown" rather than guessing) with a gap table and effort per area | FC |
| B33 | CI speed tactics: dependency caching, parallel jobs, slow e2e after fast checks, watching the slowest test file | TO |
| B34 | Codebase layout: clear folders, one responsibility per folder, small files over giant ones | TO |
| B35 | Claude Code hook mechanics: `.claude/settings.json` shape, bash + `jq` scripts, exit-code-2 semantics | TO |
| B36 | Specific tooling: Playwright as the browser driver, eslint/vitest/npm scripts, GitHub Actions YAML, Node 22 | TO |
| B37 | A hierarchy of orchestrators above worker orchestrators (reference itself says add levels only when needed) | TO |

## 4. Gap analysis

Line costs are rough: "src" = runtime TypeScript (R24 cap 4,000, DESIGN estimate 3,700, so ~300 headroom); "prose" = shipped agent prose (cap 900, DESIGN 455).

| B | How DESIGN.md meets it | Status | Smallest change to meet it |
|---|---|---|---|
| B1 | Nothing pulls from external sources. `ticket new` (§5) is manual; the `triage` slot (§4, §6) is ticket-level but only edits existing tickets. Daemon/watcher is cut, R12 | MISSING | Add slot `intake: builtin` (§6) and a 9th card `cards/intake.md` (§7, §11 tree): agent pulls from whatever the host exposes (MCP, `gh`, files) since a `since:` stamp in the card packet, dedupes (B2), calls `adlc ticket new --source`. Scheduling stays in the host's own scheduler, so no daemon. ~40 prose, 1 config line, 0 src. Prose total 495 of 900 |
| B2 | §4 preflight warns on title-token Jaccard >= 0.6 (duplicate). Fuzzy and advisory, no source link, nothing merges | PARTIAL | Add optional `source:` to the ticket file (§2; GitHub: body line `source:`). `ticket new --source <url>` (§5) exits 5 with `NEXT: adlc ticket edit <existing>` if an open ticket has the same source. `tracker/markdown.ts` + `github.ts` ~12 src |
| B3 | §2 tracker adapter: markdown on `adlc/tickets` or GitHub issues; R9. Linear/Jira adapters are cut but the reference only needs one system and names markdown as acceptable | MET | None |
| B4 | §2 ticket file: title, kind, priority 0-?, size, labels, `blocked_by`, free body. Brief (Problem, Outcome, Non-goals, ACs) is drafted at office-hours (§4), not at the ticket. No `source`, no files-touched hint, priority is 0 = highest rather than named P0-P3 | PARTIAL | Add optional `source`, `files: [globs]` to ticket frontmatter (§2) and have `ticket new` print a body skeleton from `templates/ticket.md` (Problem, Outcome, Out of scope, Verification). ~15 src, ~12 template lines (templates are not agent prose) |
| B5 | Ticket `ready` = sized + unblocked (§3 Start step 1, §4 Ranking). ACs are drafted by the agent at office-hours and human-approved before build (§4), so criteria exist before code, but not before an agent reads the ticket, and a ticket with none still starts | PARTIAL | `start` (§3) and `status --ready` require a non-empty `## Verification` body section for `kind: change` (exit 3, `NEXT: adlc ticket edit <k>`). Office-hours card seeds the Brief ACs from it. ~10 src, ~3 prose (office-hours card) |
| B6 | `blocked_by` gates start (§3). `concurrency.max_live_sessions` caps (§6). Overlap warns only on shared labels with a live session (§4 preflight); cross-session path-overlap admission is on the cut list. Shared-contract detection only exists as `risk` tags at verify (§6, §9) | PARTIAL (admission ON CUT LIST) | Extend the preflight overlap warning (`status.ts`) to compare ticket `files:` (B4) and live sessions' `scope` globs, and to flag live sessions whose `risk` tags match. Warning only, so the cut list stands. ~15 src. Refusal variant: conflict C1 |
| B7 | No notion of "runs alone" | MISSING | Label `solo` (no new key): preflight warns when any live session exists and, for a `solo` ticket, when starting alongside others. Same ~5 src as B6's overlap code, 1 line in the triage card. Refusal variant: C1 |
| B8 | §4 Ranking: tickets by unblocked, priority, number each unblocks, age; sessions by awaiting-human, stuck, running. Order differs slightly (priority before unblock count, which equals the reference's after P0). No pausing of lower work for a P0 | PARTIAL | When a `p0`-priority ready ticket exists and live sessions are at cap, `status` prints `NEXT: adlc handoff <lowest-priority running key> -m "yield to p0"` (the existing verb). ~8 src in `status.ts` |
| B9 | §3 Start step 1: every `blocked_by` done, where done is derived from merge (§2, §4 States) | MET | None |
| B10 | §6 `concurrency.max_live_sessions`; enforced at `start`, best-effort (§15) | MET | None |
| B11 | §3 Start step 4, §8: worktree per session on `adlc/<key>` outside the repo | MET | None |
| B12 | None. Token budgets are cut (R23, cut list); `concurrency` counts sessions only | MISSING (adjacent to cut list) | Optional `concurrency.gate: [argv]` (§6): `start` runs it, exit 0 = capacity, non-zero = exit 7 with its stderr tail and `NEXT: retry later`. adlc reads no usage data itself. ~12 src (`config.ts` 2, `claim.ts` 10). Needs a director call: C2 |
| B13 | `next` outside a session "offers only released sessions and ready tickets" and `status --ready` is the queue (§5). There is no orchestrator role or card; the skill (§7) is a one-session loop; R12 forbids an agent runner | PARTIAL | `cards/orchestrate.md` (<= 40 lines, 10th card, printed by `adlc next --card` outside a session): read `status --ready`, apply rules, `adlc start`, dispatch a `builder` in the worktree via the host, collect reports. SKILL.md +3 lines. ~43 prose, 0 src. Prose total ~540 |
| B14 | Skill says "dispatch the named role/slot" (§7); builder is a separate role (§6). Nowhere stated that the coordinator must not edit product code | PARTIAL | One line in `skills/adlc/SKILL.md`: "The coordinator never edits product code; dispatch the builder." 1 prose |
| B15 | PR body carries Brief, AC -> evidence table, minor/withdrawn findings (§9 Land step 3); proof rows have exit/sha/machine (§2); `status` shows tasks and wait. An AC cannot pass unverified, which is stricter than "stated plainly". Screenshots have nowhere to live | MET | None (screenshot evidence is B23). Optional +3 src: PR body lists "Unverified: none" explicitly |
| B16 | §9 AC coverage: each `AC<n>` needs a task with a fresh exit-0 proof or a reviewer `ac_confirmed` with a resolving cite; Brief ACs trace to the ticket (B5 caveat) | MET | None |
| B17 | §4 gates at every stage (D/J/H), §5 refusal-with-next, §7 hooks, §9 proof then CI final witness; §14 row 1 | MET | None |
| B18 | §7 AGENTS.md managed block (<= 15 lines) only points at the skill and `adlc next`. Commands live in `verify.checks` (one named argv each, §6) and `init` drafts them from package scripts (§10) but they are not surfaced to the agent as how-to-run; nothing documents how to run the app or where things live | PARTIAL | Generate the managed block's body from config: list each `verify.checks` name and argv (`host.ts`, one fact one home). Doctor warns when the block differs (already check 11). ~10 src, block stays <= 15 lines (list capped, "see adlc.yaml" after 8). "Where things live" stays a human edit outside the block |
| B19 | §7 deny hook protects only adlc's own files (`.adlc/sessions/**`, `adlc.yaml`, generated files) and dangerous commands. `risk` tags (§6) add a human gate at verify after the edit, not a block. No user-configurable protected list | PARTIAL | `protect: [globs]` in `adlc.yaml` (§6), read from the base config; the PreToolUse handler (`host.ts`, §7 table) denies Edit/Write/MultiEdit/NotebookEdit whose path matches, message "protected: ask a human". Bash writes remain best-effort (§15). ~20 src, 3 config lines, doctor check 8 validates globs (+2) |
| B20 | §7 hooks are SessionStart and PreToolUse only. Per-task proofs run at commit time as diagnostics (§4 task loop), not on each edit | MISSING | `verify.on_edit: { paths: [globs], run: [argv with {file}] }` (§6); generated `PostToolUse` hook (§7) `adlc hook post-edit || exit 2` runs it on matching edits and prints stderr (exit 2 returns feedback to the agent). Never writes proof rows (diagnostic only). ~28 src (`host.ts` 20, `config.ts` 4, `setup.ts` 4), 0 prose. Codex v1 has no hooks (§15) |
| B21 | Principle "code runs the sequence, CI is the final witness" (§1) and the fail-closed Claude hooks (§7). Git hooks are on the cut list and R33 removes anything that only works through the CLI. Codex v1 has no hooks (§15) | ON CUT LIST (git pre-commit fallback) | None unless C3 is reopened; the principle half is met by §7 + B20 |
| B22 | §4 plan: every task names a configured check; build card: test at lowest level that proves its AC; §9 coverage. AC-driven, not "every unit", which matches brief #8 (context-appropriate testing) | MET | None |
| B23 | `e2e` is just a configured argv check (§6) with `env: ready` and machine labels; `env up` (§8) starts the app. Nothing has an agent drive the UI, take screenshots, or record visual evidence. `ac_confirmed` cites must resolve to `path:line` (§7 contracts) | MISSING | Slot `verify-ui: builtin` (§6) invoked by the verify card when any AC is tagged `[ui]`; output is evidence files under `.adlc/evidence/<key>/` (excluded from product paths, so they do not stale proofs) and `ac_confirmed` entries citing them; `[ui]` ACs may be covered only that way. `contracts.ts` cite rule +6, `proof.ts` coverage +8, verify card +8 prose, 1 config line. ~14 src, ~8 prose. Browser tool choice stays the skill's business (B36) |
| B24 | §9 Land steps 3-5: PR via `gh`, `gh pr checks --required`, `templates/ci.yml` | MET | None |
| B25 | §9 Land step 6 and doctor #15 verify protection with required checks only when `merge` is agent-owned. With the default human merge, a human can still merge a red PR | PARTIAL | Doctor #15: warn whenever the default branch has no required status checks, regardless of merge mode (`setup.ts`, +4 src) |
| B26 | `secrets` check (gitleaks) drafted by `init` (§10), in `verify.profiles`, doctor #8 warns when absent, CI reruns checks (§9) | MET | None |
| B27 | `verify.checks` is generic argv (§6); `init` drafts lint/test/typecheck/e2e (§10); CI reruns every check on PR head | MET | Optional: `init` also drafts `build` (+1 src) |
| B28 | Land ends at merge. `land.ci` may be a list of named required checks (§6), so a project can require a preview-deploy check, but nothing creates or suggests one | PARTIAL | Commented preview-deploy job in `templates/ci.yml` and one README line saying to add its check name to `land.ci`. ~8 template lines, 0 src. Deployment itself stays the host pipeline's job |
| B29 | §1 principle, §13 dogfooding and the `factory-repair` share in `status --metrics` (R23), findings and regress reasons live in git. No way to see which stage or axis agents get wrong repeatedly | PARTIAL | `status --metrics` also prints top regress reasons and finding axes per stage, derived from `regress --reason` commit text and `findings` (§2). CONTRIBUTING gets the weekly rule "move the top repeated reason into a check, hook or gate". ~20 src, 3 prose-adjacent lines |
| B30 | §9 Recording: only `adlc proof` writes rows (clean tree, same HEAD, R30), CI is the final witness; agents cannot self-attest | MET | None |
| B31 | §12 milestones each releasable; §10 `init --yes` reaches green with every slot `builtin` | MET | None. (Friction: with no detectable check, doctor fails until one is filled, §10) |
| B32 | `doctor` (§10) inspects 16 items and prints a `fix` per line, errors/warns. No gap/effort table, no `unknown` state, no check that a CI workflow exists and runs on PRs | PARTIAL | Doctor #17: warn when `.github/workflows/*` has no job running `adlc doctor --ci` (`setup.ts` +8); where a check cannot be performed (no network), print `unknown` not error (+4). The effort-sorted gap table is not adopted; `fix` lines cover it |
| B33-B37 | Not assessed. Technology/architecture opinions, left out by owner instruction. DESIGN already avoids them (brief #9, §14 row 9) | n/a | None |

**Counts (B1-B32 factory capabilities):** MET 13 (B3, B9, B10, B11, B15, B16, B17, B22, B24, B26, B27, B30, B31); PARTIAL 13 (B2, B4, B5, B6, B8, B13, B14, B18, B19, B25, B28, B29, B32); MISSING 5 (B1, B7, B12, B20, B23); ON CUT LIST 1 (B21).

**Total if every smallest change is taken:** about 165 src lines (3,700 -> ~3,865, inside the 4,000 cap) and about 100 prose lines (455 -> ~555, inside 900). Dropping B12, B21 and the optional extras leaves ~150 src. Per R36, anything dropped for budget reasons goes on the cut list with a reason.

## 5. Ideas in the reference that are better than DESIGN.md

1. **Criteria in the ticket first.** The reference makes "no verification criteria, no start" a ticket-level readiness rule. DESIGN only discovers ACs at office-hours, after a worktree and claim exist. Shifting the check left saves a session slot (B5).
2. **Source-link dedupe as code.** Deterministic key match beats a Jaccard 0.6 title guess for the common case of the same thread arriving twice (B2).
3. **Edit-time feedback.** A PostToolUse lint/related-test hook gives the agent the failure in the same turn. DESIGN's per-task proof is a minutes-later diagnostic at commit time (B20).
4. **Configurable protected paths.** One config list is clearer and cheaper to audit than regexes over command strings (B19).
5. **Declared files-touched compared by a script.** DESIGN's overlap check uses labels; comparing declared globs against live sessions' `scope` is more accurate and still warn-only (B6).
6. **Explicit "could not verify" line.** The worker report names what was not verified. DESIGN's gate forbids unverified ACs, but the PR body should still say so plainly for the human (B15, +3 lines).
7. **Orchestrator context is the queue.** DESIGN's `status` already is that queue; saying so in an orchestrator card makes the main chat a thin dispatcher instead of a builder (B13, B14).
8. **"Move one rule into code every week."** The skill-to-code promotion loop is the factory's growth mechanism. DESIGN has the principle but no routine or data showing which rule to promote (B29).
9. **Usage-aware queuing.** Starting ten workers against one plan is a real failure mode that `max_live_sessions` does not model (B12).
10. **Audit with "unknown".** Distinguishing "checked and absent" from "could not check" makes `doctor` output trustworthy offline (B32).

## 6. Conflicts with the rulings and cut list

**C1. Refuse to start a second overlapping or solo ticket (B6, B7; reference table row "script ... refuses to start the second worker").** Cut list: "cross-session path-overlap admission (triage warns only)".
- (a) Keep warn-only, strengthen the warning with ticket `files:` and the `solo` label (~15 src). No ruling change. Recommended.
- (b) Opt-in `concurrency.overlap: refuse` with human-only `start --allow-overlap` (~25 src). Needs the director to amend the cut list.
- (c) Leave as is; B6/B7 stay MISSING/PARTIAL.

**C2. Usage-remaining check (B12).** Cut list and R23: "No token budgets until measured"; R12: no runner or daemon.
- (a) Omit; document that the human or orchestrator card watches usage. No change.
- (b) User-supplied `concurrency.gate: [argv]`: adlc counts and stores nothing, it only runs the command (~12 src). Arguably not a token budget; needs the director to say so.
- (c) Built-in usage reading. Reject: host- and plan-specific, and a de facto token budget.

**C3. Git pre-commit fallback (B21).** Cut list: "Git hooks and the commit nonce"; R33: delete mechanisms that only work if agents commit through the CLI.
- (a) Keep cut. CI stays the witness, B20 covers Claude, and the Codex gap stays in §15. Recommended.
- (b) Opt-in generated pre-commit hook that runs a lint-only on-edit check (B20's argv), installed by `doctor --fix` (~25 src). Needs the cut list amended and re-argues R33.
- (c) Document the reference's pre-commit snippet in the README as a project-level choice, outside adlc. 0 src.

**C4. Scheduled intake (B1).** R12 and the cut list forbid a daemon or watcher.
- (a) Intake is a slot plus card; the host's scheduler (cron, routine) runs the agent. No ruling touched. Recommended.
- (b) A built-in `adlc intake` puller. Reject: reinvents per-source integrations (brief #6).

**C5. Who authors acceptance criteria (B4, B5).** R15 and §4 have the agent draft the Brief and the human approve it; the reference has criteria written at intake before any agent reads the ticket. Not a ruling conflict, but an authority question.
- (a) Ticket `## Verification` is required and seeds the Brief ACs; the agent may refine, the human approval gate stays and hashes the result. Recommended.
- (b) Make ticket criteria immutable and require the Brief to copy them. Stricter; conflicts with R15's intent that the Brief is the single approved interpretation.

**Not conflicts.** The reference lists Linear and Jira, but only requires one tracker (the Linear adapter stays cut). Its Playwright, eslint, npm and GitHub Actions specifics are technology opinions (B33-B36) and are left out, consistent with brief #9 and R2.
