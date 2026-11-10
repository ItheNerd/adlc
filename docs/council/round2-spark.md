# Council Round 2 — Spark: adversarial cross-critique

Read: `brief.md`, `comparative-report.md`, `round1-spark.md` (mine), `round1-sol.md`,
`round1-opus.md`. Spot-checked `super-board.md` on `--match-head-commit`. No subagents.

## 1. Attacks on Sol (round1-sol.md)

**S1. The state branch serializes the whole factory (§5 steps 1–2).** Every mutation —
ticket create, `record`, job result, `prove` receipt — is a commit + fetch + fast-forward
push on the single `adlc/state` branch, retry ≤3 then exit 4. Interleaving: machines A
and B both fetch tip C; A pushes C1a (wins); B's C1b rejected, refetches, revalidates,
rebuilds, pushes — while C and D also checkpoint at task-group boundaries. With 4 live
sessions this is routine contention, not a corner case, and every command pays a fetch
+push round trip even uncontended. A global lock for per-session facts.

**S2. `--atomic` push is a hard onboarding cliff (§5.5).** "Require atomic-push support;
no two-push fallback." Any remote without it (older Gitea/Gerrit/on-prem, some proxies)
bricks every checkpoint, handoff and claim — total failure, not degrade. It also pushes
product code to hidden `adlc/s/S` refs on every checkpoint, so even local experimenters
publish code to the remote; `checkpoint: ask` only gates permission, not the mechanism.

**S3. Worker branches have no merge protocol (§4 Job, §10).** "Temporary job branches
only when isolation is needed" — but who merges `adlc/j/J` into the session line, in
what order, and who resolves conflicts? Unspecified. Two-machine interleaving: job J1 on
Linux and J2 on Windows both touch `src/db/pool.ts`; both "finish into local pending
storage"; the coordinator merges J1, then J2 conflicts — the design has no resolver,
no ordering rule, no receipt for the merge itself. Silent overwrite or stuck session.

**S4. `run` is the agent runtime §1 swore not to build (§7 `run`, §9 runner).**
Spawning agent CLIs means process supervision: JSONL streaming, timeouts, Windows
job-object kill, budget caps, child reservation via pre-tool hooks — budgeted "run 300
+ hosts 300" lines, roughly a third of what two provider adapters + a supervisor cost.
Partition interleaving: SSH `remote run` starts a job on Linux; the link drops; the job
"finishes into local pending storage" on a machine the coordinator cannot reach, then an
epoch change quarantines the result. Stranded work presented as a recovery story.

**S5. Default config cannot hand off or integrate (§5 artifacts, §11).**
`artifact_publish: []` means large logs "remain pending" forever, and "missing durable
output is an evidence gap" that blocks Integrate. Handoff "verifies artifact
availability" — against what, with no publisher configured? Brief R4 (final test on
another machine) fails out of the box unless the project builds a durable-artifact
service first. The happy path requires the feature the design punts.

