# ADR 0013: guides and the round-5 features

Proposed, 2026-11-11. Spec delta for rulings R56 and R57 ([build rulings](../wiki/decisions/2026-11-11-build-rulings.md)),
built with M6; the director folds it into DESIGN §5–§7, §10–§12, §14, §16. Covers baseline B39, B42, B43, B46 and the
owner's B51–B55 ([addendum](../research/software-factory-baseline-addendum.md)).

**Budget.** Source is 4,925 of a temporary 4,950 (ADR 0012); this adds ≈76, so it needs the simplification pass or §F.
Each item reuses a mechanism: admission's path rule, the gate-stamp skill lookup, reads from `origin/<default>`.

## A. Guides (R57)

A **guide** is optional guidance for a step: a skill or a project file, named in the card packet by one line and
loaded by the agent on demand. A **slot** is the one skill whose output a gate checks and stamps. Guides are never
gated, stamped or stored.

### A1. Schema (`config.ts`)

```yaml
guides:                     # optional; ≤16 entries; name: lowercase slug, not `all`
  <name>:
    summary: <one line, 1–80 chars, no newline>
    when:                   # ≥1 key; an omitted key does not constrain
      labels: [ui]          # topic: any ticket label matches
      paths: ["src/ui/**"]  # topic: any glob overlaps the session paths; each glob needs a literal segment
      stages: [build]       # phase: ⊆ the seven lifecycle stages
      roles: [builder]      # phase: ⊆ orchestrator intake triage explorer builder reviewer
    skill: impeccable       # exactly one of skill | file
    file: docs/agents/x.md  # repository-relative (same rule as plan.tasks), read from origin/<default>
```

### A2. Matching (one rule for every stage)

```
topic  = (no labels and no paths) or (labels ∩ ctx.labels ≠ ∅) or overlaps(ctx.paths, paths)
phase  = (no stages or ctx.stage ∈ stages) and (no roles or ctx.role ∈ roles)
match  = topic and phase
```

| Context | `ctx.paths` | `ctx.labels` | `ctx.stage` / `ctx.role` |
|---|---|---|---|
| Stage card (`next <key> --card`) | session `scope` once set, else ticket `files` (the admission rule, §3) | ticket labels, plus `ui` when the Brief has a `[ui]` AC | session stage / card role (default by stage, or `--role`) |
| Triage card (`next <key> --card`, no session) | ticket `files` | ticket labels | none / `triage` |
| Role card (`next --card --role r`, outside) | none | none | none / `r` |

`overlaps` is the existing glob-prefix test in `contracts.ts` (now exported). The real diff is not used: build enforces
product paths ⊆ scope, so scope is a superset with no git call; it may list an extra guide, never miss one.

### A3. What `next` prints (packet tail, after the existing packet lines)

- `guide <name>: <summary>` for the first **5** matches in config order.
- One line `other guides: <n1>, <n2>, … (adlc next --guide <name>)` naming every other guide, overflow included.
  Names only: this is the menu (B53). Omitted when there are none; nothing prints when `guides` is empty.
- With `--json` the card is `data` (a string), so the same lines arrive in the envelope; no second shape.
- Plain `next` (no `--card`) and the SessionStart hook print no guides.

**Load on demand:** `adlc next [key] --guide <name>` (a flag on `next`, not a 20th command; works in or out of a
session). Line 1 is always `guide <name>: <summary>`. Then:

| Guide | Prints | Refusal |
|---|---|---|
| `skill:` | `Invoke skill <s> (<resolved path>) for this guidance; the card's contract still decides done.` The body is not printed: the host loads skills itself | Skill not installed → exit 3 `guide.skill-missing`, NEXT `npx skills add <s>` |
| `file:` | The file text verbatim from `origin/<default>` (a worktree edit cannot change it) | Missing → exit 3 `guide.file-missing`, NEXT `adlc doctor` |
| unknown name | — | exit 2 `guide.unknown`; `problems[].fix` lists the names |

NEXT is `adlc next --card  # Return to the card`.
### A4. Rules around guides

