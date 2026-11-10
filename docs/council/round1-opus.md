# Council round 1: Opus proposal

Author: Opus 5.5 (medium). Written from the brief and `docs/research/*` only; no other council file was read.

## 1. Thesis

1. **Code runs the sequence, skills make the judgements, git holds the truth.** This is the one organizing idea.
2. A small TypeScript CLI, `adlc`, is the only writer of session state. It advances a session only when that stage's
   predicates pass, and every refusal prints the exact next command. Agents never have to remember the process.
3. A session is one ticket on one branch, `adlc/<key>`. Its state is one markdown file on that branch. Pushing the
   branch is both the checkpoint and the handoff, and a non-force `git push` is the compare-and-swap that makes claims
   and locks safe across machines. No server, no daemon, no database.
4. Every judgement (gathering, office hours, grilling, spec, build, review) is done by a third-party skill in a
   named **slot**. The CLI checks the slot's *output contract*, never the skill's internals, so swapping a skill is a
   one-line config change.
5. Agents see very little prose: one ~100-line skill, plus a ≤40-line stage card printed on demand by
   `adlc brief`. Instructions ship versioned with the code that enforces them.

## 2. Fork or build?

**Build from scratch in TypeScript, and port named ideas, not code.**

- **symphony-forge**: Python, 29k LOC plus 102k LOC of tests, a 179 KB skill, and bound to the author's stack
  (Autoreview pin, Mainline, starters). Forking it means deleting about 90% of it and still getting the wrong
  language. Its own ADR says 11 of 25 PRs fixed Forge itself. **Steal**: `next`, refusal-as-instruction, the
  Gain/Work/Harm bar as pure code, policy read from the base branch, hash-bound approval recorded by a host hook,
  bounded rounds with stuck detection, the deny hook, the `Question:` handoff, effort escalation on failure.
- **super-board**: bash + Python, GitHub Projects v2 as the database (GraphQL quota drove a custom client), 60 KB lane
  prose, locks on the local filesystem. **Steal**: the merge gate (scratch merge of the current base, rerun checks,
  `--match-head-commit`), exit codes as a protocol, refusing to run with no verify commands, dependency-sized waves
  ("an unreadable dependency is never free"), review memory with stable finding ids, the rebase-is-build-work rule.
- **sdlc-loop**: prose only, one session, one machine. **Steal**: the authority table, the human-only test, the
  correction rule, the vision-breach stop, the intake evidence matrix, the independent challenger, the decision loop.

A fork inherits its weight; the leanest union fits in under 3.5k lines of TypeScript (§14).

## 3. Stack and toolchain

- **Language/runtime**: TypeScript (erasable syntax only), ESM, Node `>=22.18`; develop on 24.
- **Toolchain**: Vite+ `vp` pinned at 1.5.x: `vp check` (oxlint + oxfmt + tsc), `vp test` (Vitest), `vp pack`
  (tsdown) building `dist/cli.js` with a `bin`. Fallback if `vp pack` misbehaves on Windows: tsdown + vitest + oxlint
  directly, with the same config.
- **CLI**: `node:util` `parseArgs` + a 40-line dispatcher; `execFileSync`/`spawn` (no shell) for git, gh, openspec, ssh.

**Libraries**: two, both bundled into `dist` by `vp pack`, so the published package has **zero runtime
dependencies**.

| Library | Why it earns its place |
|---|---|
| `yaml` 2.x (ISC, no deps) | Frontmatter and config are YAML. Its Document API keeps comments when `init`/`sync` edit `adlc.yaml`. Writing a YAML parser ourselves is not lean |
| `zod` 4 | One schema each for config, session frontmatter and review findings gives validation, error messages with paths, and `z.toJSONSchema` for editor autocompletion of `adlc.yaml`. A hand-rolled validator plus a hand-written JSON Schema would be two authorities |

**External tools**: required are git ≥ 2.40 and node. Optional, detected by `doctor`, and needed only when a feature
uses them: `gh` (GitHub tracker or land), `openspec` (default spec slot), `gitleaks` (otherwise built-in secret
regexes), `ssh` (remote envs).

Rejected: SQLite (git is the store), TOML (YAML is needed for frontmatter anyway), TOON (§5), any LLM SDK.

## 4. Domain model and glossary

