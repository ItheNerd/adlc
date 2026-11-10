# Council round 2: Opus cross-critique

Author: Opus 5.5. Inputs: `docs/wiki/brief.md`, `docs/research/comparative-report.md` (§6 questions 1–19),
`docs/council/round1-{opus,sol,spark}.md`. Quotes are from those files; §n refers to the proposal's own section.

## 1. Attacks

### 1a. Sol — "a small gatekeeper around existing agents"

**S1. One global state branch is a repo-wide write lock, and the retry cap turns load into refusals.**
§5: every mutation "fetches the authoritative state tip C … constructs a single-parent control commit C1 … Retry
unrelated contention at most three times." Every record, job result, receipt, environment allocation, port block and
claim for *every* session goes through `refs/heads/adlc/state`. Interleaving with `max_active_sessions: 4`,
`agents_per_machine: 3`, two machines: machine A finishes `prove S1` (10 min) and machine B finishes a reader job on
S2 in the same second; both fetched tip C. A's atomic push wins. B re-fetches, rebuilds on C1, pushes; meanwhile A's
next job result lands, B loses again; after the third loss B exits 4 even though S1 and S2 never touched the same
fact. Risk §15.1 admits it ("poor for hundreds of writers") but the design pays the cost at 4 writers, for no
benefit: two sessions never share a writable fact, so they never needed a shared ref.

**S2. The design becomes the agent runtime its thesis rejects.** Thesis: "refuse to become another agent runtime".
Then: `run` "executes one ready wave of bounded jobs", `jobs/J.md` with admission/running/terminal states, two host
adapters invoking `codex`/`claude` CLIs, `budget_usd_per_session`, `max_turns_per_job`, `max_subagent_depth`, and
"pre-tool hooks reserve each child under its parent job … release on observed completion. A host unable to intercept
that delegation must refuse the composite slot." That is a scheduler, a capacity accountant and a subprocess
supervisor. Codex project hooks load only when the `.codex/` layer is trusted and reviewed (landscape §4), so on a
fresh clone the `code-review` slot is *refused* until a human trusts hooks. Budget: `run 300 + hosts 300` lines for
two provider transports, JSONL event parsing, timeouts, Windows process-tree kill and child reservations is not
credible; it is where the 4,100 ceiling breaks first (their own risk §15.5 says so).

**S3. Merging base into the session branch restarts review on every base move.** §11 step 2: "Bring B into the
session branch with a normal merge … Any new candidate H restarts its required proof/review before merge." With four
live sessions, each landing moves `main`. Session 2 merges main, gets H', needs a "fresh independent review" (step 3);
session 3 lands meanwhile; session 2 merges again, H'', review again. Review is the expensive judgement step;
binding it to the base-merged head creates a review cascade. Super-board's pattern (and mine) binds *review* to the
session head and binds only *mechanical proof* to the base+head combination; a host merge queue does the latter for
free.

**S4. Port reservation on a per-repo branch is not a per-machine reservation.** §10: "Allocate a free port block
through the same state transaction as the environment record, unique per machine." Unique per machine *within this
repo's state branch*. Two repos on the same laptop (or this repo plus a client repo) both allocate 20000–20019. The
machine is the scarce resource, so the reservation belongs in a machine-local file; the readiness bind-check (which
Sol rightly requires) is the real guard. Routing it through the remote also makes `env create` fail offline.

**S5. Human-confirmation gates are forgeable on any host without attested user events.** §7 `answer S --request R
--source F`: "Import verified host-user event". F is a file. On a host whose hook cannot attest the event, the
fallback is a GitHub reply; without GitHub, nothing distinguishes an agent-written F from a hook-written F. The
office-hours "contract" confirmation is the gate the brief cares most about (R1, R2), and it is satisfied by "satisfy
that once for the contract, carry that approval forward". Same weakness as mine and Spark's; Sol's prose implies more
provenance than the mechanism delivers.

**S6. Record and artifact sprawl on a branch nobody checks out.** Tickets, sessions, contracts, jobs, environments,
immutable `records/S/R.md`, and `artifacts/<sha256>.txt` logs up to `inline_log_kib: 256` all live on `adlc/state`
forever. 50 tickets × ~20 receipts × up to 256 KiB is hundreds of MB of history every clone fetches. Humans cannot
`ls` or grep tickets in their checkout; markdown-mode tickets need `ticket set T --file F`. R11 asks for
self-documenting markdown, and here it is hidden behind plumbing.