| Question | Decision |
|---|---|
| Must the agent load matched guides? | Yes, by instruction (SKILL line, §A9): every `guide` line before acting; a menu name only when the work needs it |
| `required` flag | **Not built.** Loading is unobservable; a "loaded" receipt would be self-reported and forgeable. Deterministic forms already exist: put the method in the stage's **slot** (gate-stamped hash), its output in a **check** (`verify.checks` + `rules`, a proof row), or a `[ui]` AC (screenshot coverage). A reviewer guide (`roles` omitted or `reviewer`) appears in the verify packet, so the J gate judges against it (`standards` axis, cite the guide file). No new state |
| Guide vs slot | A slot produces the stage's required output and is stamped. A guide only adds guidance. `init` never proposes a guide for a skill that fills a slot |
| Guide vs card override (B4) | Packet lines are generated after the card text, so an override cannot drop them; a guide never edits a card |
| B39 orchestrator rules | A guide with `when: {roles: [orchestrator]}` and a `file:`; no `rules:` key |
| B42 GUI routing | The verify gate keys only on `[ui]` ACs (one source of truth). Office-hours card line: a `ui` label or a ticket GUI check becomes a `[ui]` AC; that AC then adds `ui` to `ctx.labels` |
| B43 app GUI notes | A `file:` guide with `labels: [ui], stages: [verify]` (worked example) |
| Token economy | Summary ≤80 chars and one line (schema); ≤5 `guide` lines + 1 menu line per packet (packet stays ≤40 lines); ≤16 guides; bodies only via `--guide`; doctor warns on a guide file over 150 non-blank lines |

### A5. `init` proposals (data, not code)

`templates/guides.yaml` (shipped data; summaries count as agent prose) maps a skill name to a proposed guide. `init`
adds `guides.<skill>` with `skill: <skill>` for each entry whose skill resolves (the gate-stamp lookup:
`.claude`/`.agents` × repo/home) and is not a slot value. Adding a skill is a data edit.

```yaml
# Guides adlc init proposes when the skill is installed and fills no slot. Edit to add one.
impeccable: { summary: Layout, hierarchy, type, colour and states for user-facing screens, when: { labels: [ui], stages: [plan, build, verify] } }
emil-design-eng: { summary: Motion, interaction feedback and finish details for UI components, when: { labels: [ui], stages: [build] } }
tdd: { summary: Red-green-refactor loop for each task's tests, when: { stages: [build], roles: [builder] } }
```

### A6. `doctor`

Row 6 also resolves each guide `skill` and each `file` on `origin/<default>` (gap if missing; warning over 150
lines). Summary cap, slug, skill-xor-file, literal globs and relative path are zod rules, reported by row 2.

### A7. Worked example

```yaml
guides:
  ui-design:
    summary: Layout, hierarchy, type, colour and states for user-facing screens
    when: { labels: [ui], paths: ["src/ui/**"], stages: [plan, build, verify] }
    skill: impeccable
  ui-polish:
    summary: Motion, interaction feedback and finish details for UI components
    when: { labels: [ui], paths: ["src/ui/**"], stages: [build] }
    skill: emil-design-eng
  ui-verify:
    summary: Test login, the key flows and what correct looks like in this app
    when: { labels: [ui], stages: [verify] }
    file: docs/agents/ui-verify.md
  orchestrator-rules:
    summary: This repo's dispatch rules - what may run in parallel and what waits
    when: { roles: [orchestrator] }
    file: docs/agents/orchestrator.md
```

UI ticket `t-12` (label `ui`, scope `src/ui/settings/**`) at build: `adlc next t-12 --card` prints the build card, then:

```text
key: t-12
stage: build
size: s
slot: builtin
role: builder; rung: 0; model: sonnet; effort: medium
session: .adlc/sessions/t-12.md
tasks: openspec/changes/t-12/tasks.md
scope: src/ui/settings/**, test/ui/settings/**
findings: 
answers: .adlc/sessions/t-12.md#answers
guide ui-design: Layout, hierarchy, type, colour and states for user-facing screens
guide ui-polish: Motion, interaction feedback and finish details for UI components
other guides: ui-verify, orchestrator-rules (adlc next --guide <name>)
NEXT: adlc proof t-12  # build: submit with adlc advance t-12
```

`--json`: `{"ok":true,"code":0,"data":"Implement and prove…\nguide ui-design: …\nother guides: …","next":{…}}`.
At verify the same ticket lists `ui-design` and `ui-verify`, with `ui-polish, orchestrator-rules` in the menu.