**S6. Phantom command + unattested human answers (§9).** "Use an authorized GitHub reply
`adlc approve <request-id> <digest>`" — but §7's command table has no `approve`; only
`answer --source F` importing a "verified host-user event," a contract neither host
documents for question tools (Codex hook payloads for `request_user_input` are unstable;
Claude's AskUserQuestion events likewise). At least one host has no working human-answer
path, so `awaiting-human` sessions park with the answer sitting in chat.

**S7. Ten unskippable phases, no compression (§6).** Office-hours + grill + gather +
plan + plan-review + build + verify + integrate + consolidate for every ticket, plus a
fresh-reader job at plan-review per ticket. This is the ceremony load the report warns
about (Forge's 5-round settings change, §5.1). My `passed_trivial` and Opus's lite cards
both answer it; Sol's "a few lines at a station" still pays 10 gate evaluations and two
independent readers for a typo fix.

**S8. Invented contracts; budget blows by M4 (§8, §14).** `skills-lock.json` is "the
upstream skill tool's required JSON lock" — no such universal tool exists. Token budgets
(`entry: 500…`) without a tokenizer are byte bounds cosplaying as tokens.
`budget_usd_per_session` with "cost unknown" fallback is half a feature. Estimates
(state 440, lifecycle 320, hosts 300, environment 400) imply the versioned SSH `remote`
protocol, two CLI adapters with structured-output capture, and fencing fit in ~700
lines — about half. First casualty will be fencing or Windows paths.

## 2. Attacks on Opus (round1-opus.md)

**O1. Authorship is self-attested; independence is forgeable (§7 `review`).**
`review <key> --stage … --by <role/model>` takes identity as a free-text flag, and
`distinct_from: builder` (§8) compares strings the coordinator types. One command —
file my own review as `--by challenger/opus-high` — forges the J gate. Brief, Evidence
and Decisions are agent-written body markdown checked by existence predicates, so `sig`
(§5) proves only "the CLI wrote frontmatter last," never who authored the judgement.
The design's central guarantee fails to a compliant-but-lazy agent, no malice needed.

**O2. The merge lock is global, long-held, and unfenced (§5, §11).** One
`refs/adlc/locks/merge` for the whole repo, held across scratch-merge + full verify +
`gh` CI-wait polling: one slow CI serializes every session's land. Stale-break at
`lock_minutes: 30` carries no fencing token — interleaving: A's land runs long; at
minute 31 B breaks the lock and starts merging; A finishes and merges too. Double
merge, or B's merge invalidates A's just-verified pair. Check-then-push without
generation counts is mutual exclusion theater under contention.

**O3. `split` deadlocks or bypasses review (§6.5).** `split` creates child tickets and
the parent goes `blocked` on them — but triage unblocks only on "done on `origin/main`"
(§6). If children are created on the session branch they are invisible to every other
checkout: parent blocked forever on tickets that land only when the parent lands. If
`split` writes straight to main it bypasses PR review for ticket intake. The design
picks neither; both readings break.

**O4. Crash recovery = 2h stall or human (§5 lease).** `lease_minutes: 120`; a dead
laptop's lease blocks its ticket until expiry unless a human runs `--take`. Resume race:
B commits a lease-take and pushes; A's half-dead checkpoint push wins the CAS; B exits
5 and loops `resume` against a lease A just renewed before dying. Every crash becomes a
human interruption — the opposite of a many-session factory.

**O5. Order and gate incoherence (§6).** Gather runs *before* office-hours, so explorer
effort burns on tickets office-hours then defers — both other proposals scope first.
The gather gate's "any `contradicts-brief` row forces a Brief revision" is impossible in
its own order: no Brief exists yet. And the `done` gate accepts "branch is an ancestor
of `origin/main`" while the configured default is `method: squash` — a squash-merged
branch is never an ancestor, so `done` depends entirely on `gh`; offline or gh-less
means stuck at the last step.

**O6. Ports, locks, and spawn vs "no shell" (§3, §8, §10).** `PORT_BASE = hash % 10000`
with no bind-check/retry collides with unrelated programs (Sol binds + retries; Opus
hopes). `.git/adlc/lock/<key>` O_EXCL+PID has no stale-PID path — Windows PID reuse
yields a phantom holder. `spawn: claude -p "…{key}…"` is a shell string interpolated
over ssh, contradicting §3's "no shell" and reintroducing quoting/injection surface.

**O7. Budget dodge + three drivers (§9, §14).** `workflows/adlc-wave.js` (≤120 lines)
is "outside src" yet shipped and maintained — the cap counts what is convenient. host.ts
350 lines for two hosts' hooks + shell-tokenizing deny list + sync generation, land.ts
260 for merge gate + CI wait, stages+checks 640 for 8 stages' predicates: each roughly
half of real. And CLI transitions + wave.js conductor + coordinator loop are three
execution semantics where the report demands one engine with thin adapters.

**O8. Gameable predicates; approval capture on undocumented payloads (§6, §9).** AC
"observable" = Given/When/Then shape or contains a command/URL/value — "Given x, When y,
Then profit" passes. Grill "cites evidence that resolves" reduces to cite-exists, not
cite-answers. The H gates lean on the post-tool hook capturing AskUserQuestion /
`request_user_input` approvals, whose payloads are undocumented on both hosts; one
missed capture parks the session in `awaiting-human` with the answer already in chat.

## 3. Concede (adopted into my merged sketch)

- **Sol S-op-ids:** operation-UUID idempotency + unknown-outcome reconciliation (§5.6).
My claim protocol has no safe retry story; network-error-after-push is ambiguous. Adopt
op IDs on claim/checkpoint/handoff/land. (Strongest single idea in either proposal.)
- **Sol docs-only conjunction (§11):** docs profile allowed only when *every* changed
path is docs-classified *and* no risk rule adds stronger proof — plus `flaky_pass:
false` with retained failures. Strictly better than my path-allowlist `profile: none`.
- **Sol trusted-base CI (§11.4):** policy checks run the released CLI/config *from the
base branch*. I read only merge permission from default; extend to checks + policy.
- **Opus `inbox` (§6–7):** batched human approvals across parked sessions. My per-ticket
`confirm` ignores the many-sessions human bottleneck; `inbox` is the practical answer.
- **Opus finding R-ids + re-grade-only-priors (§6 review loop):** stable finding identity
across rounds. My findings lack cross-round IDs; adopt verbatim.
- **zod (both):** my ~100-line hand validator was false economy — error paths + JSON
Schema emission for editor completion exceed zod's cost. Two deps (`yaml`, `zod`).
- **Opus remote hosts + spawn (§8 `env.hosts`):** a config-shaped thin R5 answer. My
"documented recipe" punts the shape; adopt hosts/spawn, keep no provisioner.
- **Both:** two-clone race fixtures (Sol §12) and a 100-branch contention test (Opus
risk 1) as milestone acceptance tests. My plan asserted races away; adopt the fixtures.

## 4. Defend (still held)

- **Session branch + JSON record + JSONL ledgers.** Against Sol: no global serialization
for per-session facts. Against Opus frontmatter-everything: append-only proof rows
survive crashes, merge line-wise across machines, and don't rewrite the session file
(and its honesty hash) on every proof. Machine-written state wants JSON, not prose.
- **Nine stages with compress-not-skip.** `passed_trivial` with a one-line reason keeps
small fixes cheap *and* visible — against Sol's ten unskippable phases and as the
formal version of Opus's lite cards.
- **Expiry + logged takeover for claims.** Crash recovery without a human is load-bearing
for many-session autonomy; Sol (human-authorized) and Opus (120 min or human) both park
on crashes. Claim-ref + single-writer + immutable history bound the damage; the takeover
lands in the decisions log, not in silence.
- **One 150-line skill + CLI-rendered briefs.** Against Sol's skill + 9 cards + envelope
matrix; convergent with Opus's budgets. The CLI owns sequence; prose owns nothing.
- **Tickets as human-editable markdown on normal branches.** Sol's state-branch tickets
force CLI transactions + remote commits for a human fixing a typo in a ticket; a file +
PR review is simpler, greppable, and already permissioned.
- **No provisioner, no SSH protocol, no supervisor.** Sol's `remote --request` and `run`
stay out; git + ssh + spawn covers brief R5 with nothing to operate.

## 5. Lean check

**Cut or defer from v1:** Sol's `run` wave executor (defer; coordinator + `next` loop
suffices); Sol's `remote --request` SSH JSON protocol (cut; spawn covers it); Sol's
GitHub projection comment + `pending_projection` (defer to tracker milestone); Sol's
token/cost budget config (cut; replaced below); Opus's `sig` + `repair` (cut; CLI-only
writes + deny hook + pre-commit check suffice, and repair-asks-human is anti-autonomy);
Opus's `wave.js` conductor (cut; one driver); Opus's `split` (defer; manual child
tickets work, and it has the O3 deadlock); my `sessions prune`, `board_json` flag,
`tracker_mirror` (defer; prune is manual, JSON always on, mirror ships with GH adapter).
Keep G/W/H as a pure function (three-way convergence, ~60 lines) but cut all
title-word severity floors; keep Opus's path-based Harm floor only.

