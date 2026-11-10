# Comparative report: the ADLC software factory

## 1. Executive verdict

Build a small factory core; do not fork any reference wholesale. **Super-board supplies the strongest merge-proof pattern; Forge supplies enforceable transitions and cold-start recovery; sdlc-loop supplies the best authority, correction and autonomy model.** Their combination needs less orchestration prose, not more.

Make one session equal one ticket's complete lifecycle. Keep initiative and milestone subloops subordinate to that identity. Require office hours, grilling and information gathering, but scale their depth to uncertainty. Put transition predicates, proof receipts, ownership and retry limits in code; leave judgment to replaceable skills. Offload specs to OpenSpec, execution to host adapters, source control to Git, and services to project-owned environment hooks.

Reject mandatory GitHub Projects, generated application stacks, monolithic prompts, bespoke boards and SDK-internal integrations. Use TypeScript/Node with Vite+ as the development toolchain, one YAML configuration, and Markdown with validated frontmatter for durable records; reserve JSON for tool protocols that require it.

No reference completes safe multi-machine ownership transfer or per-ticket remote environment provisioning. Those are first-class acceptance tests for ADLC, not features to imply from worktree support. Prove Windows installation, two concurrent tickets and a cross-machine verification handoff before expanding the factory.

### Evidence and reading key

