# Review: the `sdlc-loop` skill (and what it needs to become a software factory)

Reviewed 2026-11-11. Read-only review of the local skill and the skills it routes to.

**Path convention.** Unless a path is absolute, it is relative to
`C:\Users\Jay\.t3\projects\adlc\.claude\skills\`. `sl/` means `sdlc-loop/`. `file:N`
is a line number and `file:N-M` is a line range. Token counts are estimated as bytes ÷ 4.

**Mirror check.** `diff -rq .claude/skills .agents/skills` finds no differences, so the
two trees are byte-identical copies. They are copies, not symlinks: `ls -la` shows plain
directories. Both trees are untracked in git (the git status shows `?? .agents/` and
`?? .claude/`). The install script writes to `.agents/skills` and copies to
`.claude/skills` only when the target folder is missing (`sl/scripts/init-skills.mjs:10-11`,
`:203-210`). `npx skills update` therefore refreshes `.agents` and leaves `.claude`
stale, so the copies will drift silently. The skill's own instructions name the `.agents`
path: `sl/references/init.md:12`, `sl/templates/GOAL.md:13,22`.

---

## 0. Scorecard

| Area | Score (1-5) | One-line verdict |
|---|---|---|
| Core idea vs implementation | 3 | A sound evidence-gated loop with a clear authority model, buried under contradictory dependency overrides |
| Usability (bootstrap, resume, load) | 2 | Starting needs a long chain of HITL gates; each phase loads about 15-24k tokens of prose |
| Feature design | 3 | Several features worth keeping (authorities, human-only test, correction rule, ledger); several dead weight |
| Mechanical enforcement | 1 | One script checks that dependencies are present. About 40 gates are enforced only by prose |
| State and records | 2 | Good single-writer principle, but no schema, a duplicated phase, an ambiguous "primary issue", unbounded append logs |
| Multi-session / multi-machine | 1 | Designed explicitly for one coordinator, one worktree, one machine |
| Parallel environments | 3 | `parallel-development` is careful about safety but is prose only, and it forbids per-ticket parallelism |
| Testing and verification | 2 | Proof is self-reported. "Session verification policy" is never defined |
| Opinionation | 2 | Forces OpenSpec, Wayfinder, Impeccable, Codex-specific install, browser reports, and Docker/AGENTS.md conventions |
| Dependency swapping | 2 | Skill names are hard-coded in 4-14 files each, and overlays reach into dependency internals |
| Prose quality | 2 | Dense, legalistic, repetitive. About 50% could be cut or turned into code |

---

## 1. Core idea and intent (score 3/5)

**Intent.** The skill takes a loose initiative, orients on it with the human, plans it,
then runs autonomously through review, delivery, verification and consolidation,
milestone by milestone. Evidence gates every phase (`sl/SKILL.md:1-11`). The human is
consulted heavily up to the end of Phase 1. After that, the agent pauses only when the
**human-only test** passes (`sl/SKILL.md:83-103`).

**How well the implementation matches the intent:**

- **Matches well:**
  - The authority table: one writable home per fact (`sl/SKILL.md:54-68`, `:210`).
  - The monotonic `mainPhase` (`sl/references/session-workspace.md:149-154`).
  - The material/narrow correction split (`sl/SKILL.md:179-206`).
  - The vision-breach stop (`sl/SKILL.md:198-206`).
  - The decision loop that replaces human confirmation after handoff (`sl/references/decision-loop.md:13-29`).

  These encode the intent cleanly.
- **Drifts from the intent:**
  - "Autonomous" is undercut by a mandatory Wayfinder map with at least three
    human-grilled tickets plus an independent challenge, even for a simple request
    (`sl/references/orient.md:27-41`, `:50-56`; "A simple request does not waive this
    sequence", `orient.md:31-32`).
  - "Evidence gates every phase" is asserted but never checked mechanically. See §4.
  - The skill composes about 20 third-party skills and then overrides their core
    contracts (§10), so its behavior is the sum of two sets of contradicting prose.
- **Missing for a "factory":**
  - No integration step: no PR, no merge to main.
  - No queue of sessions or tickets.
  - No machine-readable state.
  - Consolidate never says to record friction, even though `sl/SKILL.md:221-222` requires
    it. `sl/references/consolidate.md` has no friction step.

---

## 2. Actual usability (score 2/5)

### 2.1 Bootstrap and init, as written

The path from `sl/SKILL.md:19-52` plus `sl/references/init.md`:

1. Read all governing instructions (`SKILL.md:21-22`).
2. `node .agents/skills/sdlc-loop/scripts/init-skills.mjs --check`. Exit 2 means ask for
   approval, install, then recheck (`init.md:9-22`).
3. `npx skills check`. If anything is outdated, ask for approval to run `npx skills update`
   (`init.md:24-32`).
4. Repository-guidance gate. It needs:
   - an agent-skills block in `CLAUDE.md` or `AGENTS.md`
   - non-empty `docs/agents/issue-tracker.md` and `docs/agents/domain.md`
   - a `GLOSSARY.md`

   If any are missing, run `setup-matt-pocock-skills`, which is itself an interactive,
   multi-question skill (`init.md:68-80`; `setup-matt-pocock-skills/SKILL.md:36-91`).
5. Select the work item (`SKILL.md:30-32`).
6. Ask whether to use a separate worktree, then run `--check --parallel`, then follow
   `parallel-development`. That skill requires the project to own
   `setup-worktree`/`cleanup-worktree` scripts and an AGENTS.md runbook
   (`session-workspace.md:14-24`; `parallel-development/SKILL.md:32-38`).
7. Ask for the checkpoint policy (`session-workspace.md:26-35`).
8. Allocate the milestone ID, create the primary issue, capture the fixed point, persist
   the tuple (`SKILL.md:33-41`).
9. Impeccable init. This runs the `init` playbook whenever `PRODUCT.md` is absent, even
   for backend work (`SKILL.md:42-45`; `init.md:48-56`).
10. Phase 0, with Wayfinder and grilling (§2.3).

**The repository is empty today.** It contains `README.md`, `assets/`, and no
`skills-lock.json`. A fresh start would hit at least three approval prompts (install,
worktree, checkpoint policy) and two interactive setup skills before any product work
begins.

**Init bugs and fragility:**

- `init.md:50-51` says to install Impeccable with `npx skills add pbakaus/impeccable`. The
  script already does this (`init-skills.mjs:86`), so the line is redundant and
  potentially divergent.
- The script installs with `--agent codex` (`init-skills.mjs:40`). In a Claude-only repo,
  `npx skills` may lay files out differently, and the `.claude` copy only happens when the
  folder already exists (`:204`).
- `--check` fails hard, with exit 1 (not 2), when the OpenSpec CLI is missing
  (`init-skills.mjs:105-109`). Even the "dry" check therefore has a tool prerequisite.
- The repository-guidance gate (`init.md:68-75`) is pure prose. It is the easiest gate to
  make mechanical (§12).

### 2.2 How a human starts and resumes

- **Starting.** The human says something loose, and the agent infers start or resume from
  context (`session-workspace.md:11-12`). `agents/openai.yaml:4` provides a default prompt.
  There is no `/sdlc start <ticket>` contract.
- **Resuming.** The agent picks a root by a 4-step search: a path given by the user or a
  handoff, the `.scratch/<session>` ancestor of the selected issue, a grep of PLAN files for
  the change ID, or a unique name match (`session-workspace.md:37-51`). It then reads the
  primary issue, VISION, PLAN, map, evidence and active change. All of this is
  local-filesystem only.
- **After compaction.** `GOAL.md` tells the agent to reread SKILL.md in full plus the
  phase reference and the selected dependencies (`sl/templates/GOAL.md:20-23`). That costs
  about 3.5k tokens plus the phase load.

### 2.3 Failure modes observed in the text

| Failure mode | Evidence |
|---|---|
| **Non-terminating architecture loop.** Phases 2, 4m and 4 require the ICA report to say "All Good". `improve-codebase-architecture` has no such verdict: it always emits candidates plus a "Top recommendation", then asks the user which one to explore | `sl/references/dependency-overlays.md:114-129`; `sl/references/review-plan.md:42-44`; `sl/references/verify.md:16-19,72-74`; `improve-codebase-architecture/SKILL.md:52,60` (no "All Good"; grep confirms) |
| **HITL-only dependencies invoked by the model.** `wayfinder`, `handoff`, `grill-with-docs`, `improve-codebase-architecture` and `setup-matt-pocock-skills` all have `disable-model-invocation: true`. The SDLC grants a "recorded human instruction" exception only for ICA | `skill-routing.md:18-24`; `dependency-overlays.md:85-92`; grep of frontmatter |
| **Wayfinder contract overridden.** Wayfinder says "the agent never stands in for the human's side". SDLC replaces HITL tickets with agent answers after Phase 1. Wayfinder says to stop when there is no fog; SDLC forces a map | `wayfinder/SKILL.md:75`, `:112`; `decision-loop.md:31-35`; `dependency-overlays.md:60-61` |
| **Ticket namespace collision.** Milestone issues, queued enhancements and Wayfinder tickets share `.scratch/<s>/issues/NN-*.md`. The Wayfinder local frontier scan treats every file in `issues/` as a ticket | `session-workspace.md:66-68`, `:199-201`; `setup-matt-pocock-skills/issue-tracker-local.md` (Wayfinding operations) |
| **Ambiguous "primary issue".** Each milestone has its own primary issue, yet session-level facts (mode, checkpoint policy, orientation confirmation) also live in "the primary issue" | `session-workspace.md:80-95`, `:108-112`; `plan.md:14-16` |
| **The configured tracker is ignored.** SDLC hard-codes the map and issues to `.scratch` even when `docs/agents/issue-tracker.md` says GitHub | `session-workspace.md:64-78`; `dependency-overlays.md:41`; `wayfinder/SKILL.md:25` |
| **"Native goal mode" depends on the harness.** If it is unavailable, the agent "sends the full file to itself as the next prompt", which is not possible in most harnesses | `goal-handoff.md:22-24` |
| **Ledger is self-reported.** Rows are typed by the agent and nothing re-runs them | `session-workspace.md:123-134` |

### 2.4 Prose loaded per phase

Sizes of the skill's own files (lines / approximate tokens):

| File | Lines | ~Tokens |
|---|---|---|
| `sl/SKILL.md` | 222 | 3,139 |
| `references/session-workspace.md` | 229 | 3,085 |
| `references/dependency-overlays.md` | 196 | 2,654 |
| `references/skill-routing.md` | 105 | 2,331 |
| `references/init.md` | 94 | 1,190 |
| `references/reporting.md` | 60 | 1,171 |
| `references/verify.md` | 75 | 1,108 |
| `references/decision-loop.md` | 76 | 1,081 |
| `references/orient.md` | 65 | 1,022 |
| `references/coordination.md` | 53 | 916 |
| `references/plan.md` | 42 | 666 |
| `references/review-plan.md` | 44 | 577 |
| `references/deliver.md` | 35 | 522 |
| `references/goal-handoff.md` | 34 | 513 |
| `references/consolidate.md` | 24 | 377 |
| `references/human-guidance.md` | 33 | 335 |
| `templates/REPORT.html` | 316 | 2,563 |
| `templates/PLAN.md`, `INTAKE.md`, `GOAL.md`, `VISION.md` | 154 | 1,296 |
| `scripts/init-skills.mjs` (run, not read) | 373 | (2,939) |
| **The skill's own prose and templates** | | **~24.5k** |

Worst-case load per phase. Every phase always adds SKILL.md plus human-guidance
(~3.5k). The figures below count only the SKILL.md files of routed dependencies plus the
references the routing calls for. They do not count the session's own growing artifacts.

| Phase | Files | ~Tokens (+3.5k always) |
|---|---|---|
| Bootstrap | init, session-workspace, parallel-development, skill-routing, overlays, setup-matt-pocock, impeccable SKILL | 17.4k |
| 0 Orient | orient, routing, overlays, decision-loop, coordination, wayfinder, grilling, domain-modeling (+formats), research, prototype (+LOGIC/UI), reporting, REPORT.html, 3 templates | **23.5k** |
| 1 Plan | plan, routing, overlays, goal-handoff, coordination, decision-loop, eng-principles (+defaults), ponytail, openspec-propose, openspec-continue, codebase-design (+2), reporting, REPORT, GOAL | **23.6k** |
| 2 Review | review-plan, routing, overlays, coordination, ICA (+HTML-REPORT), codebase-design (+2), ponytail, eng-principles, reporting, REPORT | 18.2k |
| 3 Deliver | deliver, routing, overlays, session-workspace, eng-principles, ponytail, openspec-apply, tdd (+2), diagnosing-bugs | 16.6k |
| 4 Verify (main) | verify, review-plan, routing, overlays, coordination, ICA, codebase-design, ponytail, eng-principles, code-review, openspec-verify, reporting, REPORT | **23.0k** |
| 5 Consolidate | consolidate, routing, overlays, openspec-sync, openspec-archive, reporting, REPORT | 14.9k |

- **Frontend sessions.** These add the Impeccable reference set (462 KB of markdown across
  63 files; one playbook is a few thousand tokens) plus `emil-design-eng` (674 lines,
  ~6.8k tokens). A frontend Phase 4 can therefore exceed 35k tokens.
- **Routing and overlays every phase.** `skill-routing.md` and `dependency-overlays.md`
  (~5k combined) are loaded in every phase, but each phase uses only one row and one or
  two overlay sections.

---

## 3. Feature inventory (exhaustive)

| Feature | Where | How it works | Verdict | Why |
|---|---|---|---|---|
| Six phases 0-5 | `SKILL.md:105-145`; phase refs | One forward pass. Load the current phase only | **Keep** | Clear mental model; maps to factory stations |
| Gates per phase | Gate lines in each phase ref | Prose checklists | **Adapt** | Turn them into machine-checked predicates (§4, §12) |
| Main loop vs milestone subloop | `SKILL.md:107-120`; `session-workspace.md:161-204` | The subloop re-runs missing early gates "lite" inside Phase 3 | **Adapt** | Becomes "ticket pipeline" vs "initiative pipeline". The direct/subloop selector is good, but its prose is heavy |
| Authorities table | `SKILL.md:54-68` | Each fact has one writable owner | **Keep** | The strongest idea in the skill. Make it a schema |
| Live states (`running`, `awaiting-human`, `blocked`, `paused`, `complete`) | `SKILL.md:70-72` | Recorded in the primary issue | **Keep, make structured** | Needed for a factory dashboard and queue |
| Modes: Autonomous / Guided / Pairing | `SKILL.md:74-81` | Change cadence only | **Adapt** | Fold into a per-session `pausePolicy` field. Pairing is under-specified |
| Human-only test | `SKILL.md:83-103` | A closed list of pause reasons | **Keep** | Excellent. It is the factory's escalation policy. Make it an enum on `awaiting-human` |
| Correction rule (material / narrow / tool / vision breach) | `SKILL.md:179-206` | Classify the correction, regress to the owning phase, rerun affected gates | **Keep, compress** | Sound. About 30 lines could be 12 |
| Safe checkpoints (`push` / `ask`) | `SKILL.md:151-177`; `session-workspace.md:26-35,96-98` | Commit and push at task-group and milestone boundaries; never force-push | **Keep, mechanize** | Should be a `checkpoint` CLI that does the secret scan, staging and record |
| Bound tuple | `session-workspace.md:100-106`; repeated in `coordination.md:27-28`, `dependency-overlays.md:11-12` | Nine fields passed to every helper | **Keep as a file** | Write it to `session.json`; pass the path, not prose |
| Milestone IDs (`MNN`) | `session-workspace.md:57-60` | Reuse, or allocate the next unused ID | **Adapt** | Needs atomic allocation for multiple sessions |
| Intake assessment | `orient.md:8-19`; `templates/INTAKE.md` | Claim/evidence/disposition matrix, frozen at Phase 0 | **Keep** | Good anti-hallucination device; template is lean |
| VISION draft→frozen | `session-workspace.md:136-147`; `templates/VISION.md` | Frozen at the Phase 2 gate | **Keep** | Freezing is checkable (`Status: frozen`) |
| PLAN coarse projection | `templates/PLAN.md`; `session-workspace.md:149-154` | Milestones, checkbox progress, frontier | **Adapt** | Duplicates fields held in the issue; derive it from structured state |
| GOAL.md handoff | `goal-handoff.md`; `templates/GOAL.md` | Filled prompt (under 150 lines), activated as "native goal" | **Adapt** | Good as a resume prompt; drop the dependency on native goal mode |
| Wayfinder mandatory map | `orient.md:27-33`; `dependency-overlays.md:23-73`; `decision-loop.md:41-72` | At least 3 orientation tickets, round-recorded under `## Comments` | **Drop as mandatory; keep as optional** | Most expensive HITL step; contradicts Wayfinder's own stop rule; namespace collision |
| Independent challenger | `orient.md:34-41`; `review-plan.md:30-36` | A subagent returns `pass` or one mismatch | **Keep** | Cheap, high-value adversarial check |
| Decision loop (questioner, answerer, challenger) | `decision-loop.md:13-39` | Agents answer delegated choices after handoff | **Keep, simplify** | Core of autonomy. Record outcomes as structured decision records |
| Map-expansion test | `decision-loop.md:41-55` | Three conditions must hold | **Keep** | Good YAGNI guard |
| Skill routing matrix | `skill-routing.md:62-82` | A phase × condition table | **Adapt** | Move it into a data file (`routes.yaml`) so skills can be swapped |
| Domain-skill condition | `skill-routing.md:58-60` | Pick the narrowest matching installed skill | **Keep** | Lets project-specific skills plug in |
| Dependency overlays | `dependency-overlays.md` | Per-dependency SDLC overrides | **Adapt heavily** | Overrides contradict their targets (§10); replace with adapter contracts |
| Architecture and Simplicity recursion | `dependency-overlays.md:75-138` | ICA + codebase-design + Ponytail loop until "All Good" | **Drop or redesign** | Termination is impossible as written (§2.3); costly at three phases |
| Reporting (HTML per main phase) | `reporting.md`; `templates/REPORT.html` | Copy the template to OS temp, fill placeholders, open the browser | **Adapt** | Machine-local and disposable. Generate from state with a script; optional |
| Chat status (4-line milestone; start/boundary brief) | `reporting.md:9`; `human-guidance.md:7-19` | Prose formats | **Keep, merge** | Two overlapping formats; unify them |
| Human guidance ("seven-year-old" questions) | `human-guidance.md:21-28` | Question style | **Keep** | Short and useful |
| Coordination / delegation | `coordination.md` | Delegate aggressively; pick the model per task; single writer | **Adapt** | Becomes the factory's dispatch policy; model selection belongs in config |
| Verification ledger | `session-workspace.md:123-134` | Markdown table per milestone | **Keep, mechanize** | Write rows from a `run-proof` wrapper that captures the real exit code |
| Bookkeeping closure | `verify.md:56-67` | Classify writes as derived or semantic | **Drop / mechanize** | A diff path filter does this better |
| Prospective adoption | `session-workspace.md:206-229` | Migrate legacy sessions | **Drop** (after schema v1) | Replace with a versioned state migration |
| Queued work | `session-workspace.md:199-204` | New issue files in `issues/` | **Keep, move** | Becomes the factory backlog, in the tracker |
| Init script | `scripts/init-skills.mjs` | Dependency manifest and installer | **Keep, extend** | The only deterministic piece; extend it into a `doctor` |
| Parallel-dev binding | `session-workspace.md:14-24`; `parallel-development` | One worktree per session | **Keep, extend** | Needed per ticket in a factory |
| Invariants | `SKILL.md:208-222` | OpenSpec boundaries, no recovery session | **Keep, mechanize** | Most are checkable via git diff paths |