Backend `t-13` (no labels, scope `src/api/billing/**`) at build: the ten packet lines, then only `other guides:
ui-design, ui-polish, ui-verify, orchestrator-rules (adlc next --guide <name>)`.

Orchestrator outside a session, `adlc next --card --role orchestrator`: the orchestrate card, then

```text
intake sources: 
guide orchestrator-rules: This repo's dispatch rules - what may run in parallel and what waits
other guides: ui-design, ui-polish, ui-verify (adlc next --guide <name>)
NEXT: adlc status --ready  # Choose work
```

`adlc next --guide ui-verify` prints `guide ui-verify: Test login, …` then the file; `adlc next --guide ui-design`
prints `guide ui-design: …` then `Invoke skill impeccable (.claude/skills/impeccable/SKILL.md) for this guidance; the
card's contract still decides done.`

### A8. Lines, files, tests

| Part | File (kind) | Src | Prose |
|---|---|---|---|
| Schema, refinements; `skillFile(root, name)` moved from `gateStamp` | `config.ts` (core/schema), `stages.ts` | +18 / −5 | — |
| `guideLines(config, ctx)`, three call sites, `--guide` | `status.ts` (core) | +24 | — |
| Doctor row 6 extension; init proposals | `setup.ts` (core) | +8 | — |
| Proposal data; SKILL and office-hours lines (§A9) | `templates/guides.yaml` (template), skill, card | — | 4 + 2 |

Tests (M6): `guide.packet-lists-matching`, `guide.menu-names-only`, `guide.cap-five-overflow-to-menu`,
`guide.paths-scope-else-files`, `guide.ui-ac-adds-ui-label`, `guide.role-card-orchestrator`, `guide.load-skill-path`,
`guide.load-file-from-default-branch`, `guide.unknown-exit-2`, `config.guide-schema` (summary cap, skill xor file,
literal globs, ≤16), `doctor.guide-resolves`, `init.proposes-installed-guides` (skips slot skills).

### A9. Prose lines

SKILL.md after "Read the card…": `Load each packet guide line with adlc next --guide <name> before acting; load an
other-guides name only when the work needs it.` Office-hours card after the seeding line: ``A `ui` label or a GUI
check in ticket Verification becomes a `[ui]` AC.``

## B. R56 items

| # | Item | Specification | Files (kind) | Src | Tests |
|---|---|---|---|---|---|
| B1 | Review axes | `review: {axes: [slug…]}`, default `[spec, standards, architecture, simplicity, security]`, ≥1. Stored finding `axis` becomes a slug (`^[a-z][a-z0-9-]*$`), so removing an axis from config never invalidates a session. Review input: `axis` **required** (drop the `.default('spec')`); `adlc review` refuses an axis outside `review.axes` with exit 2 `review.axis`, fix lists the axes. §7 contract: `axis` ∈ `review.axes` | `config.ts` (schema), `session.ts`, `review.ts` (core), verify card (edited line, §B6) | +5 | `review.axis-required`, `review.axis-architecture-default`, `review.axis-configured` (custom accepted, unlisted refused, stored survives removal) |
| B2 | Human touches; raw facts | M6 metrics build one `facts` array from the loaded session docs, one element per session: `{key, kind, size, state, labels, gates, rounds, findings: [{id, stage, axis, sev, status}], answers, human_gates, merged_by_human}`, stored or counted values only. `answers` = `H<n>:` lines in `## Answers`; `human_gates` = gates with `by: human`; `merged_by_human` = done change ticket with `merge` ∈ `human`. Text: `human touches per done session: mean <m>, max <n> (<key>)`, touches = sum of the three. `--metrics --json`: `data.facts` beside `data.metrics`; new metrics are scripts over `data.facts` | `status.ts` (core) | +8 | `status.metrics-human-touches`, `status.metrics-json-raw-facts` (a test script recomputes the text metric from facts) |
| B3 | `protect.commands` | `protect.commands: [regex]`, default `[]`; zod compiles each (`new RegExp(s, 'i')`), bad → exit 2. PreToolUse shell branch denies a match: `protected command: ask a human`. Same fence caveat as the deny list (§15) | `config.ts`, `host.ts` (core) | +4 | `hook.deny.protected-command`, `config.protect-commands-bad-regex` |
| B4 | Project card override | `cardText(name, git)` reads `.adlc/cards/<name>.md` from `origin/<default>` (like `adlc.yaml`; a worktree edit is ignored), else the packaged card. The gate stamp hashes what was printed, so the stamp names the override. Doctor row 19 (warning, area `codebase`): `card override .adlc/cards/<n>.md replaces the packaged card; compare it after each adlc upgrade` | `stages.ts`, `setup.ts` (core) | +6 | `card.project-override-wins`, `card.override-default-branch-only`, `doctor.card-override-warns`, `gate.skill-stamp-override` |
| B5 | Ticket `x-*` | Markdown: frontmatter keys `x-*` are kept on read/write and ignored; other unknown keys still refused. GitHub: body lines `x-<slug>: <value>` parsed into the same keys and re-emitted. `revision()` ignores them (no rev drift). No `ticket edit` flag: humans and tools write them | `tracker/markdown.ts`, `tracker/github.ts` (core) | +5 | `ticket.x-keys-kept-and-ignored`, `tracker.github.x-lines-roundtrip` |
| B6 | Five card changes | Exact lines below | cards (prose) | 0 | `cards.r56-lines` (string presence) + `test:cards` scenarios |
| B7 | README Recipes | Below; README is outside the prose cap | `README.md` (docs) | 0 | — |