| Term | Definition | Single writable authority |
|---|---|---|
| **Ticket** | A request in the human's words: problem, any acceptance hints, `blocked-by`, priority | The tracker (markdown files or GitHub issues). The CLI never rewrites a ticket's body |
| **Session** | One ticket through its whole lifecycle. Key = ticket key. One active session per ticket | `.adlc/sessions/<key>.md` on branch `adlc/<key>` |
| **Stage** | A position in the fixed lifecycle: `gather → office-hours → grill → plan → build → verify → land → done` | Session frontmatter `stage` (CLI only) |
| **State** | Liveness: `running`, `awaiting-human`, `blocked`, `paused`, `done`, `dropped` | Frontmatter `state` (CLI only) |
| **Gate** | A stage's exit: deterministic predicates (code) plus, where listed, an independent verdict and/or human approval | Code in `src/stages.ts`; results in frontmatter `gates.<stage>` |
| **Slot** | A named judgement step bound to a skill in config (`slots.grill: grilling`) | `adlc.yaml` |
| **Role** | Who does a step: `coordinator`, `explorer`, `builder`, `reviewer`, `challenger`. Has a model/effort ladder | `adlc.yaml` `roles` |
| **Card** | ≤40-line stage instructions shipped in the package and printed by `adlc brief` | `cards/<stage>.md` in this repo |
| **Brief** | The agreed interpretation of the ticket: problem, outcome, non-goals, AC1..n. It is office hours' output, and it is human-approved and hashed | Session body `## Brief` |
| **Evidence** | Claims about the codebase, each with a `path:line` citation and a status | Session body `## Evidence` |
| **Decision** | A grilling question with its answer, `by: human or agent`, and evidence | Session body `## Decisions` |
| **Spec** | The plan as an OpenSpec change (default slot), named with the session key | `openspec/changes/<key>/` |
| **Proof** | One recorded run of a real command: check, cmd, exit, sha, host, AC tags. Only the latest row per check is kept | Frontmatter `proof` (written only by `adlc proof`) |
| **Finding** | A reviewer finding scored Gain/Work/Harm 1-5. Code applies the bar | Frontmatter `findings` (written only by `adlc review`) |
| **Checkpoint** | A scoped, secret-scanned commit, pushed without force. Every stage change makes one | Git |
| **Lease** | `holder` + `until` in frontmatter. The session belongs to whoever pushed the lease last; expired leases can be taken | Frontmatter, made atomic by non-force push |
| **Handoff** | Checkpoint + lease released + `## Handoff` note (replaced each time, not appended) | Session file + git |
| **Environment** | A worktree plus derived env (slot, port base, compose project) on some host | Machine-local `.git/adlc/env/<key>.yaml`, derivable, never authoritative |
| **Subloop** | A bounded inner cycle: build task loop, review→build rounds, plan cold-read rounds | Counters in frontmatter `rounds` |
| **Profile** | A verification recipe: when it applies (globs, labels), the command, and which host labels can run it | `adlc.yaml` `verify.profiles` |
| **Human-only reason** | A closed enum that alone can set `awaiting-human` (§6) | Code |
| **Machine** | A host with an id and capability labels (`mac`, `gpu`, `docker`) | `~/.config/adlc/machine.yaml` (local only) |

Rule: a fact has one home. Every other place points to it. The CLI never copies a fact into a second file.

## 5. State and records

### Files

| File | Where | Format | Writer |
|---|---|---|---|
| `adlc.yaml` | repo root, default branch | YAML | human or `init`/`sync`. Workers are blocked by the deny hook. **Gates read it from `origin/<default>`**, so a branch cannot loosen its own gates |
| `.adlc/tickets/<key>.md` | default branch (markdown tracker only) | MD + frontmatter `{key, title, priority, blocked_by[], labels[], status: open\|done\|dropped}` | human / `adlc ticket new`. `status: done` is written by the session's own PR, so it lands atomically with the code |
| `.adlc/sessions/<key>.md` | branch `adlc/<key>`; merges into default with the PR as the permanent record | MD + frontmatter | frontmatter: CLI only (signed, see below). Body sections: the coordinator agent |
| `openspec/changes/<key>/**` | session branch; archived into `openspec/specs` before land | OpenSpec | spec slot skill + `openspec` CLI |
| `.git/adlc/` | each clone, machine-local, shared by worktrees | YAML | CLI: `env/<key>.yaml` (slot, ports, path), `lock/<key>` (local process mutex), `machine-slots` |
| `~/.config/adlc/machine.yaml` | user home | YAML | human: `{id, labels[], max_sessions}` |
| `AGENTS.md` managed block, `.claude/*`, `.codex/*`, `.agents/skills/adlc*` | repo | generated | `adlc sync` only. `doctor` reports drift by hash |

Nothing else. No events log, no roadmap JSON, no spotted-findings directory, no HTML reports. Below-bar findings stay
in the session file and merge with it.

### Session file (example)

```markdown
---
adlc: 1
key: t-7k2q                           # ticket: .adlc/tickets/t-7k2q.md or gh#42
branch: adlc/t-7k2q-login-rate-limit
base: main@4f1c2e0
stage: verify
state: running                        # reason/question set only with awaiting-human
mode: autonomous                      # autonomous | guided
size: s                               # xs|s|m|l, set at gather; scales card depth
risk: [auth]                          # from verify/land risk rules; drives human gates
holder: { who: laptop/claude-9f3a, until: 2026-11-11T16:40Z }
scope: [src/auth/**, test/auth/**]    # from plan; checkpoint and overlap checks use it
gates:
  gather: { at: 2026-11-11T13:02Z, sha: 9ab1c3d }
  office-hours: { brief: sha256:51e0..., by: human/hook, at: 2026-11-11T13:20Z }
  grill: { verdict: pass, by: challenger/opus-high, at: ... }
  plan: { verdict: pass, rounds: 1, at: ... }
  build: { at: ..., sha: 77c0e12 }
rounds: { plan: 1, review: 1, rung: 0 }
proof:
  - { check: unit, cmd: vp test test/auth, exit: 0, sha: 77c0e12, host: laptop, ac: [AC1, AC2], at: ... }
findings:
  - { id: R1, title: Limit keyed by IP only, gain: 4, work: 2, harm: 3, verdict: fix-now, status: fixed, at: 81d2aa0 }
sig: sha256:c03e...                   # hash of the frontmatter above, written by the CLI
---
## Brief       Problem / Outcome / Non-goals / AC1..ACn (Given-When-Then or checkable)
## Evidence    | claim | cite | status (verified, contradicts-brief, unverified) |
## Decisions   - D1 Q: ... A: ... by: agent, evidence: src/auth/login.ts:40
## Handoff   (latest note only)      ## Log   (CLI one-liners, last 30 kept)
```

`sig` is the honesty check. If an agent edits the frontmatter by hand, `sig` stops matching. Every command, and the
pre-commit hook, then refuses with `Next: adlc repair <key>`. `repair` re-derives what it can from git and asks the
human for the rest.

### Formats