---

## 4. Objective vs prompt-only enforcement (score 1/5). The key weakness

**What is mechanical today:**

1. `init-skills.mjs --check` checks:
   - each dependency folder exists
   - `SKILL.md` is non-empty
   - the frontmatter `name` matches the folder
   - relative links in `SKILL.md` resolve
   - the lock source matches
   - repo-owned `engineering-principles` (and `parallel-development` with `--parallel`) exists
   - `openspec --version` runs

   See `init-skills.mjs:95-109`, `:218-280`.
2. OpenSpec CLI calls inside the delegated skills: `openspec status/instructions/validate`
   (`openspec-*/SKILL.md`), and the spec-scoped validate in consolidation
   (`consolidate.md:7-12`; `openspec-sync-specs/SKILL.md:154`). These run only if the agent
   chooses to run them.
3. `npx skills check` (`init.md:26`): freshness only.

Nothing else is enforced. There are no hooks, no state validator, no CI, and no
pre-commit. Gate by gate:

| # | Gate / rule | Where | Mechanical enforcement? |
|---|---|---|---|
| 1 | Dependencies installed | `init.md:9-22` | **Yes**: script |
| 2 | Skills fresh | `init.md:24-32` | Partial: `npx skills check`, advisory |
| 3 | Repo guidance present (CLAUDE/AGENTS block, `docs/agents/*`, GLOSSARY) | `init.md:68-75` | **No** |
| 4 | Frontend deps before frontend work | `init.md:82-89` | Script exists, but whether to run it is prose |
| 5 | Governing instructions read before writes | `SKILL.md:21-22` | No |
| 6 | Bound tuple persisted before any product write | `SKILL.md:38-41` | No |
| 7 | Worktree/branch binding unchanged across the session | `session-workspace.md:23-24` | No |
| 8 | Checkpoint policy recorded before the first checkpoint | `session-workspace.md:26-35` | No |
| 9 | Stable milestone ID; never renumber | `session-workspace.md:57-60` | No |
| 10 | Phase 0 gate (claims disposed, at least 3 resolved tickets, human confirmed, challenge passed) | `orient.md:50-56` | No |
| 11 | Intake frozen | `session-workspace.md:116-118` | No |
| 12 | PLAN created only after the challenge passes | `orient.md:39-41` | No |
| 13 | Phase 1 gate (one issue + one change per milestone; every task has proof) | `plan.md:37-39` | No. `openspec status` could show artifact completeness |
| 14 | GOAL.md under 150 lines and matching the active goal | `goal-handoff.md:20-22` | No |
| 15 | Phase 2 gate (three axes, no blocker, VISION frozen, "All Good") | `review-plan.md:38-44` | No |
| 16 | VISION frozen before Phase 3 | `review-plan.md:33-36` | No |
| 17 | Phase 3 milestone gate (tasks complete, proof passes) | `deliver.md:29-31` | No. Task checkboxes are parseable |
| 18 | Main specs read-only outside Phase 5 sync | `SKILL.md:214-216` | No |
| 19 | Archive immutable | `SKILL.md:212-214` | No |
| 20 | Milestone Phase 4 gate | `verify.md:16-20` | Partial: openspec-verify is an LLM heuristic (`openspec-verify-change/SKILL.md:162-168`) |
| 21 | Main Phase 4 candidate = `fixedPoint...HEAD` + working tree | `verify.md:24-26` | No |
| 22 | Full gate or targeted ledger has valid clean proof | `verify.md:45-49,69-75` | No: the ledger is hand-typed |
| 23 | Bookkeeping vs semantic classification | `verify.md:56-67` | No |
| 24 | Phase 5: synced, validated, archived, checkpoint pushed | `consolidate.md:22-24` | Partial: `openspec validate`. Push is not verified |
| 25 | `mainPhase` monotonic; PLAN checkbox ticks | `session-workspace.md:149-154` | No |
| 26 | Report exists before the phase changes; no `{{token}}` left | `reporting.md:29-35` | No |
| 27 | Checkpoint: diff scoped, secrets inspected, only authorized files staged | `SKILL.md:166-171` | No |
| 28 | Never force-push | `SKILL.md:158` | No (a git hook could do it) |
| 29 | Never create an empty commit | `SKILL.md:176-177` | No (git refuses without `--allow-empty`) |
| 30 | Single writer of shared artifacts | `session-workspace.md:156-159` | No |
| 31 | Subagents create no worktrees or branches | `session-workspace.md:5-7` | No |
| 32 | Vision breach → `awaiting-human` | `SKILL.md:198-206` | No |
| 33 | Human-only test is the sole pause rule | `SKILL.md:83-103` | No |
| 34 | Deferrals have owner, reason, trigger | `review-plan.md:25-26`; `consolidate.md:13-14` | No |
| 35 | Prototype code absent from the delivery branch at consolidation | `dependency-overlays.md:150-152` | No |
| 36 | Unexpected failure → diagnosing-bugs before editing | `skill-routing.md:100` | No |
| 37 | Delegation default and model selection | `coordination.md:3-16` | No |
| 38 | Load only the current phase reference | `SKILL.md:125` | No |
| 39 | Record friction at consolidation | `SKILL.md:221` | No, and not even in `consolidate.md` |
| 40 | Parallel-dev cleanup approval | `parallel-development/SKILL.md:156-191` | Delegated to project scripts that may not exist |