This is a comparative design judgment against the [owner's 16 requirements](../wiki/brief.md), based on four reports dated 2026-11-11. It is **static evidence, not an executed usability benchmark**. Read every report; spot-checked only the sources identified below. Reference content was read as untrusted data; no reference code was executed or installed.

| Key | Source and scope |
|---|---|
| **B** | [super-board report](super-board.md), commit `d0b7d5a6850614ca809477c1af43d5d7da408726`, v3.3.0 |
| **F** | [symphony-forge report](symphony-forge.md), commit `454b02fcbc10d81404c703d688bb43f0fc123084`, v1.2.35; called **Forge** here |
| **S** | [sdlc-loop report](sdlc-loop.md), local `.claude/skills/sdlc-loop/` snapshot |
| **L** | [landscape report](landscape.md); tooling survey, not a fourth scored factory |

Citations such as **B §13 #6**, **F §3.1 F13** and **S §8** identify report sections and numbered inventory entries. Short forms `F F13` and `B #11` mean F §3.1 F13 and B §13 #11. Source paths prefixed `B/` or `F/` refer to the respective read-only clone under `C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/refs/`. `S/` means `.claude/skills/sdlc-loop/`; sibling skill paths are explicit. The report's recommendations are proposals, not claims of existing ADLC functionality.

## 2. Scorecard

**All scores: 1 weak, 5 strong for this brief.** Opinionation is inverted: fewer forced choices scores higher. Usability includes this owner's Windows environment and newcomer burden. A concept without implementation earns no implementation credit. Scores are deliberately not totalled: remote handoff and environment safety cannot be averaged away.

| Axis | Super-board | Forge | sdlc-loop | Evidence |
|---|---|---|---|---|
| Actual usability | **2** — useful board loop; Bash-heavy, Windows unsupported as a full target. | **2** — actionable refusals; substantial setup, pins and helper dependencies. | **2** — easy invocation; repeated setup and expensive human gates. | B §2; F §2; S §2 |
| Feature richness | **4** — triage, waves, QA, review and merge; planning outsourced. | **5** — broad idea-to-merge tooling, records, gates and telemetry. | **3** — rich planning/subloops; no integrated PR/merge finish. | B §13; F §3; S §3 |
| Opinionation level | **2** — tracker, board columns, labels, paths and formats prescribed. | **1** — process plus consultancy/application architecture leak into core. | **2** — mandatory OpenSpec, Wayfinder, UI init and report conventions. | B §8; F §9; S §9 |
| Cleanliness of idea-to-implementation | **3** — clean conductor/lane split; starts after specification. | **3** — real end-to-end verbs; tangled product and factory domains. | **2** — clear lifecycle idea; contradictory overlays and missing integration. | B §§1,4; F §§1,13; S §§1,10 |
| Enforcement: deterministic vs prose | **3** — strong merge boundary; lane behavior mostly prose. | **4** — commands, hooks and base-policy CI enforce boundaries; judgments remain LLM-made. | **1** — readiness script; almost all lifecycle gates advisory. | B §3; F §4.2; S §4 |
| Records/lookups: tokens per work unit | **2** — cheap board reads; potentially >25k instruction tokens/card across lanes. | **1** — ~45k-token skill, bulky briefs and cross-source state reconstruction. | **2** — ~15–24k phase load plus ~3.5k common; append logs grow. | B §5; F §6; S §§2.4,5 |
| Dependencies: offload vs own; maintenance stress | **2** — reuses tools/skills; hardcoded names, many runtimes and custom GraphQL machinery. | **1** — owns too much; SDK internals and exact review-helper pin add breakage. | **2** — mostly composes skills; invasive overlays erase the maintenance benefit. | B §9; F §10; S §10 |
| Multi-session / multi-ticket | **4** — concurrent independent card chains and dependency waves; weak distributed claims. | **3** — many items, machine lanes and overlap ordering; coordinator-bound. | **1** — one writer, sequential milestones, no session queue. | B §4; F §5; S §6 |
| Multi-machine handoff | **3** — GitHub evidence/branches travel; locks and in-lane resume do not. | **3** — committed state, assignment and handover; local logs and ownership gaps remain. | **1** — local discovery and temp artifacts; record publication unspecified. | B §§4–5; F §6; S §6 |
| Parallel environments | **2** — worktrees and careful cleanup; no ports/DB/service isolation. | **2** — worktrees and resource lanes; remote sandboxes unbuilt. | **2** — strongest isolation specification; no reusable provisioner or allocator. | B §6; F §7; S §7 |
| Verification quality | **4** — verifies current-base combination, head pinning, QA/runtime hooks. | **3** — related tests, required CI and review; selection and functional proof have gaps. | **2** — context-sensitive tiers; undefined policy and hand-authored proof. | B §7; F §8; S §8 |
| Extensibility / config | **3** — many settings and custom sources; lane swaps touch several files. | **2** — TOML/model routing; generated skills and stages tightly owned. | **2** — rich skill composition; names/contracts scattered across 4–14 files. | B §10; F §11; S §10 |
| Onboarding | **3** — resumable eight-step wizard; large prerequisite footprint. | **3** — init/sync/doctor/upgrade cover lifecycle; version friction remains. | **2** — useful dependency checks; interactive setup chain and mirror drift. | B §2; F §§2,3.1 F36; S §2.1 |
| Self-development hygiene | **4** — offline safety tests, releases, behavioral evals; lint/Windows gaps. | **3** — dogfooding and broad CI; huge test/process footprint, manual release. | **1** — no lifecycle tests, CI, release gate or prompt evaluations reported. | B §11; F §12; S §§4,11 |

**Efficiency caveat:** instruction bytes ÷ 4 are estimates, not measured billed tokens or runtime. Duplicate host copies increase maintenance/storage, not necessarily tokens in one invocation. None reports comparable total tokens **read and written per completed ticket**, including retries, cache hits and record updates. ADLC must measure that directly. (B §5; F §6; S §§2.4,5; L §2.)

## 3. Feature matrix

Coverage is the union of reported features, including dependency-provided, legacy and planned features; related variants share a row only when the factory decision is identical. **Good** = substantive implementation supported by the report; **Mixed** = implemented with material limitations; **Prose** = instructions/judgment without mechanical enforcement; **Planned** = not found implemented; **—** = not found in the reviewed material, not proof of impossibility. Quality labels remain static assessments.

**ADOPT** preserves the mechanism; **ADAPT** preserves the useful function with changes; **SKIP** excludes it from the initial factory core. Adoption is conceptual, not an instruction to copy source or ignore licensing.

### Intake & triage

| Feature | B | F | S | Factory verdict and reason | Evidence |
|---|---|---|---|---|---|
| Single idea-to-work front door | Mixed: board/collect entry | Good: `start`, validated lane reply | Prose: infer start/resume | **ADAPT** — one CLI intake with structured result; no line-format protocol. | B §2; F F1; S §2.2 |
| Ticket readiness / acceptance-criteria lint | Mixed: 19-criterion skill | Mixed: why/done-when and shape checks | Prose: observable tasks | **ADAPT** — check required fields mechanically; semantic clarity needs judgment. | B §13 #28; F F2, §4.2; S §§3–4 |
| Duplicate, in-progress, scope-overlap, ambiguity and size preflight | Good: mechanical candidates plus cheap judge | Mixed: scope/size checks | Prose: intake assessment | **ADOPT** — cheap rejection before allocating expensive workers. | B §13 #5; F F2,F24; S §3 |
| Multi-source bug collection: Sentry/PostHog/GitHub/PR/custom | Mixed: plugins, fresh verifier, fingerprints, dry-run default | — | — | **ADAPT** — optional intake adapters; preserve dedupe and read-only preview. | B §§9–10, §13 #26 |
| Route batch size to direct implementation versus board | Mixed: 1–5 / 6+ handoff | — | Prose: direct versus subloop | **ADAPT** — route by dependencies/risk, not a universal ticket-count cutoff. | B §13 #27; S §3 |
| Small fix versus planned story / promotion escape | Label lanes; no own planning | Good: five-code-file/interface rule, promote or allow-large | Prose: direct milestone path | **ADAPT** — configurable escalation; every path retains mandatory intake stages. | B §3; F F2; S §3 |
| QA-only ticket bypasses implementation | Good: `qa` label routes directly to testing | — | — | **ADAPT** — verification-only work is a legitimate ticket path; retain intake and recorded proof scope. | B §§3–4 |
| Backlog, later ideas, blocked and human-needed work | Good: board columns/sweeps | Mixed: ideas, questions and item files | Prose: queued local issues; triage separate | **ADAPT** — one ticket index with distinct execution and human-action states. | B §§3–5; F §§3,5; S §§3,6 |

### Planning & grilling

| Feature | B | F | S | Factory verdict and reason | Evidence |
|---|---|---|---|---|---|
| Office hours as an explicit required stage | — | —: explorer is not that contract | —: orientation is not named office hours | **ADAPT** — add a bounded problem/outcome conversation with a durable result. | Brief R2; B §1; F §4.1; S §1 |
| Grilling / uncertainty exploration | External `/grill-me`, Wayfinder | Mixed: explore/grill roles and discovery | Prose: mandatory map and ≥3 human tickets | **ADAPT** — mandatory stage, variable depth; resolved context can satisfy questions. | B §1; F F1,F20; S §§2.3,3 |
| Claim / evidence / disposition intake matrix | — | Mixed: explorer findings | Prose: frozen `INTAKE.md` | **ADOPT** — distinguish verified facts from unresolved assumptions before planning. | S §§3,12; F F1 |
| Frozen outcomes, scope, exclusions and completion boundary | Ticket ACs | Good: approved plan sections/hash | Prose: VISION freeze | **ADAPT** — freeze an identified content version; corrections explicitly invalidate gates. | F F3,F13; S §§1,3 |
| Six-phase lifecycle and milestone subloops | Build→QA→review lanes | Story/task/fix flows | Prose: phases 0–5, inherited early gates | **ADAPT** — ticket lifecycle is primary; subloops inherit still-valid proof. | B §3; F §4.1; S §3 |
| Human-visible plan separated from builder detail | — | Good: approved top / builder bottom | Prose: VISION/PLAN/OpenSpec separation | **ADOPT** — approval covers outcomes, not every implementation edit. | F F3; S §5 |
| Independent cold read / orientation challenger | Build/review only | Good: bounded scored cold read | Prose: pass or mismatch challenge | **ADAPT** — one bounded independent plan challenge, with explicit blockers. | F F4; S §3 |
| Questioner / answerer / challenger decision subloop | Prose: decision policy | Mixed: explorer/reader roles | Prose: delegated post-handoff decisions | **ADAPT** — use for consequential uncertainty; persist decision and evidence, not debate transcripts. | B §3; F F1,F4; S §§1,3 |
| Map expansion test and decision index | External Wayfinder | — | Prose: three-condition YAGNI test | **ADAPT** — optional map for real decision fog; no minimum ticket quota. | B §1; S §§3,10 |
| Spec proposal/design/tasks/deltas, validate/sync/archive | External planning pack | Mixed: own specs/decisions/roadmap | Mixed: OpenSpec CLI plus skills | **ADAPT** — let OpenSpec own its artifacts and lifecycle; factory checks its CLI contract. | B §1; F F32; S §4; L §3 |
| Per-task proof requirements and dependency plan | External to-spec/to-tickets | Good: Scope/After and Done-when | Prose: every task has observable proof | **ADAPT** — compile plan into dependency and proof references without duplicating specs. | B §§1,4; F F24; S §§3–4 |
| Domain glossary and decision records | External domain-modeling | Mixed: own ADR commands | Prose: routed domain-modeling | **ADOPT** — retain project vocabulary and durable decisions as Markdown. | B §9; F F32; S §10 |
| Prototype / research evidence before implementation | External planning | Mixed: canvas/design/FDE flow | Prose: research/prototype routes | **ADAPT** — optional evidence tools under the mandatory information-gathering stage. | F §3.2 T3–T4; S §§2.4,10 |
| Spec success measures, confirmation hash and check-back/payback | — | Good: metric/baseline/target/date, hash | — | **ADAPT** — record outcome measures when useful; reuse tracker for follow-up. | F F32 |
| Consultancy discovery, client sign-off, INR/Mainline conventions | — | Mixed: implemented domain flow; some options planned | — | **SKIP** — application/business-specific process does not belong in the factory core. | F §§3.2 T4–T6,9,13 |

### Session state

| Feature | B | F | S | Factory verdict and reason | Evidence |
|---|---|---|---|---|---|
| Durable state independent of chat memory | Good: board/PR comments | Good: committed per-item JSON | Mixed: local Markdown; publication unclear | **ADAPT** — versioned ticket/session records in Git; tracker is an adapter/projection. | B §5; F §6; S §5 |
| One writable authority per fact | Good principle; local lock exceptions | Mixed: item truth plus reconstructed board | Prose: explicit authority table, duplicated phase | **ADOPT** — define owners in schema; derive displays and summaries. | B §1; F §§1,6; S §§1,5 |
| Session/repo/branch/worktree/fixed-point/change binding | Card branch/worktrees | Good: item/session/branch identities | Prose: nine-field tuple | **ADAPT** — durable logical identity plus machine-local binding; handoff can change machine. | B §§4–6; F §§5–6; S §3 |
| Execution states and cadence modes | Board statuses | Structured item status | Prose: five live states; Autonomous/Guided/Pairing | **ADAPT** — typed state and pause-reason enum; cadence does not grant permission. | B §3; F §6; S §§1,3 |
| Human-only escalation and vision-breach stop | Mixed: category gates | Mixed: approval/stuck choices | Prose: closed human-only test | **ADOPT** — make reasons explicit; uncertainty alone is not a human gate. | B §3; F F7,F13; S §§1,12 |
| Material / narrow / tool correction, invalidate affected proof | Lane bounce/rebase | Mixed: review/hash invalidation | Prose: explicit correction taxonomy | **ADAPT** — retain semantic categories; compute what evidence becomes stale. | B §§3,13 #21; F §6; S §§1,3 |
| Stable milestone IDs and parent/subtask links | GitHub issue numbers/dependencies | Story/task keys | Prose: next unused `MNN` | **ADAPT** — collision-resistant IDs; sequence labels are presentation, not allocation locks. | B §4; F §6; S §6 |
| Progress/frontier/plan projection | Good: board + planner | Good: `next`, board facts | Prose: PLAN checkboxes duplicate issue state | **ADAPT** — compute one read model; never hand-maintain duplicate phase fields. | B §§4–5; F F28,F31; S §5 |
| Cold resume: exact next command and corrective refusals | Mixed: status + lane restart | Good: `next`, `Next:` refusals, SessionStart | Weak: filesystem discovery and six-plus reads | **ADOPT** — concise deterministic `next <session>` is the main agent interface. | B §§2,5; F §§1–2,F28; S §2.2 |
| GOAL prompt / native-goal activation | — | — | Prose: ≤150-line GOAL; harness-dependent self-prompt | **ADAPT** — generate a portable resume digest; native goal mode is optional. | S §§2.2–2.3,3 |
| PreCompact handoff / short lessons | Stop comment | Good: local snapshot + committed ≤30-line handover | Mixed: routed handoff in temp | **ADAPT** — publish compact durable checkpoint; local snapshots remain disposable. | B §5; F F29; S §§5–6 |
| Atomic state writes and rerunnable commands | Mixed: remote writes/coarse lane restart | Good: replace-on-write and record-driven reruns | — | **ADOPT** — interrupted transitions must resume without duplicating effects. | B §5; F §6 |
| Append-only events, torn-write repair, coalesced progress | PR/issue history | Good: fsync/repair/locks; local-only | Weak: unbounded hand-written issue logs | **ADAPT** — local detailed telemetry with retention; durable compact checkpoint summaries. | B §5; F F26; S §5 |
| Worker-to-human question suspends work until answered | Mixed: needs-you/blocked | Mixed: parsed `Question:` and note | Prose: awaiting-human in chat | **ADAPT** — structured pending question in the shared session record. | B §3; F F18; S §6 |

### Orchestration & subagents

| Feature | B | F | S | Factory verdict and reason | Evidence |
|---|---|---|---|---|---|
| Parallel card chains with typed stage outcomes | Good: workflow pipeline/schema | Mixed: CLI pipelines and handback | Prose: delegation | **ADOPT** — stop only the affected chain on non-advance; reconcile durable state. | B §13 #2; F F11,F22; S §3 |
| Dependency-ready waves; unreadable blocker is not free | Good: planner and dependency reader | Good: After ordering | Prose: sequential ready milestones | **ADOPT** — separate dependency selection from bounded admission. | B §13 #3; F F24; S §6 |
| Blocked/stranded sweep and approval refresh | Good: wave reconciliation | Mixed: `next`, dead-run cleanup | — | **ADAPT** — reconcile crashes and stale evidence before dispatch; do not steal live ownership. | B §13 #4,#25; F F23,F28 |
| Cheap classification / complexity-based model routing | Good: tier ladders, label authoritative | Good: kind/family TOML routing | Prose: choose per task | **ADAPT** — one allowed-model policy; semantic classification never overrides hard constraints. | B §4; F F20; S §3 |
| Raise effort after failed proof/review | Prose: rebuild decisions | Good: same-thread round escalation | Prose: diagnose/correct | **ADOPT** — bounded escalation before repeating an ineffective attempt. | B §13 #22; F F19; S §3 |
| Thin specialist roles / native subagents | Good: lane agents + truth checks | Good: generated small role files | Prose: helpers, single writer | **ADAPT** — capability roles from one source; do not copy all thirteen by default. | B §4; F F21; S §3 |
| Per-round worker brief assembled from current state | Mixed: large lane references | Mixed: assembled 48 KB template | Mixed: tuple + pointers/snapshot | **ADAPT** — stage contract, scoped inputs and proof references only; enforce size budgets. | B §5; F F17; S §§2.4,5 |
| Coordinator-only shared-record writes | Board lanes own their outputs | Mixed: coordinator/workers/item records | Prose: sole shared-artifact writer | **ADAPT** — one writer per session lease; isolated workers submit results, not shared edits. | B §1; F §§5–6; S §6 |
| Host/backend adapters: Claude and Codex | Mixed: workflow primary, Codex degraded, OpenCode halt | Mixed: SDK/native execution and handback | Weak: nominal portability, Codex install assumptions | **ADAPT** — capability detection and stable host contracts; fail clearly on unsupported enforcement. | B §§2,10; F F22; S §9; L §§4–5 |
| Legacy headless dispatcher | Mixed: opt-in legacy `claude-p` | — | — | **SKIP** — one execution contract avoids lifecycle drift across duplicate engines. | B §12 #2, §13 #40 |
| Machine-wide agent/test admission, fairness, load/memory controls | Runtime concurrency limit | Good: queues, dead-run release, test lane | — | **ADAPT** — configurable slots/resource classes; no universal half-core rule. | B §4; F F23 |
| Account usage-window pause / rate budget | Mixed: external status-line wiring | Token events; no equivalent guard reported | — | **ADAPT** — optional budget provider; distinguish quota wait from ticket failure. | B §13 #12; F §6 |
| Scope-overlap ordering across parallel tasks | Mixed: preflight detects | Good: Scope/After and older-item ordering | Prose: one shared worktree avoids concurrency | **ADAPT** — file scopes inform scheduling; shared services need separate reservations. | B §13 #5; F F24; S §6 |
| Stacked unmerged task bases | — | Mixed: reviewed base, re-review on landing | — | **SKIP** — independent/default-branch tasks first; stacking multiplies invalidation paths. | F F25 |
| One drive-to-finish command / all-items mode | Good: repeated waves | Good: `land`, overlap-aware `--all` | Prose: autonomous continuation | **ADAPT** — compose existing transitions; never hide pending human gates or infinite waits. | B §4; F F11; S §1 |

### Gates & guards

| Feature | B | F | S | Factory verdict and reason | Evidence |
|---|---|---|---|---|---|
| Executable stage transition predicates | Mixed: merge hard, lanes soft | Good: CLI order + hooks + PR policy | Prose: ~40 gate/rule assertions | **ADOPT** — code checks records/proof, not whether the model says it complied. | B §3; F §4.2; S §4 |
| Typed exits / refusal with next action | Good: usage/config/read/merge codes | Good: refusals, human-choice exit 3 | Mixed: dependency script only | **ADOPT** — stable machine status plus concise human remedy. | B §§2–3; F §1, F7; S §4 |
| Base-branch policy/config CI | —: no equivalent reported | Good: required `forge-pr-check` | — | **ADOPT** — a candidate cannot weaken the policy that judges itself. | F F16 |
| Local branch discipline / hook chaining | Mixed: protected-push/worktree guards | Good: pre-commit/pre-push, preserve existing hooks | Prose: checkpoint restrictions | **ADAPT** — hooks improve feedback; protected CI/merge policy is the independent backstop. | B §3; F F15; S §4 |
| Shell-command deny hooks | Weak: regex, fail-open, dynamic paths allowed | Mixed: shell tokenization; not a sandbox | — | **ADAPT** — block known bypasses, test Windows forms; never claim containment. | B §12 #9; F F14, §13 #10; L §5 |
| Secret/key-literal/deletion-scope guards | Mixed: concrete hooks, fail-open | Mixed: destructive-command deny | Prose: scope/secret inspection | **ADAPT** — explicit failure policy; use established secret scanning at checkpoint. | B §13 #23; F F14; S §4 #27 |
| Bound worktree path enforcement | Good: mandated `.claude/worktrees` | Good: item branches/worktrees | Prose: bound tuple invariants | **ADAPT** — enforce configured ownership, not one vendor's folder spelling. | B §6; F F15; S §4 #7 |
| Config change protection / project version pin | —: different config model | Good: worker edit restriction and command pin | Lock freshness only | **ADAPT** — record effective policy/tool versions; update through reviewed changes. | F §§2,4.2; S §4 |
| Verification-command readiness | Good: empty commands halt | Mixed: configured tests/checks | Prose: required proof | **ADOPT** — no fabricated default success when proof is absent. | B §13 #6; F §8; S §8 |
| Human risk gates: size/auth/money/schema; migration allowlist | Good: merge policy + env restrictions | Mixed: size escalation, approval | Prose: human-only test | **ADAPT** — project data defines risk; size is an escalation signal, not moral authority. | B §13 #8; F F2; S §1 |
| Gate-owned migration commands on allowlisted environments | Good: after verification, inside merge lock | — | Prose: environment/data permission boundaries | **ADAPT** — project supplies commands and retention policy; schema execution needs its own receipt and failure recovery. | B §3; B/scripts/super-board-merge-gate.sh:99–108; S §7 |
| Plan approval content hash and trusted host event | — | Good: event/session/runtime binding, replay protection | Prose: human-confirmed orientation | **ADAPT** — approve an immutable outcome revision; do not require verbatim plan reproduction. | F F13; S §2.3 |
| Merge approval bound to current PR head and permitted human | Good: trusted reply and SHA | Good: ready/review head checks | — | **ADOPT** — a new semantic candidate invalidates approval/evidence. | B §13 #9; F F12 |
| Validated external reads, bounded retry, unavailable-evidence halt | Good: shape validation, three attempts, halt 79 | Mixed: API errors keep CI not-green | — | **ADOPT** — unknown is not success; retry a classified transient error only. | B §13 #10; F F35 |
| GraphQL-cost-aware card reads and ID cache | Good: bespoke optimization | Command-local git/gh memoization | Reparse Markdown each resume | **ADAPT** — batch/cache within adapters; do not mandate Projects to justify a client. | B §5, §13 #11; F §6; S §5 |
| Required skill readiness on actual host | Good: resolver, brittle foreign names | Good: doctor; exact helper pin | Good: presence/name/link/source check | **ADAPT** — validate capabilities/contract versions, not an arbitrary upstream skill ID. | B §13 #13; F §§2,11; S §4 |
| Rebuild cap / repeated-root-cause stop | Mixed: deterministic hash computed by agent | Good: bounded rounds/stuck-P0 detection | Unbounded architecture recursion | **ADAPT** — runtime computes stable signatures; bounded attempts with explicit escape. | B §13 #22; F F7; S §2.3 |
| OpenSpec main-spec/archive boundaries | — | Own spec confirmation hashes | Prose: sync only at consolidation, archive immutable | **ADAPT** — check allowed writes by operation; keep archives readable for audit. | S §§3–4; F F32; L §3 |
| Throwaway prototype excluded from final delivery | — | Separate prototype/story flow | Prose: no prototype code at consolidation | **ADAPT** — isolate throwaway evidence; validate delivery contents without treating filename markers as proof. | S §4 #35, §10; F §3.2 T3–T4 |

### Review

| Feature | B | F | S | Factory verdict and reason | Evidence |
|---|---|---|---|---|---|
| Distinct Standards / Spec / Architecture / Simplicity judgments | Mixed: review + ponytail | Mixed: rules + Done-when + score | Prose: explicit separate axes | **ADOPT** — preserve findings' axis and source; avoid one vague approval. | B §7; F F6; S §§3,8 |
| Architecture opportunities loop until “All Good” | — | — | Weak: incompatible output contract, unbounded recursion | **SKIP** — bounded scoped architecture review with explicit blocker criteria. | S §§2.3,10; source correction §5.2 below |
| Review memory: stable findings and prior dispositions | Good: marker/R-ids/re-grade | Good: known/dismissed findings carried | Prose: issue dispositions | **ADOPT** — recheck changed/invalidated claims; do not rediscover settled findings. | B §13 #15; F F8,F9; S §3 |
| Independent hypotheses before builder summary / different reviewer | Prose: own hypotheses first | Good routing; cold-read behavior remains prose | Prose: independent challenger | **ADAPT** — separate reviewer context and evidence; independence is not proven by model naming. | B §13 #16; F §§3.1 F4,F6,8; S §3 |
| Adversarial truth-check agents with bounded brief | Prose: fixed brief | Mixed: reader/review loops | Prose: challenger | **ADAPT** — targeted second opinion for disputed/high-risk findings, not automatic fan-out. | B §13 #17; F F4,F6; S §3 |
| Simplicity review cannot block solely on preference | Prose: downgrade lone ponytail blocker | Mixed: Gain/Work/Harm bar | Prose: severity/disposition rules | **ADOPT** — require a concrete material consequence for blocking. | B §13 #18; F F5; S §3 |
| Gain / Work / Harm deterministic disposition | — | Good code; scores are LLM judgments | — | **ADAPT** — structured evidence/category/severity; retain cost-aware follow-up choices. | F F5; F/src/forge/score.py |
| Rare-case exemption and title/keyword severity floors | — | Weak: rare bypass and stack-specific title floors | — | **SKIP** — explicit risk categories outrank frequency; no magic words in finding titles. | F §§9,13; F/src/forge/score.py `holds`, `normalise` |
| Evidence-based dismissals / accepted risk | Mixed: review dispositions | Good: file:line reason and carry-forward | Prose: owner/reason/trigger deferrals | **ADAPT** — scoped evidence and authorized acceptance; keep audit trail. | B §7; F F8; S §3 |
| Known issues / spotted out-of-scope findings | Findings files | Mixed: 324 spotted files, weak pruning | Prose: queued enhancements | **ADAPT** — one deduplicated backlog with owner/trigger and archival policy. | B §5; F F9; S §3 |
| Bounded review rounds, recheck only repairs, stuck escalation | Mixed: rebuild cap | Good: caps, P0-only later rounds, owner choice | Prose: batched repairs/affected axes | **ADAPT** — cap loops without suppressing new serious regressions. | B §13 #22; F F7; S/references/verify.md |
| External read-only review helper, tolerant result parsing | External review skills | Mixed: read-only checkout, exact Autoreview commit pin | Skill overlays rewrite contracts | **ADAPT** — replaceable typed reviewer interface; schema compatibility over packaging identity. | F F6; S §10 |

### Verification

| Feature | B | F | S | Factory verdict and reason | Evidence |
|---|---|---|---|---|---|
| Project checks against candidate combined with current base | Good: scratch merge inside local lock | Mixed: close/trial merge, tests + required CI | No integration stage | **ADAPT** — make this a protected merge contract; local locks alone do not serialize remote writers. | B §13 #6; F F10,F12; S §6 |
| Require the reviewed head SHA at merge | Good when `--expect-head` supplied | Good: recorded ready/review commit checked | — | **ADAPT** — expected reviewed SHA is mandatory, not an optional warning path. | B/scripts/super-board-merge-gate.sh:49–63; F F12 |
| Acceptance-criteria / Done-when coverage | Prose: QA grades ACs | Mixed: review emits unmet-Done-when finding | Prose: task proof + OpenSpec heuristic | **ADAPT** — explicit requirement→proof mapping; text similarity cannot prove behavior. | B §7; F §8; S §8 |
| Unit→integration→E2E→no-test placement ladder | Prose: localization doctrine | Prose: test-first brief | Prose: conditional TDD routing | **ADOPT** — choose the cheapest proof that exercises the real failure mode. | B §13 #19; F §8; S §8 |
| Test-first execution | Prose: red for right reason | Prose: tests first; no traced hard enforcement | Prose: conditional TDD + overlays | **ADAPT** — request red/green proof for behavioral fixes; avoid ceremony for nonbehavioral edits. | B §7; F §4.2; S §8 |
| Proof ledger with command, exit code and candidate identity | PR evidence | Mixed: test/review receipts and events | Weak: hand-entered ledger | **ADAPT** — runner writes receipts with command, code, output artifact, candidate and environment. | B §5; F §6; S §§3,8 |
| Fixed-point candidate including dirty/untracked edits | PR diff | Committed head receipts | Prose: captured committed + staged/unstaged/untracked candidate | **ADAPT** — content-address a snapshot; remote execution requires publishing that exact snapshot. | S/references/verify.md:24–26; F §6 |
| Reuse valid proof; invalidate semantic changes | SHA-bound gate | Review/tree/diff hashes | Prose: affected-proof invalidation | **ADOPT** — rerun because inputs changed, not because bookkeeping advanced. | B §3; F §6; S §3 |
| Real dependencies, readiness before service tests | Runtime verifier | Repo-owned related tests | Prose: transactions/queues/providers and readiness | **ADAPT** — record service identity/readiness; isolated unit mocks cannot prove integration semantics. | B §7; F §8; S §§7–8 |
| Focused milestone checks versus final/full checks | Per-card QA + merge verify | Good: related tests, scheduled full suite | Prose: task/milestone/main tiers; policy undefined | **ADAPT** — select and approve a proof plan by risk/scope; configure authoritative checks. | B §7; F F33; S §8 |
| Related-test selection, sharding, docs/test-only skip | Project configuration | Mixed: substantial pytest-centric selector | Prose: context selection | **ADAPT** — call project test commands/selectors; test uncertainty broadens proof instead of silently skipping. | F F33; S §8 |
| Full-suite status as release/sign-off authority | Project CI independent of gate | Good: one default-branch status | — | **ADOPT** — bind full-suite result to exact release/default commit. | F F34 |
| Named required CI checks must exist and succeed | Project verify; no independent CI requirement | Good: explicit names, unavailable not green | — | **ADOPT** — missing/pending/error is not pass; waits are bounded and resumable. | B §7; F F35 |
| Project-owned feature verifier skill/map | Good: extension hook | Review rules/test configuration | Prose: narrowest domain skill | **ADAPT** — typed proof provider; projects supply domain knowledge. | B §13 #29; F §11; S §3 |
| Browser artifacts: screenshot/log/HAR and timing/heap comparison | Mixed: loopback Playwright/runtime compare | Mixed: design screenshots/UI checks | Prose: Impeccable audit, no harness contract | **ADAPT** — optional browser/performance provider selected by affected behavior. | B §13 #30; F §8; S §8 |
| Standalone site crawler / admin-API test-user bootstrap | Mixed: separate QA board and Supabase-specific secret use | — | — | **SKIP** — keep crawling/auth fixtures in an explicitly chosen project verifier, not a generic lifecycle skill. | B §§4,8,12 #3 |
| Model-free UI/design checks at desktop/mobile sizes | — beyond runtime harness | Mixed: 1440/375 screenshots and UI checks | Prose: UI audit | **ADAPT** — project-defined responsive/accessibility proof; avoid prescribing a UI stack. | F §8; S §8 |
| Security review / specialist routes | Prose: security prompt in QA | Mixed: review rules + vendored audit | Prose: selected skills | **ADAPT** — risk-selected security evidence; an LLM finding is not a scanner receipt. | B §13 #31; F §§3.2 T7,8; S §10 |
| Derived bookkeeping closure versus semantic edits | PR marker edits | Generated-state updates | Prose: content-sensitive classification | **ADAPT** — recognize only validated generated fields; path allowlists alone are unsafe. | S/references/verify.md:56–67; S §12 |

### Merge/checkpoint/sync

| Feature | B | F | S | Factory verdict and reason | Evidence |
|---|---|---|---|---|---|
| Safe checkpoint cadence / push-or-ask policy | Branch pushes, stop comments | Committed item state; close/assign push | Prose: scoped stage/secret review/commit/push at boundaries | **ADAPT** — one idempotent checkpoint publishes code plus required session records and verifies remote SHA. | B §5; F §6; S §3 |
| No force push / no empty checkpoint / authorized staging only | Protected-push hook | Git hooks/PR-only branch | Prose: explicit rules | **ADAPT** — mechanical ref/scope checks; no blanket staging of unrelated work. | B §13 #23; F F15; S §4 #27–29 |
| Open/update draft PR, review/checks, ready, merge sequence | Good: lane pipeline | Good: close and land verbs | — | **ADOPT** — merge is a lifecycle stage with evidence, not an implied consequence of push. | B §3; F F10–F12; S §6 |
| Merge authorization from trusted base configuration | Category policy config | Good: branch cannot self-authorize agent merge | — | **ADOPT** — decision authority belongs to accepted policy. | F F12,F16 |
| Squash merge and required branch/commit/PR writing formats | Good, strongly prescribed | Good, strongly prescribed | Prose: scoped checkpoints | **ADAPT** — repository policy selects merge/format conventions; no mandatory gitmoji or prose style. | B §8; F §9; S §3 |
| Conflicts as build/rebase work, then reverify | Good: back to Ready, not permanently Blocked | Good: trial merge and repair flow | No integration path | **ADOPT** — invalidate affected review/proof and re-enter the owning stage. | B §13 #21; F F10 |
| PR-body block writer / report markers | Good: owner-specific block updates | Mixed: embedded state/timing comments | — | **ADAPT** — compact links/summary only; keep bulk records out of mutable PR bodies. | B §13 #20; F F27 |
| Stop/resume publishes lane, commit and resume hint | Good: every in-flight item commented | Mixed: stop, records and handover | Prose: issue/chat state | **ADAPT** — checkpoint every owned session, then release/retain ownership explicitly. | B §13 #37; F F23,F29; S §6 |
| Assign / cross-machine continuation | Assignee + PR/branch evidence | Mixed: story/task assignment; fixes excluded | Local-only resume | **ADAPT** — all ticket kinds transfer with checkpoint, lease release, target bind and receipt. | B §5; F F30, §6; S §6 |
| Remote reconstruction of timing/history | GitHub comments | Mixed: JSON PR comments/backfill | — | **ADAPT** — publish bounded summaries and artifact references; no full event log in a PR description. | F F27; B §5 |
| Standalone `/git-sync` | Mixed: bundled skill | — | Checkpoint prose | **SKIP** — the checkpoint contract already covers required Git publication. | B §13 #39; S §3 |

### Environments

| Feature | B | F | S | Factory verdict and reason | Evidence |
|---|---|---|---|---|---|
| Per-work worktree and branch | Good: per-lane tree, persistent card branch | Good: story/task/fix trees | Prose: one session tree, helpers share it | **ADAPT** — session/ticket owns environment; isolated implementation workers are explicit child allocations. | B §6; F §7; S §7 |
| Base-ref and dirty-tree policy | Layout/branch checks | Item branch checks | Prose: explicit base/dirty policy | **ADOPT** — inspect before setup; do not silently transplant unrelated edits. | B §6; F §7; S §7 |
| Local mutex / claim / stale recovery | Mixed: mkdir + issue assignee | Mixed: machine lanes/local records | —: single writer without lease | **ADAPT** — local locks for local resources; remote compare-and-set/lease for session ownership. | B §4; F F23; S §6 |
| Environment name binds branch, worktree and Compose project | Worktree names only | Worktree names only | Prose: one-name binding | **ADOPT** — stable session/environment identity with machine-specific resource allocation. | S §7 |
| Per-tree install, typed env boundary and copied ignored env | — | —: starters are separate | Prose: installs/env/runbook requirements | **ADAPT** — project setup hooks own dependencies/secrets; factory records receipts, not secret values. | S §7; L §6 |
| Isolated containers, volumes, database, ports, origins/CORS/cookies | — | —: starter Compose is not factory provisioning | Prose: detailed Compose isolation contract | **ADAPT** — optional service provider with real reservations and readiness, not hash-only ports. | B §6; F §7; S §7; L §6 |
| Safe cleanup, dirty/unmerged preservation and recovery receipt | Good: cleanup guard + recovery TSV | Good: leaves dirty tree | Prose: detailed ownership/approval receipts | **ADAPT** — delete only owned disposable resources; retained data follows existing authorization. | B §13 #24; F §7; S §7 |
| Machine test-resource caps | Runtime worker cap | Good: worker CPU env and test lane | — | **ADAPT** — declare resource demand; isolated services do not imply infinite CPU/RAM. | F §§3.1 F23,7; B §4 |
| Remote sandbox starts a worker | — | Planned: sandbox spec/Mainline relay | — | **ADAPT** — implement a thin remote-host provider or reuse a capable host; prove handoff end to end. | F §§1,7; brief R5 |
| Submodule-aware state location / legacy worktree detection | Good: main/submodule git-dir support, legacy layout halt | — | — | **ADAPT** — resolve Git common dir and repository identity; migration messages beat hidden path assumptions. | B §6 |

### Reporting

| Feature | B | F | S | Factory verdict and reason | Evidence |
|---|---|---|---|---|---|
| Read-only status / one machine read model | Good: status reader/manifests | Good: board `--json` | Prose: status in issue/chat | **ADOPT** — one bounded status/next projection for agents and future viewers. | B §13 #36; F F31; S §5 |
| Custom web board, trends and in-host pane | Uses existing GitHub Projects | Mixed: board server + host mod, large implementation | — | **SKIP** — CLI/read model first; integrate an existing viewer if demand appears. | F F31,F38; B §5 |
| Per-phase HTML report / visual recap | Mixed: `/visual` | Web board/design visuals | Prose: mandatory disposable HTML/template | **ADAPT** — optional generated projection; never block a lifecycle transition on browser display. | B §13 #39; F F31; S §3 |
| Concise progress/boundary updates and durable evidence links | Mixed: marked comments | Prose: three-line style | Prose: overlapping formats | **ADAPT** — one summary template derived from state; honor host/user cadence. | B §§5,8; F §4.2; S §3 |
| Run manifests, collected findings and artifact exclusion | Good: Markdown run/finding files, heavy artifacts ignored | Item/PR summaries | Evidence folders; temp reports | **ADAPT** — durable receipt/index, external bulky artifacts with retention and access checks. | B §5; F §6; S §5 |
| Tokens, duration, queue/CI wait, human touches | Mixed: usage guard | Good instrumentation; reliability caveats | —: no executable friction loop | **ADAPT** — measure completed-ticket outcomes, cache-aware token totals and factory repair share. | B §5; F F26–F27,F37, §7.4; S §11 |
| Post-run calibration / friction learning | Planned/external, disabled by default | Dogfooding + success measures | Prose: friction required but no consolidation step | **ADAPT** — capture compact friction/follow-up; automated self-editing stays out of v1. | B §13 #32; F F32; S §§1,11 |

### Config & extensibility

| Feature | B | F | S | Factory verdict and reason | Evidence |
|---|---|---|---|---|---|
| One governing configuration | Mixed: per-board JSON + active pointer | Good: TOML + restricted local override | —: routing/config dispersed | **ADAPT** — one YAML file for stages, features, model allowlist and provider selection. | B §5; F §11; S §10; brief R13 |
| Swap stage skill without editing core | Weak: registry/workflow/prose coupled | Weak: generated skills overwritten | Weak: names in 4–14 files | **ADAPT** — stage→capability contract→configured skill reference; validate inputs/results. | B §10; F §11; S §10 |
| Project review rules / domain skill matching / custom verifier | Mixed: ticket Skills override/verifier | Good: AGENTS review rules from default branch | Prose: narrowest matching installed skill | **ADAPT** — project extensions are data/commands with explicit contract boundaries. | B §10,#29; F §11; S §3 |
| Custom bug-source adapter | Good: command/API/MCP/app source check | — | — | **ADAPT** — optional adapter capabilities; no core Sentry/PostHog dependency. | B §10 |
| Canonical skills, generated host packaging and managed docs blocks | Good: shared tree/plugin, generated README table | Good generator; committed copies can drift | Weak: copies sync only when missing | **ADAPT** — one source, deterministic projection, parity check, preserve unmanaged content. | B §§2,10,#34; F F21,F36; S mirror check; L §4 |
| Skill pin/freshness/source/link validation | Mixed: host resolver plus aliases | Mixed: exact third-party helper pin | Good: installer lock/link checks; freshness advisory | **ADAPT** — declared compatibility and reproducible lock; intentional updates rerun contract tests. | B §§2,9; F §2; S §§2,4 |
| App starters, CRUD/MCP/permissions/history generators | — | Good but out of scope | — | **SKIP** — the factory develops existing software; use separate generators if requested. | F §3.2 T1–T2 |
| Vendored UI/architecture/security/writing standards | Mixed: security prompt + external pack | Mixed: many host-duplicated vendored skills | Mixed: overlays on many upstream skills | **ADAPT** — optional project-selected capabilities; no forced architecture or duplicate standards corpus. | B §§8–9; F §3.2 T6–T7; S §10 |
| Bounded UI-refinement loop | Mixed: separate workflow/skill | Mixed: design pipeline | Impeccable routes | **SKIP** — installable specialist capability, not another factory engine. | B §13 #38; F §3.2 T3; S §10 |

### Onboarding

| Feature | B | F | S | Factory verdict and reason | Evidence |
|---|---|---|---|---|---|
| Resumable setup wizard with capability checks | Good: eight steps, deterministic fixer | Good: init/adopt/sync/doctor | Mixed: long interactive skill chain | **ADAPT** — noninteractive checks first; ask only for missing human decisions/access. | B §2; F §2; S §2.1 |
| Repository guidance / domain / glossary scaffolding | Good: AGENTS managed block | Good: docs skeleton + host/git hooks | Prose: required files and setup skill | **ADAPT** — minimal project context, create only missing necessary sections. | B §13 #34; F §2; S §2.1 |
| Existing-repo adoption / new-clone doctor / drift detection | Mixed: onboard/lint/host checks | Good: migrate/sync/doctor | Weak: prospective adoption prose, mirror drift | **ADAPT** — versioned schema migration and actionable drift checks; no speculative legacy engine. | F F36; S §§3,12; B §2 |
| Install/plugin routes and dependency acquisition | Mixed: shell installer + skills/plugin split | Mixed: uv/tag + helper + SDK environments | Mixed: staged Node installer, Codex target hardcoded | **ADAPT** — Windows-tested npm CLI; install only chosen providers/skills. | B §2; F §2; S §2.1; L §§1,4,8 |
| Automatic UI/product initialization | Optional standalone skills | Starter/design onboarding | Prose: Impeccable even for backend work | **SKIP** — onboarding must follow repository/task capabilities, not create unrelated product scaffolding. | S §9; F §3.2 |

### Self-development

| Feature | B | F | S | Factory verdict and reason | Evidence |
|---|---|---|---|---|---|
| Offline adapter/gate tests with fake tools and failure fixtures | Good: stubbed gh/git/codex | Good: CLI subprocess tests | — | **ADOPT** — test contracts, races, interruption and rejection paths without live services. | B §13 #43; F §§8,12; S §4 |
| Behavioral skill evaluations and freshness gate | Good: eight paid cases + dev Stop hook; outside CI | No equivalent prompt eval reported | — | **ADAPT** — versioned eval cases; run affected cases when stage prompts change. | B §11,#42 |
| Windows/macOS/Linux CI, live-provider smoke opt-in | Mixed: full Unix, Windows status reader | Good: platform suite, opt-in real Codex | — | **ADOPT** — full core Windows coverage; separate deterministic tests from paid/provider smoke. | B §11; F §§8,12 |
| Lint/type/format checks | Missing lint pipeline | Structural tests; no ruff/mypy config | Missing | **ADAPT** — Vite+ checks/typecheck plus formatting in CI for the TypeScript core. | B §11; F §12; S §4; L §1 |
| Release on green/tag validation/version consistency | Mixed: automated publish, five manual version locations | Mixed: manual checklist, exact-tag install | — | **ADAPT** — one version source, built-package install smoke and provenance-linked release. | B §11; F §12 |
| Dogfood factory on its own changes | Mixed: incidents/tests; direct-main exceptions | Good: own item records and workflow | No tested self-hosting reported | **ADOPT** — dogfood plus independent CI; the candidate cannot authorize its own policy. | B §11; F §12; S §4 |
| Writing-format tests / one-test-per-rule / file-command ceilings | Mixed: format tests | Mixed: structural rule tests and raised/removed ceilings | Prose: dense repeated rules | **ADAPT** — test executable contracts and prompt budgets; reject rule-count and arbitrary file-layout quotas. | B §13 #44; F §§8,13; S §11 |
| Contributor/release/change documentation | Mixed: RELEASING, no CONTRIBUTING | Mixed: small README section + AGENTS, manual release | Skill docs only | **ADAPT** — short contributor guide, contract examples and release checklist; no duplicate policy manuals. | B §11; F §12; S §11 |
| Marketing site / diagrams / generated screenshots in tool repo | Heavy: 53.7k diagram/site lines | Heavy: board/design screenshot corpus | HTML report template | **SKIP** — do not make presentation infrastructure a factory maintenance obligation. | B §11; F F31; S §3 |

## 4. Requirements coverage

“Best reference” identifies the strongest contribution, **not complete compliance**. The final column states the missing end-to-end result across the three; some pieces exist separately.

| # | Requirement | Best reference and contribution | Still unsolved by all three / ADLC obligation |
|---|---|---|---|
| 1 | Objective guards, gates, workflows; heavy subagents | **F**: commands/hooks/base-policy CI; **B**: typed concurrent lanes and merge gate. | No mechanically checked complete lifecycle including semantic intake/plan judgments; require typed evidence and independent backstops. (F §4; B §§3–4.) |
| 2 | Mandatory office hours, grilling, information gathering | **S**: evidence-led orientation, grilling and research routes. | None provides the complete named mandatory sequence with bounded, uncertainty-sensitive depth. B outsources planning; S's three-ticket minimum is not the requirement. (S §§2–3; B §1; F §4.1.) |
| 3 | One session = one complete ticket lifecycle; many sessions/tickets | **B**: independent card chains; **F**: durable per-item identity. | No complete distributed ownership model with this session definition. S sessions span milestones and stop short of merge. (B §4; F §5; S §§1,6.) |
| 4 | Checkpoint, record and remote sync; move final testing to another machine | **F**: committed state, assign/next/handover; **B**: remote evidence. | No atomic publish→release→claim→bind→verify handoff of code, policy, proof and environment; local logs/locks or temp files remain. (F §6; B §5; S §6.) |
| 5 | Optional per-ticket environments, including remote worker startup | **S**: strongest service-isolation/safety specification. | No working reusable local+remote provisioner with real resource reservations, secrets boundary, readiness and cleanup receipts. Forge sandbox is planned. (S §7; B §6; F §7.) |
| 6 | Extensible; reuse existing tools | **B**: external skills/gh; **S**: OpenSpec and specialist composition. | None has small stable stage/provider contracts that survive upstream changes without scattered edits; Forge owns too much. (B §§9–10; S §10; F §§10–11.) |
| 7 | Ticket/session triage, loop progress and subloops | **B** for ready/dependency triage; **S** for inherited-gate milestone subloops. | No unified session/ticket triage model with bounded subloops, lifecycle progress and validated cross-session dependencies. (B §4; S §§3,6; F §5.) |
| 8 | Context-appropriate testing/verification | **B**: current-base merge proof and project verifiers; **F**: related/full CI tiers. | No explicit risk-to-proof policy with portable execution-bound receipts and selective invalidation throughout the loop. No evidence that blanket coverage/mutation thresholds are needed. (B §7; F §8; S §8.) |
| 9 | Best of both factories; avoid deep application opinions | **B**: less application architecture coupling than Forge. | None is a neutral composition kernel: B fixes tracker/host conventions; F mixes consultancy/starters; S mandates several skills. (B §8; F §9; S §9.) |
| 10 | Ruthlessly lean code/text/scaffolding | **S**: smallest owned executable surface; **B**: clean chain semantics. | No measured bound on agent input/record growth or maintenance burden. S saves code by leaving enforcement to prose; that is not the finished solution. (S §§4,11; B §5; F §13.) |
| 11 | Markdown preferred; JSON only if required, consider TOON | **S**: Markdown-first artifacts; **F**: Markdown plans with validated machine state. | None demonstrates minimal, schema-valid Markdown state plus efficient tool interchange; none evaluates TOON on its own payloads. Use it only if measured benefit warrants it. (S §5; F §6; L §2.) |
| 12 | Structured, documented CLI/tool calls | **F**: deterministic verbs and corrective refusals; **B**: exit contracts. | No portable typed CLI surface for the entire lifecycle; Forge still parses load-bearing text, S lacks lifecycle commands. (F §§1,13; B §2; S §4.) |
| 13 | Swap skills/models/features/behavior through one TOML/YAML config | **F**: TOML with kind/model routing. | No one-file stage-skill substitution with capability validation; B JSON does not meet format, S routes are hardcoded, F overwrites generated skills. (F §11; B §10; S §10.) |
| 14 | Strong onboarding | **B**: resumable wizard; **F**: clone sync/doctor. | No evidenced low-friction Windows-first onboarding of this generic factory and selected providers only; stranger end-to-end adoption remains untested. (B §2; F §§2,13; S §2.) |
| 15 | Repo tests, lint, CI, release, contributor docs | **B**: release/offline safety/evals; **F**: dogfooding/platform coverage. | None combines the whole set with small contracts, full Windows core coverage and a lean contribution path. Borrow practices, not test volume. (B §11; F §12; S §4.) |
| 16 | TypeScript, Node, Vite+ preferred | **S**: Node readiness script only; **L** supplies toolchain evidence. | No full reference uses that factory stack. Validate packaged CLI/bin on Windows, pin a supported Node/Vite+ pair, and keep toolchain out of consumer runtime. (S §4; B §9; F §10; L §§1,8.) |

## 5. Failure lessons → design constraints

### 5.1 What bloated or broke, and what ADLC must enforce

| Reference | Evidence / failure mechanism | Design constraint for the new build |
|---|---|---|
| B | `run.md` 61 KB plus lane skills/readiness/writing prose; >100 KB potentially exposed per card. Sequencing mostly “follow EXACTLY.” (B §§1,5,12.) | **Put sequencing in code.** A stage gets its contract, current inputs and references, not the whole operations manual. Measure cold input and repeated reads. |
| B | A three-card wave reportedly consumed ~2,850/5,000 hourly GraphQL points before custom reads; rate guard/cache/halt machinery followed. (B §2.) | **Tracker latency/quota is an adapter concern.** Batch/cache reads; do not make a proprietary board the sole session database. |
| B | Merge gate was introduced after text-mergeable branches failed typechecking against a changed base; previous lock serialized whole reviews. Source: `B/scripts/super-board-merge-gate.sh:7–40`, spot-checked. | **Serialize only integration proof and merge.** Review can run concurrently; verify the exact base/head combination immediately before landing. |
| B | Local mkdir locks are invisible to another checkout; GitHub assignee claims are not a proven distributed lease. (B §4.) | **A local mutex is never advertised as cross-machine exclusion.** Use a remote conditional claim/fencing mechanism; foreign writers still require protected merge coordination. |
| B | Workflow, legacy headless and Codex lanes share lifecycle “by prose”; skill swaps touch at least four files. (B §§10,12.) | **One transition engine, thin host adapters.** A new host must satisfy a capability test, not duplicate a lifecycle. |
| B | Standalone QA has a different board, service-role user bootstrap and tension with secret guards. (B §§4,8,12.) | **One factory role per stage.** Keep product auth/bootstrap in project-owned verifier/setup commands with scoped access. |
| B | Guard exceptions fail open; runtime-derived deletion paths are permitted. (B §12; spot-checked `B/hooks/guard-delete-outside.py:199–200`, `guard-secrets.py:62–63`.) | **Name enforcement limits.** Critical policy-read failures stop the protected action; hooks are defense in depth, not a sandbox. |
| B | 53.7k lines of site/diagram code, external skill IDs, manual version duplication and incomplete Windows/lint coverage. (B §§9,11.) | **Ship a factory, not its marketing stack.** One version source; chosen dependencies; Windows packaging and lint in required CI. |
| F | ADR 0093 records 11/25 recent PRs repairing Forge; ADR 0106 removed the total Python cap after five raises. ~29k Python/~102k test LOC at snapshot. (F §§1,13; `F/docs/decisions/0106-no-total-python-cap.md`, spot-checked.) | **Track factory-repair share and cycle time.** Complexity must buy observed outcomes; neither line caps nor test counts establish quality. |
| F | 179 KB skill, 48 KB brief, 47 KB guide; repeated upgrade advice and generated host copies. (F §§6,13.) | **Just-in-time guidance with budgets.** One canonical prompt source and generated parity; upgrade behavior belongs in versioned code, not repeated prose. |
| F | Explorer, score, worker question and approval protocols rely on regex/exact text; repair records name parser failures. (F §13 #6.) | **Use validated tool results.** Hash canonical approved content and carry its ID; reject malformed structured payloads predictably. |
| F | `score.normalise` boosts shadcn/constitution/database/agents titles; `holds` returns false for `Case: rare`. Source: `F/src/forge/score.py`, spot-checked. | **Keep generic risk policy independent of stack vocabulary.** Rare catastrophic/data/security failures must not become advisory because of a text marker. |
| F | Review helper must match one commit; Codex adapter probes pinned SDK internals in a separate ~300 MB environment. (F §§2,10.) | **Depend on a small public contract and compatibility tests.** Pin releases for reproducibility; do not pin packaging internals as the extension interface. |
| F | Sampled commit shows five rounds, repeated CI cancellation/failure and stale generated guides; source summary totals ~2h53, not the report's ~1.5h. (`F` commit `454b02f`, “How it went”; correction below.) | **Bound waits and make them resumable.** Separate build/review/queue/CI time; diagnose infra failures without blindly repeating completed work. |
| F | Story/next/close/review approach the 1,200-line per-file cap; board, generators, consultancy and platform management share the tool. (F §§10,13.) | **Scope owns size.** Exclude starters, client sign-off and bespoke dashboards; split only around real responsibilities, not to satisfy a file ceiling. |
| F | Load 211 and 107 aggregate waiting hours motivated a still-unbuilt remote sandbox design. (F §5; reported from its sandbox spec.) | **Admission is resource-aware and remote overflow is explicit.** Worktrees do not isolate RAM, CPU, databases or CI capacity. |
| S | About 40 rules rely on agent compliance; repetition substitutes for enforcement. Ledger rows are agent-written. (S §§4,8,11.) | **A gate needs a validator and a receipt.** Absence of evidence blocks transition; narrative can explain evidence, never create it. |
| S | Caller requires architecture “All Good or equivalent” while the dependency always offers candidates and a user grilling flow; no bounded termination contract. (S §§2.3,10; local source spot-check.) | **Every stage declares terminal outcomes and a retry budget.** An advisory opportunity finder cannot serve unchanged as a blocking verifier. |
| S | Overlays rewrite Wayfinder, TDD, prototype, review and archive interactions despite incompatible upstream contracts. (S §10.) | **Select compatible skills or adapt through an explicit supported interface.** Updating a dependency must rerun contract/eval cases. |
| S | `.agents` and `.claude` copies start equal but installer copies only when absent; updates can leave Claude stale. (S mirror check, §2.1.) | **Canonical source + deterministic synchronization.** Copy on Windows where needed; parity is checked on install/update/doctor. |
| S | Milestone issues and Wayfinder tickets share a namespace; “primary issue” mixes session/milestone facts; phase duplicated in PLAN. (S §§2.3,5.) | **Separate session, ticket, subloop and decision identities.** Each state field has one owner; all other headers are generated. |
| S | Fixed `.scratch` tracker ignores configured GitHub; reports/handoffs live in temp; no PR/merge stage. (S §§5–6.) | **Record durability and publication are explicit.** A session completes only after its selected integration/closure contract, not merely a pushed branch. |
| S | Mandatory three-ticket Wayfinder and backend Impeccable init front-load irrelevant work; verification policy is referenced but never defined. (S §§2,8–9.) | **Mandatory stages need context-sensitive depth and concrete outputs.** Do not equate mandatory grilling with three invented questions or UI scaffolding. |
| S | Compose/ports/cleanup have careful prose but no allocator or project-script implementation. (S §7.) | **Own only orchestration and receipts.** Environment hooks must prove reservations/readiness and refuse destructive cleanup without resource ownership. |

### 5.2 Contradictions, overstatements and evidence limits

These differences must remain visible to the council; do not silently average the reports.

| Conflict | Resolution for this comparison |
|---|---|
| **L recommends JSON/JSONC config and avoiding TOML; brief R13 requires one TOML or YAML file.** S recommends YAML routing; F already uses TOML. (L §8/Recommendations; S §12; F §11.) | The brief wins. Recommend **YAML** to reuse a parser for record/skill frontmatter and OpenSpec; TOML remains a valid council option. JSON is justified for required machine protocols, not the governing human config. |
| **L recommends hash-derived ports; S says observing a free slot/port is not a reservation.** (L §6; S §7.) | Hashing provides a preferred candidate, never exclusivity. Collisions, multiple repos and stale reservations require allocation/check/retry plus an ownership receipt. |
| **L says scheduler is read-only, then includes `claim/create/update/comment` in its tracker interface.** (L §7.) | Separate read-only selection from authorized ownership/mutation operations. Do not claim the whole tracker adapter is read-only. Assignees/labels only satisfy atomic claims if conditional-update semantics are proven. |
| **S says architecture recursion cannot terminate; the actual caller accepts “All Good or an unambiguous equivalent.”** (S §§2.3,12; `S/references/dependency-overlays.md:114–129`.) | Source does not prove mathematical nontermination. It proves a **missing compatible terminal contract**: `.claude/skills/improve-codebase-architecture/SKILL.md` defines candidates, recommendation and user selection, with no passing verdict. Treat as unsafe/unbounded, not literally impossible. |
| **S's proposed CLI fixes use file/path filters for bookkeeping; the source says never classify a whole file as bookkeeping.** (S §12 versus `S/references/verify.md:56–67`.) | Preserve the stronger source rule. Mixed-purpose records need field/content validation; a changed requirement inside an issue file invalidates semantic proof. |
| **F report §§2/7.4 says ~5,320 seconds total and 2,264 seconds CI wait; the sampled commit's own summary says working 41m, waiting 1h54m, unknown 18m.** | Spot-checked `git show -s --format=%B 454b02f`: totals **~2h53**, with **~1h54 CI wait**, rounded. Use those displayed source numbers only as one incident, not an average or independently validated telemetry. |
| **B §§4–5 describes machine-agnostic handoff and no local-only critical state except locks/cache; S/F document why local ownership/logs matter. B gate comments imply the lock fixes another-machine serialization.** | Remote artifacts enable recovery, not safe simultaneous ownership. B §4 itself qualifies the local-lock limitation; the source header's cross-machine implication is too broad. |
| **F “gates are code” versus its §8 “heavy and prose-defined”; B scores 4 for a merge gate but 2 for lanes; S gives parallel environments 3 despite no implementation.** | Distinguish boundary predicates from semantic judgments and designs from executors. This scorecard gives no full environment implementation credit to S and does not label all F/B behavior deterministic. |
| **L's general Node `>=22.18` recommendation versus its own `skills` CLI minimum `>=22.20` and Vite+'s minor-specific engine ranges.** (L §§1,4,8.) | Pin a supported intersection, preferably a supported Node 24 patch, after installation smoke. A broad `>=` is not evidence every intervening runtime is supported. |
| **Research recommendations conflict with mandatory stages/scope:** S says drop mandatory Wayfinder; B calls intake outside core; F suggests own review prompt versus pinned helper. | Preserve mandatory office hours/grilling/information gathering; make maps/collectors optional. Adopt a swappable review contract; owning every review prompt is not required. (Brief R2,R6,R13; S §12; B §13 #26; F §16.) |

**Evidence limits:** B/F are shallow single-maintainer snapshots; none was run for this review. File counts and sample incidents are not failure rates. Report estimates of token load are not per-ticket measurements. L's current-version/API/Windows claims remain **dated survey claims**, including its unverified Vite+ CLI-bin smoke, installer URL, OpenSpec output shapes, Claude shared-skill discovery and hook capability details. Resolve those with small compatibility probes before binding the implementation to them; no need to build a framework around uncertain assumptions. (B preamble; F method note; L §§1,3–5,8/Open items.)

## 6. Open design questions for the council

Recommendations below are decisive defaults, not recorded council decisions. Options preserve the brief; they do not reopen whether mandatory stages, concurrency or remote environments are required.

| # | Question | Real options and tradeoff | Recommendation |
|---|---|---|---|
| 1 | **Where is authoritative session state, and how is ownership fenced across machines?** | **A.** Git records + conditional remote ref updates: no new service, retry/conflict work. **B.** Tracker-backed lease + Git checkpoints: reuse remote system, provider semantics matter. **C.** Small shared state service: strongest centralized transactions, new operations burden. | **A** if a minimal lease/ref prototype proves fencing and crash recovery; otherwise B with demonstrated atomic claims. Never treat an assignee as sufficient by assertion. |
| 2 | **What exactly is a session when an initiative contains many tickets?** | **A.** Session per ticket; initiative links sessions and child subloops. **B.** Session per ticket with child tickets each becoming linked sessions, while the parent tracks integration. | **A**, allowing B's explicit child sessions when scope splits; no initiative-sized mutable “primary issue.” |
| 3 | **How deep must the three mandatory intake stages go?** | **A.** Bounded artifacts for every ticket, reuse explicit existing answers and expand on uncertainty. **B.** Fixed-length live human ceremony for all tickets. **C.** Full human-led path only for major work, short recorded stage outcomes for routine work. | **A**, with C as cadence policy. Stage completion requires outcomes/evidence, not question counts. |
| 4 | **What is the smallest durable record format that supports validation?** | **A.** Markdown body + strict YAML frontmatter. **B.** Markdown narrative + small generated JSON operational record, justified by required tool interoperability. **C.** Markdown + SQLite index, only if measured lookup pressure warrants it. | **A** first; B only for a demonstrated interface requirement, C only as a rebuildable index. |
| 5 | **YAML or TOML for the one governing factory config?** | **A.** YAML: parser reused for frontmatter/OpenSpec, reject ambiguous types/duplicate keys. **B.** TOML: tighter config grammar, separate Markdown-frontmatter parsing still needed. | **A**. No parallel routes/models/policy files and no JSON configuration exception without owner revision. |
| 6 | **How far may users configure the lifecycle itself?** | **A.** Fixed minimal mandatory stages, configurable skills/providers/proof commands and optional stages. **B.** Declarative stage DAG with protected mandatory nodes. **C.** Arbitrary workflow plugins/code. | **A** initially. B only when two real workflows need different topology; C is excessive for v1. |
| 7 | **Who owns the OpenSpec integration boundary?** | **A.** Shell out to pinned CLI JSON/status/validate and preserve native Markdown artifacts. **B.** Use an OpenSpec custom schema for extra factory artifacts as well. | **A** first. B if it removes duplicated lifecycle state; never import undocumented library internals. |
| 8 | **What result must a swappable skill return?** | **A.** Typed tool result: outcome, findings, evidence references, pending questions. **B.** Markdown with validated frontmatter carrying the same fields. | **A** at execution boundaries, B for durable human records; one schema and explicit conversion, no regex verdict language. |
| 9 | **Which hosts are supported at first, and how strict is capability parity?** | **A.** One proven execution adapter plus portable CLI; second host after conformance. **B.** Claude and Codex together with an advertised capability matrix. **C.** Use an existing orchestration host as the initial execution provider. | **A** or C, selected by an immediate Windows/cross-machine capability probe. Do not infer that this report's harness support equals a stable product API. |
| 10 | **Does the factory run continuously or when invoked?** | **A.** Foreground/resumable `run`/`next`, explicit checkpoint and wait state. **B.** Lightweight watch/poll dispatcher reusing the same transitions. **C.** Permanent coordinator daemon/service. | **A** first; B when unattended intake is needed. Distributed leases must work independently of scheduler lifetime. |
| 11 | **Which tracker integration ships first?** | **A.** Git-backed Markdown default plus GitHub adapter. **B.** GitHub Issues default with Markdown session records. **C.** Existing tracker only, factory records keyed by its stable IDs. | **A** with one proven remote provider; defer Linear/extra adapters until requested. Avoid a mandatory Projects schema. |
| 12 | **How are local and remote environments provisioned?** | **A.** Three project lifecycle commands plus resource reservation/readiness receipts; remote host runs the same contract. **B.** Existing worktree/sandbox manager behind that contract. **C.** Factory-owned container/SSH/sandbox platform. | **A**, use B wherever it truly offloads work. Remote execution is required early; C is not. |
| 13 | **What evidence selects and satisfies verification?** | **A.** Versioned risk/path→project proof profiles, plan records selection and reasons. **B.** Agent proposes per-ticket proof, deterministic gate validates completeness and authorized deviations. **C.** Mandatory full suite for every change. | **A+B**: bounded declared profiles with justified additions; conservative fallback when coverage is unknown. |
| 14 | **What serializes the final base/head proof and merge?** | **A.** Repository-host merge queue/protected checks on the merged candidate. **B.** Remote lease + scratch-merge proof + conditional merge, with foreign writes detected/retried. | **A** where available; B must prove base movement cannot reuse stale proof. Reviewed SHA is always mandatory. |
| 15 | **How do review findings block without creating endless rounds?** | **A.** Explicit severity/risk categories, evidence and finite rounds. **B.** Gain/Work/Harm disposition plus non-overridable critical-risk rules. | **A** for v1; add B only if triage churn justifies it. New serious regressions cannot be hidden by round limits or “rare” labels. |
| 16 | **When is approval required, and which edits invalidate it?** | **A.** Hash approved outcomes and reserved decisions; implementation detail can evolve. **B.** Hash the entire plan/design document and request approval after any change. | **A**, plus S's closed human-only reasons; trusted event provenance, replay protection and scoped acceptance. |
| 17 | **What token/record budgets are enforced?** | **A.** Per-stage cold-input and status-output budgets plus bounded telemetry retention. **B.** Soft targets measured over completed tickets before hard limits. **C.** Global code/file/command ceilings. | **B** during the first vertical slice, then A from observed workloads. Reject C as a substitute for outcomes. |
| 18 | **Does TOON earn a place?** | **A.** Markdown summaries and required JSON protocols only. **B.** Optional generated TOON for large uniform read-only prompt tables after tokenizer/accuracy measurement. | **A** initially; B only on demonstrated end-to-end savings, never agent-authored durable state. |
| 19 | **What proves the chosen stack and self-development loop are ready?** | **A.** Pinned TypeScript/Node/Vite+; built npm CLI smoke on Windows, required lint/type/tests/CI and release checks. **B.** Same core with the individual toolchain components if Vite+ packaging blocks it. | **A**; B is the narrow fallback. Acceptance demo: two isolated tickets, interrupted resume, remote final verification, protected merge and clean owned-resource cleanup. |