**All three wrongly cut or left vague:** (a) *measured* per-ticket token/time actuals
rolled up from receipts (`sessions --cost`, ~30 lines) — report Q17 demands measurement
and Sol's config budgets fake it; (b) `adlc.yaml` schema migration path (one per
release; all silent); (c) `doctor` verification of GitHub branch protection — load-bearing
for unattended merge, vague everywhere; (d) shared unverified assumption:
`gh pr merge --match-head-commit` — research cites it only as super-board's *own script*
flag (`super-board.md:44,149,207`), never as a `gh` flag. If `gh` lacks it, all three
merge gates need rework. M0 spike must verify; fallback is head-OID check + merge.

## 6. Votes table

| question | your vote | one-line reason | conf |
|---|---|---|---|
| Q1 state + fencing | A (git + conditional ref updates) | no new service; M0 lease/ref prototype must prove fencing | M |
| Q2 session identity | A (session per ticket; initiative links) | no mutable initiative-sized primary issue | H |
| Q3 intake depth | A with C cadence + inbox batching | outcomes/evidence required, question counts banned | H |
| Q4 record format | A human MD+YAML; JSON/JSONL machine-written | write-heavy nested state needs atomic writes, not frontmatter surgery | H |
| Q5 config format | A (YAML) | parser already paid for by frontmatter; strict subset | H |
| Q6 lifecycle configurability | A (fixed stages; skills/providers/proof configurable) | B only when two real workflows need new topology | H |
| Q7 OpenSpec boundary | A (pinned CLI + files, native artifacts) | never undocumented internals; adapter module bounds 2.0 risk | H |
| Q8 skill result shape | A at boundaries, B durable, one schema | validated tool results; no regex verdicts | M |
| Q9 first hosts | A (one proven adapter + portable CLI) | second host after conformance probe, not by assertion | M |
| Q10 run model | A (foreground run/next + explicit waits) | leases independent of scheduler lifetime; no daemon | H |
| Q11 first tracker | A (git MD default; GH adapter next milestone) | no mandatory Projects schema; repo authoritative | H |
| Q12 environments | A (3 hooks + receipts); Opus spawn for remote | thinnest layer that satisfies R5; use B where it truly offloads | M |
| Q13 proof selection | A+B (declared profiles + justified additions) | unknown coverage broadens proof, never silently narrows | M |
| Q14 merge serialization | A where available, else B with head-SHA pin | base movement must invalidate stale proof; reviewed SHA mandatory | M |
| Q15 finding blocking | A computed by G/W/H-as-code | three proposals converged; 60 lines; no title floors, no rare-bypass | M |
| Q16 approval scope | A (hash approved outcomes + reserved decisions) | implementation detail evolves; replay protection + provenance | H |
| Q17 budgets | B then A; cut configured token budgets | measure actuals from receipts first, then set cold-input caps | M |
| Q18 TOON | A (no TOON) | small non-uniform payloads; revisit only on measured need | H |
| Q19 stack readiness | A (pinned Vite+, win bin smoke); B fallback | M0 spike decides; acceptance demo per report | H |
| state file format | MD+YAML human; JSON record + JSONL ledgers machine | crash-safe appends; line-wise merges; no honesty-hash churn | H |
| session-state location | session branch (not state branch, not main) | one writer; merges as permanent record; no global lock | H |
| claim mechanism | claim refs + push race + expiry/takeover + op-UUIDs | crash recovery w/o human; retries safe (op-IDs adopted from Sol) | M |
| stage list | triage→office_hours→grill→gather→plan→build→review→verify→land | scope before research; review separate; compress-not-skip | M |
| config format | YAML (strict subset, one file) | dependency arithmetic; JSON Schema emitted for editors | H |
| dependency list | `yaml` + `zod` (conceded) | hand validator + schema emission cost more than zod | M |
| Vite+ vs plain | pinned Vite+; M0 spike, tsdown/vitest fallback | one-afternoon decision, no debate after | H |
| source-line budget | 4k src cap + per-module budgets; tests separate | between Opus 3.5k and my 5.5k; raises need scope cut first | M |
| skill slotting | slots map + output contracts + `none` + shipped office-hours fallback | one-line swaps; missing required slot blocks, optional degrades | H |
| tracker scope v1 | markdown only; github second | v1 proves loop + fencing before provider semantics | M |
| TOON | no | same as Q18; never agent-authored state | H |