- **Markdown + YAML frontmatter** for what humans and agents read (tickets, sessions): native to agents, diffs and
  merges well. **YAML** for config (comments; parser already needed). **JSON** only on the wire (`--json`).
- **TOON: no.** Our payloads are small and non-uniform, where TOON's own benchmarks show no gain over compact JSON.
  Agents must never author it, and the spec is still a working draft. Revisit only for a measured large tabular
  payload (`ls --all` over hundreds of sessions).

### Concurrency and multi-machine consistency

- **One branch per session** means two sessions never write the same file. Default-branch writes are only humans'
  ticket edits and merged PRs, so state never conflicts on main.
- **The claim is the push.** `adlc start` creates the branch with the session file and pushes `HEAD:refs/heads/adlc/<key>`
  without force. If the ref already exists, the push is rejected (non-fast-forward), which means someone else holds
  it: exit 5. Later state writes are commits on that branch. If another machine moved the remote branch, the push is
  rejected again: exit 5, `Next: adlc resume <key>`.
- **Lease**: `holder.until = now + behavior.lease_minutes`, renewed by every checkpoint. `adlc resume <key>` on another
  machine succeeds only if the lease has expired, was released by `handoff`, or the human passes `--take`. All of these
  are commits followed by a CAS push, so exactly one machine wins.
- **Within a machine**, `.git/adlc/lock/<key>` (O_EXCL create, with PID) serializes CLI processes. Subagents never
  write the session file; only the coordinator runs state-changing commands.
- **Global locks**, such as the merge lock, use the same primitive on a non-branch ref: push a commit to
  `refs/adlc/locks/merge`, and delete it afterwards. A stale lock older than `land.lock_minutes` may be broken; the
  break is logged.
- **Listing all sessions** costs one `git fetch origin '+refs/heads/adlc/*:refs/remotes/origin/adlc/*'`, plus
  `git show origin/adlc/<k>:.adlc/sessions/<k>.md` per branch. No checkout, and no API quota.
- **Handoff across machines**: `adlc handoff <key> [--for <label>] -m "<note>"` → checkpoint, `holder: null`,
  `want: <label>`, push. On machine B, `adlc resume <key>` → fetch, worktree, claim, `env up` if enabled, then print
  `next`. Proof rows record `host`, and a profile with `hosts: [mac]` can only be satisfied on a machine with the
  `mac` label. That is how "implement here, final-test there" becomes a gate, not a convention.

## 6. Lifecycle

```
ticket ─triage─▶ gather ▶ office-hours ▶ grill ▶ plan ▶ build ▶ verify ▶ land ▶ done
                    ▲          ▲           ▲       ▲        └─rounds─┘  │
                    └──────────┴─── material correction (regress) ──────┘
```

### Stages and gates

D = deterministic CLI predicate. J = judgement by an independent reviewer or challenger, run on a different
role/model from the author, with structured output scored in code. H = human.

| Stage | Slot (default skill) | Output | Gate |
|---|---|---|---|
| **triage** (ticket level) | `triage` (optional, cheap model) | ranked ready list | D: ticket open; every `blocked_by` is done on `origin/main` (unreadable means blocked); no live `adlc/<key>` branch; below the concurrency cap. J (optional): duplicate or too-big pre-flight |
| **gather** (information gathering, mandatory) | `gather` → `research` | `## Evidence`, `size` | D: ≥1 claim; every `path:line` cite exists at HEAD and the line number is in range; no `unverified` rows; `size` set. Any `contradicts-brief` row forces a Brief revision in office hours |
| **office-hours** (mandatory) | `office-hours` → `adlc-office-hours` (shipped, ~60 lines) | `## Brief` | D: Problem, Outcome, Non-goals and ≥1 `AC<n>` present, each AC observable (Given/When/Then, or contains a command/URL/value). **H: approval hash == sha256 of the current Brief.** Any later Brief edit voids it automatically (§6 corrections) |
| **grill** (mandatory) | `grill` → `grilling` | `## Decisions` | D: no `open` decisions; every agent-answered decision cites evidence that resolves; every human-only question was routed to `awaiting-human` and answered. J: challenger returns `pass` or exactly one mismatch, which goes back into grill (≤2 rounds) |
| **plan** | `spec` → `openspec-propose` | `openspec/changes/<key>`, `scope` | D: `openspec validate <key> --strict` exits 0; `status --json` `isPlanningComplete`; every AC id appears in `tasks.md`; every task names a proof check; `scope` declared and not overlapping another live session's scope unless the plan lists `after: <key>`. J: cold read by a reviewer, findings scored; no blocking finding; ≤`rounds.plan` rounds. H: only if `mode: guided` or `risk` intersects `behavior.human_plan_risk` |
| **build** | `build` → `tdd`; `debug` → `diagnosing-bugs` on a red proof | code + tests | D: no `- [ ]` left in `tasks.md`; latest proof for each check named in tasks has exit 0, with no change since its sha to files matching that profile; checkpoint pushed; all changed paths inside `scope` ∪ `.adlc/` ∪ `openspec/changes/<key>` |
| **verify** | `review` → `code-review`; `simplify` → `ponytail-review` (never blocks alone) | findings, proof | D: every selected profile (§11) is green and fresh; every AC has evidence (a proof row tagged with that AC, or a reviewer `ac-confirmed` entry with a cite); no open finding with verdict `block` or `fix-now`; `rounds.review` ≤ cap. J: code review by a reviewer whose model differs from the builder's |
| **land** | `archive` → `openspec-archive-change` | PR, merge | D: spec archived and `openspec validate --specs` passes; PR open with `Closes`; inside the merge lock: current base merged into a scratch worktree, required profiles rerun green, CI checks named in `land.checks` green, PR head == verified sha. H: if `land.merge: human`, or `risk` intersects `land.human_risk` |
| **done** | – | – | D: PR merged (gh) or the branch is an ancestor of `origin/main`; ticket closed; worktree removed if clean |