**Conclusion.** An agent under context pressure can skip any of gates 3-39 and nothing
will notice. The skill makes up for this with repetition. Counts across `sl/`:

- "primary issue": 42 times
- "human-only test": 11
- vision-breach: 9
- "All Good": 7
- the tuple: in full 3 times

Repetition is the prompt-only substitute for enforcement, and it inflates token cost.

---

## 5. State and records (score 2/5)

| Record | Location | Format | Written when | Read when |
|---|---|---|---|---|
| Primary issue (per milestone) | `.scratch/<s>/issues/NN-*.md` | Free-form markdown: current-state fields, append-only logs | Every gate, pause, correction, checkpoint, report | Every resume; every helper dispatch |
| VISION | `.scratch/<s>/execution/VISION.md` | Template markdown | Phase 0 draft, Phase 1-2 refine, Phase 2 freeze | Phase 0-3, every milestone selection |
| PLAN | `.scratch/<s>/execution/PLAN.md` | Template markdown, checkboxes | Each main gate, milestone transition | Resume (found by grep), GOAL |
| GOAL | `.scratch/<s>/execution/GOAL.md` | Prompt | Phase 1 handoff | After compaction |
| Map + tickets | `.scratch/<s>/map.md`, `issues/` | Wayfinder local format, `## Comments` | Phase 0; map expansion | Resume; Phase 2 recheck |
| Intake | `.scratch/<s>/evidence/MNN/intake.md` | Table | Phase 0, frozen | Phase 2 recheck, adoption |
| Ledger | `.scratch/<s>/evidence/MNN/verification.md` | 9-column table | Each command | Gates 3-5 |
| Evidence | `.scratch/<s>/evidence/MNN/*.md` | Free | Research, prototype | On demand |
| OpenSpec change/specs | `openspec/changes/<id>`, `openspec/specs` | OpenSpec | Phase 1, 3 (tasks), 5 | Phases 1-5 |
| HTML reports | OS temp dir | HTML | Each main phase change | Human only |
| Handoff | OS temp dir (`handoff/SKILL.md:9`) | Markdown | Transfer | Next agent |
| Git | Repo | Commits | Checkpoints | Truth for commits |
| `skills-lock.json` | Repo root | JSON | Install | `--check` |