## 7. Merged design sketch (what I would build)

1. TS CLI `adlc`, ESM, Node ≥22.18, Vite+ pinned (M0 fallback spike); deps: `yaml`, `zod`.
2. Tickets: human markdown `issues/<id>.md` on normal branches; session per ticket.
3. Session state on session branch: `sessions/<t>/<s>.json` + `ledger.jsonl` +
`decisions.jsonl` + `handoff.md` (≤30 lines); merges with the PR as permanent record.
4. Claims: `refs/adlc/claims/<id>` push race + expiry with logged takeover + op-UUID
idempotent retry (adopted); single writer per session; conflicts name recovery.
5. Stages: triage→office_hours→grill→gather→plan→build→review→verify→land;
`passed_trivial` compression recorded, never silent skip; plan cold-read is a gate J.
6. Gates: CLI predicates + independent reviewer (role-separated briefs; authorship =
which command wrote the record, never a self-typed `--by`); G/W/H bar as pure code,
path-based Harm floor, stable R-ids, re-grade-only-priors; docs-only conjunction rule.
7. Proof only via `adlc proof` (exit/duration/output-hash/HEAD/machine); verify profile
selected deterministically by lane+paths+risk, recorded with reason; flaky retains
failures; receipts roll up to measured per-ticket cost.
8. Human stops: closed enum; `adlc inbox` batches approvals; approvals hash outcomes +
digests with replay protection; trusted-base CI runs base CLI/config as required check.
9. Merge gate: scratch worktree + current base + rerun profile + named CI green +
pinned reviewed SHA (`--match-head-commit` verified in M0 or replaced); policy + merge
permission read from default branch; human-merge mode prints the exact command.
10. Env: one worktree per session, derived names/ports (bind-check + retry), 3 hooks
with receipts, lane caps; remote = config hosts + ssh + spawn; no provisioner.
11. One ≤150-line skill + per-stage cards (budget-tested) + generated roles/hooks for
both hosts; deny hook fail-closed; slots map with contracts; shipped office-hours card.
12. Dogfood from M2; two-clone race + 100-branch contention fixtures; 4k src cap;
friction log with >25% factory-fix tripwire; Windows CI matrix + bin smoke first.