### Depth scales, stages never disappear

The three mandatory stages always run and always leave an artifact; their cards scale by `size`. For `xs`/`s`, office
hours is the agent drafting a Brief from ticket + evidence and asking one approve/edit question; for `m`/`l` it is a
real interview (problem, user, demand, narrowest wedge, non-goals). Grill on `xs` is a frontier of ≤3 questions.

**Batched office hours**: the human runs `adlc inbox` and approves N parked Briefs in one sitting. This is how many
sessions run without many interruptions. *Pushback on requirement 2*: a full interview for a typo fix is waste. The
requirement the need justifies is "nobody builds without an approved, evidence-backed Brief", and the gate enforces
exactly that.

### Subloops (all bounded by counters in frontmatter)

1. **Task loop** (build): next unchecked task → failing test → code → `adlc proof` → tick the box →
   `adlc checkpoint` at a task-group boundary. A red proof twice on the same check bumps `rung` (model/effort
   escalation, §8).
2. **Review loop** (verify→build): `fix-now` findings send the session back to build. Round 2 re-grades only prior
   findings plus new `block`s ("review remembers" via stable `R<n>` ids). The same blocking id open after 2 rounds
   means `awaiting-human(reason: stuck)` with options `more | split | accept --reason`.
3. **Cold-read loop** (plan): ≤2 rounds, then the same stuck escape.
4. **Grill rounds**: frontier batches until no decision is `open`.
5. **Split, instead of milestone subloops**: a plan that is too big runs `adlc split <key> --into "<title>"...`. That
   creates child tickets with `blocked_by`; the parent becomes `blocked` on its children and lands last, or is
   dropped. Big initiatives become ticket graphs, and parallelism comes for free.

### Correction rule (code, not prose)

`adlc regress <key> <stage> --kind material|narrow --reason "..."`

- **material** (Brief, public contract, auth, schema semantics, topology, scope): `stage := <stage>`; that gate and
  every later one are cleared. Ambiguity counts as material. **narrow**: no stage change; proof freshness is computed
  from the diff, so invalidation is automatic.
- **vision breach** is detected, not declared. If the Brief's hash ≠ the approved hash at any gate check, then
  `awaiting-human(reason: scope-change)` and the session stops. The human runs `adlc approve` (keep the new Brief, which
  regresses to grill) or `adlc revert-brief`.
- **Tool/environment failure**: retry once, then `blocked(reason: tool)` with the stderr tail and a next step.

### Human-only stops: a closed enum

`awaiting-human` requires one of these reasons: `approve-brief`, `scope-change`, `irreversible-data`,
`prod-permission`, `credentials`, `external-identity`, `policy` (risk rules), `reserved` (the user reserved this
choice in the Brief), `transformational`, `stuck`, `merge` (when `land.merge: human`). Cost, size, novelty or
uncertainty alone never stops a session. Agents raise a stop with `adlc wait <key> --reason <enum> -q "<question>"`.
Any other reason is refused with exit 2.

### Triage of tickets and sessions

`adlc triage` is deterministic and makes no model call:

(1) sessions `awaiting-human` (humans first), (2) expired leases (reclaimable), (3) `stuck`/`blocked`, (4) running
sessions by stage, (5) ready tickets by priority, then tickets they unblock, then age.

The optional `triage` slot adds a cheap-model pre-flight (duplicate, too big, unclear) as advisory notes.

## 7. CLI surface

Global flags `--json`, `--repo <path>`, `-q`. Text output always ends `NEXT: <command>  # why`. JSON is always
`{ok, code, key?, stage?, state?, data, next: {cmd, why} | null, problems: [{id, msg, fix}]}`.

| Command | Purpose | Args |
|---|---|---|
| `init` | Write `adlc.yaml` from detection, AGENTS.md block, hooks, `.gitignore` lines; run `sync` + `doctor` | `[--tracker markdown\|github] [--yes]` |
| `doctor` | Check environment, config, slots resolvable on this host, generated-file drift, hooks, verify profiles non-empty | `[--fix]` |
| `sync` | Regenerate host files (skills, agents, hooks) from config | `[--check]` |
| `ticket new` | Create a markdown ticket (interactive or flags) | `"<title>" [--blocked-by k] [--priority n] [--body -]` |
| `ticket ls` | List tickets with derived status | `[--ready]` |
| `triage` | Ranked work for humans and agents (§6) | `[--mine]` |
| `start` | Claim a ticket: branch, session file, CAS push, optional env | `<ticket> [--env] [--mode guided]` |
| `resume` | Fetch, worktree, take the lease if allowed, print next | `<key> [--take] [--env]` |
| `next` | State plus the exact next action. Without a key: across my sessions, then ready tickets | `[key] [--all]` |
| `status` | Read model for one or all sessions (remote included) | `[key] [--all]` |
| `brief` | Print the context packet for a role: card, slot skill, inputs (paths and sections), output contract, model/effort, token budget | `<key> [--role r]` |
| `advance` | Evaluate the current gate; on pass, move stage + checkpoint; on fail, list predicates and fixes | `<key>` |
| `regress` | Material/narrow correction | `<key> <stage> --kind k --reason "…"` |
| `proof` | Run a command and record a proof row (real exit code, sha, host) | `<key> --check <name> [--ac AC1,…] -- <cmd…>` |
| `verify` | Select profiles for the diff/labels/host and run each through `proof` | `<key> [--profile p]` |
| `review` | Submit structured findings (YAML on stdin). Code applies the bar | `<key> --stage plan\|code --by <role/model> < findings.yaml` |
| `resolve` | Close a finding with evidence | `<key> R<n> fixed\|dismiss\|followup --because "<path:line …>"` |
| `checkpoint` | Scope check, secret scan, commit, push (no force), renew lease | `<key> -m "<msg>"` |
| `handoff` | Checkpoint, release the lease, write the note | `<key> -m "<note>" [--for <label>]` |
| `wait` | Set `awaiting-human` with an enum reason and a question | `<key> --reason <enum> -q "…"` |
| `inbox` | Human: everything waiting on a human, across machines | |
| `approve` | Human only: approve the Brief/plan/merge/policy at the current hash | `<key> [--all]` |
| `answer` | Human only: answer a pending question; the session resumes | `<key> "<text>"` |
| `split` | Create child tickets; parent blocked on them | `<key> --into "<title>"…` |
| `env` | Parallel environment lifecycle (§10) | `up\|down\|ls [key] [--on <host>]` |
| `land` | PR, merge gate, merge or wait for the human, then cleanup | `<key> [--dry-run]` |
| `drop` | Abandon a session (human or `--reason`); the branch is kept | `<key> --reason "…"` |
| `repair` | Re-derive frontmatter after a `sig` mismatch or an interrupted command | `<key>` |
| `hook` | Host and git hook entry point (stdin JSON) | `session-start\|pre-tool\|post-tool\|pre-compact\|pre-commit\|pre-push` |

