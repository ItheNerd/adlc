# Council Round 1 — Spark's proposal: `adlc`, a CLI with a skill attached

## 1. Thesis

The factory is a deterministic TypeScript CLI that owns all state transitions, plus one
thin skill that teaches agents to ask the CLI what to do next. Every gate the CLI can
check, it checks; every judgement it cannot make, it routes to an independent reviewer
with a bounded loop and a typed escape. State lives in the repo as markdown with
frontmatter (humans) and JSONL ledgers (machines), and the git remote is the only
cross-machine mutex, via atomic ref pushes. Third-party skills are never reimplemented:
config maps role slots to skill names, and the CLI passes each role a rendered brief.
The whole design fits in ~5k lines of TypeScript with one runtime dependency, because
both references prove that process prose grows without bound while gates written as
code stay small.

## 2. Fork or scratch? Scratch, stealing patterns

Fork neither. super-board's value is three portable patterns (merge gate in a scratch
worktree, exit codes as a control protocol, dependency-sized waves), but it is bash +
61 KB of lane prose locked to GitHub Projects v2, with local-FS locks that are
cross-machine-unsafe by construction. symphony-forge's value is four portable patterns
(`next`, refusal-as-instruction, the Gain/Work/Harm bar, state-in-git), but it is 29k
lines of Python plus 102k of tests, tangled with a consultancy product pipeline, and its
own history shows 11 of 25 PRs fixing Forge instead of the product. The owner's
sdlc-loop contributes the authority model, the human-only test, and the correction
rule — all prose, all worth keeping, none of it code to fork. A fork would inherit
thousands of lines of someone else's opinions to delete; reimplementing the ~10 stolen
patterns in TypeScript costs less than the deletion audit. Decision: build from
scratch, and credit the stolen patterns in code comments with file references.

## 3. Stack and toolchain

TypeScript (erasable syntax only), Node `>=22.18`, ESM, toolchain Vite+ 1.5.x pinned
(`vp check`, `vp test`, `vp pack`); fallback is tsdown+vitest+oxlint+oxfmt if `vp pack`
fails to emit a working Windows `bin` (verify in milestone 0, one afternoon, no debate
after). CLI parsing is `node:util` `parseArgs` plus a ~60-line dispatcher; no CLI
framework. Tests run directly from `.ts` via Node type stripping; publish compiled JS.

Runtime dependencies (target: one):

| dep | why |
|---|---|
| `yaml` (ISC, zero-dep) | parses frontmatter AND the YAML config; one parser for both formats |

Everything else is stdlib: `node:fs`, `node:child_process` (git/gh/openspec shells),
`node:crypto` (hashes, IDs), `node:os`. No TOML (would add a second parser for zero
gain — YAML frontmatter already forces `yaml`, so YAML wins the config format by
dependency arithmetic). No zod at runtime: the config surface is small enough for a
~100-line hand validator with refusal messages; JSON Schema emission is cut as
gold-plating. No sqlite: the tracker is files; `ready` is computed by a directory scan
(fast enough below ~5k tickets, and a factory with more needs a real tracker adapter
anyway). No TOON anywhere: vendor savings apply to uniform arrays we never emit;
agents read JSON and markdown. Dev dependencies: `vite-plus`, `typescript`,
`@fission-ai/openspec` (peer-driven, see §9), `gitleaks` binary optional for secret
scan (graceful skip with warning if absent).

Questioning a requirement: req 16 says "Vite+" — adopted, but the fallback clause is
load-bearing, because Vite+ 1.5 is two months old and ships pre-1.0 pieces (oxfmt
0.78). Pinning plus a one-afternoon spike de-risks it.

## 4. Domain model and glossary (one writable authority per fact)

- **ticket**: one unit of deliverable work. Authority: its file `issues/<id>.md`
  (markdown + frontmatter). States: `open → claimed → in_work → in_review →
  verified → landed`, plus `blocked`, `awaiting_human`, `cancelled`. A ticket has
  acceptance criteria (AC) in its body; without AC it can never leave triage.