### B6. Card lines (prose +7; one edited)

| Card | Where | Line |
|---|---|---|
| verify | after "Read Brief, tasks, …" | `Before reading ## Handoff or commit messages, write 3-5 failure hypotheses from the Brief and diff; test each.` |
| verify | replaces "Findings use sev, axis, title, cite; …" | `Findings use sev, axis (review.axes, default spec, standards, architecture, simplicity, security), title, cite; blocker/major also need impact.` |
| verify | after "Repeat every open ID, …" | `A disputed blocker/major goes to one fresh reviewer subagent given only the finding and its cite; follow its verdict.` |
| verify | same place | `Out-of-scope finding: adlc ticket new "<title>" --source adlc:<key>#spotted-<n> --label needs-review --body -; an in-scope blocker/major stays a finding.` |
| land | before the stop line | `Friction you met: adlc ticket new "<title>" --source adlc:<key>#friction-<n> --label factory-repair --label needs-review --body -.` |
| orchestrate | after "Read status --ready --json …" | `Before dispatch, read every status --json row: send awaiting-human rows to the human; adlc take released sessions.` |
| orchestrate | same place | `A held session with no new commit for a day is stranded: list it for the human as adlc take <key> --steal.` |
| gather | after the depth line | `Prototype an uncertainty in scratch space outside the worktree; record what it showed as an Evidence row citing the path or URL it exercised.` |

### B7. README "Recipes" (one heading each; lines summarised by ①②③…)

| Recipe | Lines |
|---|---|
| CI-wait split | ① `adlc status --metrics --json > facts.json` ② per merged key: `gh pr checks <n> --json startedAt,completedAt` ③ wait = CI start − verify gate `at`; run = completed − started ④ a script, not core: the CLI writes nothing after the PR |
| Migration receipts | ① check `migrate: {run: [npx, prisma, migrate, deploy], env: ready, machines: [staging]}` ② `protect.commands: ['prisma\s+migrate\s+deploy']` so only the check runs it ③ `risk.schema: {paths: [migrations/**], human: [verify]}` ④ the proof row (argv, exit, sha, machine, epoch) is the receipt |
| Green-tag release | ① release job `needs:` the full profile on the tagged sha ② or check `gh run list --commit <sha> --workflow ci --status success` ③ doctor 15 (strict or merge queue) makes each default-branch head tested |
| Batch land | ① loop `adlc status --json`, rows at stage land ② `adlc land <key>` each, in `blocked_by` order ③ a refusal: follow its NEXT, continue other chains ④ prefer the host merge queue: it batches and re-tests the combined head |
| Browser performance | ① a `perf` check (any timing/heap tool) with a committed baseline and threshold argv ② a profile selected by `verify.rules` on UI paths ③ or `verify-ui` saves a trace under `.adlc/evidence/<key>/` and cites it |
| Verify-only tickets | ① `adlc ticket new "Audit X" --kind evidence` ② plan tasks are observations bound to checks; product diff stays empty ③ `adlc land <key> --input -` writes `## Result`; no PR |
| Task dependencies | ① list tasks in dependency order; build runs them in order ② cross-ticket order: `blocked_by` ③ parallel work: `adlc split` into child tickets ④ a planner may validate richer metadata via `plan.validate` |