**Problems:**

- **Duplication.**
  - The issue's "Current state" fields (mode, item, main phase, milestone, change, root,
    branch, fixed point; `session-workspace.md:83-84`) overlap PLAN's header
    (`templates/PLAN.md:3-8`) and GOAL's header (`templates/GOAL.md:6-10`).
  - `mainPhase` is declared PLAN-owned (`session-workspace.md:102`) yet also listed in
    the issue's current state.
  - The tuple appears in full in three reference files.
- **No schema.** "Exact state" lives in prose markdown, so each resume means the LLM
  re-parses it, and nothing can validate it.
- **Unbounded growth.** The primary issue holds append-only logs of phase changes,
  checkpoints, corrections, review routes and reports (`session-workspace.md:80-98`). It
  is read in full on every resume and dispatch, so its token cost grows linearly over the
  session.
- **Machine-local artifacts.** Reports and handoffs live in OS temp. The skill never says
  whether `.scratch/` is committed (no rule anywhere in `sl/`; this repo does not
  gitignore it). The "stage only authorized session changes" rule (`SKILL.md:168`) leaves
  that ambiguous.
- **Lookup cost.**
  - Resume reads six or more artifacts (`session-workspace.md:47-49`).
  - Every helper gets the tuple plus pointers (`coordination.md:27-32`).
  - Phase 4 helpers get a full review snapshot.

  **Token-efficient alternative:** a single `session.json` holding tuple, state, phase,
  milestones and policy. Keep markdown only for human-facing narrative (VISION, decisions).
  A `status` CLI would print a 20-line digest.