- **session**: one agent's execution of one ticket through the lifecycle (brief req 3).
  Authority: `sessions/<ticket-id>/<session-id>.json`. Many sessions across many
  tickets run concurrently; at most one *active* session per ticket (enforced by claim).
- **phase / stage**: the lifecycle step a session is in (see §6). Authority: the session
  record's `phase` field; only `adlc advance` mutates it, only forward except via the
  correction rule.
- **gate**: a predicate evaluated at a phase boundary. Deterministic gates are CLI code;
  judgement gates are records written by an independent reviewer (role ≠ builder).
- **checkpoint**: a pushed commit (or tag) plus a ledger row recording HEAD, scope, and
  proof refs. Authority: git objects; the ledger row is a pointer, not the truth.
- **handoff**: a machine-to-machine transfer record: `sessions/<t>/<s>/handoff.md`
  (≤30 lines: state, next command, lessons) committed and pushed, plus claim release.
- **environment**: a git worktree plus derived config (`COMPOSE_PROJECT_NAME`,
  `PORT_BASE`, env-file copies). Authority: `.worktrees/<slug>/` on disk (local fact)
  + `env.json` in the session record (derivation inputs, portable).
- **subloop**: a bounded retry loop inside one phase (fix-round, review-round, grill
  follow-up). Authority: the session record's `loops` counters; caps from config.
- **role slot**: a named capability (`build`, `review`, `grill`, `explore`, `verify`).
  Authority: `adlc.yaml` maps slot → skill name + model ladder. Slots are the ONLY
  place third-party skill names appear.
- **claim**: a git ref `refs/adlc/claims/<ticket-id>` pointing at the claiming commit.
  Authority: the remote ref. Push race = atomicity.
- **proof**: a ledger row produced only by `adlc proof -- <cmd>` capturing exit code,
  duration, output hash, HEAD. Agents cannot hand-write proof. Authority:
  `sessions/<t>/<s>/ledger.jsonl` (append-only).
- **decision**: a structured record (question, options, choice, reason, decider).
  Authority: `sessions/<t>/<s>/decisions.jsonl`.

Glossary rule: if a fact has two writers, the design is wrong; fix the design, not the
docs.

## 5. State and records

### 5.1 File inventory (exact)

In the product repo (all committed, all on the session branch unless noted):

```
issues/<id>.md                  ticket (frontmatter + AC + body)      [agent via CLI]
sessions/<t>/<s>.json           session record (phase, loops, refs)   [CLI only]
sessions/<t>/<s>/ledger.jsonl   proof rows (append-only)              [CLI only]
sessions/<t>/<s>/decisions.jsonl                                        [CLI only]
sessions/<t>/<s>/handoff.md     ≤30 lines, written at handoff         [agent via CLI]
openspec/changes/<id>/          spec lifecycle (if spec lane)         [openspec CLI]
adlc.yaml                       factory config (default branch)       [human/agent fix]
.worktrees/<slug>/              git worktrees (GITIGNORED)            [git]
```

In git refs (pushed, the cross-machine layer):

```
refs/adlc/claims/<ticket-id>    claim → commit SHA                    [CLI: push race]
refs/adlc/checkpoints/<s>       checkpoint tags (lightweight)         [CLI]
```

In the tracker (only if adapter ≠ markdown): mirror of ticket state + comments for
human visibility. The repo is authoritative; the tracker is a cache. Sync is
one-directional (CLI pushes state out, and reads `blocked_by`/`parent` in).

Local-only (never authoritative): `.adlc/cache/` (remote reads), machine lane file
`~/.adlc/lanes.json` (concurrency slots, per-machine by definition).

### 5.2 Format decisions

- **Tickets, handoffs, config-adjacent narrative: markdown + YAML frontmatter.** Owner
  uses OpenSpec; markdown is greppable, diffable, agent-native. Frontmatter carries the
  machine fields (`id, title, status, blocked_by[], labels, assignee, session`).
- **Session record: JSON.** It is write-heavy, nested, and never hand-edited; markdown
  would need a parser and a schema anyway. One file per session, atomic write
  (tmp + rename).