## C. B46: parallel-safe areas (doctor row 18, area `parallel`)

Derived from `risk` (the admission rule: two sessions touching one tag's paths never run together) and the `solo`
label. Prints one row: `ok`, detail `sequenced: auth (src/auth/**), schema (migrations/**, **/*.sql); solo tickets
run alone; all other paths run in parallel when ticket files do not overlap`. With `risk: {}`: `warning`, detail
`no risk tags: shared contracts (schema, API types, config) are undeclared; only ticket files sequence work`, fix
`git diff -- adlc.yaml`. `setup.ts` (core), +3 src. Test: `doctor.parallel-areas-from-risk` (with and without tags).

## D–E. Summary and build order

| Item | Src | Prose | Tests | Kind |
|---|---:|---:|---:|---|
| A Guides | 45 | 6 | 12 | core, schema, template, skill + card |
| B1 Review axes | 5 | 0 (1 edited) | 3 | core, schema, card |
| B2 Human touches + facts (delta on M6 metrics) | 8 | 0 | 2 | core |
| B3 `protect.commands` | 4 | 0 | 2 | core, schema |
| B4 Card override | 6 | 0 | 4 | core |
| B5 Ticket `x-*` | 5 | 0 | 2 | core |
| B6 Card changes | 0 | 7 | 1 | card |
| B7 README recipes | 0 | 0 (~30 README) | 0 | docs |
| C B46 doctor row | 3 | 0 | 1 | core |
| **Total** | **≈76** | **13** | **27** | |

Ceilings implied: `config.ts` 180→200, `status.ts` 260→290 before M6 metrics; the rest stay under their current
ceilings. Total ≈5,001 against 4,950: needs the director's ruling or the §F cuts.

Build order (minimises shared-file edits): 1 B1 axes; 2 B3 `protect.commands`; 3 B5 `x-*`; 4 B4 `cardText(name,
git)` and the `skillFile` move; 5 A schema, matcher, `--guide`; 6 doctor rows (A6, B4, C) and init proposals; 7 M6
metrics with B2; 8 prose (B6, A9) and `templates/guides.yaml`; 9 README recipes; 10 DESIGN fold (director): §5
`next --guide`, §6 keys, §7 packet and review contract, §10 rows 6/18/19, §11, §12 M6 ids, §14 B39/B42/B43/B46/B51–B55,
§16 rows for guides, card override and ticket `x-*`.

## F. Pushback (director to rule)

1. **Cut the card override (B4), −6 src.** Guides deliver its purpose (house rules per stage or role: a `file:` guide
   with `stages: [verify]`) by adding text, never replacing the safety lines a card carries, so there is no stale-
   override risk and no doctor warning to build. If kept, it must read from `origin/<default>` as specified, never
   the worktree, or an agent can rewrite its own instructions.
2. **Defer ticket `x-*` (B5), −5 src.** No consumer is named: its motivating case (`After:`) was itself ruled a
   recipe. If kept, build markdown only (−3) and leave GitHub body lines for when a consumer exists.
3. **No `required` guide** (§A4): enforcement belongs to slots, checks and the J gate, which already exist.
4. **"Human touches" counts inputs, not transactions** (Sol's objection): an `approve` with two `-m` counts two. The
   raw facts carry `answers`, `human_gates` and `merged_by_human` separately, so a transaction count is a script.
5. **`[ui]` routing stays prose** (§A4, B42): a code path from the `ui` label to `verify-ui` would duplicate the AC
   rule; the office-hours line converts the label once, and the gate keeps one trigger.
6. **Guides cost ≈45 src, twice the addendum's 20**: `--guide` loading, doctor and init proposals, all ruled in R57.
   If lines bind, drop init proposals (−4; the README lists the template) and the 150-line warning (−1).
