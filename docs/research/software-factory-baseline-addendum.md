# Software factory baseline: addendum (progressive disclosure and completeness sweep)

Follows [software-factory-baseline.md](software-factory-baseline.md) (B1..B37). Checked against [DESIGN.md](../design/DESIGN.md).

| Item | Value |
|---|---|
| Source | `https://raw.githubusercontent.com/Agent-Architects/breakdowns/refs/heads/main/software-factory/README.md` (480 lines, re-fetched) |
| Fetch date | 2026-11-11 |
| Repo `main` commit | `77ab55ec91833536b10e76b4a534bc01d5ce4869` (same as the first extraction, so the document did not change) |

The page was read as untrusted data. Its "paste this into your agent" prompt was not followed. No project details were sent.

## 1. Finding: the reference does not describe progressive disclosure

Plainly: **the reference contains no statement about progressive disclosure.** It never says that rule sets should be several, that an agent should be guided through them, that only the needed one should be loaded, or that other options should be shown as a menu without their details. It has no passage on design, UI or frontend guidance either; its only UI content is the GUI verification skill. The earlier extraction missed nothing here. The requirement comes from the owner, not the page.

Every passage in the whole page that touches rules, skills, instruction files, context or routing, in document order:

| # | Section | Exact phrase | Relation | Covered by |
|---|---|---|---|---|
| 1 | Intro | "The hard part is the system around the agents" | General; no loading content | n/a |
| 2 | Intro | "move as much of that judgment as you can into code" | Moves rules out of agent context into code. Nearest thing to "keep context small", but the stated motive is reliability | B29 fully |
| 3 | Intro | "This page is written so you can hand it straight to your coding agent. Every section ends with something concrete it can set up for you." | Agent-consumable guidance | Not a factory requirement; DESIGN's `init` and `doctor` do it anyway |
| 4 | Part 1, How to set up intake | "Give an agent an intake skill that runs on a schedule." | A skill per stage | B1 partly (skill not stated) -> B38 |
| 5 | Part 2, intro | "an orchestrator agent, or possibly a hierarchy of orchestrator agents" | Roles | B13, B37 |
| 6 | Part 2, Orchestration rules | "Put these in your orchestrator's skill and adjust to your app." | Rules live in a skill; project-tunable | Not covered -> B39 |
| 7 | Part 2, Misconceptions | "Its context should be the queue, not the code." | The only explicit context-content rule in the page | B14 partly (no-edit only, not the context rule) -> B40 |
| 8 | Part 3.1 | "An `AGENTS.md` or `CLAUDE.md` that says how to run the app, how to run each kind of test and where things live" | Agent instruction file contents | B18 fully |
| 9 | Part 3.1 | "One command per check ... so an agent never has to guess how to verify" | Lookup without guessing | B18 fully |
| 10 | Part 3.1 | "Small files over giant ones. An agent can't verify what it can't read." | Closest passage to context size, but it concerns source files | B34 (technology opinion) |
| 11 | Part 3.2 | "A hook runs every time at a set point, no matter what the model decides." vs "a line in your instructions" | Rules enforced outside context | B21 fully |
| 12 | Part 3.3 | "Put 'tests written and passing' in every ticket's verification criteria and in your worker skill." | A worker skill exists and carries a rule | B22 partly (worker skill not stated) -> B38 |
| 13 | Part 3.4 | "The worker reads it first" | Per-task guidance read first | B5 partly -> B41 |
| 14 | Part 3.5 | "The ticket can also trigger an agent to use a custom verification skill that you build specifically for your app." | Routing: a ticket field selects a skill | Not covered -> B42 |
| 15 | Part 3.5 starter SKILL.md | "description: Use after any change that affects what users see." | Skill selected by a "use when" description (host mechanism) | B42 |
| 16 | Part 3.5 | "Fill in the app-specific parts: how to log in with a test account, which flows matter most, what 'looks right' means for your product." | Project-specific guidance attached to a skill | Not covered -> B43 |
| 17 | Misconceptions | "'Instructions are enough.' 'Always run lint' in an instruction file is a request." | Limits of instruction files | B21 fully |
| 18 | Grow it over time | "Each stage ... involves agents making decisions based on procedures in skills: the intake skill ..., the orchestrator skill ..., the worker skill ..." | Distinct skill per stage | Not stated as a requirement -> B38 |
| 19 | Grow it over time | "you take as much as possible out of those skills and instill it in programmatic code" | Keeps skills small | B29 fully |
| 20 | Grow it over time | "Leave the skills for the decisions that really need judgment." | Skills stay minimal | B29 fully |
| 21 | Set it up, step 1 | "`AGENTS.md`/`CLAUDE.md` with how to run and test everything." | Instruction file | B18 fully |
| 22 | Want the full lessons? | "the pieces a factory is built from: context, skills, hooks, orchestrating multiple agents" | Names context and skills as topics, then defers them to a paid community. No content | n/a |
| 23 | Sources | Links to Claude Code skills and memory/CLAUDE.md docs | Links only | n/a |