- **Ledgers/decisions: JSONL append-only.** Concurrent appends from one machine are
  safe; across machines they merge by line (git merges JSONL cleanly; torn last line
  is repaired on read, stolen from Forge's event log).
- **Config: YAML** (see §3: the `yaml` dep is already paid for by frontmatter).
- **No TOON.** Decided in §3; not revisited.

### 5.3 Concurrency and multi-machine consistency

- **Claim protocol** (the only cross-machine lock): `adlc start <ticket>` creates the
  session record locally, commits it, and pushes `refs/adlc/claims/<id>` with
  `--force-with-lease` semantics expecting absence. Push rejected → someone else holds
  it → CLI prints holder + `adlc sessions --ticket <id>` and exits 3. Release is a ref
  delete push. Stale claims (holder machine dead) expire by `claimed_until` timestamp
  in the ref's commit message; `adlc claim --takeover` re-pushes after expiry and logs
  the takeover in decisions. No local-FS locks anywhere in the cross-machine path
  (super-board's exact failure, not repeated).
- **Single writer per session**: only the claim holder's machine writes that session's
  files. Other machines read via fetch. Handoff = push + release + `handoff.md`; the
  next machine runs `adlc resume`, which claims, fetches, and prints `next`.
- **Merge conflicts in state**: session files are single-writer so conflicts mean a
  protocol violation; the CLI refuses to proceed and names the recovery (`fetch`,
  `adlc sessions --ticket`, re-claim). JSONL ledgers merge by union of lines.
- **Same-ticket sessions across time**: old sessions are immutable once `landed` or
  `handed_off`; a new session id per pickup. History is never rewritten.

## 6. The lifecycle

### 6.1 Stages and gates

```
triage → office_hours → grill → gather → plan → build → review → verify → land
```

triage..gather are the mandatory front (req 2); plan..land are the delivery loop.
Small fixes may *compress* but never *skip*: compression means the CLI records the
stage as `passed_trivial` with a one-line reason, still visible in the record.

| stage | exit gate | deterministic (CLI) vs judgement (reviewer) |
|---|---|---|
| triage | AC present; size class assigned (S/M/L); no dup; deps resolvable | CLI checks fields + `blocked_by` closure; agent (cheap model) judges dup/size, recorded |
| office_hours | human confirmed scope in the ticket (`confirmed_by`, `confirmed_at`) | judgement by human, recorded by CLI from an explicit `adlc confirm` (human runs it, or agent runs it only after a real human tool-call; the record stores which) |
| grill | challenge record = `pass`, or all findings have dispositions | judgement by independent reviewer role (≠ builder, preferably different model); CLI enforces: reviewer identity ≠ builder, every finding has disposition |
| gather | intake matrix has no `unresolved` rows; evidence files exist | CLI checks matrix completeness + file existence |
| plan | change spec valid (`openspec validate` exit 0 if spec lane); every task has a proof clause; scope-overlap check vs in-flight tickets passes | CLI (openspec + proof-clause grep + path-overlap check stolen from Forge's Scope rule) |
| build | zero open tasks; ledger has ≥1 passing proof row per task; no scope-path writes outside plan (diff check) | CLI |
| review | no open `blocking` finding; all findings scored; dismissals carry `file:line` evidence | judgement by independent reviewer; CLI enforces the Gain/Work/Harm bar as pure code (stolen from Forge `score.py`, minus stack-specific floors) and reviewer≠builder |
| verify | verification profile's commands all green via `adlc proof`; merge-base check | CLI |
| land | merge gate: scratch worktree + merge current base + rerun verify + `gh pr merge --match-head-commit` (or fast-forward push); human-merge option per config | CLI (pattern stolen from super-board's merge gate); merge permission read from the *default branch* config (stolen from Forge) |

### 6.2 Subloops, correction, stops

- **Subloops** (all bounded, counters in the session record): fix-round loop (build→
  review→build, cap 3), grill follow-up loop (cap 2), close-stuck escape. At cap, the
  CLI exits 3 (`needs_choice`) and prints typed options: `retry --reason`,
  `split --into`, `accept --reason` (human decides; recorded).
- **Correction rule** (stolen from sdlc-loop, compressed): material (scope/vision
  change) → regress to `office_hours`, invalidate downstream proof; narrow (wrong
  approach, same scope) → regress to owning phase; tool failure → retry same phase,
  no invalidation. `adlc regress --to <stage> --reason` implements it; anything else
  is a refusal.
- **Human-only stops** (closed list — the human-only test as an enum): scope/vision
  change, merge-policy trigger (money/auth/destructive paths, >400 changed lines —
  simplified from super-board), loop cap reached, claim takeover dispute, `merge =
  "human"` config. Each sets `awaiting_human` with a reason enum; nothing else may
  pause the factory.
- **Triage of tickets and sessions**: `adlc triage` lists `ready` tickets (open, deps
  done, unclaimed) ordered by priority then age; `adlc sessions` lists live sessions
  with phase, machine, age, and stuck flags (no ledger/progress event in N minutes →
  `stuck`, the Gas Town watchdog idea, one query not a daemon).

## 7. CLI surface

Binary `adlc`. Global: `--json` (all commands emit `{ok, command, data, next}` on
stdout; human text on stderr when TTY), `--no-interactive` (refuse to prompt, exit 4).
Exit codes: 0 ok; 1 usage/config error; 2 gate failed (blocked, retryable later);
3 needs human choice (prints options); 4 needs approval/interactive refused;
5 environment/tool missing; 6 claim held by another; 7 merge-policy human gate;
9 not verifiable (no verify commands — stolen from super-board, never invent a pass).

| command | purpose | key args |
|---|---|---|
| `init` | scaffold `adlc.yaml`, dirs, hooks, skills install | `--tracker markdown\|github`, `--force` |
| `doctor` | check tools, config, hooks, skill slots, tracker; `--fix` repairs safe items | `--fix`, `--json` |
| `next` | print one-line state + the exact next command (cold-start orientation) | `--session` |
| `triage` | list ready tickets; `--claim` starts top ready one | `--json`, `--claim`, `--label` |
| `start <ticket>` | claim + create session + worktree + env | `--lane spec\|fix`, `--trivial` |
| `advance` | evaluate current gate; on pass move to next stage | `--session`, `--note` |
| `regress --to` | correction-rule rollback with reason | `--to`, `--reason` (required) |
| `proof -- <cmd>` | run cmd, capture exit/duration/output-hash/HEAD, append ledger row | `--tag`, `-- <cmd>` |
| `review submit` | record a review (findings with G/W/H scores) | `--by`, `--file findings.json` |
| `review score` | apply the bar to recorded findings, print dispositions | — |
| `checkpoint` | secret-scan staged diff, commit, push, tag, record | `-m`, `--no-push` |
| `handoff` | write handoff.md, push all, release claim | `--to <machine/user>` |
| `resume <ticket>` | claim on this machine, fetch, rebuild env, print next | — |
| `land` | close: verify + PR + merge gate | `--dry-run` |
| `sessions` | list sessions with phase/stuck/machine | `--ticket`, `--stuck` |
| `env up/down` | create/destroy ticket worktree + derived env | `--slug` |
| `confirm` | record human scope confirmation (office_hours gate) | `--by`, `--statement` |
| `sessions prune` | archive landed sessions older than N days | `--older-than` |

Every refusal prints `problem:` + `next:` (the exact command), stolen from Forge.
`next` is the agent's front door and runs from the SessionStart hook.

## 8. Config (`adlc.yaml`, annotated)

```yaml
# adlc.yaml — the whole factory in one file. Lives on the default branch;
# merge-relevant keys are read from the default branch, never the session branch.
version: 1

# --- Role slots: swap a skill by editing one line. Names only; no paths. ---
slots:
  build:   implement          # lane skill for build
  review:   code-review        # independent review
  grill:    grilling           # adversarial questioning
  explore:  research           # information gathering
  plan:     openspec-propose   # spec authoring
  diagnose: diagnosing-bugs    # failure diagnosis
  design:   none               # optional slots may be 'none'

# --- Models per role, with failure escalation. ---
models:
  default: { model: sonnet, effort: medium }
  build:   { model: sonnet, effort: low }     # cheap first round...
  review:  { model: opus,   effort: high }    # ...reviewers get the strong model
  grill:   { model: haiku,  effort: high }
  explore: { model: haiku,  effort: medium }
  escalate_on_failure: true   # red proof/blocking finding → next round ≥ high
  must_differ: [build, review]  # reviewer model family ≠ builder (best effort)

# --- Feature toggles. ---
features:
  spec_lane: true     # plan stage uses OpenSpec; false → ticket-only planning
  trivial_compress: true  # allow passed_trivial for S-size tickets
  tracker_mirror: false   # push state to tracker comments (github adapter)
  stuck_watch: true   # flag sessions idle > N min (query-time, no daemon)
  board_json: true    # `adlc sessions --json` is the read model (no web UI, ever)

# --- Behaviors. ---
modes:
  default: autonomous          # autonomous | guided (pause at each gate)
checkpoint: push               # push | ask (ask = guided checkpoints)
concurrency:
  max_sessions_per_machine: 4  # lane file caps `start`
  max_sessions_per_ticket: 1   # always 1; listed so the invariant is visible
loops:
  fix_rounds: 3
  grill_rounds: 2
  review_rounds: 2
stuck_after_minutes: 30
merge: agent                   # agent | human (read from default branch)
merge_policy:
  max_changed_lines: 400
  sensitive_paths: ["**/auth/**", "**/migrations/**", "**/*money*"]
  sensitive_labels: [money, auth, destructive]

# --- Tracker adapter. ---
tracker:
  kind: markdown               # markdown | github | linear
  dir: issues                  # markdown adapter only
  # github: { repo: owner/name }  # linear: { team: KEY } (exclusive with dir)

# --- Environment hooks (shell, run with $ADLC_* env). ---
env:
  after_create: .adlc/hooks/after-create.sh    # optional; missing = no-op
  before_run: ""
  before_remove: .adlc/hooks/before-remove.sh
  port_base: auto              # auto = 10000 + hash(slug) % 10000
  env_files: [.env, .env.local]  # copied per .worktreeinclude-compatible list

# --- Verification profiles: "appropriate to context" = pick by lane+paths. ---
verify:
  default_profile: affected
  profiles:
    affected:  { run: ["npm test -- {affected}"], ci: false }
    full:      { run: ["npm test", "npm run e2e"], ci: true }
    ui:        { run: ["npm test -- {affected}", "npm run shot"], ci: false }
  select:  # first match wins; evaluated by CLI, recorded in session
    - { when: { lane: fix, paths: ["docs/**"] }, profile: none }
    - { when: { paths: ["**/*.tsx", "**/*.vue"] }, profile: ui }
    - { when: { lane: spec }, profile: full }
```

Questioning a requirement: req 13 wants "allowed subagent models" in config — kept,
but as *preferences*, not enforcement: neither Claude nor Codex lets a CLI force a
subagent model reliably, so the CLI passes the preference to the harness and records
what actually ran. Honest degrade, not fake control.

## 9. Skills and agent surface

Ship exactly **one skill**, `adlc` (~120 lines, <2k tokens): "run `adlc next`, do what
it says, record judgement via `adlc review submit`, never hand-write state, phase
briefs come from the CLI just-in-time." Everything else is CLI output, not prose to
memorize. Token budget per phase: skill (~2k, cached) + `next`/brief output (~300
tokens) + ticket markdown. No 179 KB skill, no 48 KB brief — the references' biggest
failure, not repeated. A CI lint fails the skill if it exceeds 150 lines.

Portability: author the skill once in `skills/adlc/` (Agent Skills standard
frontmatter only). `adlc init`/`sync` copies it to `.agents/skills/` (Codex, Cursor,
OpenCode, Copilot, …) and `.claude/skills/` (Claude Code; copy by default — Windows
symlinks need dev mode). Guards are one Node script `dist/guards.js` wired to both
hook protocols (Claude `.claude/settings.json`, Codex `.codex/hooks.json`): SessionStart
prints `adlc next`; PreToolUse denies `gh pr merge`, `--no-verify`, force-push, and
writes outside the bound worktree (fail-CLOSED on unparsable payload — super-board's
fail-open is a bug); PreCompact writes the handoff snapshot. Five thin subagent
definitions (builder, reviewer, griller, explorer, diagnoser, each <20 lines: role +
"brief comes from CLI") generated into `.claude/agents/*.md` and `.codex/agents/*.toml`
from `adlc.yaml` slots — generate, never hand-duplicate (Forge's duplication failure).

Third-party skills plug into slots, never get reimplemented: the slot value is the
invocation name, and the CLI renders a brief file (ticket + AC + scope + proof refs)
whose path it passes to the agent. Adapter contract (documented, ~30 lines): input = a
brief path + a question; output = a result file with `verdict:` + findings or `DONE`.
If a skill's contract drifts (the sdlc-loop overlay hazard), nothing breaks silently:
the CLI validates the result file shape and refuses malformed output with one retry,
then `needs_choice` (Forge's `intake._reply` pattern). OpenSpec is driven as CLI +
files (`status/instructions/validate --json`), pinned major version, custom factory
schema forked per project; the 2.0 command-file removal is absorbed because we never
invoke `/opsx:*` commands. Grilling, tdd, code-review, triage, retro all enter through
slots; `retro` is wired into `land` (friction prompt → decision record), closing
sdlc-loop's missing step.

## 10. Parallel environments and remote machines: the thinnest layer

One worktree per session: `git worktree add .worktrees/<slug>` on branch
`adlc/<ticket>-<slug>`. On create, the CLI derives `COMPOSE_PROJECT_NAME=<repo>-<slug>`
and `PORT_BASE=10000+hash%10000` (worktrunk-compatible formula), copies `env_files`
per the `.worktreeinclude`-compatible list, and runs `after_create` if present. On
remove, `before_remove` then `git worktree remove --force` only if clean-or-merged
(else refuse with recovery path — never delete unmerged work). Concurrency cap comes
from the machine lane file (`~/.adlc/lanes.json`, atomic claim via temp+rename, N
slots). Remote machines: no custom infra — push the branch + claim release + handoff,
and the remote runs `adlc resume` (git + gh + node are the only requirements, so any
VM/CI/devcontainer works). "Spin up a remote that starts a subagent" (req 5) is
deliberately NOT built as factory code: it is one documented recipe (cloud-init +
`adlc resume` + harness agent) because every team's remote substrate differs and a
built-in provisioner would be wrong for most. What IS built: `adlc env up/down`,
deterministic ports, hook contract, lane caps, and the handoff protocol. No Docker
requirement, no devcontainer dependency, no daemon, no server.

## 11. Verification and the merge gate

"Appropriate to context" is a pure function, not a vibe: the CLI matches the session's
lane + changed paths against `verify.select` (first match wins), records the chosen
profile + reason in the session record, and the verify gate runs exactly that
profile's commands — each wrapped by `adlc proof` so exit codes, durations, output
hashes and HEADs are captured, never typed. `profile: none` is allowed only for
docs-only diffs (path allowlist, CLI-enforced); anything else with no matching
profile exits 9 (not verifiable) rather than passing. Review findings use the
Gain/Work/Harm bar as pure code: Harm≥4 or Gain=5 blocks; Gain 4 (or 3+3) with
Work≤2 fixes now else follow-up; Gain≤2 is recorded; `rare` case never blocks;
floors only for `security|data-loss` title keywords (Forge's `migration` floor is cut
as brittle — migrations are covered by `sensitive_paths` instead). Dismissal needs
`file:line` evidence. The merge gate (verify stage exit + `land`): fetch base, create
scratch worktree at base, merge session branch (conflict → back to build, never
`blocked` — stolen rebase-pass rule), run the recorded verify profile against the
merge result, then merge via `gh pr merge --squash --match-head-commit <reviewed-sha>`
(or ff-push for trivially configured repos); any new push after review voids the
review (head-SHA pinning). CI named checks, if the profile says `ci: true`, must be
green on the head; the PR check reads policy from the default branch. Merge permission
(`agent|human`) is read from the default branch config so a branch cannot promote
itself. Human-merge mode: `land` stops after "ready for merge" with the exact command
the human runs.

## 12. Onboarding and self-development

`adlc init`: checks node/git/gh, scaffolds `adlc.yaml` (with comments), `issues/`,
`.adlc/hooks/` samples, installs the `adlc` skill to both skill dirs, writes hook
configs + subagent definitions from slots, installs git hooks (pre-push: no force-push
to session branches; chained with husky via `.pre-adlc`, stolen from Forge), sets
branch protection note (prints the `gh` command; does not require admin). Resumable,
idempotent, `--json` for agents. `adlc doctor`: every check from sdlc-loop §12's
table that survives the cull — tool presence, config validity, hook wiring,
slot-name resolvability (warn, never halt: unresolved helper warns at `start`, not a
readiness halt — super-board's exit-10 halt on third-party renames is user-hostile),
tracker reachability, mirror parity — plus `--fix` for the safe repairs. Day-to-day
human surface: `adlc triage`, `adlc sessions`, ticket files; agent surface: `next`.

This repo develops itself: repo layout is the shipped `adlc` + its own `adlc.yaml`
with `merge: human` until milestone 3, then `agent`. Tests: vitest, CLI-subprocess
style (no `import adlc` in tests — stolen from Forge's test rules), fixtures + fake
`gh`/`git` stubs for offline runs; target ≥70% line coverage on `src/`, 100% on
`score.ts`, `gates.ts`, `claim.ts`. Lint: `vp check` (oxlint+oxfmt+tsc) in CI on
ubuntu+macos+windows × node 22/24; the skill line budget and a prose-line budget are
CI checks (the anti-bloat ratchet both references lacked). Release: tag `v*`,
`vp pack`, publish to npm, `CHANGELOG.md` generated from conventional commits (no
hand-synced version strings — super-board's five-file drift is banned by a CI check
that greps the version equals the tag). Dogfooding: from milestone 2 on, all adlc
development tickets run through `adlc` itself; the repo's friction log (`docs/friction.md`,
wired to `retro` at every `land`) is reviewed monthly, and any month where >25% of
landed tickets fix the factory triggers a simplification milestone (Forge's 11/25
failure, turned into a tripwire).

## 13. Repository folder structure

```
adlc/
  adlc.yaml                 # the factory's own config (dogfood)
  package.json              # bin: adlc; deps: yaml
  vite.config.ts            # vp: check/test/pack/run tasks
  src/
    cli.ts                  # dispatcher + global flags + --json envelope
    commands/               # one file per command (next, triage, start, advance,
                            #  regress, proof, review, checkpoint, handoff, resume,
                            #  land, sessions, env, confirm, init, doctor) ~14 files
    lib/
      gates.ts              # gate predicates per stage (pure, tested)
      score.ts              # Gain/Work/Harm bar (pure, tested)
      claim.ts              # ref-claim protocol (push race, takeover)
      state.ts              # atomic read/write, JSONL repair, schema validate
      tracker.ts            # adapter interface + markdown impl (+github later)
      env.ts                # worktree + ports + hooks + lanes
      brief.ts              # just-in-time brief renderer for roles
      git.ts / gh.ts        # thin shell wrappers (injectable for tests)
      guards.ts             # hook entry (PreToolUse/SessionStart/PreCompact)
      refuse.ts             # refusal builder: problem + next (single choke point)
    skills/adlc/SKILL.md    # the ONE skill (canonical source, ≤150 lines)
    agents/roles.ts         # subagent definition generator (both hosts)
    hooks/samples/          # after-create.sh, before-remove.sh samples
  tests/                    # *.test.ts, fixtures/, fake-bin/ (gh, git stubs)
  issues/                   # own backlog (markdown tracker, dogfood)
  openspec/                 # own specs (spec lane, dogfood)
  docs/
    wiki/brief.md           # destination (existing)
    cli.md                  # generated from --help (CI-checked fresh)
    slots.md                # adapter contract for third-party skills
    env-recipe-remote.md    # remote-machine recipe (docs, not code)
    friction.md             # retro log (dogfood tripwire input)
  .adlc/hooks/              # own env hooks
```

## 14. Build plan (ordered, independently shippable; hard total ≤5.5k LOC src)

| M | shippable outcome | modules | budget |
|---|---|---|---|
| 0 | spike: `vp pack` bin on Windows; `gh` flags + openspec `--json` shapes verified; decision log | docs only | 0 |
| 1 | state+claim core: `init, doctor, triage, start, resume, sessions, next` + markdown tracker + claim protocol + skill v1 | cli, state, claim, tracker, refuse + 7 cmds | 1.4k |
| 2 | gates 1: `advance, regress, confirm, proof, checkpoint, handoff` + gate predicates + ledger | gates, brief + 6 cmds | 1.2k |
| 3 | review+verify: `review submit/score`, G/W/H bar, verify profiles, guards.js + hooks + role generator | score, guards, roles + 2 cmds | 1.0k |
| 4 | env+land: `env up/down`, hooks, lanes, merge gate, `land`, github tracker adapter | env, git/gh + 2 cmds | 1.1k |
| 5 | hardening: fake-bin offline suite, CI matrix, skill/prose budgets, npm publish, dogfood cutover | tests, CI | 0.5k src + tests |

Hard total: **≤5.5k lines TS (excl. tests), ≤150-line skill, ≤1 CLI**. Each milestone
ends with `adlc` managing its own next milestone's tickets (dogfood from M2). If any
milestone exceeds budget by >20%, cut scope (first candidates: github adapter → M6,
`tracker_mirror` dropped).

## 15. Left out, and top 5 risks

Deliberately left out: web board (JSON is the read model; a viewer is a separate
project); daemon/scheduler/polling (query-time `next`/`triage` replace it); remote
provisioner (recipe, not code); per-ticket containers/DBs (hooks let projects add it;
the factory only guarantees ports + names); calibration/self-improvement loop
(super-board's is aspirational; ours is the monthly friction review); OpenSpec
`store`/`workset` beta features; TOON; sqlite; Windows `.cmd` shim cleverness (call
`node dist/guards.js` directly); multi-tracker sync (repo is authoritative, one-way
mirror at most); stacked/PR-dependent tickets (Forge's niche complexity).

Top 5 risks of this design:

1. **Claim-by-ref race edge cases.** Force-push-lease semantics differ across git
   hosts; a host that doesn't enforce lease turns the mutex advisory. Mitigation:
   M0 spike tests GitHub + origin; `sessions --stuck` + takeover expiry bound the
   damage; single-machine use never notices.
2. **Agents ignoring the CLI.** A 120-line skill still relies on compliance for
   "record judgement via CLI". Mitigation: gates re-derive everything checkable from
   git/ledger (proof can't be faked — only `proof` writes rows); judgement records
   are validated for shape and authorship; residual risk accepted (same as both refs).
3. **OpenSpec 2.0 breakage.** Pinned major + CLI-only interface limits exposure, but a
   layout change still hurts. Mitigation: `tracker`-style adapter boundary around
   openspec calls (one module, `openspec.ts`, so the blast radius is one file).
4. **Reviewer-independence is best-effort.** Model-families-must-differ can't be
   enforced on harnesses without model choice. Mitigation: record actual model per
   record; independence degrades to role-separation (different brief, no builder
   context) which is still most of the value.
5. **Scope creep re-bloating the CLI.** Both references died of accretion. Mitigation:
   hard LOC budget + CI prose/skill budgets + the >25% factory-fix tripwire + this
   proposal's §15 list as the default answer ("it's in §15" ends the discussion).