`approve`, `answer`, `drop` and `resolve … dismiss` refuse when `ADLC_AGENT=1` (set in the agent environment by
`sync`) or when stdin is not a TTY. The deny hook also blocks agents from running them. This is not cryptography; it
is the same "the agent cannot make that tool call" boundary Forge relies on, stated honestly. Approvals made through
host question tools (AskUserQuestion / `request_user_input`) are captured by the `post-tool` hook, which runs
`approve --via hook` with the event id.

**Exit codes**: `0` ok · `1` internal bug · `2` usage or invalid input (bad enum, schema error) · `3` gate refused
(predicates listed, `NEXT` printed) · `4` awaiting human · `5` conflict: claim or lease lost, remote moved
(`NEXT: adlc resume`) · `6` not verifiable (no profile applies; never treated as a pass) · `7` external unavailable,
retryable (network, gh, ssh) · `8` policy deny (risk rule, scope violation, secret found).

## 8. Config: `adlc.yaml`

```yaml
# yaml-language-server: $schema=./node_modules/adlc/schema.json
version: 1

tracker:
  kind: markdown            # markdown | github  (adapter interface ready for linear)
  dir: .adlc/tickets        # markdown only
  # repo: owner/name        # github only; uses `gh`

# One line per slot. The value is a skill name resolvable on the host (doctor checks).
# A slot's output contract is fixed by adlc; any skill that produces it fits.
slots:
  triage: null              # optional pre-flight; null = deterministic triage only
  gather: research
  office-hours: adlc-office-hours
  grill: grilling
  spec: openspec-propose     # alt: a custom spec skill that writes openspec/changes/<key>
  build: tdd
  debug: diagnosing-bugs
  review: code-review
  simplify: ponytail-review  # findings capped at verdict followup, never block
  archive: openspec-archive-change
  extra:                     # label-conditioned additions: label -> {slot: skill}
    ui: { review: impeccable }

# Model ladders: rung 0 first; rung goes up after a red proof repeats or a blocking finding.
# These are advice printed by `brief` and baked into generated subagent files; the host picks the model.
roles:
  coordinator: { ladder: [{ model: opus, effort: medium }] }
  explorer:    { ladder: [{ model: haiku, effort: low }, { model: sonnet, effort: medium }] }
  builder:     { ladder: [{ model: sonnet, effort: medium }, { model: sonnet, effort: high }, { model: opus, effort: high }] }
  reviewer:    { ladder: [{ model: opus, effort: high }], distinct_from: builder }   # refused if same model as builder
  challenger:  { ladder: [{ model: opus, effort: medium }], distinct_from: coordinator }
  allowed: [haiku, sonnet, opus, gpt-6.1-sol]   # anything else in a ladder fails doctor

features:
  worktrees: true            # one worktree per session
  envs: false                # derived ports/compose name + env hooks (§10)
  remote: false              # `env up --on <host>` over ssh
  github_approvals: false    # also accept "/adlc approve <hash>" PR comments from repo writers
  secret_scan: true          # gitleaks if installed, else built-in patterns

behavior:
  mode: autonomous           # autonomous | guided (guided adds human approval at plan and verify)
  checkpoint: push           # push | local  (local = commit only; push at handoff/land)
  lease_minutes: 120
  max_sessions: 6            # live leases across all machines
  rounds: { grill: 2, plan: 2, review: 2 }
  human_plan_risk: [schema, auth, money]
  card_depth: { xs: lite, s: lite, m: full, l: full }

# Path/keyword risk tags; tags flow into `risk` and gate human stops.
risk:
  schema: [migrations/**, "**/*.sql"]
  auth:   [src/auth/**]
  money:  [src/billing/**]

env:
  root: "../{repo}@{key}"    # worktree location (outside the repo keeps tools from recursing)
  include: .worktreeinclude  # gitignored files copied into new worktrees (Claude-compatible)
  port_span: 10              # ports PORT_BASE..PORT_BASE+9 per session
  hooks:                     # run with ADLC_* env in the worktree; non-zero = refusal
    after_create: npm ci
    before_run: null
    before_remove: docker compose down -v
  hosts:
    box:                     # adlc env up <key> --on box
      ssh: jay@box
      path: ~/src/adlc
      labels: [linux, docker, gpu]
      spawn: claude -p "Run: adlc resume {key} && follow adlc next until it says done or waits"

verify:
  profiles:
    lint:  { run: vp check, when: ["**/*.ts"], always: true }
    unit:  { run: vp test --changed {base}, when: ["src/**", "test/**"] }
    e2e:   { run: npm run e2e, when: ["app/**"], labels: [ui], hosts: [mac] }
    docs:  { run: npx markdownlint-cli2 "**/*.md", when: ["**/*.md"] }
  full: { run: vp test, at: [land] }   # full suite only inside the merge gate

land:
  checks: [ci]               # required CI check names (gh)
  merge: human               # human | agent
  method: squash
  human_risk: [schema, auth, money]
  lock_minutes: 30
```