---

## 6. Multi-session, multi-ticket, multi-machine limits (score 1/5)

What prevents each mode today:

1. **Single coordinator by design.**
   - "The coordinator is the sole writer of shared issue lifecycle metadata, map, and
     VISION/PLAN" (`session-workspace.md:156-159`).
   - "All subagents operate in that same worktree… do not create child worktrees,
     branches" (`session-workspace.md:5-7`; `parallel-development/SKILL.md:15-19`).

   There is no lock or lease, so two coordinators on the same session would corrupt it.
2. **Milestones run one at a time.** Phase 3 delivers milestones in sequence. Each
   returns to main Phase 3 for "the next dependency-ready same-root milestone", and "a
   different root requires user direction" (`consolidate.md:15-17`). No milestone runs in
   parallel even when the PLAN dependency graph allows it, unlike `implement-spec`, which
   gives each ticket its own worktree and uses a merger subagent
   (`implement-spec/SKILL.md:29-37`).
3. **Session state is a local folder.** `.scratch/<session>/` sits inside the bound
   worktree. Resume discovery is a filesystem search (`session-workspace.md:37-46`). Another
   machine can see this state only if it is committed and pushed, and the skill never says
   to do that.
4. **IDs are not allocated atomically.** "Allocate the next unused ID" (`session-workspace.md:57-60`)
   and Wayfinder local claims (`Status: claimed`) are read-then-write on local files.
   `parallel-development` itself warns that "observing a free slot or port is not a
   reservation" (`parallel-development/SKILL.md:80-81`).
5. **Machine-local artifacts.** HTML reports and handoff docs are in OS temp
   (`reporting.md:29`; `handoff/SKILL.md:9`). GOAL activation uses "native goal mode" on
   the coordinator (`goal-handoff.md:22-24`).
6. **The tracker is bypassed.** The session map and issues are forced into `.scratch`
   (`dependency-overlays.md:41`). A real tracker (GitHub) gives cross-machine claims and
   blocking for free (`setup-matt-pocock-skills/issue-tracker-github.md:41-50`), but the
   SDLC does not use it.
7. **No integration stage.** Checkpoints push the session branch
   (`SKILL.md:166-172`). Nothing opens a PR, rebases, or merges to main, and no rule says
   what happens when two sessions touch the same files.
8. **Human gates are tied to one chat.** `awaiting-human` is reported "in chat"
   (`SKILL.md:202-204`). There is no out-of-band inbox, such as tracker labels like
   `ready-for-human` (which `triage` defines but SDLC never uses; `SKILL.md:72-73`).

---

## 7. Parallel environments (`parallel-development`) (score 3/5)

**What it provides** (`parallel-development/SKILL.md`):

- One-name binding: worktree, branch suffix, Compose project (`:53-62`).
- A base-ref and dirty-tree policy (`:64-70`).
- Ownership records (`:78-81`).
- Per-worktree dependency installs (`:85-91`).
- Compose isolation: no fixed `container_name`, scoped volumes, unique host ports bound to
  loopback, coherent origins/CORS/cookies (`:93-111`).
- Typed env boundary (`:113-119`).
- Readiness proof before service-backed tests (`:139-152`).
- A rigorous destructive-cleanup protocol: receipts, single-use approvals, no force
  (`:154-202`).

**Gaps:**

- **All prose.** It *requires* the project to own `setup-worktree` and `cleanup-worktree`
  scripts (`:32-38`) but provides no reference implementation, so each project must
  invent them.
- **Isolation unit is the session, not the ticket.** This is explicitly anti-factory
  (`:15-19`).
