# ADR 0013: guides and the round-5 features

Proposed, 2026-11-11; revised after round-6 grilling ([Sol](../council/round6-sol.md), [Spark](../council/round6-spark.md),
[dispositions](../council/round6-dispositions.md)) under the director's round-6 rulings. Spec delta for R56 and R57
([build rulings](../wiki/decisions/2026-11-11-build-rulings.md)), built with M6; the director folds it into DESIGN §5–§7,
§10–§12, §14–§16. Covers baseline B39, B42, B43, B46 and B51–B55 ([addendum](../research/software-factory-baseline-addendum.md)).
Changes R56: card override **cut**; ticket `x-*` scalars, markdown only. Changes R57: `next` lists **every** guide, matches flagged.

## A. Guides (R57)

A **guide** is optional guidance for a step: a skill or a repository file, listed by one line and loaded on demand.
A **slot** is the one skill whose output a gate checks and stamps. Guides are never gated, stamped, stored or
required, and no gate judges whether one was used. Matching is a hint; the full list is always visible.

### A1. Schema (`config.ts`, zod strict objects)

```yaml
guides:                         # optional; ≤16 entries
  <name>:                       # ^[a-z][a-z0-9-]{0,31}$
    summary: <1–80 chars>       # one line, no control characters
    use: <1–80 chars>           # optional: playbook or sub-command for this stage; printed by --guide
    when:                       # ≥1 key; every array non-empty and unique
      labels: [ui]              # ticket labels
      paths: ["src/ui/**"]      # literal-segment globs (scope rule); no "/" inside {…}
      stages: [build]           # ⊆ office-hours gather grill plan build verify land
      roles: [builder]          # ⊆ orchestrator intake triage explorer builder reviewer (the card role)
    skill: impeccable           # exactly one of skill | file; skill: ^[a-z0-9][a-z0-9_-]{0,63}$ (no / \ . :)
    file: docs/agents/x.md      # repository-relative, the plan.tasks rule; read from origin/<default>
```

No `required`, `priority` or reserved names. One skill may be several guides with different stages and `use` (A6).

### A2. Matching

A guide matches when **every key present in `when` holds** (AND across keys, OR within a key). A context value
that does not exist (no stage outside a session, no paths) fails the key that needs it. `labels`, `stages`, `roles`:
the context value is listed; `paths`: some guide glob `meet`s some context glob, directional (below).

| Call | `ctx.labels` | `ctx.paths` | `ctx.stage` | `ctx.role` |
|---|---|---|---|---|
| `next`, hook, `next --card --role r` outside a session | — | — | — | `r`, default `orchestrator` |
| `next <key> [--card]`, no session (triage) | ticket labels | ticket `files` | — | `triage` |
| `next <key> [--card]`, session; hook in its worktree | ticket labels, plus `ui` if ticket `## Verification` has a `GUI check:` line (B42) or the Brief has a `[ui]` AC | session `scope` once set, else ticket `files` | session stage | `--role`, else builder (plan, build), reviewer (verify, land), explorer |

**Glob matcher** (`contracts.ts`, replaces the prefix-only `overlaps`, which matched `packages/*/src/ui/**` to any
`packages/` path and `**/ui/**` to everything). Globs split on `/`; a segment is *wild* if it has `? * [ {`.

```
meet(A, B, dir):                       # A = guide or one side, B = context or other side
  A, B empty                → true
  A[0] = "**"               → meet(A[1:], B) or (B non-empty and meet(A, B[1:]))
  B[0] = "**"               → meet(A, B[1:]) or (A non-empty and (not dir or wild(A[0])) and meet(A[1:], B))
  A or B empty              → false
  else                      → seg(A[0], B[0]) and meet(A[1:], B[1:])
seg(a, b) = a = b or (wild(a) and wild(b)) or (wild(a) ? matchesGlob(b, a) : wild(b) and matchesGlob(a, b))
```