Swapping a skill = edit one line under `slots`, run `adlc sync`. Nothing else names a skill.

## 9. Skills and the agent surface

What ships, all generated by `adlc sync` from one source tree in the npm package:

| Artifact | Size budget | Purpose |
|---|---|---|
| `skills/adlc/SKILL.md` | ≤ 100 lines / 1.5k tokens | The whole loop for any agent: "run `adlc next`, do what it says; before dispatching, run `adlc brief <key> --role r`; never edit frontmatter; stop when a command exits 4" |
| `skills/adlc-office-hours/SKILL.md` | ≤ 60 lines | Default office-hours slot (nothing standard exists) |
| `cards/<stage>.md` × 8 | ≤ 40 lines each | Printed by `brief`, never installed as skills. Each card states input, slot to invoke, output contract, command to run when done |
| Subagents: `.claude/agents/adlc-{explorer,builder,reviewer,challenger}.md` and `.codex/agents/*.toml` | ≤ 25 lines each | Role + "your brief is `adlc brief <key> --role <r>`". Model/effort from ladder rung 0 |
| Hooks: `.claude/settings.json` and `.codex/hooks.json` entries | – | `node <pkg>/dist/cli.js hook <event>`, exec form (Windows-safe) |
| Git hooks: `pre-commit`, `pre-push` (chained to existing ones) | – | pre-commit: `sig` valid, no commit on the default branch from an adlc worktree. pre-push: no force, no default branch |
| AGENTS.md managed block; CLAUDE.md = `@AGENTS.md` | ≤ 15 lines | Points to `adlc next` |
| `workflows/adlc-wave.js` (Claude Code, optional) | ≤ 120 lines | Conductor only: `adlc next --all --json` → one `agent()` per actionable session with the role's schema; a non-advance stops that chain. Codex falls back to the coordinator loop |

**Hooks** (one Node entry point, same protocol on both hosts: stdin JSON, exit 2 blocks): `session-start` prints
`adlc next` (≤ 15 lines). `pre-tool` (Bash) is the deny list, shell-tokenized and recursing into `sh -c`: it blocks
`--no-verify`, force push, `gh pr merge`, pushes to the default branch, `adlc approve|answer|drop`, writes to
`adlc.yaml` or session frontmatter, and `git worktree add` outside `env.root`. `post-tool` (AskUserQuestion /
`request_user_input`) captures approvals and answers. `pre-compact` writes `## Handoff` via
`adlc handoff --keep-lease`, so resume after compaction is just `next`.

**Token budget per phase** = SKILL (1.5k) + card (0.6k) + brief packet (≤ 1.5k: paths and section names, never pasted
file contents) + the slot skill's own size. Tests fail if any shipped prose exceeds its budget.

**Portability**: skills follow the Agent Skills standard (portable frontmatter only) and are installed to both
`.agents/skills/` (Codex and 75+ agents) and `.claude/skills/` as copies. `doctor` hash-checks both copies against the
package, which fixes sdlc-loop's silent `.agents`/`.claude` drift. Host-specific files are generated, never
hand-copied.

**Third-party skills plug in, they are not reimplemented and not overlaid.** A slot has an *output contract*: where to
write, in what shape, and which `adlc` command submits it. The card states the contract next to "invoke `<skill>`".
If the skill's natural output differs (for example, grilling wants to ask the user), the card says who answers: the
coordinator with evidence, or `adlc wait` for human-only questions. We never edit the dependency's rules. If a slot
skill has `disable-model-invocation: true`, `doctor` warns and the stage card tells the coordinator to hand the step
to the human (`wait --reason reserved`). Requirements: `doctor` checks each slot resolves to a real `SKILL.md` on the
current host. A missing optional slot downgrades to the card's built-in fallback, and only a missing *required* slot
(spec, review) blocks.

## 10. Parallel environments and remote machines

The thinnest layer is **plain git worktrees + derived env + three shell hooks + ssh**. No containers or devcontainers
are required, and no daemon.