- **No port or slot allocator** to reuse, and no lock primitive, although atomic
  allocation is required (`:80-81`).
- **Docker Compose assumed** as the service model. There are no non-Docker or cloud
  sandbox recipes.
- **Cross-machine state lives in the "existing task record"** (`:78`): prose, with no
  format.
- **Merge and integration across worktrees** is reduced to one line: "coordinate
  integration" (`:200-201`).
- **The cleanup protocol is over-engineered** for most projects: about 50 lines of
  receipt and approval semantics (`:164-191`).

---

## 8. Testing and verification model (score 2/5)

**Tiers:**

- Phase 3 runs focused and affected proof per task group, with real dependencies for
  transactions, constraints, queues and providers (`deliver.md:17-19`).
- Milestone Phase 4 runs focused checks plus openspec-verify plus Architecture and
  Simplicity, and defers full E2E and long suites (`verify.md:5-14`; `skill-routing.md:71`).
- Main Phase 4 runs a three-axis review, then "the full repository gate only when the
  session's verification policy selects it; otherwise the targeted ledger defined in
  session preferences" (`verify.md:45-49`).

**How "appropriate to context" is selected:**

- **The verification policy is never defined.** The only home is GOAL's free-text
  "Required proof" and "Session-specific preferences" (`templates/GOAL.md:25-29`). Phase 1
  requires "every task has observable proof" (`plan.md:37-39`) but never asks for a
  session-level policy (unit / integration / E2E / browser / perf).
- **TDD is conditional.** It runs only on a test-first request or "behavior best pinned by
  a failing test" (`skill-routing.md:70`). TDD's own rule that the human confirms seams is
  overridden by autonomous deliberation (`dependency-overlays.md:164-169` vs
  `tdd/SKILL.md:22`).
- **UI verification is delegated to Impeccable `audit`** (`skill-routing.md:72`). There is
  no runnable browser or E2E harness contract.
- **Proof is unverifiable.** Ledger rows are typed by hand; "Record meaningful output
  rather than full logs" (`session-workspace.md:133`). No artifact (log hash, CI run URL)
  binds a row to a real execution.
- **OpenSpec verification is heuristic.** It uses keyword search for requirement coverage
  (`openspec-verify-change/SKILL.md:60-77`, `:162-168`).
- **Missing entirely:** coverage, mutation testing, flake handling, CI as the authority.

---

## 9. Opinionation forced on the target project (score 2/5)

| Forced opinion | Evidence |
|---|---|
| OpenSpec CLI, an `openspec/` tree, spec-driven change lifecycle, archive | `SKILL.md:61-63,210-216`; `init-skills.mjs:105-109` |
| Wayfinder map + ≥3 grilling tickets on every session | `orient.md:27-33,50-53` |
| Impeccable init (`PRODUCT.md`) even for backend scope | `SKILL.md:42-45`; `init.md:48-56` |
| `CLAUDE.md`/`AGENTS.md` agent-skills block, `docs/agents/*`, `GLOSSARY.md` | `init.md:68-75` |
| Project-owned `setup-worktree`/`cleanup-worktree`, AGENTS.md runbook, Docker Compose isolation | `parallel-development/SKILL.md:32-38,93-104` |
| Engineering Principles review defaults (UTC, soft delete, audit fields, structured logs, remote state) | `engineering-principles/SKILL.md:36-43` |
| Ponytail minimalism at every phase; Fowler smell baseline | `skill-routing.md:68-72`; `code-review/SKILL.md:39-57` |
| Architecture recursion with ICA's Tailwind/Mermaid CDN HTML reports at 3 phases | `dependency-overlays.md:75-138`; `improve-codebase-architecture/SKILL.md:41` |
| Dark-theme HTML report opened in the browser at every main phase | `reporting.md:7,35,52` |
| Codex as the install target (`--agent codex`); `agents/openai.yaml`; "native goal mode" | `init-skills.mjs:40`; `sl/agents/openai.yaml`; `goal-handoff.md:23` |
| `.scratch/` local tracker layout regardless of the configured tracker | `session-workspace.md:64-78` |
| Commit-and-push cadence on the session branch | `SKILL.md:151-177` |

---

## 10. Dependencies and skill swapping (score 2/5)

**What sdlc-loop owns:**

- the phase model
- authorities and states
- the human-only test
- the correction rule
- the session layout and templates
- the report shell
- routing
- the decision loop
- the dependency installer

**What it offloads:**

| Concern | Offloaded to |
|---|---|
| Specs and changes | OpenSpec CLI plus 6 `openspec-*` skills |
| Orientation | wayfinder + grilling + domain-modeling |
| Review | code-review, ICA, codebase-design, ponytail, engineering-principles |
| Test-first | tdd |
| Diagnosis | diagnosing-bugs |
| Research | research |
| Prototypes | prototype |
| UI | impeccable, emil |
| Environments | parallel-development |
| Transfer | handoff |
| Repo setup | setup-matt-pocock-skills |

**Not routed at all, despite being installed and relevant:**

| Skill | Relevance |
|---|---|
| `triage` | Explicitly kept separate (`SKILL.md:72-73`) |
| `to-spec`, `to-tickets`, `implement`, `implement-spec` | These overlap OpenSpec plus Phase 3 |
| `retro` | Fits "record friction" |
| `chief-of-staff` | Its wiki and long-running coordination fit a factory |
| `improve` | |
| `loop-me` | |

**How swapping works today.** It is spread across up to four places:

1. The `groups` manifest in `init-skills.mjs:54-93`.
2. The phase matrix and nested branches in `skill-routing.md:62-102`.
3. A matching section in `dependency-overlays.md`.
4. Hard-coded names in phase references and SKILL.md.

How many `sl/` files mention each dependency (case-insensitive):

| Dependency | Files | Hits |
|---|---|---|
| OpenSpec | 14 | 62 |
| Wayfinder | 10 | 37 |
| prototype | 7 | 23 |
| grilling | 6 | 20 |
| Impeccable | 5 | 17 |
| ponytail | 7 | 14 |
| parallel-development | 6 | 13 |
| emil | 4 | 11 |
| engineering-principles | 6 | 10 |
| ICA | 5 | 9 |
| tdd | 3 | 7 |
| code-review | 3 | 5 |

**Replacing a dependency:**

- Swapping **OpenSpec** for another spec system is effectively a rewrite of SKILL.md
  authorities and invariants plus 5 phase references.