**S7. Stage order: grilling before gathering.** §6: "Office hours → Grilling → Information gathering". Grilling
questions get answered before the codebase facts exist, so decisions cite intent, not evidence; "may run fact-finding
jobs alongside" admits the order is wrong. Two mandatory-every-ticket judgement stations (`Plan review` fresh reader
job, `Verify` independent review) plus `Consolidate` make nine stations; for an `xs` fix that is two independent model
jobs before a one-line change merges.

**S8. Line budget is fiction for this surface.** 22 commands, op-IDs with unknown-outcome lookup, pending local
storage, partition quarantine, GitHub projection with `pending_projection`, an SSH JSON `remote` protocol, `check
--pr` CI policy, two runners, artifact publishing, plus a hard 8,000-line product total. Each is defensible alone; the
sum is Forge's trajectory.

### 1b. Spark — "a CLI with a skill attached"

**K1. "A new session id per pickup" breaks requirement 4 by definition.** §5.3: "old sessions are immutable once
`landed` or `handed_off`; a new session id per pickup." The brief: "One session may be split across machines
(implement on one, final test on another)." Under Spark, implement-on-A/test-on-B is two sessions with two ledgers.
Which ledger does B's verify gate read? If only B's, A's build proofs are invisible; if both, the "single writer per
session" invariant was a fiction.