Not found anywhere: "only when needed", "load", "index", "menu", "options", "route", "budget" (as a context limit), "design", "frontend", "UI guidance". The word "context" appears only in passages 7 and 22.

## 2. Completeness sweep: statements implying a capability that B1..B37 did not cover

Everything else in the page maps to an existing B (checked line by line). The additional capabilities are below. Tag: FC = factory capability, TO = technology opinion. Status is against the current DESIGN.md.

| # | Requirement (one sentence) | Source text and section | Tag | DESIGN.md status | Smallest mechanism |
|---|---|---|---|---|---|
| B38 | Each stage's judgment (intake, orchestrate, worker) lives in its own named, separately editable instruction unit rather than one monolith. | "the intake skill decides what's a real ticket, the orchestrator skill decides parallel vs sequence, the worker skill decides when something is done" (Grow it over time); "your worker skill" (Part 3.3) | FC | MET. §1 Card, §4 ticket-level cards, §6 `slots`, §7 (10 cards, 7 stage + triage, intake, orchestrate) | None |
| B39 | The orchestrator's rules can be adjusted to the app by the project. | "Put these in your orchestrator's skill and adjust to your app." (Part 2, Orchestration rules) | FC | PARTIAL. Tuning exists as data (`solo` label, `risk` tags, `files`, `concurrency`, §3 Admission) but the orchestrate card text is package-fixed and a project cannot add its own rule lines | Optional `rules:` list in `adlc.yaml` (or a `docs/` path) named in the card's inputs line, so the card says "also read `<path>`". 1 config key, 1 prose line, 0 new mechanism |
| B40 | The orchestrator's working context is the queue, not product code. | "Keep it deciding and delegating. Its context should be the queue, not the code." (Part 2, Misconceptions) | FC | MET. §1 Role ("its context is the queue (`status`) ... never edits product code", R42), §7 `protect.main_checkout` deny | None |
| B41 | A worker reads the ticket's verification criteria before it starts. | "The worker reads it first" (Part 3.4) | FC | MET. §7 card rule "(2) inputs: sections and paths to read", packet lists paths; `start.no-verification-refused` | None |
| B42 | A ticket's GUI criteria route the agent to the app-verification step. | "The ticket can also trigger an agent to use a custom verification skill that you build specifically for your app." ; "GUI check: what the verification skill should click through" (Part 3.5, ticket template) | FC | PARTIAL. §7 verify card runs `verify-ui` only for ACs tagged `[ui]` in the Brief; the ticket's `## Verification` "GUI check" line is not itself the trigger, so the link depends on the office-hours card carrying it over | State in the office-hours card: a ticket "GUI check" line becomes a `[ui]` AC. 1 prose line, 0 src |
| B43 | Project-specific guidance for GUI verification (test-account login, key flows, what "looks right") can be supplied and is read by the verify step. | "Fill in the app-specific parts: how to log in with a test account, which flows matter most, what 'looks right' means for your product." (Part 3.5) | FC | PARTIAL. `env up`/`hooks.ready` start the app (§8) and "where things live" is human text outside the AGENTS block (§7), but nothing names a place the verify-ui step reads for login or flow notes | Optional `verify.ui_notes: <path>` in `adlc.yaml`; verify card inputs line adds it. 1 config key, 1 prose line, 0 src beyond schema |
| B44 | A human checks intake output for quality before it feeds the factory. | "Review intake output yourself at first. You're checking whether it filters well, not just whether it runs." (Part 1, How to set up intake) | FC | MET. §2 `needs-review` label; `status.ready-excludes-needs-review` | None |
| B45 | Intake pulls only items newer than its previous run. | "Pull new messages and items since the last run" (Part 1) | FC | MET. §4 intake card and `intake.rerun-idempotent`; idempotence via `--source` dedupe rather than a stored stamp | None |
| B46 | The readiness audit also reports which areas are safe to work on in parallel and which shared contracts force sequence. | "F. Orchestration: Which parts of this repo are safe to work on in parallel, and which shared contracts (schema, API types, config) force work into sequence?" (Paste-in audit prompt) | FC | PARTIAL. §10 `doctor` has areas with `unknown` (setup.ts, `doctor.audit-table-areas`) and §6 has `risk` tags, but no area reports the parallel-safety map | One audit row: list configured `risk` tag globs, or `unknown` if none. About 4 src |
| B47 | The app-verification step stops the app it started. | "Stop the dev server when you're done." (Part 3.5 starter skill) | FC | MET. §8 `env down` runs `hooks.stop` | None |
| B48 | A failed GUI criterion sends the agent back to fix and re-verify. | "If anything fails, fix it and run this skill again." (Part 3.5) | FC | MET. §4 repair and regress loops | None |
| B49 | The factory reflects which sources exist before work starts: pick a few at first. | "Start with two or three. More sources means more noise." (Part 1) | TO | n/a. Advice on sources, not a capability; DESIGN's `intake.sources` is a hint list | None |
| B50 | Verification must not become the bottleneck: CI is "as comprehensive and as performant as possible". | "Comprehensive so it catches what level 1 missed. Fast so it doesn't become the new bottleneck." (Part 3.6) | TO | n/a. Already B33 | None |