- Swapping **code-review** is moderate. The overlay depends on its internals: the
  three-dot range, the smell baseline, and its parallel subagents being replaced by one
  dispatch (`dependency-overlays.md:181-189`; `verify.md:34-37`).

**Overlays that fight their dependency's own contract** (the main swap hazard):

| Dependency | Dependency's contract | SDLC overlay |
|---|---|---|
| Wayfinder | HITL ticket never answered by the agent; stop when there is no fog; one ticket per session; tracker-specific location; research on a throwaway branch (`wayfinder/SKILL.md:75,112,105,25,115`) | All overridden (`decision-loop.md:31-35,65-67`; `dependency-overlays.md:41,60-61,143-146`) |
| ICA | Ask the user which candidate to explore, then grill (`improve-codebase-architecture/SKILL.md:60-62`) | Run recursively until "All Good" and do not override its contracts (`dependency-overlays.md:85-92,114-129`). These conflict with each other |
| TDD | Confirm seams with the user (`tdd/SKILL.md:22`) | Agent deliberation (`dependency-overlays.md:166-168`) |
| code-review | Parallel subagents, committed diff only (`code-review/SKILL.md:11,21`) | One dispatch, working tree included (`verify.md:34-37`; `dependency-overlays.md:183-189`) |
| openspec-archive | Asks the user about sync and incomplete tasks (`openspec-archive-change/SKILL.md:69-84,101-110`) | Agent deliberation (`dependency-overlays.md:177-179`) |
| prototype | Throwaway branch capture (`prototype/SKILL.md:26`) | Replaced by in-worktree capture (`dependency-overlays.md:143-146`) |

Every upstream update to these skills can silently break the overlays. Nothing detects the
drift: `init-skills.mjs` validates only presence and links.

---

## 11. Prose quality (score 2/5)

- **Redundancy.**
  - The tuple appears in full in 3 places.
  - "Human-only test" is restated in `SKILL.md`, `decision-loop.md`, `coordination.md`,
    `goal-handoff.md`, `skill-routing.md`, `dependency-overlays.md` (11 mentions).
  - The "All Good" recursion criterion is repeated in `review-plan.md:42-44`,
    `verify.md:17-19,72-74`, and `dependency-overlays.md:116-118`.
  - The OpenSpec read-only and archive rules are in `SKILL.md:210-216`,
    `consolidate.md:7-12`, `deliver.md:6-8,23-25`, `dependency-overlays.md:171-179`.
  - Wayfinder orientation is described in `orient.md:27-41`,
    `dependency-overlays.md:23-73`, `decision-loop.md:41-72`, `session-workspace.md:108-114`.
- **No-op or near-no-op instructions:**
  - "Record process friction at consolidation" (`SKILL.md:221`) has no step in
    `consolidate.md`.
  - "Subagents return findings… not private reasoning" (`coordination.md:52-53`).
  - "Do not reread an unchanged dependency in the same agent run" (`skill-routing.md:31`):
    the agent cannot know this after compaction.
  - "Select each subagent's model… When selection is unavailable, use the available
    default" (`coordination.md:8-16`, 9 lines that amount to "pick sensibly").
  - "Never generalize that authorization to another skill" (`skill-routing.md:23-24`).
  - The visual contract bullets in `reporting.md:50-60` are irrelevant once the template is
    fixed: the template already encodes them.
- **Legalistic density.** Sentences such as "Selected subloop Phase 0–2 uses the matching
  main-phase row only when that gate is fresh or invalidated; the mandatory live
  orientation routes are initial-main and adoption-only" (`skill-routing.md:75-77`) need
  several reads to parse.
- **Where 50% leaner is achievable without loss:**

  | File | Now | Achievable | How |
  |---|---|---|---|
  | `session-workspace.md` | 229 lines | ~90 | Move the tuple and layout to a schema; drop prospective adoption |
  | `dependency-overlays.md` | 196 lines | ~70 | Drop the ICA recursion; one adapter contract replaces per-skill HITL overrides |
  | `skill-routing.md` | 105 lines | ~30 | Matrix to data file |
  | `reporting.md` | 60 lines | ~15 | Script renders the report |
  | `SKILL.md` | 222 lines | ~120 | |
  | `init.md` | 94 lines | ~30 | A `doctor` script owns the checks |

  This takes the skill's own ~24.5k tokens to about 11k, and per-phase loads to about
  8-12k.

---

## 12. Final lists

### Top 10 things to keep

1. **Authority table, one writable home per fact** (`SKILL.md:54-68,210`). Make it the
   state schema.
2. **Human-only test** as the closed escalation list (`SKILL.md:83-103`).
3. **Correction rule**: material vs narrow vs tool failure, regress to the owning phase,
   rerun only invalidated proof (`SKILL.md:179-196`).
4. **Vision breach → `awaiting-human` with a proposed delta** (`SKILL.md:198-206`).
5. **Frozen VISION and intake evidence matrix** (`templates/VISION.md`, `templates/INTAKE.md`;
   `orient.md:8-19`).
6. **Decision loop** (questioner, answerer, challenger) and the map-expansion YAGNI test
   (`decision-loop.md:13-55`).
7. **Independent challenger at orientation and pre-delivery** (`orient.md:34-41`;
   `review-plan.md:30-36`).
8. **Verification ledger concept**: one row per real command, with invalidation semantics
   (`session-workspace.md:123-134`).
9. **Safe checkpoint policy** (`push`/`ask`, never force, record reason/scope/proof)
   (`SKILL.md:151-177`).
10. **`init-skills.mjs`**: manifest-as-code, refuses to overwrite, staged install, lock
    validation (`scripts/init-skills.mjs`). Also `parallel-development`'s ownership and
    destructive-cleanup safety principles.

### Top 10 things to fix or drop

1. **Fix the Architecture and Simplicity recursion.** ICA cannot emit "All Good", so the
   loop never terminates. Replace it with a bounded single pass and severity-gated blockers,
   or drop it at milestone Phase 4 (`dependency-overlays.md:114-129`).
2. **Make Wayfinder orientation optional.** Drop the mandatory map and ≥3 HITL tickets for
   small or clear work (`orient.md:27-33`).
3. **Stop overriding dependency contracts in prose.** Define one adapter contract
   (inputs: tuple, question, scope; outputs: result, findings, decision records). Use
   dependencies that fit it, or fork them (`dependency-overlays.md` whole file).
4. **Introduce a machine-readable `session.json`** with schema, version and validator.
   Derive PLAN, GOAL headers and reports from it. Remove the duplicated
   phase/state fields (`session-workspace.md:80-106`; `templates/PLAN.md:3-8`).