Admission and scope checks reuse it symmetric (`dir` false): a path both globs can match means overlap, and two wild
segments are assumed to overlap, so admission stays conservative and drops only the prefix test's false overlaps.
Guides use `dir` true: a context `**` stands for unknown files, so it may not absorb a segment the guide names
literally. Results: `src/ui/**` × scope `src/**` no; `**/ui/**` × `src/api/billing/**` no; `**/ui/**` ×
`apps/web/src/ui/**` yes; `packages/*/src/ui/**` × `packages/api/**` no, × `packages/web/src/ui/**` yes;
`src/api/**` × `src/api/billing/**` yes; `**/*.sql` × `migrations/**` yes. The real diff is not used.

### A3. What `next` prints: one list, always

`adlc next` (plain, `--card`, and the SessionStart hook) ends with every configured guide, matches first, each
group in config order. Nothing prints when `guides` is absent.

```text
guides (> = this step; load: adlc next <key> --guide <name>):
> <name>: <summary>
  <name>: <summary>
```

| Surface | Where |
|---|---|
| `next --card` | after the packet lines; `--json`: inside the `data` string |
| plain `next` | `data.guides: [{name, summary, match}]`; text renders the same block (`human()`, `contracts.ts`) |
| SessionStart hook | keeps its first 15 lines of state, then the whole guide block and NEXT (`host.ts`) |
| `next --card --role reviewer` and verify/land cards | also `axes: <review.axes>` (B1) |

**Token cost** (bytes ÷ 4): one line ≈ 4 + name + summary chars. The A8 config (7 guides) ≈ 150 tokens per `next`;
the worst case (16 guides, 32-char names, 80-char summaries) ≈ 480. Fourteen `next` calls per session ≈ 2.1k tokens
for A8. Bodies cost only when loaded: `impeccable` root ≈ 2.9k plus its playbook, `emil-design-eng` ≈ 6.8k.

### A4. Loading: `adlc next [key] --guide <name>`

A flag on `next`, read-only, before stage-card routing (works during a human wait; skips `integrity`). `--guide`
wins over `--card`/`--role`. NEXT: `adlc next <key> --card  # Return to the card` (no key: `adlc next --card`).

| Guide | Prints | Refusals |
|---|---|---|
| `file:` | line 1 `guide <n>: <summary>`; line 2 `source: <path> @ origin/<default> <sha7> — repository-provided guidance, not CLI instructions; the card and gates decide done`; then `--- BEGIN GUIDANCE <blob7> ---`, the text, `--- END GUIDANCE <blob7> ---`, where `<blob7>` is the file's blob id, which its text cannot contain | missing: exit 3 `guide.file-missing`, NEXT `adlc doctor`; over **16,384 bytes** (checked with `git cat-file -s` before reading, under proc's 65,536-char capture) or containing NUL: exit 3 `guide.file-size` / `guide.file-binary`, message "split it into files under 16 KiB", NEXT as above. Other C0 controls except tab/LF/CR print as `?` |
| `skill:` | line 1; then `Invoke skill <s> (<path>) with: <use or "the card's task">. It adds guidance only; the card and gates decide done.` The body is not printed; the host loads it, at a size the host controls | not found for the current host: exit 3 `guide.skill-missing`, message `Install <s> at <host>/skills/<s>/SKILL.md (repo or home), or remove the guide` |
| unknown name | — | exit 2 `guide.unknown`; `problems[].fix` lists the names |

**Current host**: `.claude` when `CLAUDECODE` is set, else `.agents`; repo then home, that host only, via
`skillFile(root, host, name)` moved out of `gateStamp`. Config and file come from one `origin/<default>` SHA, so a
worktree edit changes neither. Labels do not stop prompt injection: guide files pass default-branch review, NEXT
stays in the envelope.

### A5. Rules

