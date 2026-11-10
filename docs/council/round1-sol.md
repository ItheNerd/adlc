# Sol — round 1: a small gatekeeper around existing agents

## 1. Thesis in five sentences

ADLC is a deterministic gatekeeper whose organizing idea is **a ticket moves only when its next required evidence exists for the current inputs**.
An agent supplies work and judgement; a small CLI owns claims, transitions, proof receipts, checkpoints, and the next action.
Markdown records travel through Git, so changing chat, provider, checkout, or machine does not change the session.
Existing skills supply the methods, existing agent runtimes supply execution, and existing project commands supply verification.
Build the coordination that these tools lack, and refuse to become another agent runtime, tracker product, or application generator.

## 2. Build from scratch; reuse contracts and methods

Build a new TypeScript CLI, not a fork. Super-board's Bash/Python/GitHub-Projects/Claude-Workflow assumptions and Forge's Python/product-generator coupling would cost more to remove than this CLI should contain. The owner's sdlc-loop supplies the conceptual starting point, not a body of prose to wrap unchanged.

| Source | Keep | Deliberately replace |
| --- | --- | --- |
| [super-board research](../research/super-board.md) | Dependency-ready waves; independent QA/review; review memory; exact-head merge checks; unreadable dependency means blocked | Projects as execution state; local-only mutexes; enormous lane prompts |
| [Forge research](../research/symphony-forge.md) | `next`; refusal plus remedy; base-owned policy; content-bound approval; bounded correction rounds | Starters; SDK internals; giant generated guides; custom roadmap/UI; numerical scores pretending to be objective |
| [Owner's loop research](../research/sdlc-loop.md) | One authority per fact; frozen intent; human-only stops; correction classification; inherited subloop gates | Mandatory three-ticket maps; dependency overrides; hand-typed verification; repeated architecture recursion |

I also read `.claude/skills/sdlc-loop/SKILL.md` and its orientation/subloop rules. Its human-only list is worth retaining, but an external skill's real human-interaction requirement must be honored, not silently answered by another agent. References are design evidence, never code to execute. No council proposals informed this design; `comparative-report.md` was absent when checked.

## 3. Stack and toolchain

TypeScript, ESM, Node 24.12+; test Node 24 and 26. Use erasable TypeScript, explicit imports, no framework, no web server. `node:util.parseArgs` plus a small dispatcher is sufficient; subprocesses use argv arrays and `shell: false`. [Node's argument parser](https://nodejs.org/api/util.html#utilparseargsconfig) supplies strict option parsing.

Use a pinned Vite+ development toolchain: `vp check`, `vp test`, `vp pack`; add TypeScript and Node types as development dependencies. Publish ordinary JavaScript with an npm `bin`, not an experimental executable. [Vite+ packaging](https://viteplus.dev/guide/pack) supports this library build path; the Windows installed-bin smoke test is the first milestone, not an assumption.

**Exactly two direct runtime dependencies**, kept visible even if bundled:

| Dependency | Why it earns its place |
| --- | --- |
| `yaml` | One parser for the requested human-editable config, record frontmatter, and installed skill metadata; reject aliases, duplicate keys, custom tags, oversized documents |
| `zod` | One executable definition for config, records, commands, and agent results; infer TS types and generate JSON Schemas instead of maintaining parallel validators |

No Commander, Execa, SQLite, ORM, SDK, workflow engine, UI framework, TOON library, or TOML parser. System tools: Git, one authenticated agent CLI, and `gh` for GitHub PR integration. OpenSpec and other skill tools are required only by selected slots. OpenSSH and Docker Compose are optional environment capabilities. Resolve actual executables on Windows; do not run `.cmd` files through a constructed shell string.

## 4. Domain model and glossary

| Term | Meaning and writable authority |
| --- | --- |
| Ticket | A requested outcome, priority, admission status, parent, blockers, acceptance criteria; the selected tracker owns these |
| Session | One ticket's complete lifecycle, possibly spanning machines and chats; `sessions/S.md` owns execution state |
| Invocation | One agent process/chat; never synonymous with session; its driver records its identity in a job |
| Phase | A named station in the fixed lifecycle; passed phases are historical facts, not claims that their proof stays valid forever |
| Gate | A predicate over current input digests and evidence; the transition function evaluates it |
| Contract | Session scope, exclusions, delegated authority, reserved stops, and references to ticket criteria; `sessions/S/contract.md` owns it |
| Plan | Deliverable requirements, design, task order, and task-to-proof assignments; selected planning artifacts own it, OpenSpec by default |
| Job | One bounded delegation with role, scope, input digest, machine, and result; `jobs/J.md` owns its admission/running/terminal state |
| Role / skill slot | Role controls execution permissions/model; slot selects the method; `.adlc.yaml` owns both |
| Checkpoint | A recoverable code commit and accompanying control-record transaction published to the remote |
| Handoff | A checkpoint followed by fenced transfer of session ownership, with a durable next action; not a transcript dump |
| Environment | A named worktree plus optional services, database namespace, ports, and machine binding; `environments/E.md` owns allocation facts |
| Subloop | A bounded repair or milestone inside a session; inherits still-valid gates, never creates a recovery session |
| Finding | An evidence-backed unmet requirement, defect, or risk with a stable ID; its review record owns it and later dispositions reference it |
| Receipt | CLI-observed execution facts plus the candidate/config/environment digests; an immutable record, not an agent's claim that tests passed |
| Claim | Remote-visible exclusive authority plus a monotonically increasing epoch; not an assignee label or a local lock |

Ticket admission is `backlog | ready | blocked | done | cancelled`. Session status is `running | awaiting-human | blocked | paused | complete | cancelled`; phase and status are separate. IDs are UUIDs with display prefixes `T-`, `S-`, `J-`, `E-`, `R-`; no distributed integer allocator. Exactly one live session per ticket; reopening after completion makes a new linked session. Only the coordinator writes session/contract state; workers write their assigned product scope, and the driver writes their result records.

## 5. State, records, authority, and concurrency

### Exact storage layout

| Location | Contents / format / writer |
| --- | --- |
| Product default/work branches: `.adlc.yaml` | Sole project configuration, YAML; owner changes it through a reviewed PR |
| Product branches: `openspec/**` | Default planning authority, existing OpenSpec Markdown/YAML; planning/build/archive slots write only their appropriate files |
| Product branches: `.adlc/project.mjs` | Optional project-owned environment/check commands; project maintainers, not factory inference |
| Product branches: `skills-lock.json` | Upstream skill tool's required JSON lock; upstream tool writes it; ADLC validates recorded hashes |
| Product branches: managed blocks in `AGENTS.md`, `CLAUDE.md`; host hook/role files | Generated instructions/host settings; `init --sync` writes only owned blocks/files, preserving other content |
| Remote branch `adlc/state`: `tickets/T.md` | Markdown plus YAML frontmatter, only for the Markdown tracker; ticket commands write it |
| Same branch: `sessions/S.md`, `sessions/S/contract.md` | Small current-state record and scope narrative; CLI/coordinator respectively, published through the CLI |
| Same branch: `jobs/J.md`, `environments/E.md` | Structured metadata in Markdown frontmatter; drivers/environment commands write them |
| Same branch: `records/S/R.md` | Immutable typed evidence/decision/review/checkpoint/handoff/approval records; CLI wraps validated input or observed execution |
| Same branch: `artifacts/<sha256>.txt` | Small sanitized proof logs; CLI writes content-addressed blobs; larger output uses a configured durable artifact command |
| Git refs `adlc/s/S`, `adlc/j/J` | Product checkpoint branch and temporary worker branches; Git owns commit/ancestry facts |
| Git common dir `adlc/` | Rebuildable control cache, temporary indexes, pending operation files, raw logs, local process handles; CLI only; never required for remote resume |
| OS user data `adlc/machine-id` | Random stable machine identity; no credentials; CLI creates once |
| GitHub issue/PR | Ticket intent when that tracker is selected; PR head/check/review/merge truth always stays on GitHub |

`adlc/state` is an ordinary orphan branch, not merged into product history. Read it with Git plumbing; do not check it out over the user's work. Product PRs contain code/specs, not execution bookkeeping. All list/board/plan-progress views are derived; there is no writable global index or event-log database. Keep immutable records in Git history, but `next` reads current pointers, not every historical record.

Choose **Markdown with YAML frontmatter** for records: humans can review them, code can validate them, one parser suffices. Choose **YAML** for configuration for the same reason. JSON is limited to CLI/protocol/schema output and upstream-owned lock files, where existing consumers require it. TOON adds a second interchange/parser contract without demonstrated benefit for these small records; omit it. No formatting change buys correctness by itself.

Minimum `sessions/S.md` frontmatter: `schema, id, ticket_ref, ticket_revision, status, phase, completed_phases, active_subloop, contract_ref, plan_ref, config_commit, config_digest, code_branch, base_sha, latest_checkpoint_ref, blockers, claim {owner,machine,epoch}, active_jobs, pending_projection`. A subloop is an inline `{id, reason, owning_phase, scope, invalidated_gates, status}` object, with no recursive subloop nesting. `pending_projection` stores desired comment digest, operation ID, and known external comment ID until reconciliation. References/hashes bind inputs; they do not create another writable copy of their contents. Body: at most a short current summary; long evidence lives in referenced records.

### Remote arbitration, not eventually consistent locks

1. Every mutation fetches the authoritative state tip **C**, reads the affected records, validates its expected claim epoch and preconditions, and constructs a single-parent control commit **C1** whose parent is C.
2. Push C1 normally to `refs/heads/adlc/state`. Concurrent writers starting at C produce siblings: only one fast-forward push succeeds. On rejection, fetch and **reapply the command**, not a merge of YAML; reevaluate all preconditions. Retry unrelated contention at most three times.
3. Claiming a ticket and creating its session happen in that same commit. Claims have no automatic timeout: timestamps identify suspiciously idle work, but clocks never confer ownership. Release, explicit handoff, or human-authorized recovery increments the epoch.
4. Every job/result/checkpoint is fenced by `(session, epoch, job-id, input-digest)`. A stale worker may retain local edits; its result cannot advance the session. A local filesystem mutex protects only this checkout's temporary indexes.
5. A checkpoint atomically publishes the new product branch commit and C1 with `git push --atomic origin <code>:refs/heads/adlc/s/S <C1>:refs/heads/adlc/state`. Require atomic-push support; no two-push fallback and no force push. [Git documents all-or-none ref publication](https://git-scm.com/docs/git-push#Documentation/git-push.txt---atomic).
6. A network error after sending is an unknown outcome: fetch both refs and look up the operation UUID before retrying. Idempotency is operation-ID based; do not rerun a hook/agent just because receipt publication failed.
7. During a partition, an already-running job may finish into local pending storage. It cannot claim more work, publish a gate, transfer ownership, or merge. Reconnection reconciles; epoch changes quarantine obsolete results.

Handoff first publishes all needed code, evidence, configuration pointers, and a <=30-line resume note; then one state transaction sets the target machine/owner and increments the epoch. The receiver fetches, verifies the referenced commits and artifact availability, reconstructs its worktree, and starts a fresh invocation. No local path is a portable locator. Pausing at an unsafe partial edit preserves the checkout; it does not pretend the edits are a remotely resumable checkpoint.

GitHub tracker mode reads issue intent at a recorded revision and projects progress into one marked comment. It never uses labels/assignees as claims. Issue edits invalidate admission/contract assessment; a projection failure is queued for retry and does not roll back a real checkpoint. Markdown mode stores intent on the state branch. Never enable bidirectional editing of the same fact. Trusted Git users and agent drivers are inside the trust model: Git fencing protects cooperative concurrency, not a malicious maintainer deliberately forging records.

## 6. Lifecycle, gates, subloops, and triage

Every session visits the following stations. Small tasks may produce a few lines at a station; they do not skip it. `run` dispatches work; only `advance` evaluates and changes phase.

| Phase | Required outcome | Deterministic gate | Independent/human judgement |
| --- | --- | --- | --- |
| Office hours | Clarify who benefits, actual problem, success, exclusions, and whether work is justified | Contract fields; authoritative ticket/source pointers; explicit disposition `proceed`, `defer`, or `cancel` | Coordinator challenges the need; human resolves missing product intent |
| Grilling | Challenge assumptions and dependent decisions | Typed decision frontier; questions answered by source/authorized actor; confirmation reference; zero unresolved blocking decisions | Selected grilling skill conducts its real interaction; never fabricate the human's side |
| Information gathering | Establish what is true in repo, docs, runtime, and supplied claims | Claim/source/evidence/disposition records; blockers routed; inspected base/config digests | Fresh researcher checks material uncertainty; unsupported hypotheses cannot become requirements |
| Plan | Smallest deliverable plan plus explicit proof obligations | Planning tool validation; each acceptance criterion maps to a task and proof; dependency graph acyclic; scopes allocated | Coordinator chooses design; a human only for reserved decisions |
| Plan review | Challenge scope, side effects, standards, and proof sufficiency | Fresh reader job; current contract/plan digests; no open blocking finding; freeze contract digest | Independent reader judges feasibility and minimality; no magic “All Good” string |
| Build | Implement reviewed scope in bounded task groups | Writes within declared scope; checkpoints; task receipts; required red/green evidence where TDD selected | Worker judgement; diagnose failures before repairs |
| Verify | Demonstrate acceptance and review the current candidate | Selected profile receipts valid; every criterion has evidence; completed independent review; blocking findings resolved | Independent tester/reviewer judge meaning and missing cases, not merely green output |
| Integrate | Publish PR, validate against current base, and merge | Exact candidate/base/CI/approval checks in section 11; confirmed merge result | Human merge by default; agent merge only under base-owned standing policy |
| Consolidate | Close records, reconcile tracker, preserve lessons, retire owned compute | Merge observed; evidence reachable; planning archive validated if selected; final checkpoint synced; no running jobs | Record one actionable friction item if any; do not automatically rewrite the factory |

Office hours and grilling are mandatory **methods**, not a compulsory workshop duration. Initial user instructions can answer questions; remaining questions must receive real answers. The installed `grilling` skill explicitly requires user confirmation: satisfy that once for the contract, carry that approval forward, and reopen only affected decisions. No minimum question count, three-ticket map, or compulsory brainstorming document. Information gathering may run fact-finding jobs alongside grilling, but its gate still must pass before planning.

Office-hours `defer` or `cancel` ends this attempt with a recorded disposition; only `proceed` can advance. An unresolved material claim blocks the gathering gate even if somebody has been assigned to investigate it.

**Subloops:** during Build, a milestone reuses valid Office-hours-through-Plan-review gates and runs Build/Verify locally, then returns to Build. Missing early evidence opens a subloop at its earliest owner; no second bootstrap, new session, or ceremonial report. Distinct independently shippable outcomes become child tickets/sessions with dependencies; same-ticket milestones share the session and integrate once. Only one writable builder per session initially; parallelism comes from sessions and read-only delegations.

**Corrections:** narrow restores agreed behavior and invalidates only changed inputs' dependent gates; material changes contract/design/public ownership/schema/topology and opens a bounded early-stage repair. Frozen intent breach stops for the human and proposes a delta without editing the frozen contract. Track a historical high-water phase and current repair separately; never hide unfinished repairs behind a completed phase. A new product-tree SHA invalidates candidate-wide verification/review; contract or policy changes invalidate their consumers. Tool failures retain unrelated valid evidence.

**Termination:** two correction rounds per finding cluster, one malformed-output retry, one transient-tool retry. Same normalized command/error fingerprint twice, or a round cap, blocks with evidence and a concrete proposed split/change of approach. Technical difficulty alone does not require human approval: triage can dispatch a different allowed role/model within budget. Exhausted delegated budget or a reserved product choice requires a human decision; never an infinite reviewer loop. Finding dispositions are `fix-now`, `defer`, `dismiss`; a blocker is a demonstrated acceptance violation, security/data-loss risk, or broken required check, never a taste score. Deferrals require owner/reason/trigger; dismissals require counterevidence and reader concurrence.

**Human-only stops:** changing frozen intent; irreversible retained-data change; production/deployment permission; missing credentials; external coordination requiring identity; policy-required approval; explicitly reserved choice; or a hard-to-reverse system-wide commitment. Also honor selected skills' explicit human requirements. Guided mode adds nominated stage stops; pairing adds task-group stops; neither changes permission. External failures are `blocked`, user-requested suspension is `paused`, and an unanswered authorized question is `awaiting-human` with an enum reason and exact request.

**Triage:** tickets are ranked by explicit priority, then dependencies, then age, then ID; unreadable dependencies are blocked, never assumed done. Duplicate/no-need/split decisions are judgement recorded with evidence. Session triage handles completed dependencies, failed jobs, missing receipts, stale claims, pending human answers, and drifted tracker/config inputs before admitting new work. Show separate ticket and session queues; do not move an issue to “done” because a worker says it finished. Scope overlap between ready sessions means serialize or narrow the declared scope, not optimistic simultaneous writes.

## 7. CLI contract

Binary: `adlc`. All commands support `--json`, `--repo <path>`, `--help`; mutations accept `--op <uuid>` for safe retries and `--expect <state-commit>` for optimistic callers. File arguments accept `-` for stdin; identifiers/paths are validated, never interpolated into shell code. Output has one versioned envelope: `{schema:1, ok, code, data, next:{kind, argv?, request?}, state_commit, operation_id}`; missing fields are explicit `null`. Logs go to stderr. Humans get a short rendering of this same object, never a different contract.

Exit codes shared by every command: **0** satisfied/success, **2** gate unmet or proof failed, **3** human input required, **4** claimed/conflicted/retryable contention, **5** dependency/environment/network unavailable, **64** bad arguments, **65** invalid config/record/protocol, **70** internal error, **130** interrupted. The table lists ordinary nonzero outcomes; all can also return 64/65/70/130. Agent/test subprocess exits are preserved in `data.process_exit`, mapped into this vocabulary rather than passed through ambiguously.

| Command and arguments | One-line purpose | Expected exits beyond 0 |
| --- | --- | --- |
| `init [--host claude\|codex\|both] [--sync] [--dry-run]` | Scaffold config/managed host files or refresh only owned generated files | 3,5 |
| `doctor [--session S] [--machine M]` | Read-only capability/config/skill/remote/protection/environment checks with exact remedies | 2,5 |
| `ticket new --file F` | Create a Markdown ticket; in GitHub mode return the exact native create command | 3,5 |
| `ticket set T --file F` | Replace Markdown ticket fields after revision validation; GitHub edits remain native tracker actions | 4,5 |
| `ticket list [--state ready]` | Read normalized ticket candidates, blockers, and source revisions | 5 |
| `triage [--session S] [--apply]` | Diagnose queue/session conditions; apply only deterministic reconciliations under claims | 2,3,4,5 |
| `start T [--machine M] [--mode autonomous\|guided\|pairing]` | Atomically claim ticket, allocate session, bind base/config and worktree policy | 2,3,4,5 |
| `next [S] [--offline]` | Print current status, evidence gaps, claim owner, and exact next command or human request | 2,3,4,5 |
| `run [S] [--machine M]` | Execute one ready wave of bounded jobs; without S, use deterministic ready-session order | 2,3,4,5 |
| `record S --kind K --file F` | Publish a typed proposal: K is office-hours, grill, gather, decision, plan, evidence, correction, or finding-disposition; never passing process/reviewer receipts | 2,3,4,5 |
| `advance S` | Evaluate all current-stage predicates and advance exactly one station | 2,3,4,5 |
| `prove S --profile P [--case C]` | Run configured verification argv and capture authentic process/environment/candidate receipts | 2,4,5 |
| `checkpoint S --reason TEXT [--paths-file F]` | Inspect authorized diff, run checkpoint checks, commit scoped work, and atomically publish code/state | 2,3,4,5 |
| `handoff S --to M [--owner O]` | Publish a complete checkpoint/resume note and transfer the fenced claim | 2,3,4,5 |
| `resume S [--recover --approval A]` | Attach on the owning machine; recover an abandoned claim only with recorded human authority | 2,3,4,5 |
| `answer S --request R --source F` | Import verified host-user event or permitted GitHub human reply bound to request/input digest | 2,3,4,5 |
| `control S pause\|continue\|cancel [--reason TEXT]` | Change requested lifecycle status, stop owned work, and preserve recoverable state | 2,3,4,5 |
| `env S create\|ready\|stop [--machine M]` | Create/reconcile environment, prove readiness, or stop only owned compute | 2,3,4,5 |
| `integrate S [--merge]` | Open/update PR and report gates; `--merge` attempts only an authorized exact-head merge | 2,3,4,5 |
| `check --pr N --base B --head H` | Run base-owned deterministic CI policy against specified refs/receipts | 2,5 |
| `hook --host claude\|codex --event EVENT` | Consume host JSON stdin for context, bounded checkpoint reminders, and approval provenance | 2,65 |
| `remote --request -` | Consume one versioned SSH JSON request for doctor/env/run/prove only, using receiver-side config and claims | 2,3,4,5 |
| `help [command]`, `version` | Print generated command documentation/schema link or installed package version | — |

No separate `status`, `board`, `lock`, `session list`, `report`, or `repair` commands: `next`, `ticket list`, `triage`, and existing transitions cover them. `next --offline` is explicitly marked stale and never authorizes writes. A refusal's `next` is always actionable, for example `['adlc','prove','S-…','--profile','database']`, or a request with a digest and missing human decision. No bare “try again.”

Host invocation is the one transport exception to shared exit codes: `hook` maps blocking refusals/protocol errors to the host's exit 2, retaining the diagnostic code in its envelope, and never fails open on a required reservation. Generated host config uses the documented blocking response for that event. `help --json` exposes command/input/result schemas; scripts need not infer the grammar from prose.

`run` does one wave and returns; a tiny host skill/native workflow calls `next → run/advance → next` until a stop. This gives both hosts subagent fan-out without a resident daemon or a proprietary Workflow dependency. Running agent CLIs from `run` is the portable execution path; native workflows may schedule these calls but cannot invent alternate transition semantics.

## 8. One annotated configuration file

`.adlc.yaml` below is the full v1 surface; absent optional command arrays mean the feature is unavailable, never “passed.” This example is for ADLC itself; onboarding changes paths/profiles to the target repo. Base-branch policy governs protected actions; a session pins its selected config commit. No writable machine-local policy override file: local SSH addresses, roots, and secrets come from named environment variables or existing credential managers.

```yaml
schema: 1                           # Reject unknown keys and future schema versions.
git:
  remote: origin
  base: main
  state_branch: adlc/state           # Ordinary branch; never merge into product main.
tracker:
  kind: markdown                    # markdown | github; exactly one intent authority.
  github_repo: jayanthponnada-caw/adlc
  ready_label: ready                # GitHub intake filter; unused in markdown mode.
features:
  openspec: true                    # If false, planning slot must supply its own artifact contract.
  worktrees: true
  remote: false
  github_projection: false
  ui_review: false
  performance_review: false
behavior:
  mode: autonomous                  # guided/pairing add cadence stops only.
  guided_stops: [plan-review, integrate]
  checkpoint: push                  # push = standing branch-publication authority; ask = per checkpoint.
  checkpoint_at: [gate, task-group, handoff]
  merge: human                      # agent requires base policy + server protection + approval rules.
  correction_rounds: 2
  tool_retries: 1
  max_active_sessions: 4
  agents_per_machine: 3             # Repo-wide reservations on the state branch, not CPU guesses.
  readers_per_session: 2
  builders_per_session: 1           # v1 only accepts 1; no unsafe shared writable worktree.
  tests_per_machine: 1
  idle_notice_minutes: 30           # Triage hint only; never claim expiration.
  job_timeout_minutes: 30
  tokens:
    entry: 500
    phase_overhead: 800
    first_party_context: 2000
    selected_skill_warn: 5000       # Report oversized external skills; never silently truncate them.
slots:                              # Swap any method by changing exactly its value.
  office_hours: builtin:office-hours
  grill: .agents/skills/grilling/SKILL.md
  gather: .agents/skills/research/SKILL.md
  plan: .agents/skills/openspec-propose/SKILL.md
  plan_review: builtin:challenge
  build: .agents/skills/openspec-apply-change/SKILL.md
  tdd: .agents/skills/tdd/SKILL.md
  diagnose: .agents/skills/diagnosing-bugs/SKILL.md
  verify: .agents/skills/openspec-verify-change/SKILL.md
  review: .agents/skills/code-review/SKILL.md
  archive: .agents/skills/openspec-archive-change/SKILL.md
  ui: .agents/skills/impeccable/SKILL.md
roles:
  coordinator:
    models: [codex:gpt-6.1-sol, claude:inherit]
    effort: [medium, high]           # Start first; escalate one rung after a real failure.
    access: coordinate
  worker:
    models: [codex:gpt-6.1-sol, claude:inherit]
    effort: [medium, high]
    access: workspace-write
  reader:
    models: [codex:gpt-6.1-sol, claude:inherit]
    effort: [high]
    access: read-only
agents:
  preferred_host: codex             # No automatic cross-provider or model substitution.
  codex_executable: codex
  claude_executable: claude
  budget_usd_per_session: 25        # If cost unknown, enforce time/turn caps and report unknown cost.
  max_turns_per_job: 30
  max_subagent_depth: 2             # Allows a review skill's own readers; every child reserves capacity.
environments:
  default_machine: local
  root_env: ADLC_WORK_ROOT          # Required absolute safe root, outside source worktree.
  port_range: [20000, 29999]
  port_block: 20
  copy_ignored: []                  # Explicit file paths only; never copy a whole .env directory.
  hooks:                           # Argv; no shell interpolation. Hook sees ADLC_* allocation env.
    create: [node, .adlc/project.mjs, env-create]
    ready: [node, .adlc/project.mjs, env-ready]
    stop: [node, .adlc/project.mjs, env-stop]
  machines:
    local: {transport: local}
    linux:
      transport: ssh
      target_env: ADLC_LINUX_SSH    # Preconfigured SSH alias; never a password in YAML.
      root_env: ADLC_LINUX_ROOT
verification:
  baseline: [static]
  unknown_change: [static, full]    # Unclassified paths can never downgrade to docs-only.
  rules:                           # Union every matching profile; these are target-repo examples.
    - {paths: ["docs/**", "**/*.md"], profiles: [docs]}
    - {paths: ["src/**", "tests/**"], profiles: [behavior]}
    - {paths: ["migrations/**", "db/**"], profiles: [database]}
    - {paths: ["ui/**"], profiles: [ui]}
    - {paths: ["src/state.ts", "src/integrate.ts"], profiles: [full, security]}
  profiles:
    static: {argv: [vp, check], timeout_minutes: 5}
    docs: {argv: [node, scripts/check-docs.mjs], timeout_minutes: 2}
    behavior: {argv: [vp, test, run], timeout_minutes: 10}
    database: {argv: [node, .adlc/project.mjs, verify-db], environment: ready, timeout_minutes: 15}
    ui: {argv: [node, .adlc/project.mjs, verify-ui], environment: ready, timeout_minutes: 15}
    full: {argv: [vp, test, run], timeout_minutes: 15}
    security: {argv: [node, .adlc/project.mjs, verify-security], timeout_minutes: 10}
  checkpoint_checks: [[node, .adlc/project.mjs, inspect-checkpoint]]
  artifact_publish: []              # Optional argv; stdin metadata, stdout {uri,sha256} JSON.
  inline_log_kib: 256
  required_ci: [adlc-policy, adlc-verify]
  flaky_pass: false                 # Retries retain failures; no red-to-green laundering.
approvals:
  human_logins: [jayanthponnada-caw] # For GitHub responses; host events use trusted user-origin receipts.
  protected_paths: [".adlc.yaml", ".github/workflows/**", ".adlc/**"]
  human_for: [intent-change, retained-data-delete, production, policy-change]
```

`inherit` resolves to the initiating host's actual model once and is recorded; unknown identity cannot satisfy a constrained model role. Model lists are allowlists, not fallback ladders; the coordinator selects a permitted available entry. Effort levels unsupported by a model cause a clear readiness error, not silent downgrading. Explicitly configured unused profiles may remain dormant; selecting one with a missing script blocks and names the script. The factory never generates a fake database/UI check just to make this sample green.

## 9. Skills and agent surface

Ship one standard Agent Skills entry, `skills/adlc/SKILL.md`, <=500 estimated tokens: call `next`, obey its typed action, preserve scope, stop for a typed human request. Ship nine phase cards at <=200 tokens each, a <=200-token office-hours card, and a <=250-token independent-challenge card. First-party context per job stays <=2,000 estimated tokens excluding source/spec/evidence; CI enforces UTF-8-byte upper bounds rather than adding a tokenizer dependency. Load one phase and its selected skills, never the whole lifecycle guide.

Three generated roles: coordinator, worker, reader. Office-hours/grilling use coordinator; gathering/planning/build/archive methods receive worker access limited to their declared artifacts or product scope; challenges/reviews use reader. A research skill that writes a report gets an isolated artifact worktree, not a contradictory read-only assignment. Specialist methods such as security/UI/TDD are slots, not another permanent persona hierarchy. Canonical skill/role sources live once in `skills/` and `templates/`; `init --sync` copies owned output into `.agents/skills/adlc`, `.claude/skills/adlc`, `.claude/agents`, and `.codex/agents`, with digest checks. Copies work on Windows without symlink privileges. Existing skills are referenced, not vendored or rewritten.

Runner interface: `execute(job, cwd, role, model, effort, schema) → observed identity + validated result`. Two thin adapters invoke installed CLIs, not SDK internals: [Codex non-interactive mode](https://learn.chatgpt.com/docs/non-interactive-mode) has JSONL events and `--output-schema`; [Claude's CLI](https://code.claude.com/docs/en/headless) supports print mode and structured results. The driver captures process exit, fresh invocation ID, timestamps, and usage if available. Permission settings come from role/host policy; never install blanket full-access settings. Test the installed adapters' structured-result capabilities in `doctor`; an unavailable required capability blocks that host path.

Agent result schema: `{job, input_digest, outcome: done|findings|blocked|needs-human, artifacts[], findings[], request?}`. The driver, not model-authored JSON, supplies actor/model/exit/evidence provenance. Wrong input digest, malformed output after one retry, a reused builder invocation as reader, or a changed review checkout fails acceptance. A fresh reviewer receives scope, current diff, criteria, and standards; it examines these before reading the worker's explanation. Re-review receives stable finding IDs and prior dispositions. This is independence of execution/context, not proof that two models cannot share a blind spot.

Slots select a `SKILL.md` path or a tiny built-in card. A standard envelope supplies scope, authority pointers, output schema, and permission; it does not replace a dependency's method. Third-party Markdown output is evidence; the driver can ask for a separate result envelope without regex-parsing its prose. A skill requiring human invocation or confirmation makes that requirement visible before dispatch. Plan-time agreement can satisfy TDD's seam-confirmation requirement; absence of agreement cannot. Skills such as code-review retain their required internal reader fan-out: pre-tool hooks reserve each child under its parent job, enforce model/depth/cap limits, and release on observed completion. A host unable to intercept that delegation must refuse the composite slot, not silently skip its readers. Use OpenSpec's CLI/file contract for artifacts, not custom task-checkbox regexes when the tool can validate them. Swapping the planning tool also requires its artifact adapter; swapping another skill in the same slot requires only one YAML value.

Hooks remain advisory context/transport helpers: SessionStart prints `next`; PreCompact records a durable checkpoint request; Stop/SubagentStop reconciles pending jobs; user-response events provide approval provenance when the host exposes a supported contract. A checkpoint needing permission becomes a pending request, not a hidden hook commit. Passing judgement/process receipts cannot be supplied with `record`. If a host cannot attest human-origin answers, use an authorized GitHub reply `adlc approve <request-id> <digest>`; verify author permission and fetch it directly. Shell-text deny hooks are not a security sandbox; required server checks and protected branches are the merge backstop.

## 10. Parallel environments and remote machines

The reusable layer owns only `create → ready → stop`, allocation, and receipts. Use `git worktree` locally; one worktree per active session, detached snapshots for readers, and temporary job branches only when isolation is needed. Default to one writer/session. Preserve unrelated dirty work; never stash, reset, clean, or delete it to create an environment. Fresh sessions start from fetched default branch unless a recorded prerequisite requires a specific local/remote commit.

Allocate a free port block through the same state transaction as the environment record, unique per machine. Hashing chooses a candidate, not a reservation; readiness also binds/checks actual ports and retries collisions with unrelated programs. Export `ADLC_SESSION`, `ADLC_ENVIRONMENT`, `ADLC_EPOCH`, `ADLC_PORT_BASE`, `ADLC_ROOT`, and `COMPOSE_PROJECT_NAME=adlc-<repo-hash>-<E>` to project hooks. Ports are loopback-bound; databases/volumes must use the environment namespace. Existing Compose/devcontainer/mise scripts remain project-owned. A worktree alone is never called a ready service environment.

Hooks are idempotent and return a validated receipt naming resources created; secrets stay in machine credential stores. The CLI checks resolved roots, symlink/junction escapes, allocation uniqueness, and receipt binding; project hooks check their actual service topology, including shared container names and database namespaces. Missing isolation proof blocks service-backed tests. `stop` stops only recorded compute; it never removes retained databases or volumes. v1 has no destructive cleanup command. Clean, merged worktrees may be removed after verified completion; dirty/unmerged paths stay with a recovery instruction.

Remote machines are preprovisioned with Git, Node, ADLC, selected agent CLI, credentials, and project dependencies. Use existing OpenSSH, one JSON request on stdin, and an installed `adlc` remote entry; SSH invokes a fixed command, never a ticket-derived shell program. Remote requests name repo/session/job IDs, not arbitrary executable text. The receiver fetches the pinned commits, creates the environment, reserves its own machine slots, and starts its own subagent process. Same driver contracts and fencing apply locally/remotely; no bespoke network service, tunnel manager, container scheduler, or key copying.

`handoff S --to linux` can implement on Windows and run final tests on Linux while preserving S. Read-only tester jobs may also target another machine without transferring coordinator ownership. The source machine supplies no `.env`/transcript state; remote credentials already belong there. `doctor --machine linux` checks paths/capabilities and reports a bootstrap remedy instead of opportunistically installing software.

## 11. Context-appropriate verification and the merge gate

At Plan, create explicit obligations per acceptance criterion: observable behavior, risk, public interface under test, selected profile/case, required environment, and expected evidence. Deterministically union baseline profiles, all changed-path rules, and these planned obligations; a reader can add proof, not remove a policy minimum. Default unknown code to full relevant suite. No arbitrary coverage percentage, mandatory E2E for a typo, or universal architecture audit.

| Context | Minimum meaningful proof |
| --- | --- |
| Prose/config-only | Applicable syntax/link/schema checks; independent meaning review; no manufactured behavior test |
| Behavioral bug | Regression reproducer fails for the intended reason, then passes; affected public-interface tests |
| Database/transaction/provider logic | Real isolated dependency, constraints/rollback/idempotency cases; mocks alone insufficient |
| UI behavior | Existing browser harness, interaction/accessible-state checks, relevant viewport evidence; design slot when enabled |
| Performance claim | Repeatable before/after workload on stated hardware/data; latency/resource/query-plan evidence as relevant |
| Auth/destructive/public contract | Focused adversarial/integration/compatibility proof, specialist review, applicable human authorization |

Profiles run project commands; ADLC does not build a universal related-test detector. A case selects a declared project test target, never free-form shell. Receipt fields: job/session/epoch, argv, cwd-relative binding, code commit/tree digest, base SHA, config/plan digests, environment identity and readiness revision, dependency/tool versions, start/end, exit, output hash, artifact URI, and whether the result is local or CI. No green assertion from prose. Missing durable output is an evidence gap; local raw logs remain pending until sanitized/artifact publication succeeds. Fresh evidence on a second machine records that machine, rather than overwriting earlier failures.

Candidate-wide review/proof requires a clean committed worktree and exact tree identity. Intermediate dirty-task proof is diagnostic until a checkpoint proves the same tree. Artifact-only control-branch updates do not invalidate code proof; any product-tree change does. A docs-only profile is allowed only when **every** changed path is classified as docs and no plan/risk rule adds stronger proof. Failing commands are retained even after a successful rerun; unresolved flakiness blocks the affected required gate.

Merge sequence:

1. Reserve the repo integration slot in remote state; fetch PR head H and default base B. Recheck claim, intended target, current ticket revision, and base-owned policy.
2. Bring B into the session branch with a normal merge, never rewrite published history. Conflicts return to a Build repair. Any new candidate H restarts its required proof/review before merge.
3. Run selected proof on the resulting candidate; require a fresh independent review, every criterion evidenced, no blocking findings, no unfinished subloop, and content-bound human approvals where required.
4. Require named CI checks for this exact H, from the expected workflow/application, not a similarly named self-reported status. Policy runs trusted released CLI/config from the base branch and reads head records as data. Product tests run in an unprivileged head checkout without policy credentials/secrets; changed CI/policy files require a separate authorized policy review and cannot weaken the current gate.
5. Require server branch protection/rules: no direct default-branch pushes, required policy/test checks, current-base/strict update requirement, and dismissal of stale approvals. `doctor` refuses unattended merge if these cannot be confirmed. Base advancement invalidates the pair and returns to step 2; local serialization alone cannot close this race.
6. Merge through `gh` with the expected head SHA only when base policy grants agent merge; otherwise print the ready PR/human action. Re-fetch to confirm the actual merge before marking success.
7. Publish the merge result and release the integration slot. If the process died after server merge, triage observes the PR's merged commit and finishes bookkeeping idempotently instead of merging again.

OpenSpec spec-sync/archive is part of the **reviewed product candidate before merge**; Consolidate verifies the merged archive and closes control records. It must not create unreviewed post-merge spec edits. Other sessions' outstanding deltas may conflict normally and reopen their affected plan/proof. No direct accepted-spec write from the state branch.

## 12. Onboarding and developing ADLC with ADLC

`init --dry-run` inspects repository instructions, Git state/remotes, existing tracker/planning/test tools, and host capabilities; print a concrete proposed file diff and missing decisions. `init` preserves existing files, installs only owned managed blocks, and creates no product starter. It does not change branch protection, push state, install packages, sign in, or launch services without the corresponding owner authority. First `start` creates the remote state branch under standing checkpoint permission; ask-mode produces a bound request. No approval to read or regenerate an already-owned reversible local file.

`doctor` checks version/schema compatibility, remote atomic-push capability, configured executable resolution, selected skill files and their lock hashes, host structured output/permissions, actionable verification commands, state-branch readability, and required GitHub protection for integration. It distinguishes required errors from dormant optional capabilities. It prints exact fixes and reruns cheaply; no “upgrade everything” prerequisite. `init --sync` reconciles generated-file drift; owner edits outside managed blocks survive. Fresh clone: install pinned ADLC, `init --sync`, `doctor`, `next`.

Dogfood in this repo with the Markdown tracker on the state branch and the same gate engine; do not special-case ADLC tickets. Bootstrap M1/M2 through ordinary reviewed PRs before the tool can enforce itself. A broken release can be repaired with the last trusted published CLI; record the incident, do not add a permanent bypass flag.

Tests exercise the real CLI and deep module interfaces: temporary bare Git remote plus two clones for claim races/fenced handoff/atomic publication; interruption before/after remote acceptance; stale proof; malformed skill output; two provider fixture streams; Windows paths/junctions and environment collisions; exact-head/base policy rejection. Mock provider/tracker transport, not Git's concurrency semantics. One opt-in live contract smoke per provider/release, never an LLM in normal CI. Skill behavior gets a small scenario suite when prompts change, not an eval for every prose edit.

CI: Windows/Linux on Node 24/26 for lint/types/tests/packed-bin smoke; one macOS package smoke. `vp check`, `vp test run`, `vp pack`; install the resulting tarball into a clean fixture and invoke `adlc version`, `init --dry-run`, and `doctor`. Publish npm from protected signed-off semver tags with provenance; `package.json` owns version, generated artifacts read it. Release notes name behavior changes and migration requirements; one schema migration path per released version, no speculative migration framework. Commit CONTRIBUTING, a <=100-line quickstart, architecture/authority notes, and a minimal release checklist. Scheduled live provider smoke catches upstream drift without blocking unrelated work on provider outages.

## 13. Repository structure

```text
adlc/
  package.json                  # bin, engines, exports, scripts; one distributable package
  package-lock.json             # one package manager, reproducible toolchain
  vite.config.ts                # check/test/pack configuration
  tsconfig.json
  .adlc.yaml                    # this repo dogfoods the public configuration
  .adlc/project.mjs             # project-specific checks and optional environment hooks
  AGENTS.md / CLAUDE.md
  src/
    cli.ts                      # command table + renderers
    schema.ts                   # schemas/types, emitted protocol JSON Schema
    state.ts                    # Git record transactions and fencing
    lifecycle.ts                # pure next/transition/invalidation decisions
    gates.ts                    # gate predicates and finding dispositions
    proof.ts                    # command receipts and artifacts
    run.ts                      # bounded waves, jobs, budgets
    hosts/codex.ts / claude.ts   # documented CLI transport only
    environment.ts              # allocation, worktrees, hooks, SSH entry
    tracker.ts                  # Markdown + read/projection GitHub adapters
    integrate.ts                # exact-candidate PR/CI/merge path
    onboard.ts                  # init, doctor, owned-file sync
    process.ts                  # argv execution, timeout, output limits
  skills/adlc/SKILL.md
  skills/adlc/references/        # nine tiny phase cards; not a second specification
  templates/                    # role/hook snippets, office-hours/challenge cards
  tests/                        # CLI/real-Git integration + provider fixture streams
  scripts/                      # docs/budget/package checks; no duplicate lifecycle
  openspec/                     # this repo's actual planning artifacts
  docs/
    wiki/brief.md
    research/                   # existing evidence, not shipped agent context
    council/round1-sol.md        # this proposal
    architecture.md / quickstart.md / releasing.md
  CONTRIBUTING.md
  .github/workflows/ci.yml
  .github/workflows/release.yml
# Remote adlc/state has the separate tickets/sessions/jobs/environments/records/artifacts tree.
# dist/, caches, host-local state, worktrees, secrets, and logs are not source authorities.
```

## 14. Ordered build plan and hard budgets

Each milestone ships a usable increment, with later limitations explicit rather than advertised as complete. Modules are deep where useful: `transact(expected, command)`, `next(snapshot)`, `execute(job)`, and `verify(candidate)` hide coordination once; do not introduce a general plugin bus.

| Milestone | Independently useful delivery / required demonstration | Runtime source budget |
| --- | --- | ---: |
| M1 | Packed Windows CLI; schemas; YAML config; `init/doctor/next`; tiny host entry and generated help; no autonomous execution yet | cli 220 + schema 320 + onboard 280 = 820 |
| M2 | Markdown tickets, session lifecycle, typed gates, real-Git remote claim/checkpoint/handoff; two-clone race/crash proof | state 440 + lifecycle 320 + gates 280 = 1,040 |
| M3 | Context-selected command verification, immutable receipts, scoped checkpoints and artifact handling; missing proof blocks | proof 260 + process 200 = 460 |
| M4 | Two provider CLI adapters, bounded job waves, independent review, swappable slots; one ticket completes through Verify on each host | run 300 + hosts 300 = 600 |
| M5 | Isolated environments and preconfigured SSH machine; implement Windows/test Linux handoff; no retained-data cleanup | environment 400 |
| M6 | GitHub intake/projection and protected PR integration; exact-head/base gate and crash-after-merge reconciliation; complete lifecycle | tracker 260 + integrate 420 = 680 |

**Hard runtime budget: 4,100 authored source lines**, including 100 unallocated lines above the module estimates. **Hard shipped-product total: 8,000 lines**, comprising runtime 4,100 + tests/fixtures 2,100 + skills/templates 500 + contributor/user docs 700 + build/CI/config/scripts 600. Count nonblank lines, including comments; exclude generated output, dependency locks, imported third-party skills, and existing research/council/brief material. These are planning ceilings, not targets to pad. If a milestone cannot fit, cut an optional adapter/presentation feature before enlarging the gatekeeper; changing the ceiling is an explicit architecture decision, not a release fix.

Requirements trace: R1 gates/jobs M2–M6; R2 three mandatory methods M2/M4; R3 multi-session M2/M4; R4 checkpoints/handoff M2/M5; R5 environments/remote agents M5; R6 existing CLI/skills throughout; R7 triage/subloops M2/M4; R8 proof M3/M6; R9 selected reference strengths M2–M6; R10 budgets throughout; R11 Markdown/YAML M1/M2; R12 CLI M1 onward; R13 slots/model/behavior config M1/M4; R14 onboarding M1; R15 CI/release/dogfood each milestone; R16 TypeScript/Node/Vite+ M1. No milestone is called “the complete factory” before M6's integration proof.

## 15. Deliberate omissions and my five largest risks

Leave out: GUI/TUI/HTML reports; daemon/polling service; app starters/deployment; multi-tracker bidirectional sync; Linear/Jira until requested; cloud provisioning; LLM gateway/SDK abstraction; nested writable worker swarms; stacked PRs; broad auto-test-selection heuristics; mandatory maps/architecture reports; custom review scoring algebra; TOON; self-modifying calibration; destructive resource cleanup. Mandatory office hours/grilling are justified by intent alignment, not by document count: reject compulsory workshop length and repeated confirmations of an unchanged contract.

1. **The state branch serializes publication.** Great for a small team, poor for hundreds of writers; limit transactions to real boundaries and measure contention. Shard by session only after observed contention justifies a more complicated cross-session claim protocol.
2. **Claims without automatic expiry can strand work.** This is a deliberate correctness tradeoff; triage exposes abandoned ownership and human-authorized recovery increments the epoch. Never disguise a local PID test or timeout as cross-machine fencing.
3. **Provider/skill drift can break the thin adapters.** Pin tested versions/hashes, capability-test, keep fixture streams, and refuse unknown contracts. A custom third-party planning artifact adapter costs more than a one-line skill replacement; do not hide that exception.
4. **Evidence quality still needs judgement.** A receipt proves what process ran, not that its assertions capture user intent; independent criterion-by-criterion review and meaningful regressions remain essential. Same-credential hostile actors are outside the model; server protection is mandatory for unattended integration.
5. **The 4,100-line runtime ceiling is aggressive.** Remote interruption, Windows process cleanup, and GitHub provenance are the likely overruns. Keep execution foreground and recovery explicit, use existing host/CI primitives, and ship the local gated loop before adding remote polish; never drop fencing, exact-candidate proof, or authentic human stops to make the count fit.