5. **Split session-level from milestone-level issues.** Fix the ambiguous "primary
   issue", and put Wayfinder tickets in their own directory or namespace
   (`session-workspace.md:66-68,80-95`).
6. **Use the configured tracker** (GitHub labels and assignees) for claims, blocking,
   `awaiting-human`, and backlog, instead of hard-coding `.scratch`
   (`session-workspace.md:64-78`).
7. **Add an integration stage**: PR open, rebase/merge, CI as the authority, and ticket
   closure. Today the session ends at "pushed branch" (`consolidate.md:20-24`).
8. **Define the verification policy explicitly at Phase 1** (tiers, commands, CI job) and
   bind ledger rows to real executions (`verify.md:45-49`; `templates/GOAL.md:25-26`).
9. **Remove the default Impeccable init for non-UI scope**, the Codex-only install flag,
   and the dependency on "native goal mode" (`SKILL.md:42-45`; `init-skills.mjs:40`;
   `goal-handoff.md:22-24`).
10. **Cut prose by about 50%.** Move routing to data, reporting to a script, adoption to
    migrations. Also fix the `.agents`/`.claude` drift by symlinking or by a
    `--sync-mirror` check, and wire the friction→`retro` step into consolidation.

### Candidates for converting prose rules into deterministic CLI checks

These assume a small `sdlc` CLI (Node, alongside `init-skills.mjs`) plus git hooks. The
"source" column is where the prose rule lives today.

| Check | Source prose |
|---|---|
| `sdlc doctor`: deps present (existing), OpenSpec CLI, git remote, tracker config, agent-skills block in CLAUDE/AGENTS, non-empty `docs/agents/issue-tracker.md` and `domain.md`, GLOSSARY layout, `.agents`/`.claude` mirror parity | `init.md:9-22,68-75` |
| `sdlc doctor --frontend`, run automatically when the diff touches UI paths | `init.md:82-89` |
| `sdlc session init`: atomic session-name and `MNN` allocation (lockfile or tracker), writes `session.json` with the full tuple, refuses an existing name | `session-workspace.md:53-60,100-106` |
| `sdlc state validate`: schema check; every tuple field resolved; `changeId` ∈ {id, `not-created`, `none`}; state ∈ the five states; `awaiting-human` carries a human-only-test reason enum | `SKILL.md:70-72,83-103`; `session-workspace.md:100-106` |
| `sdlc phase advance <n>`: refuses unless the phase's gate predicates pass; enforces monotonic `mainPhase`; updates PLAN checkboxes; renders the report | `session-workspace.md:149-154`; `reporting.md:29-35` |
| Phase 0 predicate: intake exists with no `hypothesis` or `unresolved` rows; VISION exists; challenge record = `pass`; (if orientation is enabled) N tickets `Status: resolved` with a non-empty `## Comments` | `orient.md:50-56` |
| Intake freeze: store a content hash at Phase 0 pass; fail if the file changes later | `session-workspace.md:116-118` |
| Phase 1 predicate: `openspec status --change <id> --json` shows all artifacts done or skipped; every milestone in PLAN has an issue path and change ID; every task line in `tasks.md` has a proof clause | `plan.md:37-39` |
| `GOAL.md` ≤ 150 lines, no `<placeholder>` left | `goal-handoff.md:20-22` |
| VISION frozen: `Status: frozen` and a timestamp before any Phase 3 commit; hash locked thereafter, and any diff to it outside a recorded breach fails | `review-plan.md:33-36`; `SKILL.md:198-206` |
| `openspec/specs/**` unchanged in `fixedPoint..HEAD` unless `mainPhase==5` and the commit is a sync; `openspec/changes/archive/**` never modified, only added | `SKILL.md:210-216` |
| Milestone Phase 3 gate: zero `- [ ]` in the change's `tasks.md`; latest ledger rows for the milestone all exit 0 and valid | `deliver.md:29-31` |
| `sdlc run-proof -- <cmd>`: executes, captures exit code, duration, output hash and HEAD/dirty hash, then appends the ledger row (no hand-typed rows) | `session-workspace.md:123-134`; `deliver.md:17-19` |
| Ledger invalidation: mark rows invalid when files they cover changed after the row's HEAD | `session-workspace.md:133-134` |
| Main Phase 4 candidate capture: `sdlc snapshot` writes `fixedPoint...HEAD` + staged + unstaged + untracked as a patch with a hash; reviewers receive the path | `verify.md:24-26`; `dependency-overlays.md:183-189` |
| Review result records: structured findings (axis, severity, disposition, owner, trigger); the gate fails on any open `blocking` finding or a deferral missing owner/reason/trigger | `review-plan.md:22-26,38-44`; `consolidate.md:13-14` |
| Phase 5 predicate: `openspec validate --specs` exit 0; the change is under `archive/`; `changeId=none`; `git status` clean; `git rev-parse @{u}` == HEAD | `consolidate.md:22-24` |
| `sdlc checkpoint`: checks policy (`ask` needs a recorded approval), secret scan (e.g. gitleaks) on the staged diff, staged paths ⊆ allowed scope, non-empty commit, push, record | `SKILL.md:151-177` |
| Pre-push hook: reject force push; reject pushes to protected or default branches | `SKILL.md:158` |
| Bound worktree guard: commands and hook refuse when `git rev-parse --show-toplevel` or the branch ≠ `session.json` | `session-workspace.md:23-24`; `coordination.md:20-26` |
| Single-writer lease: `session.lock` holding owner, host, PID or agent ID, and expiry, required for writes to shared artifacts | `session-workspace.md:156-159` |
| No prototype code on the delivery branch at Phase 5: path or marker grep (prototype naming convention) | `dependency-overlays.md:150-152` |
| Report renderer: `sdlc report` fills `REPORT.html` from `session.json` and fails on any remaining `{{token}}` | `reporting.md:29-37` |
| Bookkeeping vs semantic: path allowlist (ledger, issue logs, PLAN projection) vs semantic paths (VISION, specs, code, tests) decides whether a write invalidates review | `verify.md:56-67` |
| Overlay drift check: hash or version-pin each overridden dependency's `SKILL.md`; `doctor` warns when an upstream update changes a file an overlay depends on | `dependency-overlays.md` (all) |
| Phase-reference load budget: a lint that fails if any reference file exceeds N lines, or if SKILL.md duplicates the tuple or other canonical blocks | §11 |
| Parallel env: a reference `setup-worktree`/`cleanup-worktree` implementation, plus a port/slot allocator with an atomic lock file | `parallel-development/SKILL.md:32-38,80-81,164-191` |