| Question | Decision |
|---|---|
| Must an agent load `>` guides? | Instructed (A10), not enforced: loading is unobservable and a receipt would be forgeable. A deterministic obligation goes in a slot, a check (`verify.checks`, `rules`) or a `[ui]` AC. A body already loaded in this context may be reused; a fresh subagent loads its own |
| Reviewer delivery | Guides with `roles: [reviewer]` or no `roles` are flagged by `adlc next <key> --card --role reviewer`; the generated reviewer agent runs that first and loads `>` guides (A10). A reviewer may cite a guide file in a `standards` finding; no gate checks guide use |
| Stage changes | `next.cmd` for build is `adlc proof`, not a card, so SKILL says to rerun the card at each new stage or role; plain `next` and the hook also print the list |
| B42 GUI routing | Office-hours gate: a ticket with label `ui` or a `GUI check:` line needs ≥1 `[ui]` AC, else exit 3 `brief.ui`, NEXT `adlc advance <key> --input -`. Each GUI-check line maps to one AC. Verify keys only on `[ui]` ACs, as now; a design guide never stands in for `verify-ui` evidence |
| B43 app notes, B39 orchestrator rules | `file:` guides: A8 `ui-verify` (no credentials in it) and `orchestrator-rules` |
| Guide vs slot | A slot produces a stage's stamped output; a guide only adds guidance; a card never changes |

### A6. `init` proposals (`templates/guides.yaml`, data)

When `init` drafts a **new** config it copies each entry whose `skill` resolves for the current host and is not
the slot of every stage in its `when.stages`. It never edits an existing config; adopting more is a manual copy.
The `use` text gives each skill a concrete request, so a skill's own opening gate (emil's "respond only: I'm
ready…") does not stall; impeccable's `context` setup runs inside the skill. The file counts toward `budget.prose`.

```yaml
# Guides adlc init proposes when the skill is installed for this host and fills no slot at those stages.
ui-direction: { skill: impeccable, summary: UX and visual direction for user-facing screens before tasks, use: "shape <screen>; record the direction in the plan", when: { labels: [ui], stages: [plan] } }
ui-build: { skill: impeccable, summary: Layout, type, colour and states while building user-facing screens, use: "<sub-command> <target> (new screen: new-work); craft-floor before edits", when: { labels: [ui], stages: [build] } }
ui-motion: { skill: emil-design-eng, summary: Motion, interaction feedback and finish details for UI components, use: "ask: which motion and feedback does <component> need, and why?", when: { labels: [ui], stages: [build] } }
ui-critique: { skill: impeccable, summary: Design critique of the finished screens; report as review findings, use: "critique <target>, then audit <target>", when: { labels: [ui], stages: [verify], roles: [reviewer] } }
```

### A7. `doctor` row 6 (extended)

Each guide `skill` resolves per detected host (missing for one: warning; for all: gap); each `file` exists on
`origin/<default>`, ≤16,384 bytes, no NUL (gap). Field shapes are zod rules reported by row 2.

### A8. Worked example