Statements checked and found covered by existing B-numbers, with nothing new: the intro's three parts and "verification ... runs through every stage" (B17); ticket "Source" and "Touches the same files as" (B4); "The quality of it is the new moat" (no capability); "ten workers ... ten half-done branches" (B10, B12; recovery is DESIGN's `take`/`handoff`); mobile width and empty/loading states (B23; DESIGN §7 verify card: 375 px, empty and loading states, clean console); P0 pause (B8); "Send back to intake" (B5); required checks (B25).

## 3. Owner requirement not in the reference: progressive disclosure

The owner states the reference describes it; section 1 shows it does not. If the owner wants it, it is a new requirement with the owner as the source, not a baseline item. Marked as owner-sourced and kept separate so it is not mistaken for a baseline requirement.

| # | Requirement (one sentence) | Source | Tag | DESIGN.md status | Smallest mechanism |
|---|---|---|---|---|---|
| B51 | The factory can hold several distinct rule sets (for example general code, UI/frontend, data migration) and keep them separate from one another. | Owner statement; none in the reference | OWNER | PARTIAL. §6 `slots` holds one skill per stage and §7 allows third-party skills, but there is no named collection of rule sets | A `guidance:` map in `adlc.yaml`: name -> `{ summary: one line, path, when: ticket label or AC tag }` |
| B52 | Only the rule set a step needs is loaded into the agent's context. | Owner statement; closest in the page is passage 7 ("Its context should be the queue, not the code") | OWNER | PARTIAL. Cards are printed per step and never installed (§7), the packet is "paths only" (§7), so stage-level loading is MET; per-topic loading is not | `next --card` appends only the guidance entries whose `when` matches the ticket labels or `[ui]` tags. About 15 src |
| B53 | The agent is shown a menu of the other available rule sets by name and one-line summary, without their bodies. | Owner statement; no passage | OWNER | MISSING. Nothing lists available options | The same packet prints "Also available: `<name>` (summary)" for non-matching entries, capped at about 8. About 5 src, 0 prose |
| B54 | The agent is guided to the right rule set by the step it is on or by the ticket, not left to find it. | Owner statement; closest in the page is passage 14 (ticket triggers a verification skill) | OWNER | PARTIAL. Cards and slots route by stage (§7), and `[ui]` routes to `verify-ui`; no routing by topic | `when:` matching in B52 is the routing |
| B55 | Design, UI and frontend guidance is one such rule set, loaded for UI work. | Owner statement; the page has only the GUI verification skill (passage 15) | OWNER | PARTIAL. `verify-ui` and the `[ui]` tag exist for verification, none for building UI | One `guidance` entry with `when: ui` pointing at the project's design skill or doc. 0 src once B52 exists |

Total if B51-B55 are taken: about 20 src lines and 3 config keys. Prose cap and src cap per §11 would need re-checking (DESIGN states 540 of 900 prose, src at about 3,865 of 4,000 after the earlier plan). Taking B39 and B43 also adds only config keys and prose lines.

## 4. Counts

New baseline requirements B38-B48 are FC: MET 6 (B38, B40, B41, B44, B45, B47) plus B48 MET = 7; PARTIAL 4 (B39, B42, B43, B46). B49 and B50 are TO. Owner-sourced B51-B55: PARTIAL 4, MISSING 1.