- `adlc env up <key>`: `git worktree add <env.root> adlc/<key>`; copy `.worktreeinclude` files; take the lowest free
  slot in `.git/adlc/machine-slots` (O_EXCL lock); derive `ADLC_KEY`, `ADLC_SLOT`,
  `PORT_BASE = 10000 + fnv1a(key) % 10000` (worktrunk's `hash_port` formula) and `COMPOSE_PROJECT_NAME=<repo>-<key>`;
  write them to `<worktree>/.adlc.env` (gitignored) and `.git/adlc/env/<key>.yaml`; run `hooks.after_create`.
- `adlc env down <key>`: refuses if the worktree is dirty or unpushed, then runs `before_remove`, removes the
  worktree, and frees the slot.
- **Remote**: `adlc env up <key> --on box` = `ssh box "cd <path> && git fetch && adlc resume <key> --env"` and, if
  `spawn` is set, `ssh box "<spawn>"` in the background. That starts a headless agent there under the same CLI rules.
  The remote machine claims through the same CAS push, so the local machine sees `holder: box/...` on its next fetch.
  There is no file sync: git is the transport.
- Without `features.worktrees`, a session runs in the current checkout. `start` then refuses a second session in that
  checkout (exit 8, `NEXT: adlc start <t> --env`).

## 11. Verification

**Selection is deterministic.** Selected profiles for a session = `always` profiles ∪ profiles whose `when` globs
match `git diff --name-only <base>...HEAD` ∪ profiles whose `labels` match the ticket ∪ checks named in `tasks.md`. If
the result is empty, verify exits 6, with `NEXT: add a profile to adlc.yaml verify.profiles`. We never pass by default
(the super-board rule).

**Recording is real**: `adlc proof` spawns the command, streams its output, and records `{check, cmd, exit, sha,
host, ac[], at, ms}`. The full log goes to `.git/adlc/logs/<key>/<check>.log` (local); only its tail is printed. A row
is **fresh** when no file matching the profile's `when` changed since its `sha`, and the worktree is clean for those
paths. Hand-typed proof cannot exist, because frontmatter is `sig`-protected.

**AC traceability**: every `AC<n>` in the Brief must have a fresh proof row tagged with it, or an `ac-confirmed`
reviewer entry citing `path:line` (for ACs no command can show). This is checked at the verify gate.

**Review bar** (Forge's, as a pure function in `bar.ts`): the reviewer submits YAML findings
`{title, cite, gain, work, harm, case: common|rare}`.

Harm ≥ 4 or Gain = 5 → `block`; Gain 4 (or Gain 3 + Harm 3) with Work ≤ 2 → `fix-now`, with Work > 2 → `followup`
(a new ticket); Gain ≤ 2 → `noted`; `case: rare` never blocks.

Risk tags raise the Harm floor to 4 (by path, not by title words). Dismissing a finding requires a `path:line` cite.
Dismissals persist across rounds.

**Merge gate** (`land`):

(1) take the remote merge lock (CAS ref); (2) fetch, scratch worktree at `origin/<default>`, merge the session head;
(3) a conflict releases the lock and regresses to build (`narrow`: "rebase is build work"); (4) run selected profiles +
`verify.full`; (5) wait for `land.checks` on the PR head (polling `gh`, capped); (6) if `land.merge: agent` and no
human-risk tag, `gh pr merge --squash --match-head-commit <verified sha>`, else `awaiting-human(merge)` and the
human's `adlc approve` performs the same pinned merge; (7) release the lock, `done`.

Config and risk rules are read from `origin/<default>`, so a PR cannot weaken its own gate. The shipped
`ci.yml` template also runs `adlc doctor --ci` from the base branch as a required check.

## 12. Onboarding and self-development

**`npx adlc init`** (≤ 3 questions; `--yes` takes the defaults):

detect git, remote, default branch, `gh` auth, `openspec`, host (Claude/Codex) and package scripts → write
`adlc.yaml` with verify profiles from `package.json` scripts (`test`, `lint`, `typecheck`, `e2e`; if none, a commented
example and `doctor` fails until filled) → ask tracker (markdown/github), merge (human/agent), checkpoint (push/local)
→ `sync` (skills, agents, hooks, git hooks, AGENTS.md block, `.gitignore`) → `doctor` →
`NEXT: adlc ticket new "<first thing>"`.

On each new clone, `adlc doctor --fix` reinstalls the git hooks (git does not commit them). Missing third-party slot
skills are reported with the exact `npx skills add …` command; `init` never installs them silently.

**This repo develops itself**:

- **Tests**: Vitest. CLI tests run `dist/cli.js` against temp repos with a bare local "origin"; two clones simulate
  two machines (claim races, lease takeover, handoff, merge lock). `gh`, `openspec`, `ssh` are PATH stubs recording
  argv. No network. Unit tests only for pure parts: `bar`, predicates, profile selection, citations, `sig`.
- **Budget tests**: `src/**` ≤ 3,500 lines; each shipped prose file ≤ its budget; ≤ 30 commands.
- **Lint/format/types**: `vp check --deny-warnings`. **CI**: GitHub Actions matrix ubuntu/windows/macos × Node 22/24 running `vp check && vp test && vp pack`, plus a
  smoke run of `init` + `start` + `advance` in a temp repo.
- **Release**: tag `v*` on main → workflow publishes to npm with provenance; version lives only in `package.json`;
  CHANGELOG.md is written in the release PR.
- **Contributor docs**: README (what, install, 5-minute loop), CONTRIBUTING.md (≤ 60 lines), `docs/adr/`.
- **Dogfooding**: from M2 on, this repo's own work is `adlc` tickets in `.adlc/tickets/`, run through its own loop.
  We track one metric in triage output: the share of merged sessions that fixed `adlc` itself. Forge's warning sign
  was 44%.

## 13. Repository structure

```
adlc/
├─ package.json               # bin: adlc; deps bundled; engines node>=22.18
├─ vite.config.ts             # vp: test, lint, fmt, pack
├─ tsconfig.json              # erasableSyntaxOnly, verbatimModuleSyntax
├─ adlc.yaml                  # dogfood config
├─ AGENTS.md  CLAUDE.md  README.md  CONTRIBUTING.md  CHANGELOG.md  LICENSE
├─ src/
│  ├─ cli.ts                  # dispatcher, output envelope, exit codes, refusals
│  ├─ config.ts               # zod schema, load from origin/<default>, JSON Schema emit
│  ├─ git.ts                  # exec, CAS push, remote show, worktrees, diff
│  ├─ session.ts              # frontmatter read/write/sig, lease, local lock
│  ├─ stages.ts               # stage table: predicates per stage, transitions, regress
│  ├─ checks.ts               # citation resolver, Brief/AC parser, scope/overlap, secrets
│  ├─ proof.ts                # proof runner, freshness, profile selection
│  ├─ bar.ts                  # Gain/Work/Harm verdicts
│  ├─ land.ts                 # merge gate, PR, CI wait
│  ├─ env.ts                  # worktree, slots, ports, hooks, ssh
│  ├─ tracker/{index,markdown,github}.ts
│  ├─ host.ts                 # hook handlers, deny list, sync of generated files
│  └─ setup.ts                # init, doctor
├─ cards/                     # gather, office-hours, grill, plan, build, verify, land, triage (.md)
├─ skills/{adlc,adlc-office-hours}/SKILL.md
├─ templates/                 # session.md, ticket.md, adlc.yaml, agents/*, ci.yml
├─ workflows/adlc-wave.js
├─ test/                      # *.test.ts, stubs/{gh,openspec,ssh}.mjs, helpers/repo.ts
├─ .github/workflows/{ci,release}.yml
└─ docs/{wiki,research,council,adr}/
```

## 14. Build plan

Each milestone ships to npm and is usable alone. Budgets cover `src/` only.

| # | Milestone | Ships | Modules (budget) | Cum. |
|---|---|---|---|---|
| M0 | Scaffold | `vp` project, CI matrix, release workflow, budget tests, `adlc --version` | cli skeleton (80) | 80 |
| M1 | Single-machine loop | config, markdown tracker, `start/next/status/advance/regress/proof/checkpoint/brief/wait/approve/answer`, all D-predicates, cards, `adlc` skill | cli (250), config (180), git (200), session (220), stages (380), checks (260), proof (180), tracker/markdown (120) | 1,870 |
| M2 | Agents and judgement | `review/resolve` + bar, `sync`, subagent files, host hooks + deny list, git hooks, post-tool approval capture, dogfooding starts | bar (70), host (350) | 2,290 |
| M3 | Many sessions, many machines | lease/CAS everywhere, `resume/handoff/triage/inbox/split/drop/repair`, remote session listing | session+stages additions (250) | 2,540 |
| M4 | Verify and land | profile selection, AC traceability, merge gate, CI wait, github tracker | land (260), tracker/github (150) | 2,950 |
| M5 | Environments | `env up/down/ls`, slots, ports, hooks, `--on <host>` ssh + spawn | env (220) | 3,170 |
| M6 | Onboarding polish | `init` detection, `doctor --fix/--ci`, `adlc-wave.js` | setup (250), workflow (≤120, outside src) | 3,420 |

**Hard caps**: `src/**` **3,500 lines**; any file 400; shipped prose (skills + cards + agent files) **900 lines**;
tests 4,000; commands 30. Raising a cap needs an ADR naming the feature it buys; two raises in a row trigger a
deletion pass first (Forge raised its cap five times in two weeks).

## 15. Deliberately left out, and top risks

**Left out**: a daemon or poller (the coordinator session or the optional workflow drives the loop); a web board or
host UI pane (`status --json` is the read model); LLM SDK driving and Codex internals (`spawn` is a configured shell
command); a Linear adapter in v1 (the interface is ready); a test-impact engine (profiles pass `{base}` to the tool's
own `--changed`); stacked tasks; HTML reports, events log, PR-body telemetry, calibration; product starters
(requirement 9); a mandatory Wayfinder map and the architecture "All Good" recursion; TOON; per-ticket containers or
provisioning beyond hooks.

**Requirements questioned**:

- R2: depth scales, and office hours can be batched (§6).
- R5: "a remote machine that starts a subagent" is met by ssh + `spawn`. Provisioning machines is out of scope.
- R11: TOON is rejected on evidence.
- R13: "allowed models" can only be *advised* and checked at review submit (`distinct_from`). The host picks the
  model; a config file cannot enforce it, and we should not pretend it does.

**Top 5 risks**:

1. **Git as the database.** Every stage change is a commit + push, and `status --all` fetches every `adlc/*` ref. At
   ~50 live sessions, fetch latency and push rejections under contention could make the CLI feel slow. Mitigation:
   one fetch per command (cached per process), and checkpoints only at stage changes and task groups. Measure in M3
   with a 100-branch test.
2. **The human-vs-agent boundary is policy, not crypto.** An agent with a raw shell and no hooks (an unhooked host)
   could set `ADLC_AGENT=` and run `approve`. Mitigation: the deny hook, the TTY check, and optional GitHub-comment
   approvals by repo writers for teams that need a real identity. We document the residual risk.
3. **Slot contract mismatch.** Third-party skills (grilling, openspec-propose) may not produce what the gate expects,
   causing refuse→retry churn. Mitigation: contracts are about *location and shape* (sections, ids, `openspec
   validate`), not style; the card bridges; `doctor` runs a dry contract check on known slots; bounded rounds end in
   `stuck`.
4. **Host hook and agent-format drift.** Claude Code and Codex change their hook, subagent and skill layouts often,
   and Forge's fix log shows the cost. Mitigation: one hook entry point, generated files, `sync --check` in CI, and
   only documented fields used.
5. **Ceremony creep.** Mandatory stages and gates could make an `xs` fix take an hour (Forge's 5-round settings
   change). Mitigation: lite cards for `xs`/`s`, batched approval, deterministic gates that take seconds, CI waits
   only in land, and a tracked metric: median wall time per `size`. If `xs` exceeds 20 minutes, it is treated as a
   bug in adlc.