**K2. Proof is trivially forgeable.** §4: "Agents cannot hand-write proof. Authority: `ledger.jsonl`
(append-only)." It is a plain file in the agent's worktree. `echo '{"cmd":"npm test","exit":0,…}' >>
sessions/T/S/ledger.jsonl` passes the build gate. The guards (§9) deny `gh pr merge`, `--no-verify`, force push and
"writes outside the bound worktree"; writes *inside* are allowed. No hash, no signature, no CI recomputation.

**K3. "git merges JSONL cleanly" is false.** Two appends at EOF of the same file are a textual conflict under git's
default merge driver; union needs `*.jsonl merge=union` in `.gitattributes`, which is not in the design, and union
merge silently interleaves rows from two lineages (see K4) rather than detecting the protocol violation §5.3 says
"the CLI refuses".

**K4. The claim does not fence the session branch.** §5.3: claim = `refs/adlc/claims/<id>`; "Stale claims … expire by
`claimed_until` timestamp in the ref's commit message; `adlc claim --takeover` re-pushes after expiry." Interleaving:
A claims T at 10:00 (`claimed_until` 10:30), goes quiet in a long build. B at 10:31 takes over and pushes a new claim
ref. A wakes, runs `proof` and `checkpoint`; nothing in §7 says `checkpoint` re-reads the claim ref, so A pushes the
session branch. If B hasn't pushed yet, A's push succeeds; B's next push is non-fast-forward, B pulls, JSONL unions,
and the ledger now contains proof rows for A's HEAD lineage under B's ownership. Also `start` is two pushes (claim
ref, then session commit) with no atomicity: a crash between leaves a claim with no session. Expiry uses the
claimant's wall clock written into a commit message, so skew decides ownership.

**K5. Mandatory stages can be skipped by one line.** §6.1: "compression means the CLI records the stage as
`passed_trivial` with a one-line reason", gated only on `trivial_compress: true` and size S. The agent sets size at
triage ("agent (cheap model) judges dup/size"), so the agent chooses whether office hours, grilling and gathering
happen. Office hours: "agent runs [`adlc confirm`] only after a real human tool-call; the record stores which" — the
agent can run `confirm` without one; storing "which" is self-report. R2 is met on paper only.

**K6. "First match wins" verify selection can route code to no tests.** §8: `select: - { when: { lane: fix, paths:
["docs/**"] }, profile: none }` first. A fix touching `docs/api.md` and `src/auth.ts`: if `paths` means "any changed
path matches", the first rule wins and `profile: none` runs nothing. §11 says `none` is "allowed only for docs-only
diffs (path allowlist, CLI-enforced)" — a second rule contradicting the first-match semantics. Sol's
"every changed path is docs" plus "unknown change → full" is the correct rule.

**K7. Requirement 5 is cut, and Windows is half-supported.** §10: remote "starts a subagent" is "deliberately NOT
built as factory code: it is one documented recipe". R5 explicitly asks for it. Windows: `before_remove:
.adlc/hooks/before-remove.sh` (no `sh` without Git Bash), `~/.adlc/lanes.json` "atomic claim via temp+rename"
(`rename` over an open file fails with EPERM on Windows; temp+rename is not a mutex anywhere — two processes both
read N free and both rename), and worktrees at `.worktrees/<slug>/` *inside* the repo, where test runners, tsc
`include` globs and file watchers recurse into sibling checkouts.

**K8. Format, tracker and review choices contradict the brief or the report.** Session record JSON plus two JSONL
ledgers where R11 says "markdown preferred, JSON only if required" (nothing requires it). Tickets live "on the session
branch unless noted", so `main`'s `issues/T.md` still says `open` while the session branch says `in_work`; triage on
main is wrong, and ticket-id allocation is unspecified (collision across branches). Finding floors "for
`security|data-loss` title keywords" are the exact "magic words in finding titles" the report SKIPs (§3 Review).
Tracker sync is "one-directional (CLI pushes state out, and reads `blocked_by`/`parent` in)" — that is two
directions. `merge: agent` by default.

### 1c. Self-attack (honesty about round 1 Opus)

- **O1. Markdown tickets on protected `main` cannot be created.** I put `.adlc/tickets/` on the default branch and
  my own pre-push hook blocks pushes to it; branch protection blocks it too. Every `ticket new` would need a PR.
- **O2. My merge lock can be broken under a live holder.** A holds `refs/adlc/locks/merge`, stalls past
  `lock_minutes`; B breaks it and lands; A resumes and runs `gh pr merge --match-head-commit` — that pins the PR head,
  not the base, so A merges a candidate proven against a stale base. Only host-side "require up to date" or a merge
  queue closes this.
- **O3. `sig` is a plain sha256 an agent can recompute.** It catches naive edits, not deliberate ones. The real
  unforgeable proof is required CI on the exact head; local proof rows are a fast-loop convenience.
- **O4. Port hashing per repo** has the same cross-repo collision as S4.

## 2. Concessions

| From | What beats mine | I adopt |
|---|---|---|
| Sol | **Epoch fencing** `(session, epoch)` on every write | Add `holder.epoch`; take/handoff increments it; proof rows and review submissions carry it; a stale epoch is refused (exit 5). Ten lines on top of my CAS |
| Sol | **Unknown outcome after a network error**: fetch and look before retrying | After any failed push, fetch and compare remote tip to the local commit before retry; no op-ID system needed because state rides one ref |
| Sol | **Office-hours disposition `proceed | defer | cancel`** | Office hours can kill or defer a ticket before research money is spent |
| Sol | **Office hours first**; gathering is not the opening move | Order becomes `office-hours → gather → grill` (see §5 vote); a cheap need-check precedes research |
| Sol | **Honor a slot skill's own human requirement**; never fabricate the human side of grilling | Agents may answer only factual questions with a resolving cite; intent/preference questions go to `wait --reason reserved` |
| Sol | **Verify selection: docs-only only if every path is docs; unknown paths → full** | Replace my exit-6-on-empty with a configured `fallback` profile; exit 6 only if no fallback exists |
| Sol | **argv arrays** for profiles and hooks, no shell strings | Profiles become argv; one optional `shell: true` per profile for pipes, explicit |
| Sol | **Human merge default; `doctor` refuses agent merge unless branch protection is confirmed** | Adopt; fixes O2 together with the merge-queue vote |
| Sol | **Required CI runs the base-owned policy on the exact head** as the real backstop | Make it the land authority; local proof rows only gate the inner loop (fixes O3 in spirit) |
| Sol | **Tickets off protected main** | Markdown tickets move to a dedicated low-write branch `adlc/tickets` (fixes O1); `done` is derived, never written |
| Spark | **M0 compatibility spike**, one afternoon, with a written decision | `vp pack` bin on Windows, `gh`/`openspec --json` shapes, custom-ref push on GitHub, `.cmd` spawning |
| Spark | **Guards fail closed** on unparsable hook payloads | Adopt |
| Spark | **Friction tripwire with an action**: >25% factory-fix share triggers a simplification milestone | Replace my bare metric with this |
| Spark | **One-line retro at land** | One `friction:` field in the session file at land; no log file |

## 3. Defence

- **Session state on the session branch (vs Sol's global state branch, Spark's JSON + claim refs).** One ref per
  session means code and state publish in one non-force push: atomic without `--atomic`, no cross-session
  contention, no global serializer, and fetch of `refs/heads/adlc/*` is the whole board. S1 and K4 do not exist in
  this design because the claim *is* the branch: whoever's push the branch accepted owns the next commit, and a stale
  holder learns it lost on its next push. With the epoch added, a stale holder's rows are also rejected on read.
- **Leases that expire, but never silently.** Sol's no-expiry claims strand sessions when a laptop is closed with the
  claim held, which is the R4 scenario. Expiry only makes `resume --take` permitted; the take is a CAS commit with
  epoch+1, so two takers race safely and exactly one wins. Clock skew affects only *when* a take is allowed, never
  who wins.
- **Markdown + YAML frontmatter, one file per session** (vs Spark's JSON/JSONL). It merges with the PR as a
  reviewable audit record: one small file per ticket in product history is cheaper than Sol's invisible branch and
  meets R11.
- **No agent runner in the CLI** (vs Sol's `run` + host adapters). The host (Claude Code, Codex, T3 delegation,
  an optional Claude Workflow conductor) already runs and fans out agents. The CLI gives `next`, `brief` and gates.
  R5 remote start is one configured `spawn` command over ssh, which is a few lines, not a runtime.
- **Gain/Work/Harm bar as a pure function**, scored by path risk tags, never title words. Sol's
  "no custom review scoring algebra" leaves "blocker = demonstrated violation" to reviewer prose; a 70-line function
  with `rare` never blocking and path-derived harm floors is cheaper and testable.
- **Brief hash + automatic vision-breach detection.** Neither other proposal makes a frozen-intent change *detected*
  rather than declared. Mine compares the Brief hash at every gate.
- **3.5k-line runtime ceiling** with an ADR to raise it; it holds only because the runner, projection and remote
  protocol are cut.

## 4. Lean check

**Cut or defer from v1 (all three):**

| Item | Whose | Why |
|---|---|---|
| Agent runner, job records, USD budgets, child-reservation hooks, `max_subagent_depth` | Sol | Host does it; R6 |
| SSH JSON `remote --request` protocol | Sol | `ssh host adlc resume <key>` + `spawn` covers R5 |
| GitHub progress projection comment, `pending_projection` | Sol | Status is `adlc status`; PR body links suffice |
| Artifact blobs in git | Sol | Logs stay local; CI holds the authoritative output |
| Op-ID idempotency framework | Sol | One-ref state: fetch-and-compare is enough |
| Separate mandatory `Plan review` job for every size | Sol, mine | Cold read only for `m`/`l` or risk tags; `xs`/`s` rely on verify review |
| JSONL ledgers, checkpoint tags, `sessions prune`, `lanes.json` | Spark | Proof lives in frontmatter; tags duplicate commits |
| `trivial_compress` / `passed_trivial` | Spark | It is a skip; scale card depth instead |
| Coverage targets (70%/100%) | Spark | Report rejects quotas as quality proxies |
| Linear in config enum | Spark | Not built; listing it lies |
| `adlc-wave.js` workflow, `github_approvals`, label-conditioned `slots.extra`, `inbox` (fold into `triage`) | mine | Defer until a second user needs them |
| Custom merge lock ref | mine | Host merge queue / "require up to date" first; lock only as fallback |
| `machine-slots` global slot file | mine | Per-machine `max_sessions` count from live worktrees is enough |

**Wrongly cut by all three:**

1. **Windows `.cmd` spawning.** `openspec`, `npm`, `vp`, `npx` are `.cmd` shims on Windows; Node refuses to spawn
   `.cmd`/`.bat` without a shell (EINVAL since the 2024 fix; landscape §5 notes the hook-side version). Sol's "do not
   run `.cmd` through a constructed shell string" leaves no way to run them; Spark cut it as "cleverness"; I used
   `execFileSync`. Adopt `cross-spawn` (the standard fix; bundled) rather than hand-rolling cmd.exe quoting.
2. **Host merge queue.** GitHub merge queue / required-up-to-date checks already serialize base+head proof (report
   Q14 A). All three built their own serialization first.
3. **Per-ticket outcome measurement.** The report says ADLC "must measure" cost per completed ticket. Gate timestamps
   already exist in all three; `status --metrics` deriving wall time per stage and rounds per size costs ~30 lines.
4. **Prompt/card regression cases.** Only Sol keeps a small scenario suite; cards are the agent interface and
   deserve 5–10 fixture cases run when a card changes (not in normal CI).
5. **Machine-level (not repo-level) port reservation** with a bind check (S4, O4).

## 5. Votes

| # | Question | Vote | Reason | Conf |
|---|---|---|---|---|
| Q1 | Session state + fencing | **A**: per-session git branch, non-force push as CAS, lease + epoch | One ref = atomic code+state, no global serializer | H |
| Q2 | Session vs initiative | **A**; `split` makes child tickets with `blocked_by` | Initiatives are ticket graphs; no mutable primary issue | H |
| Q3 | Intake depth | **A** + C as cadence; depth by `size`, never skipped | Gate checks outcomes, not counts | H |
| Q4 | Durable record format | **A** markdown + strict YAML frontmatter | Meets R11; validates with one parser | H |
| Q5 | YAML vs TOML | **YAML** | Parser already needed for frontmatter | H |
| Q6 | Lifecycle configurability | **A** fixed stages, slots/profiles configurable | Two real topologies don't exist yet | H |
| Q7 | OpenSpec boundary | **A** shell out to pinned CLI `--json`/`validate` | No internals; native artifacts | H |
| Q8 | Skill result shape | **B** for durable (YAML findings via `adlc review`), A on `--json` | One zod schema, two renderings | M |
| Q9 | First hosts | **A** Claude Code first + Codex files generated, conformance before claiming parity | Hooks/agents differ; prove one | M |
| Q10 | Continuous vs invoked | **A** invoked `next`/`advance`; no daemon | Leases work without a scheduler | H |
| Q11 | First tracker | **A** markdown on `adlc/tickets` branch + GitHub Issues adapter | Protected main can't take ticket pushes | M |
| Q12 | Environments | **A** three argv hooks + machine-local port reservation + bind check; ssh remote | Thinnest real layer | M |
| Q13 | Verification selection | **A+B**: path rules union + plan-named checks, unknown → `fallback` | Never silently skip | H |
| Q14 | Merge serialization | **A** host merge queue / required up-to-date; reviewed SHA mandatory; B lock as fallback | Don't reinvent; local lock is unsafe (O2) | H |
| Q15 | Review blocking | **B-lite**: G/W/H pure function + path risk floors + round caps | Cheap, testable, stops endless rounds | M |
| Q16 | Approval invalidation | **A** hash Brief (outcomes + ACs + non-goals) only | Implementation may evolve | H |
| Q17 | Budgets | **A** for shipped prose now (tests), **B** for per-ticket tokens | Prose budgets are free to enforce | M |
| Q18 | TOON | **A** no | Small non-uniform payloads | H |
| Q19 | Stack readiness | **A** Vite+ pinned, B fallback decided in M0 spike | Brief preference; spike de-risks | M |
| X1 | Where session state lives | Session branch `adlc/<key>`, merged with PR | vs Sol state branch (S1), Spark JSON in repo | H |
| X2 | Where tickets live (markdown mode) | `adlc/tickets` branch, `done` derived | Fixes O1, avoids Spark's branch-split ticket status | M |
| X3 | Claim mechanism | Branch creation push = claim; lease+epoch; take needs expiry or human | Fenced, no second ref (K4) | H |
| X4 | Lease expiry | Yes, enables take; never auto-steals | vs Sol no-expiry (stranding) | M |
| X5 | Stage list | `office-hours → gather → grill → plan → build → verify → land` (+ triage before, `done` derived) | Need-check first, grill with evidence | M |
| X6 | Review placement | Inside `verify`, not its own stage | Fewer stations; same gate | M |
| X7 | Runtime deps | `yaml`, `zod`, `cross-spawn`, all bundled | Each replaces hand code; zero install deps | M |
| X8 | Vite+ vs plain tsdown/vitest | Vite+ pinned, fallback chosen in M0 | Brief R16 | M |
| X9 | Source budget | ≤3,500 runtime lines, ≤900 shipped prose, ADR to raise | Lean is a requirement | M |
| X10 | Skill slotting | `slot: skill-name`, resolved by `doctor` per host (not paths) | Paths differ per host | M |
| X11 | Agent runner in CLI | No; host runs agents; `spawn` string for remote | R6; S2 | H |
| X12 | Proof authority | Local rows gate inner loop; required CI on exact head gates land | Local rows are forgeable (K2, O3) | H |
| X13 | Default merge | `human`; `agent` only with confirmed branch protection | Safe default | H |
| X14 | Profile/hook format | argv arrays, explicit `shell: true` opt-in | Windows quoting, injection | H |
| X15 | Trivial compression | No skip; card depth scales | K5 | H |
| X16 | Worktree location | Outside the repo: `../{repo}@{key}` | K7 recursion | H |

## 6. Merged design sketch

```
adlc — TypeScript CLI (Node 24, Vite+; deps yaml, zod, cross-spawn bundled) + one skill + stage cards
Principle: code runs the sequence, skills judge, git holds the truth, CI is the final witness.

Storage
  adlc.yaml            default branch; gates read it from origin/<default>; YAML, zod-validated
  adlc/tickets branch  markdown tickets (markdown mode); GitHub Issues adapter otherwise; done = derived
  adlc/<key> branch    code + .adlc/sessions/<key>.md (frontmatter: stage, state, holder{who,epoch,until},
                       gates, proof, findings, rounds, brief_hash); merges with the PR as the record
  .git/adlc/           local only: logs, worktree map, process lock
  ~/.config/adlc/      machine id, labels, max_sessions, port reservations (O_EXCL lock + bind check)

Claim / handoff
  start  = create branch with session file, non-force push (reject => exit 5, someone holds it)
  every write = commit on the branch carrying epoch; push rejected => fetch, compare, exit 5 "resume"
  handoff = checkpoint + holder null + note; resume on B = fetch, worktree, take (epoch+1), env up, next
  take requires released | expired | human --take; stale-epoch rows are ignored by gates

Lifecycle (fixed; slots configurable; depth scales by size xs..l, never skipped)
  triage (deterministic rank) → office-hours [Brief + proceed|defer|cancel, H approval of brief_hash]
  → gather [Evidence rows with resolving path:line] → grill [Decisions; factual = agent+cite,
  intent = human] → plan [openspec validate; AC→task→check; scope; cold read only m/l/risk]
  → build [tasks done, fresh green proof per named check, writes in scope]
  → verify [profiles = path rules ∪ plan checks, unknown → fallback; AC coverage; independent review
  (reviewer model ≠ builder), G/W/H bar, ≤2 rounds then stuck] → land [archive spec, PR, required CI on
  exact head, merge queue or up-to-date rule, --match-head-commit; human merge by default]
  Brief hash checked at every gate: mismatch => awaiting-human(scope-change)
  regress --kind material|narrow; split => child tickets blocked_by; human stops = closed enum

CLI (~22 cmds): init doctor sync ticket triage start resume next status brief advance regress proof
  verify review resolve checkpoint handoff wait approve answer split env land drop repair hook
  --json envelope {ok, code, data, next{cmd,why}, problems}; exit codes 0/2/3/4/5/6/7/8; every refusal
  prints NEXT. approve/answer refuse under ADLC_AGENT=1 or non-TTY; deny hook (fail closed) blocks agents.

Agent surface
  skills/adlc (≤100 lines) + cards/<stage>.md (≤40 lines) printed by `brief`; 4 role subagents
  generated for Claude + Codex; hooks: session-start=next, pre-tool deny, post-tool approval capture,
  pre-compact handoff. Third-party skills only via slots; card states the output contract.

Environments
  worktree outside repo + .worktreeinclude + ADLC_* env + 3 argv hooks (create/ready/stop);
  remote: `adlc env up <key> --on host` = ssh resume + configured spawn command; host labels gate
  profiles (hosts: [mac]) so "final test on B" is enforced.

Self-development
  M0 spike (vp pack bin on Windows, .cmd spawn, gh/openspec json, custom-ref push) → M1 local loop
  → M2 agents+hooks+review → M3 multi-machine (two-clone race tests) → M4 verify/land/GitHub
  → M5 envs+remote. CI: ubuntu/windows/macos × Node 22/24, packed-tarball smoke. Budgets: src ≤3.5k,
  prose ≤900, tests ≤4k. Tripwire: >25% sessions fixing adlc => simplification milestone.
  status --metrics: wall time per stage, rounds per size (derived from gate timestamps).
```