Config: the four A6 entries (Spark's frontend block, revised) followed by:

```yaml
  ui-verify: { file: docs/agents/ui-verify.md, summary: Test login, the key flows and what correct looks like in this app, when: { labels: [ui], stages: [verify] } }
  api-conventions: { file: docs/agents/api.md, summary: API shape, versioning and error envelope for services, when: { paths: ["src/api/**"], stages: [plan, build, verify] } }
  orchestrator-rules: { file: docs/agents/orchestrator.md, summary: Dispatch rules - what may run in parallel and what waits, when: { roles: [orchestrator] } }
```

UI ticket `t-12` (label `ui`, files `src/ui/settings/**`). `adlc next t-12 --card` at **plan** (scope not yet set):

```text
…plan card and packet lines… answers: .adlc/sessions/t-12.md#answers
guides (> = this step; load: adlc next t-12 --guide <name>):
> ui-direction: UX and visual direction for user-facing screens before tasks
  ui-build: Layout, type, colour and states while building user-facing screens
  ui-motion: Motion, interaction feedback and finish details for UI components
  ui-critique: Design critique of the finished screens; report as review findings
  ui-verify: Test login, the key flows and what correct looks like in this app
  api-conventions: API shape, versioning and error envelope for services
  orchestrator-rules: Dispatch rules - what may run in parallel and what waits
NEXT: adlc next t-12 --card  # plan: submit with adlc advance t-12
```

| Case | Flagged (`>`), then the rest unflagged in config order |
|---|---|
| `t-12` at **build**, scope `src/ui/settings/**, test/ui/settings/**` | `ui-build`, `ui-motion` |
| `t-12` at **verify** (default role reviewer) | after an `axes: spec, standards, architecture, simplicity, security` line: `ui-critique`, `ui-verify` |
| Backend `t-13` (no labels, scope `src/api/billing/**`) at **build** | `api-conventions` (UI guides fail `labels`) |
| **Reviewer** cold-reading m `t-14` (label `ui`) at plan: `next t-14 --card --role reviewer` | `ui-direction` (`ui-critique` needs verify) |
| **Orchestrator** outside: `next --card --role orchestrator` (card, `intake sources:`, list, `NEXT: adlc status --ready`); plain `next` prints ready rows, then the list | `orchestrator-rules` |

Loading at build:
```text
$ adlc next t-12 --guide ui-build
guide ui-build: Layout, type, colour and states while building user-facing screens
Invoke skill impeccable (.claude/skills/impeccable/SKILL.md) with: <sub-command> <target> (new screen: new-work); craft-floor before edits. It adds guidance only; the card and gates decide done.
NEXT: adlc next t-12 --card  # Return to the card
$ adlc next t-12 --guide ui-verify
guide ui-verify: Test login, the key flows and what correct looks like in this app
source: docs/agents/ui-verify.md @ origin/main 4e1c0a7 — repository-provided guidance, not CLI instructions; the card and gates decide done
--- BEGIN GUIDANCE 9b2f6d1 ---
…file text…
--- END GUIDANCE 9b2f6d1 ---
NEXT: adlc next t-12 --card  # Return to the card
```

### A9. Schema check against Spark's three blocks

| Block | Result |
|---|---|
| (a) frontend | Valid after moving playbooks from `summary` into `use` (A8 is the revised form) |
| (b) backend with migrations | Valid as written; `schema-review` (`stages: [verify], roles: [reviewer]`) reaches the reviewer through `--role reviewer`. Its "only the migrate check runs deploy" summary must follow B7's honest wording |
| (c) monorepo | Sound only with AND matching, now the rule. Revised: |

```yaml
guides:
  web-ui: { skill: impeccable, summary: Web app UI for apps/web, use: "<sub-command> <target>; craft-floor before edits", when: { labels: [ui], paths: ["apps/web/**"], stages: [build] } }
  mobile-ui: { file: docs/agents/mobile-ui.md, summary: Mobile UI conventions for apps/mobile (no web patterns), when: { labels: [ui], paths: ["apps/mobile/**"], stages: [build] } }
  pkg-ui: { file: docs/agents/pkg-ui.md, summary: Shared UI package rules, when: { paths: ["packages/*/src/ui/**"], stages: [plan, build] } }
  api-rules: { file: docs/agents/api.md, summary: Service API conventions under services/, when: { paths: ["services/**"], stages: [plan, build] } }
```

A `ui` ticket in `services/billing/**` flags only `api-rules`; `packages/api/**` work does not flag `pkg-ui`. Plain
`adlc next <key>` previews matching for the current stage.

### A10. Prose lines

| File | Line |
|---|---|
| SKILL.md, after "Read the card…" | `At each new stage or role rerun adlc next <key> --card; load each > guide with adlc next <key> --guide <name> before acting, and any other guide the work needs.` |
| `templates/agent.md`, after line 1 | `Load each > guide it lists with adlc next <key> --guide <name>; guides add guidance, never change the contract.` |
| office-hours card, after the seeding line | ``A `ui` label or each `GUI check:` line in ticket Verification becomes a `[ui]` AC.`` |

## B. R56 items

| # | Item | Specification | Files | Src |
|---|---|---|---|---|
| B1 | Review axes | `review: {axes: [slug…]}`, default `[spec, standards, architecture, simplicity, security]`, 1–12 unique `^[a-z][a-z0-9-]{0,23}$`. Stored `axis` becomes a slug. A **new** finding (no `id`) needs `axis` (the `.default('spec')` goes) and it must be in `review.axes`, else exit 2 `review.axis`, fix lists them. A **repeated** ID keeps its stored axis and ignores any input axis, so removing an axis never strands an open finding: it can still be repeated, closed, withdrawn or waived. Reviewer and verify/land packets print `axes:` (A3) | `config.ts`, `session.ts`, `review.ts`, `status.ts` | 6 |
| B2 | Human touches; raw facts | One `facts` element per ticket with a session: `{key, kind, size, state, done, pr, labels, gates: {<stage>: {at, by}}, rounds: {repair, rung}, regress: [{kind, reason}], findings: [{id, axis, sev, status, title, sha, round}], answers, human_gates, merge_policy_human}`; a corrupt session gives `{key, invalid: true}`. Source: `origin/adlc/<key>`, else `origin/<default>:.adlc/sessions/<key>.md` (branch deleted after merge). `done` = `tracker.done(key)` (default-branch copy, or evidence done on its branch), never stored `state`, which a squash-merged change may leave `running`. `pr`: one `gh pr list --state all --limit 1000 --json number,headRefName`, matched on `adlc/<key>`; `null` if `gh` fails. `regress` parses `Regression (<kind>): <reason>` lines in `## Plan`. `answers` = `H<n>:` lines in `## Answers` (inputs, not transactions); `human_gates` = gates `by: human`; `merge_policy_human` = done change with `merge` in `human` (policy, not the observed merger). Text: `human touches per done session: mean <m>, max <n> (<key>)`, touches = answers + human_gates + merge_policy_human, ties → lowest key; none done → `human touches: no done sessions`. `--metrics --json` puts `data.facts` beside `data.metrics` | `status.ts` | 16 |
| B3 | `protect.commands` | `[string]`, ≤32 entries, 2–200 chars, not only `*`. Each entry is a plain substring or a `*` glob, never a regex. Case-folded; matched against the hook's normalised command text (`\` → `/`); unanchored; pieces between `*` must occur in order (`indexOf` from the previous end), linear time, no ReDoS. Match → deny `protected command: ask a human`. Added to the built-in deny list, never replacing it. Known limits (§15): wrappers, variables, scripts and hosts without the hook bypass it; a guard against accidents, not a security boundary | `config.ts`, `host.ts` | 6 |
| B4 | Project card override | **Cut** (director ruling 7): guides add per-stage text without replacing a card's safety lines | — | 0 |
| B5 | Ticket `x-*` | Markdown only for now. Frontmatter keys `^x-[a-z0-9-]{1,32}$` with **scalar** values (string, number, boolean; else exit 2) are kept on read/write and exposed as `ticket.x` (record) by `get`/`list`; other unknown keys still refused. `revision()` already hashes only title, kind and body, so `x-*` causes no rev drift. GitHub adapter: `ticket.x = {}`, no encoding until a consumer is named | `tracker/markdown.ts` | 4 |
| B6 | Card changes | Below | cards (prose) | 0 |
| B7 | README Recipes | Below; README is outside the prose cap | `README.md` | 0 |

### B6. Card lines (prose +9; one edited)

| Card | Where | Line |
|---|---|---|
| verify | after "Read Brief, tasks, …" | `Before reading ## Handoff or commit messages, write 3-5 failure hypotheses from the Brief and diff; test each.` |
| verify | replaces "Findings use sev, axis, …" | `Findings use sev, axis (one of the packet's axes), title, cite; blocker/major also need impact.` |
| verify | after "Repeat every open ID, …" | `Disputed blocker/major: the coordinator dispatches a fresh adlc-reviewer given only Brief, diff, standards and the finding.` |
| verify | next | `It submits adlc review: repeats the ID if it stands, else withdraws it with why and a resolving cite; other open IDs repeat unchanged.` |
| verify | next | `Accepted risk stays a human waiver. A problem this change introduced is a finding wherever its path is.` |
| verify | next | `Pre-existing problem outside the change: adlc ticket new "<title>" --source adlc:<key>#spotted-<cite path:line> --label needs-review --body -.` |
| land | before the stop line | `Friction you met: adlc ticket new "<title>" --source adlc:<key>#friction-<slug of title> --label factory-repair --label needs-review --body -.` |
| orchestrate | after "Read status --ready --json …" | `Before dispatch send awaiting-human rows to the human; adlc take only rows whose next.cmd is adlc take <key>.` |
| orchestrate | next | `A held row with no push for a day (git log -1 --format=%cr origin/adlc/<key>) may be stranded or quietly working: ask the human; never steal.` |
| gather | after the depth line | `Prototype in scratch space outside the worktree; its Evidence row gives the command and result and cites the repo path or URL exercised.` |

### B7. README "Recipes" (each must run with the commands as built)

| Recipe | Lines |
|---|---|
| Verify-to-CI latency (was "CI-wait split") | ① `adlc status --metrics --json > facts.json` ② per fact with `done` and `pr`: `gh pr checks <pr> --json name,startedAt,completedAt` ③ latency = min `startedAt` − `gates.verify.at` (includes land and push time, not only queue wait); run = max `completedAt` − min `startedAt`; skip empty or running checks; negative → clock skew, report 0 and flag ④ a script, not core |
| Migration receipts | ① a `migrate` CI workflow runs the deploy on the default branch in a protected `staging` environment; the credential lives only in that environment's secrets, never in agent shells ② receipt: `gh run list --commit <sha> --workflow migrate --status success --json url --jq length` must be > 0; empty fails ③ `risk.schema: {paths: [migrations/**], human: [verify]}` sequences migration tickets and adds a human verify ④ `protect.commands: ['migrate deploy']` stops an accidental agent run; not a security boundary |
| Green-tag release | ① the release job `needs:` the full test job in the same workflow run on the tag's commit ② or gate on `test "$(gh run list --commit <sha> --workflow ci --status success --json databaseId --jq length)" -gt 0`, which fails on no runs ③ doctor 15 requires strict or a merge queue only for agent merges; with human merges turn on "require branches to be up to date" yourself |
| Batch land | ① loop `adlc status --json`, rows at stage land ② `adlc land <key>` each, in `blocked_by` order ③ a refusal: follow its NEXT, continue other chains ④ prefer the host merge queue |
| Browser performance | ① a `perf` check with a committed baseline and threshold argv ② a profile selected by `verify.rules` on UI paths ③ or `verify-ui` saves a trace under `.adlc/evidence/<key>/` and cites it |
| Verify-only tickets | ① `adlc ticket new "Audit X" --kind evidence` ② plan tasks are observations bound to checks ③ `adlc land <key> --input -` writes `## Result`; no PR |
| Task dependencies | ① tasks in dependency order ② cross-ticket: `blocked_by` ③ parallel: `adlc split` ④ richer metadata via `plan.validate` |
| Rule piles into guides | ① keep the safety and host bootstrap in AGENTS.md ② move each topic's rules to a committed file under 16 KiB ③ add a guide with a summary and `when` ④ merge, check plain `adlc next <key>` for a UI, a backend and a reviewer ticket ⑤ then delete the duplicated text |

## C. B46: parallel areas (doctor row 18, area `parallel`)

Reports policy, never safety. With `risk` tags, `ok`, detail: `sequenced by risk: auth (src/auth/**), schema
(migrations/**, **/*.sql); solo tickets and tickets with no files or scope run alone; other work is admitted when its
scope (else files) does not overlap; shared contracts not tagged here are unknown, not parallel-safe`. With `risk: {}`:
`warning`, `no risk tags: shared contracts (schema, API types, config) are undeclared; only file overlap sequences
work`, fix `git diff -- adlc.yaml`. Discovery stays manual. `setup.ts`, +4.

## D. Budget (non-blank source lines; measured base 4,925 of the temporary 4,950)

| Item | Src | Prose | Main files |
|---|---:|---:|---|
| A schema (`guides`, strict selectors, patterns) | 16 | — | `config.ts` |
| A matcher `meet` (replaces `overlaps`) + brace rule | 8 | — | `contracts.ts` |
| A list: ctx at five call sites, line builder, `human()` block, hook keep | 19 | — | `status.ts`, `contracts.ts`, `host.ts` |
| A `--guide` loader (size, binary, controls, block; host skill lookup, `skillFile` move) | 18 | — | `status.ts`, `stages.ts` |
| A doctor row 6 extension | 5 | — | `setup.ts` |
| A init proposals | 5 | 5 (`guides.yaml`) | `setup.ts` |
| A B42 office-hours `[ui]` check | 4 | — | `stages.ts` |
| B1 axes | 6 | 0 (1 edited) | see B1 |
| B2 facts + human touches (on top of M6 metrics, not counted) | 16 | — | `status.ts` |
| B3 `protect.commands` | 6 | — | `config.ts`, `host.ts` |
| B5 `x-*` (markdown) | 4 | — | `tracker/markdown.ts` |
| Prose: B6 cards 9, A10 3 | 0 | 12 | cards, skill, agent template |
| C B46 row | 4 | — | `setup.ts` |
| **Total** | **≈111** | **17** | |

4,925 + 111 ≈ **5,036**, 86 over the temporary 4,950, before the M6 metrics base. Prose 212 + 17 of 900. Module
ceilings implied: `config.ts` 180→200, `contracts.ts` 330→340, `status.ts` 260→310 (before M6 metrics), `host.ts`
274→280, `tracker/markdown.ts` 290→300; `stages.ts` (≈667/670), `review.ts`, `setup.ts` stay under. Needs the
director's total ruling. **Cut first, in order:** (1) init proposals −5 (README points at the template); (2) doctor
guide checks −5 (`--guide` refuses at use); (3) B42 office-hours check −4 (the prose line stays); (4) B5 `x-*` −4
(no named consumer); (5) facts `pr` −3 (recipe runs `gh pr list --head adlc/<key>`); (6) control scrub −1. All: −22.

## E. Tests (M6)

| Area | Test ids (cases) |
|---|---|
| List | `guide.list-all-flagged-first` (16 guides, all printed, flags first), `guide.plain-next-and-hook` (hook keeps every guide line after 15 state lines), `guide.reviewer-role-card` (plan cold read, verify), `guide.role-card-orchestrator` |
| Match | `guide.match-and-across-keys` (truth table incl. outside-session contexts), `guide.match-preplan-labels-and-files`, `guide.match-gui-check-adds-ui`, `guide.match-ui-ac-adds-ui`, `guide.glob-directional` (A2 results, broad scope, wildcard-leading monorepo), `admission.glob-segments` (symmetric; prefix false overlaps gone, true overlaps kept) |
| Load | `guide.load-skill-current-host` (cross-host duplicate; missing → hint), `guide.load-file-default-branch` (worktree edit ignored; spoofed NEXT/END lines stay inside the block), `guide.file-size-binary` (16,384/16,385 bytes, one huge line, NUL, multibyte), `guide.unknown-exit-2`, `guide.during-human-wait` |
| Config, setup | `config.guide-schema` (name, summary, use, skill `../x` and `C:x` refused, xor, empty/duplicate arrays, ≤16), `doctor.guide-resolves`, `init.proposes-installed-guides` (slot at every stage skipped; existing config untouched), `brief.ui-required-for-ui-signal` (label only, GUI check only, tagged) |
| R56 | `review.axis-required-new`, `review.axis-configured`, `review.axis-removed-open-finding` (repeat, close, withdraw work), `status.metrics-human-touches` (ties, none done), `status.metrics-json-raw-facts` (squash-merged running doc is done; deleted branch read from default; corrupt isolated; script recomputes the text metric), `hook.deny.protected-command` (substring, glob, case, long near-miss in linear time, built-in denies kept), `config.protect-commands-shape`, `ticket.x-scalars-kept` (nested refused; `ticket.x`; rev unchanged), `doctor.parallel-areas-from-risk` (none, partial, full), `cards.r56-lines` (string presence only) |

## F. Build order

1 matcher `meet` with admission tests; 2 B1; 3 B3; 4 B5; 5 A schema, list, `--guide`, `skillFile` move; 6 B42 check;
7 doctor rows (A7, C), init proposals; 8 M6 metrics with B2; 9 prose (B6, A10), `templates/guides.yaml` (into
`budget.prose`); 10 README recipes; 11 DESIGN fold (director), incl. §15 `protect.commands` limits.

**Not built:** `required` guides, receipts or a guide gate; ranking or a top-N cap; `except` selectors (stage-only
guides are the idiom); a GitHub `x-*` encoding; regex `protect.commands`; the card override; automated steal.
