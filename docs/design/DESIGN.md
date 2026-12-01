# ADLC design specification

Status: product specification, reconciled 2026-11-13 through ADR 0039; �15 names judgement, unbuilt and unverified behavior.
The [brief](../wiki/brief.md), [build rulings](../wiki/decisions/2026-11-11-build-rulings.md)
and decision log below record why the product has this shape. Later decisions supersede earlier estimates.

## 1. Principle and glossary

**Code runs the sequence, skills judge, git holds the truth, CI is the final witness.** `adlc` is a TypeScript CLI, the
only writer of session state; it advances a session only when a stage's gate passes, and every refusal prints the exact
next command. Agent hosts run the agents; third-party skills judge (R12, R18). Anything that must hold runs as a
configured proof check and in CI, so a plain `git commit` cannot bypass it.

| Term | Definition | Where it lives |
|---|---|---|
| **Ticket** | A request: title, body (Problem, Outcome, Out of scope, **Verification**), kind (`change`/`evidence`), priority P0–P3, size, `sources`, `files`, `blocked_by`. Its `done` is derived (R9) | Tracker: `adlc/tickets` branch or GitHub issue |
| **Ready** | Open, sized, every blocker done, all four body sections non-empty, no `needs-review` label (R41) | Derived by `status --ready` and `start` |
| **Admission** | `start`'s refusal of a ticket that would run beside an overlapping or `solo` live session, or past capacity (R38, R39) | `src/claim.ts` |
| **Session** | One ticket's whole lifecycle, across chats and machines. Key = ticket key (R8) | `.adlc/sessions/<key>.md` on branch `adlc/<key>` (R6) |
| **Stage** | Position in the fixed order `office-hours → gather → grill → plan → build → verify → land` (R10) | Frontmatter `stage` |
| **State** | Liveness: `running`, `awaiting-human`, `blocked`, `done`, `dropped` | Frontmatter `state` |
| **Gate** | A stage's exit: deterministic predicates (D), an independent-review judgement (J), a human approval (H) | Code `src/stages.ts`; results in `gates.<stage>` |
| **Product paths** | Changed paths outside `.adlc/**` and `openspec/**`. Used by scope, size, empty-diff and evidence rules; proof freshness separately validates OpenSpec edits (§9) | Computed from `git diff` |
| **Update** | `adlc update <key>`: merge `origin/<base.branch>` into the session branch in its worktree and set `base.sha` to that tip, so scope and size count only the session's own paths; proof stamps include the base, so proofs rerun. A `build.scope` refusal lists the paths and names `update` when they came from the base (ADR 0027) | Frontmatter `base.sha` |
| **Proof** | One run of a *named configured* check on a clean tree whose HEAD did not move during the run (R13) | Frontmatter `proof.<check>`; attempts in git history |
| **Finding** | A review result with stable ID `R<n>`, severity `blocker`/`major`/`minor` (R14) | Frontmatter `findings` |
| **Checkpoint** | A commit and non-force publication of partial work before continuing or handing off. Gates re-check everything | Git; plain commands or scoped `advance --commit` / `handoff --commit` |
| **Human record** | The cumulative human answers, accepted risks, exceptions and decisions for a session, authenticated separately from later agent work | Session Answers and authority receipts; detached signed tags (§4) |
| **Handoff** | Claim released (`holder: null`) + `## Handoff` note, pushed | Session file + git |
| **Release token** | A holder's secret authorizing release of its claim; start and every take replace it, and handoff reveals it after use (R77) | Claim hash + clone-local config; release preimage in history |
| **Claim / epoch** | `claim.holder` = clone id (`<machine>/<4 hex>`, in `git config adlc.id`) that may write; `claim.epoch` increments on every take. The non-force push is the fence (R7) | Frontmatter `claim`; trailer `Adlc-Epoch` |
| **Environment** | Worktree outside the repo + `ADLC_*` env + port block + project hooks (R20) | Worktree, `<worktree>/.adlc.env` |
| **Disposable** | An untracked or ignored worktree file `env down --rm` may delete because it matches `env.disposable`; a link matches as one entry and is unlinked, never entered (ADR 0016) | `adlc.yaml` `env.disposable` |
| **Readiness receipt** | The `# up` mark with `ADLC_READY_AT` and `ADLC_READY_HEAD` that `env up` writes to `.adlc.env` after `hooks.create` and `hooks.ready` succeed; a check with `env: ready` requires it (ADR 0023) | `<worktree>/.adlc.env` |
| **Port reservation** | An exclusive file naming the worktree that holds a port block, taken before anything binds; stale once that worktree is gone (ADR 0023) | `<tmpdir>/adlc-ports/<base>` |
| **Slot** | A judgement step bound to a skill name: `slots.grill: grilling` (R18) | `adlc.yaml` |
| **Role** | Who executes a step: `explorer`, `builder`, `reviewer`; allowed models, effort, escalation. The **orchestrator** is the main chat outside any worktree: its context is the queue (`status`), it starts and dispatches, it never edits product code (R42) | `adlc.yaml` `roles` |
| **Card** | ≤40-line instructions printed by `adlc next --card`: 7 stage cards + 3 ticket-level cards (`triage`, `intake`, `orchestrate`) | Package `cards/<name>.md` |
| **Evidence file** | A decoded PNG/JPEG a `[ui]` AC is confirmed by (R45) | `.adlc/evidence/<key>/` on `adlc/<key>` only |
| **Brief** | Approved interpretation: problem, outcome, non-goals, ACs, size. Hashed at approval (R15) | Session body `## Brief` |
| **Agent host** | The program running agents: Claude Code, Codex, T3 | `src/host.ts` |
| **Guide** | Optional skill or base-branch file, listed by summary and loaded on demand; it never changes a gate or earns a stamp | `adlc.yaml` `guides` |
| **Cached snapshot** | Local `origin/*` refs and `sync_age_ms`, refreshed by writes or explicit `status --sync`; public `stale` means a failed fetch, not a parked claim | Git remote-tracking refs |
| **Recovery ref** | `refs/adlc-stale/<key>/<epoch>` holds parked local commits after a lost claim; it is separate from cache age or connectivity | Local Git ref |
| **Machine** | A clone on some computer, named by `git config adlc.machine`; remote ones listed under `machines` | `adlc.yaml` `machines` |

`<common>` = `git rev-parse --path-format=absolute --git-common-dir`, canonicalised once per process before any cwd
change. Relative config paths resolve from the repo root. One fact, one home.

## 2. Storage map

| Path / ref | Format | Sole writer | Pushed |
|---|---|---|---|
| `adlc.yaml` (repo root, default branch) | YAML, zod-validated (R5) | Human (`init` drafts it) | By the human's normal PR. Gates read it from `origin/<default>` so a branch cannot loosen its own gates; `start` refuses while `origin/<default>` has none |
| branch `adlc/tickets`: `tickets/<key>.md` | MD + YAML frontmatter | `adlc ticket`/`split`, by plumbing commits (§3 Writes); no worktree (R9) | Every write, push-first |
| branch `adlc/<key>`: `.adlc/sessions/<key>.md` | MD + strict YAML frontmatter (R4) | CLI only (R6). Agents submit section text through `advance --input`; the deny hook blocks direct edits | Holder writes publish at once; `proof`/`review` rows may ride the next publish when offline |
| branch `adlc/<key>`: product code, `openspec/changes/<key>/**` | Project / OpenSpec | Agents (builder, plan slot), plain git | Agents' own `git push`, or any CLI publish |
| branch `adlc/<key>`: `.adlc/evidence/<key>/*` | PNG / JPEG | Written by the verify-ui step (gitignored, so proofs stay clean); committed only by `adlc review` with the citing review | With the review commit; `land` removes the directory before the PR (§9) |
| default branch `.adlc/sessions/<key>.md` | Same | Arrives by PR merge | Permanent record; its presence on `origin/<default>` means the change ticket is done |
| `adlc/<key>` after merge | git | Never deleted by adlc | Kept as the attempt log (R6); doctor warns if the host auto-deletes merged branches |
| `git config adlc.id`, `adlc.machine` | git config | CLI once / human | Never |
| `<common>/adlc/lock/<key>`, `lock/tickets` | `pid token` | CLI, held for one write | Never |
| `<common>/adlc/logs/<key>/<check>.log`, `agent.log` | text | `proof`, `start --spawn`, remote spawn | Never (CI holds authoritative output) |
| `<worktree>/.adlc.env` | dotenv (`ADLC_*`) | `env up` | Never (gitignored) |
| `refs/adlc-stale/<key>/<epoch>` (local ref) | git | CLI, when a claim is lost | Never; recovery handle |
| Generated: `.claude/skills/adlc/`, `.agents/skills/adlc/`, `.claude/agents/adlc-*.md`, `.claude/settings.json` (owned keys), `AGENTS.md` managed block, `CLAUDE.md` `@AGENTS.md` line, `.gitignore` lines `.adlc.env`, `.adlc/evidence/` | MD / JSON / text | `init`, `doctor --fix`; drift = regenerate in memory and compare | Human PR |
| `<common>/hooks/pre-commit` (one line: `exec adlc hook pre-commit`) | sh | `init`, only when no hook exists and `core.hooksPath` is unset (R40) | Never |

Every CLI commit carries trailers `Adlc-Key`, `Adlc-Epoch`, `Adlc-By: cli|human`; git history is the attempt log (R6).

### Session file (size = the Brief's `Size:` line; title, risk tags, wait totals are derived, not stored)

```yaml
---
adlc: 1                       # schema version; unknown versions are refused (exit 2)
key: t-12                     # = ticket key; also branch adlc/t-12 and OpenSpec change name
ticket: { ref: t-12, kind: change, rev: "sha256:9c1e…" }  # kind copied at start; rev = hash of title+kind+body
                              # minus any `blocked-by:` line; drift => awaiting-human(scope-change)
base: { branch: main, sha: 4f1c2e0 }        # base at start; land updates sha after merging the base in
stage: verify                 # office-hours | gather | grill | plan | build | verify | land
state: running                # running | awaiting-human | blocked | done | dropped
wait: null                    # { reason: <stop enum | deferred>, q: ["…"], at } when not running
human: [merge]                # human gates: config `human.gates` ∪ `start --human`; touched risk tags add theirs at verify
authority: ["sha256:ab12…"]    # optional cumulative human-write snapshot digests, authenticated by the human tag (§4)
claim: { holder: jay-laptop/7f3a, epoch: 3, at: 2026-11-11T14:02Z }  # holder null = released
brief_hash: "sha256:51e0…"    # sha256 of the normalised ## Brief (LF, trimmed), set only by human approve
scope: ["src/auth/**", "test/auth/**"]      # from plan input; every glob has a literal segment
gates:                        # one entry per passed gate; cleared by regress
  office-hours: { at: 2026-11-11T13:20Z, sha: 1a2b3c4, by: human, skill: "builtin@3f9a01c2" }  # skill@sha8 (R46)
rounds: { repair: 1, plan: 0, cap: 2, rung: 0, red: { unit: 0 } }  # repair/plan counters are monotonic (§4)
proof:                        # cmd hashes the parsed check config plus effective argv; old rows without it are stale
                              # latest row per check; earlier attempts are in git history
  unit: { exit: 0, sha: 77c0e12, ms: 4210, machine: laptop, platform: win32, epoch: 3, at: 2026-11-11T15:00Z, cmd: a1b2c3d4e5f6 }
review: { round: 2, sha: 77c0e12, attested: hook, agent: adlc-reviewer, at: 2026-11-11T15:20Z }
findings:
  - { id: R1, sev: major, axis: security, title: Limit keyed by IP only, impact: "one botnet IP locks all users",
      cite: "src/auth/login.ts:40", sha: 5d6e7f8, status: closed, round: 1 }   # open | closed | waived (human)
---
## Brief        <!-- Problem / Outcome / Non-goals / Acceptance (AC1..n, `[ui]` tag) / Size / Measure? / Disposition -->
## Evidence     <!-- | E1 | claim | path:line or URL | verified | contradicts-brief | -->
## Decisions    <!-- - D1 (fact|intent) Q: … A: … by: agent|human cite: E2 | H1 -->
## Answers      <!-- H1: verbatim human answers, appended by approve -m (CLI-written) -->
## Plan         <!-- notes; tasks live at plan.tasks, scope in frontmatter -->
## Handoff      <!-- latest note only, ≤30 lines; names the target machine for --to -->
## Result       <!-- evidence tickets: findings with cites -->
```

Ticket Verification criteria receive persisted `V<n>:` ids on CLI writes; reordering/removing unchanged criteria preserves ids and additions receive fresh ids. Legacy or externally authored unnumbered criteria are numbered on read and persisted on the next body write. Brief `AC<n>:` lines cite all covered V ids; `Dropped: V<n> H<n>` cites a recorded non-refusal human answer. The CLI checks completeness on submission and approval, rechecks coverage on ticket revisions, and the worker packet starts with the ticket criteria. Meaningful coverage and an answer's intent remain human/reviewer judgement.

### Ticket file (`adlc/tickets` branch, `tickets/<key>.md`)

```yaml
---
key: t-12                     # t-<n>; n = max+1 at the tip the write is applied to (§3 Writes)
title: Rate-limit login attempts
kind: change                  # change | evidence
priority: 1                   # 0..3, shown P0..P3; P0 = broken for users now
size: s                       # required before start; office hours may revise it in the Brief
labels: [auth]                # `solo` = runs alone (R38); `needs-review` = intake output not yet seen by a human
sources: ["https://github.com/o/r/discussions/41"]   # intake identity; exact match dedupes (R44)
files: ["src/auth/**"]        # likely touched; each glob has a literal segment; admission compares it (R38)
blocked_by: [t-9]             # ready only when every blocker is done; unreadable = not done. Removing one is human-only
parent: null                  # set by split
status: open                  # open | dropped. "done" is never written; it is derived (R9)
created: 2026-11-11
---
## Problem
## Outcome
## Out of scope
## Verification      <!-- required before start (R41): one list item per criterion (unit/integration/e2e/UI/CI) -->
```

`ticket new` without `--body` writes the four-heading skeleton. `ticket.rev` hashes title, kind and body, so frontmatter
edits never drift a live session; editing `## Verification` after start does. "Touches same files as" derives from
`files`. Frontmatter keys named `x-*` are kept and ignored, as in `adlc.yaml` (R56); any other unknown key is refused. Ticket extension values are scalar-only; GitHub metadata values are literal text.
GitHub adapter (R9): key `t-<n>` for issue `<n>` (ADR 0010); title/body from the issue; `kind:evidence`, `size:<s>`,
`p0..p3`, `solo`, `needs-review` labels; `blocked-by: #9, #10`, `parent: #12`, `source: <id>`, `files: <glob>, …` and
`x-<name>: <value>` body lines (lower-case names; a reference that is not `#<n>` makes the issue an invalid row),
stripped from `ticket.rev` (native relations are unverified across `gh` versions); `gh --json` output is zod-parsed. Done = change:
`origin/<default>` has `.adlc/sessions/<key>.md`; evidence: the branch file has `state: done`. Dropped is terminal.

## 3. Writes, claim, handoff, take protocol

Machine = clone; identity = clone id. **Live session** = `claim.holder ≠ null` and its key absent from
`git ls-tree origin/<default> .adlc/sessions/` (one call for all keys).

**Writes.** One primitive in `git.ts` commits one or more files on a ref without touching the user's index:
`GIT_INDEX_FILE=<tmp> git read-tree <tip>` → `update-index --cacheinfo` per file → `write-tree` → `commit-tree -p <tip>`
with trailers. Staged agent files therefore never enter a state commit. Two modes:
- *Holder write* (advance, regress, proof, review, wait, and land before its PR; `start` writes the first commit): under
  `<common>/adlc/lock/<key>`, tip = local `adlc/<key>`; refuse unless the session at tip names this clone at its
  epoch (exit 5); `git update-ref` with the old tip as CAS; `git checkout adlc/<key> -- <session file>` in the
  worktree; then publish.
- *Push-first write* (handoff, take, approve, drop, ticket writes): after sync-in, commit on the fetched remote tip;
  `git push origin <sha>:refs/heads/<ref>` (never `--force`); only on acceptance fast-forward the local ref (if any).
  `approve`/`drop` need no claim and no worktree: they keep holder and epoch, and the fast-forward push is the fence
  (rejected → refetch, re-apply, retry ×3). Ticket writes use `lock/tickets`; on rejection the request is re-applied
  to the new tip: new tickets are renumbered, edits keep their key and refuse (exit 5) if that ticket changed since read.

**Lock.** `O_EXCL` file holding `pid token`; stale only when that pid is dead (age never evicts); deleted only by the
holder of its token, or, once stale, by the one waiter that exclusively creates `<lock>.<sha256 of the stale token>`
and still finds that token in the lock (ADR 0007). Held by a live pid for >30 s → exit 5 naming the file.

**Sync-in** (session-writing commands that require a claim; `next`, `status`, ticket reads and guide loading never publish, adopt refs or fetch):
1. `git fetch origin refs/heads/adlc/<key>`. Network failure → local refs, `stale: true`; only local commands run.
2. Local ahead of remote → publish the pending commits if the remote claim still names this clone at its epoch.
3. Remote ahead, local an ancestor → fast-forward local (and the worktree's session file).
4. Diverged → **claim lost**: copy local to `refs/adlc-stale/<key>/<epoch>`, exit 5, `NEXT: adlc status <key>`.
5. Classify the resulting claim: this clone at its epoch → continue; holder null → exit 5 `NEXT: adlc take <key>`;
   anything else → claim lost, exit 5.

**Publish:** `git push --porcelain origin refs/heads/adlc/<key>` (never `--force`). Rejected → fetch; remote tip ==
local tip → done (lost acknowledgement); else sync-in. Network/auth error → exit 7; the commit stays local and the next
sync-in publishes it. **Once an open PR exists for `adlc/<key>`, the CLI writes nothing to the branch** (§9); a command
that must write (`regress`, `approve --no`) first closes the PR with `gh pr close`.

**Start** (`adlc start <ticket> [--human plan,verify] [--spawn] [--allow-overlap]`), the claim (R7):
1. `origin/<default>` has `adlc.yaml`; ticket ready (§1; no `## Verification` → exit 3, `NEXT: adlc ticket edit <k>
   --body -`, back to intake, R41); live sessions < `concurrency.max_live_sessions` (a P0 at the cap gets `NEXT: adlc
   handoff <lowest-ranked running key> -m "yield to P0"`; the yielder's next command sees `holder: null` and stops);
   admission passes; the usage gate passes; no `refs/heads/adlc/<key>` on the remote. Else exit 3 (or 5 when it exists).
   **Admission** (R38) refuses (exit 3, naming the session) when a live session `s` overlaps the ticket's `files` (a
   glob pair with a possible shared path, against `s.scope` or before plan `s`'s ticket `files`), shares
   a touched `risk` tag (projects tag schemas, API shapes, shared types, config: shared contracts), or either carries
   `solo` or a label listed in `admission.solo_labels` (defaults: `migration`, `upgrade`, `refactor`); or when the ticket has no `files` while any session is live. The shared segment-wise glob intersection is conservative when both segments are wild (§6); unrelated literal segments do not conflict. `--allow-overlap` skips admission and is **human-only** (exit 8 under `ADLC_AGENT=1`).
   **Usage gate** (R39): `concurrency.gate` argv, once, 30 s; exit 10 or stdout `{state: pause, resets_at: <epoch seconds>}` queues with exit 7 and retry-after ISO in NEXT when known. Empty stdout/exit 0 is legacy success; malformed output or other failure queues. `status --ready` runs the gate with a 10-second timeout and reports usage ok/pause/unknown. Core stores no usage snapshot.
2. `git fetch origin <default>`; base = its SHA. Commit the session file (`office-hours`, `running`, holder me, epoch
   1, `ticket.rev`) with parent = base.
3. Atomically push the new session (empty lease: ref must not exist) and replace `adlc/admission` with the same
   SHA under a lease on its fetched value. A concurrent admission cannot publish both branches. Lost acknowledgement
   adopts the accepted session; existing ticket → exit 5 / take; other admission change → exit 3 / inspect ready.
   The remote must support atomic push; network error → exit 7. The admission ref is a CAS fence, not session data.
4. Create the local ref and `git worktree add <env.root> adlc/<key>`. Print `NEXT: cd <worktree> && <agent host cmd>`.
   `--spawn` (R42) runs this machine's `machines.<adlc.machine>.agent` detached in the worktree (log `<common>/adlc/logs/
   <key>/agent.log`) via `proc.spawnDetached`, as `handoff --to` does (§8); no `agent` → exit 3. No worker record.

**Handoff** (`adlc handoff <key> -m "<note>" [--to <machine>]`): refuses a dirty tree (exit 3, `NEXT: git commit`);
push-first write of `## Handoff` (≤30 lines), `claim.holder: null` and the release preimage. Offline or rejected → nothing changes locally
(exit 7/5); a lost acknowledgement surfaces at the next sync-in (step 5). `--to` then runs the remote take (§8).

**Take** (`adlc take <key> [--steal]`):
1. Sync-in; classify on the remote file.
2. Holder is this clone at its epoch → attach the worktree, print `next` (resume; R20's "resume" is this verb).
3. Holder null → push-first write `holder: me`, `epoch + 1`. Rejected → another clone took it first → exit 5.
4. Holder is another clone → exit 5, `NEXT: ask <holder> to run adlc handoff <key>` or human `adlc take <key>
   --steal`. No TTL: time never confers ownership (R7).
5. `--steal` (human-only) → step 3 ignoring the holder; `## Handoff` records `stolen from <holder>@<epoch>`. The old
   holder's next publish is rejected and its commits are parked (sync-in step 4).
6. An existing worktree must be clean (exit 3); a diverged local ref is parked first; then attach or create the
   worktree at the new tip and print `NEXT: cd <worktree> && <agent host cmd>`.

**Failure table**

| Case | What happens |
|---|---|
| Push rejected | Fetch and classify: same tip = success; remote ahead = fast-forward and classify; diverged = claim lost, exit 5 |
| Crash between holder commit and push | Next writing sync-in finds local ahead and publishes; doctor warns about pending local commits and prints `adlc take <key>` |
| Release push fails or is unacknowledged | Local ref unchanged; a later fetch either shows the release (holder null → `take`) or not (retry `handoff`) |
| Stale-epoch holder | Its push is non-fast-forward → claim lost; commits parked under `refs/adlc-stale/<key>/<epoch>`, exit 5 |
| Two takers race | Both commit on the same remote tip; one fast-forward wins; the other exit 5 |
| Human approve vs. holder | `wait` publishes before the agent stops, so approve lands on the published tip; a holder that kept writing diverges and is parked |
| Offline | `next`/`status` read cached refs (`stale: true`). `proof`, `review`, `regress` commit locally. `start`, `take`, `handoff`, `approve`, `drop`, `land` exit 7. `advance` commits the gate locally and exits 7 until published |

## 4. Lifecycle

```
ticket ─(ready, sized)─▶ start ▶ office-hours ▶ gather ▶ grill ▶ plan ▶ build ⇄ verify ▶ land ▶ done
                                   ▲───────────── regress --kind material ─────────────┘
```

**Ticket-level cards** run outside any worktree; `adlc next --card --role <r>` prints them (default `orchestrator`):

| Card | Does | Scheduling / authority |
|---|---|---|
| *intake* (R44, slot `intake`) | One-shot: pull from what the host exposes (MCP, `gh`, files; `intake.sources` are packet hints), drop noise and non-actionable items, run `adlc ticket new "<t>" --source <url> --label needs-review --body -` per real item with the template filled; merge a duplicate from another source with `ticket edit <k> --add-source <url>` | The host's scheduler (cron, a Claude routine, a CI `schedule:` job) runs it: no daemon. Same source returns the existing key, so reruns need no cursor |
| *triage* (R10, slot `triage`) | Ticket edits only: size, priority, `files`, `solo` for migrations, dependency upgrades and large refactors, `blocked_by`, `## Verification` | Readiness is enforced at `start` |
| *orchestrate* (R42) | Loop: `adlc status --ready --json` → `adlc start <k> --spawn` while admission and the gate allow → read each session's derived state (gates, proof, findings, PR) as the worker's report → repeat. Never edit product code; "done" without a gate is not done | The deny hook blocks its product edits (§7); adlc keeps no worker state |

`status` prints preflight problems (unsized, no Verification, `needs-review`, admission). **Ranking**: ready tickets P0
first, then number each unblocks, priority, age; sessions by awaiting-human (oldest wait first), stuck, then running
by time in stage. Columns: `key stage state holder tasks x/y repair n/cap wait-age`. `--human` rows: key, reason,
question (≤1 line), exact command, age; a merge row adds PR number, head and CI state.

Agents submit each judgement stage's output with `adlc advance <key> --input <file|->`; the CLI validates it, writes
it into its section, evaluates the gate and commits. Gate types: **D** deterministic, **J** independent review by the
`reviewer` role in a separate subagent, **H** human. Every gate also checks: `brief_hash` matches the Brief (after
office hours), `ticket.rev` matches the tracker, sync is clean. A mismatch → `awaiting-human(scope-change)` (R15).
`advance` at land → exit 3, `NEXT: adlc land <key>`.

| Stage | Purpose | Slot (default) | Required output | Gates | Depth by size |
|---|---|---|---|---|---|
| **office-hours** | Is it worth doing; what outcome | `office-hours` (`builtin`) | `## Brief`: Problem, Outcome, Non-goals, `AC1..n` (covering every criterion from the ticket's `## Verification`; refined, never silently dropped, R41), optional `Measure: metric / baseline / target / check-back date`, `Size:`, `Disposition: proceed\|defer\|cancel` | D: all sections; ≥1 AC; each AC checkable (Given/When/Then, or a backticked command/path/value); size m/l cites ≥1 `H<n>`. H: **approve-brief, always** → `brief_hash`; from then on the Brief, not the ticket, is the authority. Defer/cancel → human `drop [--defer]` | xs/s: agent drafts from ticket, one approve question. m/l: interview the human (problem, user, demand, narrowest wedge, non-goals) via one batched `wait --reason reserved` |
| **gather** | Facts before decisions | `gather` | `## Evidence` rows `E<n> \| claim \| cite \| verified\|contradicts-brief` | D: rows ≥ 1 (m/l ≥ 3); every `path:line` exists at worktree HEAD with line in range; URLs allowed; any `contradicts-brief` → refuse, NEXT `adlc regress <key> office-hours --kind material` | m/l: parallel `explorer` subagents |
| **grill** | Settle decisions | `grill` | `## Decisions` `D<n> (fact\|intent) Q/A/by/cite` | D: no open item; `fact` answered by agent cites `E<n>` or `path:line`; `intent` answered by human cites `H<n>` | xs: one frontier of ≤3 questions; l: full design tree. Intent questions are batched into one wait |
| **plan** | Smallest plan with proof obligations | `plan` (`builtin`; optionally install `openspec-propose`) | Tasks file at `plan.tasks` (`- [ ] T1 … [AC1] (check: unit)`), `Scope:` globs | D: `plan.validate` exits 0; every AC in ≥1 task; every task names ≥1 configured check; scope non-empty and no glob covers the repo root (each needs a literal segment). J (m/l): cold read, `review --stage plan`, no open blocker/major. H if `plan` ∈ `human` | xs/s: ≤5 tasks, no cold read |
| **build** | Implement in task groups | `build`; `debug` on a red repeated | Code, ticked tasks, commits, proof rows | D: no `- [ ]` in tasks; tasks file differs from its `gates.plan.sha` version only by box flips; every check named in tasks has a fresh exit-0 row; product paths ⊆ scope; size budget; change: product paths ≠ ∅; evidence: product paths = ∅; tree clean and published | Task loop below |
| **verify** | Demonstrate ACs; independent review | `review` | Proof rows for the selected profile (§9); findings via `adlc review` | D: every selected check fresh exit 0 on a machine with required labels; every AC covered; review fresh; no open blocker/major; build predicates still hold. J: attested `adlc-reviewer` when `roles.reviewer.attest: hook`. H if `verify` ∈ `human` or a touched risk tag adds it | m/l: reviewer at high effort; xs/s: reviewer also reads the plan |
| **land** | Integrate | none (argv `land.archive`) | Archived spec, PR, merge (change); `## Result` (evidence) | §9 sequence. H: `merge` ∈ `human` (default) | Same for all sizes |

**Size budget** (build gate, product paths vs `base.sha`): xs ≤ 3 files / 150 changed lines; s ≤ 10 / 500; m ≤ 30 /
2,000; l unbounded. Over → exit 3, `NEXT: adlc regress <key> office-hours --kind material` (re-size needs re-approval).

**Subloops and regress** (R21; `adlc regress <key> <stage> --kind narrow|material --reason "…"`), bounded by `rounds`,
whose `repair` and `plan` counters only ever increase (no command resets them):

| Loop / correction | Rule |
|---|---|
| Task loop (build) | Next unchecked task → test → code → tick → `git commit` per task group → `adlc proof <key>`. Dirty-tree runs are diagnostic: fine for red/green, never a gate row, never a red. A check red twice in a row bumps `rounds.rung` (next `escalate` entry); red twice at the top rung → `awaiting-human(stuck)`. A red in a worktree whose `env.hooks.create` has not run (no `.adlc.env`) is not counted; its NEXT is `adlc env up <key> && adlc proof …` (ADR 0027) |
| Repair loop (verify→build) | `advance` at verify with an open blocker/major sets `stage: build`, `rounds.repair += 1`, clears the verify gate, publishes. `repair > cap` → stuck (R14) |
| Cold-read loop (plan) | Each failed cold read adds 1 to `rounds.plan`; `plan > cap` → stuck |
| `regress --kind narrow` | Implementation wrong, intent intact: target `build`; verify/land gates cleared; `rounds.repair += 1` |
| `regress --kind material` | Brief, public contract, schema, auth, topology or scope changes (ambiguity counts): target ∈ `office-hours…plan`; that gate and all later ones cleared; counters untouched; target `office-hours` also clears `brief_hash` (re-approval) |

**Split** (`adlc split <key> --into "<title>" … [--kind evidence]`, before `build`, R8) writes only to the tracker.
Markdown: children (`parent: <key>`) and the parent's added `blocked_by` in one push-first commit. GitHub: children
carry `parent: #<n>`; the parent's `blocked-by:` line is edited last. A rerun reuses children (same parent and title),
repairing a crash. `next` derives "blocked by children"; the parent narrows its Brief (material regress) or is dropped.

**Evidence-only tickets** (R22): same stages and gates. Plan tasks are observations bound to checks; build forbids
product paths; land takes `## Result` via `--input` (claims with cites), sets `state: done`, publishes, opens no PR.
**States.** Done is not a stage: a change ticket is done when its session file is on `origin/<default>`, an evidence
ticket when `land` writes `state: done` (R22). `blocked` is written only for `deferred` (`drop --defer`);
blocked-by-tickets is derived. `stuck` is the stop the CLI sets when a round cap or the escalation ladder is exhausted.

**Human-only stop enum** (closed; any other reason → exit 2). Set by the CLI: `approve-brief`, `scope-change`,
`stuck`, `policy` (a plan/verify human gate), `merge` (derived, never written: stage land ∧ PR open ∧ required CI green
∧ `merge` ∈ `human`). Raised by agents with `adlc wait -q … [-q …]`: `reserved` (intent or preference),
`irreversible` (retained-data or prod change), `credentials`, `external` (identity or third-party coordination). Cost,
size, novelty or uncertainty never stop a session.

The human clears a stop with `adlc approve <key> [-m "<answer>"]… [--no]`; each `-m` becomes the next `H<n>`, in
question order:

| Reason | `approve` | `approve --no -m` |
|---|---|---|
| approve-brief | Records `brief_hash`, advances to gather | Appends `H<n>`; agent revises the Brief |
| scope-change | Accepts new Brief + rev; material regress to grill | Restores the Brief from the approval commit |
| reserved / irreversible / credentials / external | `-m` required; appended as `H<n>`; running | Same, as a refusal |
| stuck | Guidance (`approve -m "Answer"` or `--input answers.txt`; stdin confirms yes); `rounds.cap += 1`; running | Human then runs `split` or `drop` |
| policy | Advances past the plan/verify gate | `H<n>`; back to the same stage |
| merge | Merges on the live PR head (§9); writes nothing | Closes the PR, appends `H<n>`, regress narrow to build |
| any stop, `--waive R<n> -m "<why>"` | Accepted risk: finding `status: waived` with the `H<n>` cite; listed in the PR body (R47) | — |
| deferred (blocked) | Resumes | — |

R72: every human session write appends a digest of its exact candidate snapshot to `authority`, then publishes a signed `adlc/<key>/human/<digest>` tag before its session ref. The canonical human digest covers Answers, authority receipts, waived findings, raised cap and non-Brief human gate stamps. The base signer policy and shared verifier also bind repository, key, target tree, purpose, base, Brief and ticket context. Prior records must verify before another human write can sign; merge approval cannot launder unsigned human records. `take --steal`, `start --allow-overlap`, drop/defer/resume and all approve routes use this path; `env --force` signs a detached `adlc/force/<tree>` authorization before destructive work. Explicit unsigned mode retains its warned accident profile.
ADRs 0041/0042 additionally check session-path transitions after the signed checkpoint (from creation
when no human record exists): held-to-held claim changes, epoch jumps, stop clearing/replacement and
unrecorded drop/defer require a human signature. Ordinary release/take remains unsigned; historical
record erasure cannot skip verification. The check authenticates transitions, not an unsigned writer's identity.

## 5. CLI reference

Global flags: `--json`, `-C <path>`, `--help`, `--version`. The command table below is generated by `node scripts/command-docs.mjs` after `npm run build`; `docs.command-table-generated` refuses drift. Shared preflight exits are 2 (arguments/config), 3 (repository/session preconditions), 5 (claim/ref conflicts) and 7 (tools, network, exact-version pin); 1 always denotes an unexpected bug. `init`, `doctor` and help/version bootstrap before the ordinary session preflight. The `hook` command explicitly uses the agent-host protocol (stdout permission payload or empty; diagnostics and NEXT on stderr; exits 0/2), exempt from the JSON envelope and human NEXT format below. Human text ends with `NEXT: <cmd>  # <why>`. With `--json`, stdout is exactly one
envelope:

```json
{ "ok": false, "code": 3, "data": { "key": "t-12", "stage": "build", "state": "running" },
  "next": { "cmd": "adlc proof t-12 unit", "why": "check unit has no fresh passing row at 77c0e12" },
  "problems": [{ "id": "proof.stale", "msg": "unit last passed at 5d6e7f8", "fix": "adlc proof t-12 unit" }] }
```

Rules: every exit other than 0 and 1 carries a non-null `next.cmd` runnable as printed. Every refusal is constructed through `templates/problems.json`. Each id has a primary exit/message and only explicitly catalogued alternate exits: `session.missing` (3/5), `review.ui` (2/3), `human.wait` (4/3), `review.repair` (3/4), `doctor.pr-workflow` (3/8), and `input.invalid` (2/7). `handoff.remote` propagates the remote class (2,3,4,5,7,8), mapping other remote exits to 7. Schema and ordinary I/O errors use `input.invalid`; internal bugs remain exit 1. An exit 2 for `--input` puts
the expected shape (a complete example) in `problems[].fix`. Logs go to stderr. Every command first checks its version
against `requires` in the base `adlc.yaml` (mismatch: exit 7, `NEXT: npm i -g adlc-loop@<v>`). Exit 6 is retired.

| Exit | Meaning | Agent does |
|---|---|---|
| 0 | OK | Follow `next` |
| 1 | Internal bug | Report; stop |
| 2 | Usage / invalid input (schema, enum, bad `--input`) | Fix input |
| 3 | Gate refused / precondition unmet, including "no check selected" (`proof.none`) | Fix problems, rerun |
| 4 | Awaiting human | Stop the session's work |
| 5 | Conflict: claim held or lost, remote moved, lock held | Run `next.cmd`; never force |
| 7 | External unavailable (network, gh, ssh, missing tool, version mismatch); retryable | Retry later |
| 8 | Policy deny: human-only command or field from an agent | Change approach |

<!-- BEGIN GENERATED COMMANDS -->
| Command | Synopsis | Flags | Purpose | Exits |
|---|---|---|---|---|
| `advance` | `adlc advance key [--input file\|-] [--commit] [--prove]` | --input <value>, --commit, --prove, --json, -C <path> | Validate the current gate and advance | 0,1,2,3,4,5,7 |
| `approve` | `adlc approve key [-m "answer" \| --input file] [--no]` | -m <value>, --input <value>, --no, --waive <value>, --json, -C <path> | Human-only. Answer or approve a human stop | 0,1,2,3,4,5,7,8 |
| `doctor` | `adlc doctor [--fix] [--ci]` | --fix, --ci, --json, -C <path> | Audit repository readiness and regenerate owned files | 0,1,2,3,7 |
| `drop` | `adlc drop key --reason "reason" [--defer]` | --reason <value>, --defer, --json, -C <path> | Human-only. Drop or defer a session | 0,1,2,3,5,7,8 |
| `env` | `adlc env up key \| down key [--rm [--force]]` | --rm, --force, --json, -C <path> | Ports, .adlc.env and hooks; down stops, --rm removes a clean worktree | 0,1,2,3,5,7,8 |
| `handoff` | `adlc handoff key -m "note" \| --input - [--to machine] [--commit [pathspec...]]` | -m <value>, --input <value>, --to <value>, --commit, --json, -C <path> | Release the claim; --to takes it and spawns its agent on a machine | 0,1,2,3,4,5,7,8 |
| `hook` | `adlc hook PreToolUse\|PostToolUse\|SessionStart\|pre-commit\|ci` | --json, -C <path> | Run fail-closed host guards and edit feedback; ci runs every configured check | 0,1,2 |
| `init` | `adlc init [--tracker markdown\|github] [--yes]` | --tracker <value>, --yes, --json, -C <path> | Draft config and install host guards | 0,1,2,3,7 |
| `land` | `adlc land key [--input -] [--rm]` | --input <value>, --rm, --json, -C <path> | Integrate, open the PR, read CI once, then merge or stop for the human | 0,1,2,3,4,5,7,8 |
| `next` | `adlc next [key] [--card] [--role orchestrator\|intake\|triage\|explorer\|builder\|reviewer] [--guide name]` | --card, --role <value>, --guide <value>, --json, -C <path> | Show the next action, the stage card or a guide | 0,1,2,3,4,5,7 |
| `proof` | `adlc proof key [check...]` | --json, -C <path> | Run configured checks and record proof | 0,1,2,3,4,5,7 |
| `regress` | `adlc regress key build\|office-hours\|gather\|grill\|plan --kind narrow\|material --reason "reason"` | --kind <value>, --reason <value>, --json, -C <path> | Return to an earlier stage for repair | 0,1,2,3,4,5,7 |
| `review` | `adlc review key --stage plan\|code [--input -] [--advance]` | --stage <value>, --input <value>, --attest <value>, --advance, --json, -C <path> | Submit independent findings and AC evidence | 0,1,2,3,4,5,7,8 |
| `split` | `adlc split key --into "title"... [--kind evidence]` | --into <value>, --kind <value>, --json, -C <path> | Split into child tickets | 0,1,2,3,5,7 |
| `start` | `adlc start key [--human plan,verify] [--spawn] [--allow-overlap]` | --human <value>, --spawn, --allow-overlap, --json, -C <path> | Claim a ticket and create its worktree | 0,1,2,3,5,7,8 |
| `status` | `adlc status [key] [--ready] [--human] [--metrics] [--sync] [--html]` | --ready, --human, --metrics, --sync, --html, --json, -C <path> | List tickets and session state | 0,1,2,3,7 |
| `take` | `adlc take key [--steal]` | --steal, --json, -C <path> | Take a released claim or resume | 0,1,2,3,5,7,8 |
| `ticket` | `adlc ticket list \| show key \| new "title" \| edit key [--title --kind --size --priority --blocked-by --label --files --source --add-source --body] [--start]` | --start, --title <value>, --kind <value>, --size <value>, --priority <value>, --source <value>, --body <value>, --blocked-by <value>, --label <value>, --files <value>, --add-source <value>, --json, -C <path> | Read, create or edit tickets | 0,1,2,3,5,7,8 |
| `update` | `adlc update key` | --json, -C <path> | Merge the base branch into the session and re-baseline its scope | 0,1,2,3,4,5,7 |
| `wait` | `adlc wait key --reason reserved\|irreversible\|credentials\|external -q "question"` | --reason <value>, -q <value>, --json, -C <path> | Stop for human answers | 1,2,3,4,5,7 |
<!-- END GENERATED COMMANDS -->

Human-only flags: `start --allow-overlap`, `take --steal`, `env --force`.

`drop --defer --reason` returns the open ticket to the ready backlog unless its readiness, blockers or admission prevent it. The preserved blocked session resumes through its human `approve` NEXT; holder, epoch and existing admission reservations stay intact. Cancelling `drop --reason` marks the ticket dropped (closes the GitHub issue), records the reason in ticket Cancellation entries and session answers, using a prefixed data line so Verification and the other ticket sections stay unchanged, and keeps the terminal session branch. The session push precedes the tracker edit; a tracker conflict is reported and rerunning drop reconciles it (ADR 0028, F20).
Ticket policy: removing a blocker or `needs-review` is human-only.

Twenty commands (`update` added by ADR 0027); this table and `--help` are generated from the command definitions, and `adlc <command> --help` prints the command's synopsis, flags, exit classes and an example generated from its command-table row (ADR 0023). Human-only commands and fields refuse with exit 8 when
`ADLC_AGENT=1`, which `init` sets in the top-level `env` of `.claude/settings.json` so it reaches every agent shell; the
deny hook also blocks them (R15). This is a fence, not identity (§15). Folded on purpose: `brief` → `next --card`,
`verify` → `proof`, `resolve` → reviewer resubmission, `answer` → `approve -m`, `inbox`/`triage`/`env ls` → `status`, `sync` → `status --sync` (refresh), `take` (publish pending holder commits) or `update` (merge the default branch into the session, ADR 0027), `resume` → `take`, `checkpoint` → plain git, `intake`/`orchestrate` → `next
--card --role`, `land --watch` → `gh pr checks --watch` (R43).

Reads use the last local `origin/*` snapshot. `status --sync` fetches explicitly; all ordinary state-changing commands fetch before judging or writing. `doctor` probes connectivity/remote versions without fetching unless `--fix` is requested; `doctor --ci` fetches the current base and approval refs before verification (ADR 0033). Hook guards deliberately use cached authoritative Git objects. Object-valued status/next/ticket data includes `sync_age_ms` (null when unknown); their human output adds one age line after 60 seconds or when unknown. Cached `next` can diagnose scope drift without writing a stop; `approve` rechecks drift within its fenced write before applying the human decision. A read refusal points to `advance` (or a material regress at land); this writer records the stop before approval. Approval rechecks drift and cannot depend on a previous read having written anything.

`requires` remains an exact pin: install the printed version to operate the current config. To upgrade, edit `requires`, commit and publish the config with the compatible CLI release, then use that CLI. No minimum-version compatibility promise is made.

Batch submission (R64): `advance --input` accepts combinations of `brief`, `evidence`, `decisions`, `scope`.
Keys are consumed in stage order; each gate commits before the next, stopping at a human stop, missing tasks file or first failure.
After `approve`, re-pass the file; passed-stage keys are ignored without retaining input. Unknown batch keys refuse with concatenated expected shapes.
`advance --prove` runs and records selected checks before evaluating the gate; failed/diagnostic proof never advances.
`advance --commit` validates current input, commits and publishes only approved scope and this session's plan paths before the gate; combine with `--prove` for one work/proof/advance invocation. Unrelated, protected and CLI-session paths refuse before staging; clean resumes create no commit (R67, ADR 0035).
`ticket new --start` creates then starts (a start refusal leaves the ticket available). `land --rm` lands first and invokes safe cleanup with the caller outside the session worktree; cleanup refusals retain their recovery NEXT.
`status [key] --html` prints escaped offline HTML without NEXT; `--json` keeps the envelope with string data. `--metrics --html` includes gates and acceptance facts. Empty/unknown values are explicit; an unfilled template token is an internal error.

## 6. `adlc.yaml`

```yaml
version: 1                       # config schema major; unknown → exit 2; migration in §16
requires: 1.0.0                  # exact adlc version; read from origin/<default>; every command and hook refuses others
tracker: { kind: markdown, branch: adlc/tickets }   # or { kind: github, repo: owner/name } (uses `gh`)

# Missing slots default to `builtin`. Skill name per judgement step, or `builtin` (the card is the method); init writes builtin where a skill is missing.
# Suggested: gather research, grill grilling, build tdd, debug diagnosing-bugs (invoked on a check red twice),
# review code-review. intake is ticket-level and host-scheduled (§4); verify-ui drives the app for `[ui]` ACs.
slots: { intake: builtin, triage: builtin, office-hours: builtin, gather: builtin, grill: builtin,
         plan: builtin, build: builtin, debug: builtin, review: builtin, verify-ui: builtin }
intake: { sources: ["#support channel via MCP", "gh issues label:bug"] }   # hints for the card; never executed

plan:
  tasks: "openspec/changes/{key}/tasks.md"         # where the plan slot writes tasks (R21)
  validate: [openspec, validate, "{key}", --strict] # argv; exit 0 required at the plan gate. [] = none

# models = allowlist; models[0] at `effort` is rung 0, `escalate` lists later rungs; optional start maps ticket size to an existing rung (baked into subagents/cards).
roles:
  explorer: { models: [haiku, sonnet], effort: low, escalate: [{ model: sonnet, effort: medium }] }
  builder:  { models: [sonnet, opus], effort: medium,
              escalate: [{ model: sonnet, effort: high }, { model: opus, effort: high }], start: { l: 2 } }
  reviewer: { models: [opus, gpt-6.1-sol], effort: high } # independence is advisory; legacy attest is ignored

approval_repository: "12345678"   # stable repository identity, configured on base (init drafts origin URL)
human: { gates: [merge], key: ~/.ssh/adlc_approve } # private path in each human profile; or explicit unsigned: true
risk:                            # path tags on the real diff; a touched tag adds its gates at verify; admission (§3)
  auth:   { paths: ["src/auth/**"], human: [verify] }
  schema: { paths: ["migrations/**", "**/*.sql"], human: [verify] }   # human ⊆ {verify, merge}
protect:                         # courtesy edit guards; CI requires a signed exact-tree approval
  paths: [".env", ".env.local", "migrations/**", ".github/workflows/**", ".adlc/allowed_signers"]
  commands: ['migrate deploy', 'terraform * apply'] # additional shell deny rules, not regular expressions
  main_checkout: true            # deny agent edits in the primary checkout: product work happens in session worktrees
rounds: { cap: 2 }               # repair and cold-read cap before stuck (R14)
concurrency:
  max_live_sessions: 6           # live sessions across clones; best-effort (§15)
  gate: [node, scripts/usage-ok.mjs]   # optional; exit 10 or JSON pause queues; malformed = unknown; nothing stored

admission: { solo_labels: [migration, upgrade, refactor] } # these labels also run alone

env:
  root: "../{repo}.wt/{key}"     # worktrees outside the repo so tools do not recurse
  required: [API_KEY]            # names only; doctor checks first existing .env.local/.env, never prints values
  include: .worktreeinclude      # gitignored files to copy (Claude-compatible format)
  disposable: ["node_modules/**", "dist/**", ".adlc.env"]  # untracked/ignored files `env down --rm` may delete
  hooks: { create: [npm, ci], ready: [], stop: [] }  # argv in the worktree with ADLC_* env; non-zero = refusal;
                                 # ready gates `env: ready` checks; stop stops owned compute only, never volumes
machines:                        # `git config adlc.machine <name>` names this clone's machine; agent = start --spawn
  laptop: { labels: [windows], agent: [claude, -p, --permission-mode, acceptEdits, "Run `adlc next {key}` …"] }
  box: { ssh: box, path: ~/src/adlc, labels: [linux, docker],    # ssh alias from ~/.ssh/config; no secrets here
         agent: [claude, -p, --permission-mode, acceptEdits, "Run `adlc next {key}` and follow it until it exits 4 or the session is done."] }

verify:
  checks:                        # the only commands `adlc proof` will run (R13)
    lint:    { run: [vp, check] }
    unit:    { run: [vp, test, run], timeout: 600 }
    e2e:     { run: [npm, run, e2e], env: ready, machines: [linux] }   # rows count only from a machine with these labels
    docs:    { run: [node, scripts/check-docs.mjs] }
    secrets: { run: [gitleaks, git, --log-opts, "{base}..HEAD"] }     # drafted by init when gitleaks is found
  profiles: { docs: [docs, secrets], code: [lint, unit, secrets], full: [lint, unit, e2e, docs, secrets] }
  rules:                         # each changed path takes the first rule that matches; profiles are unioned
    - { paths: ["**/*.md", "docs/**"], profile: docs }
    - { paths: ["src/**", "test/**"], profile: code }
  fallback: full                 # any path no rule matches (R13)
  on_edit:                       # PostToolUse + pre-commit feedback, never proof rows (R40, R45); 60 s cap each
    - { paths: ["src/**", "test/**"], run: [vp, check, "{file}"] }
    - { paths: ["src/**"], run: [npx, vitest, related, --run, "{file}"] }  # the runner selects related tests

land:
  method: squash                 # squash | merge; signed profile excludes rebase and merge queues
  ci: required                   # required = the branch protection's required checks; or a list, e.g. [ci, preview]
  archive: [openspec, archive, "{key}", -y]   # argv run by `land` before the PR; [] = none
```

Beyond types, zod checks: profiles name real checks; `fallback` exists; `human.gates` ⊆ `{plan, verify, merge}`; risk
`human` ⊆ `{verify, merge}`; only `{key}`/`{repo}`/`{base}` templates (`{file}` only in `on_edit`); `requires` is an
exact semver; `protect.paths` and ticket `files` globs each have a literal segment. Unknown keys are refused except
`x-*` keys (§16). Ports are always allocated (span 10); env hooks run only when non-empty; remote handoff needs a
machine with `ssh`.

### Guides and review axes

`guides` is optional (at most 16 names matching `[a-z][a-z0-9-]{0,31}`). Each entry has a one-line `summary` (1–80 characters), optional one-line `use`, exactly one `skill` or repository-relative `file`, and a non-empty `when` object. `when.labels`, `paths`, `stages`, `roles` are non-empty unique arrays when supplied. Keys combine with AND, values within a key with OR; absent context fails the selector. Context is ticket labels and files before plan, then session scope; once a session exists, a `GUI check:` Verification line, a `[ui]` Brief AC or a plan task's GUI check adds the `ui` signal; before start only an explicit `ui` label does. Roles default to orchestrator outside a session, triage before start, builder at plan/build, reviewer at verify/land, explorer otherwise.

```yaml
review: { axes: [spec, standards, architecture, simplicity, security] }
guides:
  ui-build:
    summary: Layout, typography and interaction details for user-facing screens
    skill: impeccable
    use: Shape the screen and implement the selected direction
    when: { labels: [ui], stages: [build], roles: [builder] }
  api-rules:
    summary: API contracts and repository conventions
    file: docs/agents/api.md
    when: { paths: [src/api/**], stages: [plan, build, verify] }
```

Path intersection works segment by segment: `**` can absorb zero or more segments, literal segments must agree, one wild segment matches the other with Node's `matchesGlob`, and two wild segments conservatively overlap. Admission is symmetric. For guide matching, a context `**` cannot absorb a segment the guide names literally: `src/ui/**` does not match broad scope `src/**`; `packages/*/src/ui/**` does not match `packages/api/**`. Every path glob needs a literal segment; `/` inside brace alternatives is refused.

`protect.commands` adds up to 32 case-insensitive substrings or `*` globs, each 2–200 characters and not only stars. The pieces between stars must occur in order in literal command text; matching is linear, with no regular expressions from config. These predicates join the same program/argument deny table as built-in shell rules.

`review.axes` has 1–12 unique slugs, defaulting to the five above. New findings require a configured axis; repeated findings retain their stored axis even after configuration removes it.

## 7. Agent surface

| Artifact | Lines | Content |
|---|---|---|
| `skills/adlc/SKILL.md` (installed to `.claude/skills/adlc/` and `.agents/skills/adlc/`) | ≤100 | The loop: `adlc next` → `adlc next <key> --card` → dispatch the named role/slot → submit → `adlc advance`. One chat per session, launched in its worktree. Never edit `.adlc/sessions/**` or `adlc.yaml`. Exit 4 = stop; exit 5 = run `next.cmd`, never force. Human-only commands are not yours. Answer factual questions with cites; batch intent questions into one `adlc wait --reason reserved`. Outside a worktree you are the orchestrator: `adlc next --card --role orchestrator`; never edit product code, dispatch |
| `cards/<name>.md` ×10 (7 stages + triage, intake, orchestrate) | ≤40 each | Printed by `next --card`, never installed |
| `templates/agent.md` → `.claude/agents/adlc-{explorer,builder,reviewer}.md` | ≤20 each | Generated per role (below) |
| `AGENTS.md` managed block | ≤20 | Generated from config (R45): the skill and `adlc next`; "run the app: `adlc env up <key>`"; one line per `verify.checks` name → `adlc proof <key> <name>` and its argv (8 max, then "see adlc.yaml"). "Where things live" stays human text outside the block |

**Every card states, in order:** (1) the goal in one line; (2) inputs: sections and paths to read; (3) the slot skill
and the role/rung to dispatch it to; (4) depth by size; (5) the output contract with a 3–6 line example (exit 2 shows
the full shape); (6) the submit command; (7) human-only questions; (8) stop rules. Grill: record domain terms in the
glossary and lasting decisions as ADRs. Build: write and pass the tests each AC needs, each at the lowest level that
proves it (unit → integration → e2e); per-task proofs before a commit are diagnostic. Verify, `verify-ui` step for
`[ui]` ACs (after `env up` and `hooks.ready`): drive the app as a user at desktop and 375 px widths; per step check
layout, text, error, empty and loading states and a clean console; screenshot each step into `.adlc/evidence/<key>/`;
PASS/FAIL per AC; never PASS a step not seen. `next --card` appends the packet (≤40 lines plus ticket criteria): key, stage,
size, rung model/effort, open findings, `tasks` path, scope, `H<n>` answers.

**Generated subagents** (Claude Code, from `roles`): frontmatter `name: adlc-<role>`, `description`, `model:
<models[0]>`, `effort`, `tools` (reviewer, explorer: Read, Grep, Glob, Bash; builder: all). Body: "First run `adlc next
<key> --card --role <role>` and follow it; submit only through `adlc`; never run approve, drop or take --steal."

**Hooks** (`.claude/settings.json`, owned keys). Top-level `env: {ADLC_AGENT: "1"}`. Each hook is `adlc hook <event>
|| exit 2` from PATH: a missing binary, a crash or a version mismatch exits 2, a block, so the guards fail closed.

| Event | Does |
|---|---|
| `SessionStart` (startup, resume, compact) | Prints ≤15 state lines from `adlc next`, then the entire guide list and NEXT as context |
| `PreToolUse` (Bash, PowerShell, Read, Grep, edit tools) | Accident guard: declarative literal denies for force/deleting/base pushes, human-only commands, obvious secret-file reads, environment dumps, recognizable credential literals and protected write targets; example env files remain readable; edit tools retain canonical-path and main-checkout checks. A bounded tokenizer splits shell separators, unwraps literal shells and strips invocation prefixes; no identity inference. Reviewer independence is advisory on both hosts; no nonce issuance or command rewriting. Payload/config failures still refuse, and the handler has an eight-second deadline |
| `PostToolUse` (Edit, Write, MultiEdit, NotebookEdit) | For each edited path matching a `verify.on_edit` entry, run its argv with `{file}` (60 s, 40-line tail); any failure exits 2 so the output returns to the agent in the same turn (R45). Payload validation precedes configuration reads; command rules use the authoritative base configuration. No match reads the authoritative base configuration through Git. No writable YAML cache is trusted. Never writes proof rows |

**Git fallback** (R40): `init` writes `<common>/hooks/pre-commit` only when no hook exists and `core.hooksPath` is
unset (else it prints why it skipped). Before the first base config exists, or with a mismatched installed CLI, the fallback warns on stderr and permits the bootstrap commit; every other malformed configuration still refuses. With malformed published YAML/schema and exactly a schema-valid repaired `adlc.yaml` staged, pre-commit permits the ordinary commit. Extra staged paths refuse. No marker grants authority and PreToolUse always denies hook-skipping flags. A repair is still a protected policy change: land and base CI require its signed merge tree (R69, ADR 0037). `adlc hook pre-commit` runs the `on_edit` argv on staged paths and refuses
staged `.adlc/sessions/**` and `protect.paths` under `ADLC_AGENT=1`; non-zero blocks that commit with the output. adlc never reads its result:
proofs check consistency; detached human signatures and required base CI supply authority. **Codex** (R19) gets the `AGENTS.md`
block, `.agents/skills/adlc/SKILL.md` (copies) and this fallback; Codex hook and agent generation is cut until a
conformance run (R48).

**Plugging a third-party skill into a slot:** install it with its own installer (`npx skills add …`), set
`slots.<stage>: <name>`, run `adlc doctor`. Doctor resolves the name per agent host (Claude: `.claude/skills`,
`~/.claude/skills`; Codex: `.agents/skills`, `~/.agents/skills`). Metadata uses the current host's copy,
repository before home. `disable-model-invocation: true` warns only; the card still dispatches the configured role.
A missing named slot fails (`builtin` always resolves); missing optional guide skills warn. The `skills-lock.json`
check compares names with repository installation presence, not content hashes (ADR 0024). The card bridges method
to contract; the dependency is never edited. Swapping OpenSpec for another
planner = change `slots.plan`, `plan.tasks`, `plan.validate`, `land.archive`. Output contracts:

| Slot | The CLI checks |
|---|---|
| intake | Each `ticket new` it runs: schema, `--source` dedupe, skeleton; `needs-review` keeps output out of `--ready` until a human clears it |
| triage | Nothing beyond `ticket edit`'s schema (advisory); readiness is checked at `start` |
| office-hours | `## Brief` sections, AC syntax, size, disposition, `H<n>` for m/l |
| gather | Evidence table shape; every cite resolves |
| grill | Decision lines; fact → cite, intent → `H<n>` |
| plan | `plan.tasks` exists; `plan.validate` exit 0; AC and check coverage; `Scope:` globs with literal segments |
| build / debug | Tasks ticked, only box flips since plan; fresh green proof per named check; scope; size; non-empty product diff |
| review | Findings YAML: `{findings: [{id?, sev, axis?, title, cite, impact?, ac?}], closed: [R<n>], withdrawn: [{id, why, cite}], ac_confirmed: [{ac, cite}]}`; new findings require `axis` from `review.axes`; repeated IDs retain their stored axis; blocker/major need `impact`; every prior open ID must appear in `closed`, `withdrawn` or be repeated; a withdrawal's `cite` must be a resolving committed `path:line` (evidence, not opinion, R47); new IDs assigned by the CLI |
| verify-ui | `ac_confirmed` for a `[ui]` AC cites an image under `.adlc/evidence/<key>/` that `adlc review` commits; no file, no coverage |

**Guide disclosure.** Ordinary `next` exposes every guide as `{name, summary, match}` JSON rows; human output collapses an all-unmatched list to one line. `--card` returns a string containing the menu; `--guide` returns only the requested guidance. Matching guides come first in config order. `next --card --role reviewer` also prints the configured axes. `next [key] --guide name` works during a human wait and returns to the stage card. A skill resolves only for the current host (repository before home) and prints its invocation plus `use`. File guidance is read from the cached default branch, capped at 16,384 bytes, rejected for NUL/binary data, and printed in a labelled block with source ref and blob hash; terminal controls are removed. Unknown names and unusable files are exit 2. Guides are optional: no guide gate, load receipts, stamps, ranking cap, runtime plugins or project card overrides.

Cards seed each GUI check into a `[ui]` AC. Reviewers write failure hypotheses before reading handoff/commit explanations; disputed findings get a fresh reviewer, accepted risk a human waiver. Pre-existing findings and observed friction become `needs-review` follow-up tickets. Scratch prototypes can supply gather evidence but do not replace a resolving cite.

## 8. Environments and remote machines

`start` and `take` create the worktree at `env.root` on `adlc/<key>`. `adlc env up <key>`, run by the claim holder only
(online only, checked read-only on the published session, so `env` never pushes), adds the rest:
1. Copy files listed in `.worktreeinclude` that exist and are gitignored.
2. Port base: `20000 + (fnv1a(repo + key) % 1000) * 10`; bind-test every port in the span on `127.0.0.1` and reserve the
   block for this worktree (an exclusive file `<tmpdir>/adlc-ports/<base>` naming the worktree; a reservation whose
   worktree is gone is stale); on a collision or another live reservation try the next block, up to 20 tries, else
   exit 7 (R20). `env down --rm` releases the reservation (ADR 0023).
3. Write `<worktree>/.adlc.env`: `ADLC_KEY`, `ADLC_EPOCH`, `ADLC_WORKTREE`, `ADLC_PORT_BASE`, `ADLC_PORT_SPAN=10`,
   `ADLC_MACHINE`, `COMPOSE_PROJECT_NAME=<repo>-<key>-<first 6 hex of sha1(<common>)>` (unique per clone). The file is
   ADLC-owned: written as a fresh sibling temp file renamed into place; a link there is refused. A rerun keeps a valid
   saved block that came up (a `# up` first line, written after create succeeds and dropped by `env down`) or is free.
4. Run `hooks.create` argv (cross-spawn, cwd = worktree, env above). Non-zero → exit 3 with stderr tail; the worktree
   and `.adlc.env` are kept for diagnosis.
5. Run `hooks.ready` (non-zero → exit 3 `env.ready-failed`, no receipt), then record the **readiness receipt**: the `# up`
   mark plus `ADLC_READY_AT` and `ADLC_READY_HEAD` in `.adlc.env`. A check with `env: ready` requires the receipt
   (missing: exit 3 `env.not-up`, NEXT `adlc env up <key>`); a configured ready hook still probes before the check,
   non-zero → that proof fails; a missing hook binary is exit 7. Proof and environment commands share the same
   link-refusing dotenv reader (ADR 0018, ADR 0023).

`adlc env down <key>` runs `hooks.stop` and nothing else; it remains available offline. `--rm` also removes
an outside-context worktree whose tracked state is clean and pushed (being behind origin is allowed). A human's
`--force` may discard tracked edits and unpushed commits, never unlisted data. Preflight approves only whole top-level
untracked/ignored entries, each listed directly or as `<entry>/**` in `env.disposable`; partial subtree globs are
refused with the exact inspection command. Tracked files behind a link are refused. Node `fs.rm` removes each approved
whole entry: junctions and symlinks are unlinked, including a directory substituted after preflight; no remembered leaf
paths are deleted. Then `git worktree remove` removes the tracked tree. Stop variables survive partial failure under
`<common>/adlc/env/<key>` until removal succeeds. If Git unregisters the worktree before failing, NEXT removes the owned
residual directory with the same native primitive. `up` removes stale regular ADLC sibling temp files after a crash.
Inside-worktree `--rm` refuses before changes. Volumes and the `adlc/<key>` branch are kept (ADR 0020).

**Remote** ("implement on A, final test on B", R4/R5): `adlc handoff <key> -m "…" --to box`:
1. Handoff (§3); the note names `box`.
2. `ssh -- box 'cd <path> && git fetch origin && adlc take <key> && adlc env up <key>'` (key validated `[a-z0-9-]+`;
   path from config; remote shell must be POSIX). Exit code propagated.
3. If `machines.box.agent` is set, check its executable with `command -v`, then `ssh -- box 'cd <worktree> && nohup <agent argv> >
   "$(git rev-parse --path-format=absolute --git-common-dir)/adlc/logs/<key>/agent.log" 2>&1 &'` (log outside the tree);
   ssh is awaited; its acknowledgement checks the child pid (or its immediate exit status). This is a start check, not a service-health promise. Destination and complete remote command are separately POSIX-quoted, without rewriting embedded quotes.
A failure after step 1 never strands the claim (ADR 0016): the remote's own refusal (problem and next command, run via
ssh) is reported; unless `box` holds the claim, this clone takes it back, and the envelope shows the current holder. After lost acknowledgements, including missing stdout, NEXT recovers on the published holder rather than retrying a local handoff without a claim.
The remote clone runs `git config adlc.machine box` once (doctor `--fix` prompts). Proof records the machine part of the fenced claim holder and refuses a disagreeing `adlc.machine` with exit 5 before running checks (ADR 0018). Its proof rows carry `machine: box`
and `platform`, so a check with `machines: [linux]` is satisfied only there: "final test on B" is a gate. Coming back is
the same command in reverse. No provisioning, no file sync, no daemon: git is the transport.

## 9. Verification and land

**Selection** (R13), deterministic: changed paths = `git diff --name-only <base.sha>...HEAD` minus `.adlc/**`; each
path takes the profile of the first matching rule, or `fallback`; selected checks = union of those profiles ∪ every
check named in tasks. Empty selection with no `fallback` → exit 3 (`proof.none`), never a pass.

**Recording:** `adlc proof <key> [check…]` refuses names not in `verify.checks` (exit 2). The config comes from
`origin/<default>`; the argv runs in the session worktree at HEAD via cross-spawn (Windows `.cmd` shims work), output
streamed to stderr, full local log to `<common>/adlc/logs`. It requires a clean tree (`git status --porcelain`,
untracked included) and the same HEAD before and after the run; only then does it write `{exit, sha: <that HEAD>, ms,
machine, platform, epoch, at, cmd}` (listed checks: one process, one commit). Otherwise the run is **diagnostic**: printed,
`NEXT: git commit …` then proof, never a row, never counted as a red.

**Freshness:** a proof row needs exit 0, an existing `sha`, and `cmd` matching the hash of the effective check
configuration and expanded argv. Its machine needs the check's `machines` labels; `platform` must agree with any OS label.
Proof, review and land share one comparison from their recorded commit to the judged head. Exempt changes are
`.adlc/**`, `plan.tasks` box flips (`- [ ]` ↔ `- [x]`) under `openspec/**`, and byte-identical moves from `openspec/changes/<key>/**`
to `openspec/changes/archive/<archive>-<key>/**`. All other changes, including semantic edits anywhere under
`openspec/**`, stale proof and review. Re-proof cannot refresh a review; NEXT requests re-review. CI reruns checks on the PR head.

**AC coverage:** each `AC<n>` needs a task tagged `[AC<n>]` whose named check has a fresh exit-0 row, or a reviewer
`ac_confirmed` entry with a resolving cite (for ACs no command shows). A `[ui]` AC is covered **only** by an
`ac_confirmed` whose cite is an image under `.adlc/evidence/<key>/` present at `review.sha` (R45).
Accepted image extensions: `.png`, `.jpg`, `.jpeg`. Each UI AC needs a distinct file. Submission decodes PNG (with CRC
checks) or JPEG (strict decoding), requires 1 KiB–20 MiB, dimensions 32–16,384 px and at most 32 MP; the JPEG memory
limit is 256 MiB. Locked publication checks regular files and canonical paths. This proves a decoded file, never
that a GUI step was seen or the screenshot depicts it; actual observation remains reviewer judgement.

**Review bar** (R14): the reviewer submits YAML; the CLI assigns IDs, stamps each new finding with `sha: HEAD`, keeps
prior open findings open unless listed in `closed` or `withdrawn`, and blocks on any open `blocker` or `major`. A
`closed` ID needs its cited path changed since the finding's `sha` (exit 2 otherwise); `withdrawn` needs a `why` and a
resolving committed `path:line` cite; what the agent can neither fix nor refute is a human `approve --waive` (R47). Withdrawn, waived and
`minor` findings are listed in the PR body. `adlc review` commits the cited evidence files with its row. Reviewer independence is advisory on both hosts; legacy attest fields and flags confer no authority. A code review submitted
at land returns to verify; `advance` then records the gate again before landing. Doctor checks the
reviewer's and builder's rung-0 models differ.

**Land, change ticket** (R16, R43, R69): before a new landing or any write, reconstruct signed base history from Git, never local markers. Already-completed tickets report done after verifying their own recorded head, without demanding repair of subsequent base history. The first first-parent snapshot with valid signed policy and a signer file is the owner-installed trust root; earlier bootstrap history is outside the chain. Every subsequent first-parent base transition needs a verified merge tag bound to its predecessor, exact tree and predecessor signer/policy snapshot. Squash and merge commit ids may differ from the tagged candidate. An unexplained advance refuses with the offending commit, last verified point and a history-inspection NEXT; a later approval cannot launder it. Preserve approval tags: deleting or replacing historical approvals fails closed.

**Land, change ticket** (R16, R43): requires `gh`; without it `land` exits 7. The invariant (ADR 0015, clarified by ADR 0024): the PR head is the reviewed and verified head, pinned by `--match-head-commit`, merged into the intended base with required CI passing on that head. Squash/merge may produce a different resulting commit id, and nothing is written to the session branch once the PR exists. So at land a changed Brief or ticket is refused
without a write (exit 4, `NEXT: adlc regress <key> grill --kind material`); `regress`, `drop` and `approve --no` close
every open PR of the branch before they write (the PR is read strictly: `gh` down → exit 7, nothing written); `proof`,
`review`, `wait`, `handoff`, `take` and `advance` refuse (exit 3) while it is open. Steps 1–3 run only while no PR is
open; an open PR whose head still holds `.adlc/evidence/<key>` or an unarchived plan was not opened by these steps and
is closed and redone. The same applies if the current base is not an ancestor of its head or its body differs from the reconstructed Brief/evidence body. A matching open PR still rechecks required branch protection. While a PR is open, `take` points to `gh pr close <n>` so a force-push cannot create an approve/take NEXT loop:
1. Verify gate holds at HEAD; brief/ticket hashes intact; tree clean.
2. Integrate: run `land.archive` unless `openspec/changes/<key>` is already archived, and `git rm -r -q --ignore-unmatch
   .adlc/evidence/<key>` so binaries never reach the default branch; commit (the diff must touch only `openspec/**` and
   `.adlc/evidence/**`, else exit 3). `git fetch origin <default>`; if the base moved, `git merge --no-edit origin/<default>`
   (never rebase published history); conflict → `git merge --abort`, regress narrow to build, exit 3. Set `base.sha`.
3. If the merge changed product paths, the verify gate is re-evaluated at the new HEAD and fails (rows and review are
   stale): set `stage: verify`, clear the verify gate, publish, exit 3, `NEXT: adlc next <key>`. Else, whatever the
   merge mode, the default branch must require status checks (`gh api repos/{repo}/branches/<default>`; none → exit 3
   with the `…/protection` fix for a human; unreadable → exit 7; R43). Publish; `gh pr create --base <default> --head
   adlc/<key>`, body: Brief, AC → evidence table (evidence linked at `review.sha`), `Unverified:` (ACs covered only by
   a reviewer cite, waived findings, or `none`), minor and withdrawn findings, `Closes #n` (github). A Brief `Measure:`
   files `ticket new "check: <metric>" --kind evidence --source adlc:<key>#measure --blocked-by <key>` (idempotent).
   **From here the CLI writes nothing to `adlc/<key>`.**
   R76: mandatory non-UI review confirmations accompany the required task checks; their presence alone
   does not mark an AC unchecked. UI reviewer-only evidence and waivers remain in `Unverified:`.
4. Read the live PR, require the intended base, one PR, current published head, and normal gate consistency.
   Then verify the Brief tag and exact merge-tree tag using the single approval verifier. The base signer
   file is copied to temporary storage; Git verifies the SSH signature, internal tag name, target tree,
   repository, purpose, base, Brief, ticket and answer context (ADR 0030). Session SHAs check freshness only.
5. Required checks on that head: `gh pr checks <n> --required`, read once. Pending → exit 3, `NEXT: gh pr checks <n>
   --required --watch && adlc land <key>` (the wait is `gh`'s, R43); nothing reported yet → exit 3, `NEXT: adlc land
   <key>`; skipped, neutral or cancelled → exit 3, `NEXT: gh run rerun <id> && adlc land <key>`. Failed → exit 3, NEXT regress narrow.
6. Missing merge approval stops with NEXT adlc approve <key>. That command shows the final candidate and
   requires typed yes in a terminal; it signs and pushes the detached tag with SSH_AUTH_SOCK removed.
   Rerun the existing base witness after tag publication. An existing valid signature allows agent land.
   Unsigned mode retains human.gates as courtesy stops only.
7. `gh pr merge <n> --<method> --match-head-commit <headRefOid>` (strict up-to-date checks cover later base movement; signed mode excludes rebase and merge queues). Done requires a base record at land with all preceding gates and review; mere file presence is insufficient. Land rechecks review/verify freshness against the completed session head on completion. Non-hosted agent land refuses before archive/merge writes; only the human may confirm and sign a merge with the old base as first parent. Land pushes that signed tree itself, and `--rm` performs guarded cleanup; later lands and base CI verify it (R77). The branch is kept.
   `NEXT: adlc env down <key> --rm`.

`handoff --commit [pathspec...] -m "note"` checkpoints allowed session paths with the supplied message before releasing the claim; the default includes tracked changes only. A clean `review --stage code` automatically invokes the input-free ordinary advance/verify gate; `--advance` also requests it when findings block. All proof, repair and human gates remain. Successful `env down --rm` includes status from that invocation's sync, retaining its stale flag, so a separate status/sync is unnecessary. HTML status is escaped formatted JSON; it preserves every fact without a custom recursive table renderer.

**CI is the final witness.** The protected base pull_request_target workflow fetches the base and
approval namespace into a clean checkout without persisted credentials. It reads the base requires/config
and runs doctor --ci outside the checkout, executing no PR code. Doctor uses the same tag verifier as
land, reconstructs the signed base chain before judging a candidate, requires exact merge authorization even for deleted/missing sessions, validates Brief signatures,
gates and UI citations. Every candidate changing `protect.paths`, `adlc.yaml` or `.adlc/allowed_signers` needs a signed merge tree, including unsigned-mode repairs; signer rotation is verified with the old base keys. No repair file or session field exempts it. When HEAD is already the base, the history check supplies its merge authorization. Missing base policy fails closed. Labels and Adlc-By trailers supply no authority.
Project checks run separately on pull_request through templates/checks.yml; require them too. Tag pushes
do not rerun PR checks: gh run rerun <run-id>, then retry land. Pin the witness with a required-workflow
ruleset and empty bypass list; classic check-name protection alone is insufficient (see §15).

## 10. Onboarding

`npm i -g adlc-loop && adlc init` (two questions: tracker and human/agent merge; `--yes` takes defaults): detect git, remote, default branch, `gh` auth,
`openspec`, `gitleaks`, agent hosts, package scripts → ask tracker, merge (human/agent) → write `adlc.yaml` (`requires`
= this version; checks drafted from scripts `lint`, `test`, `typecheck`, `build`, `e2e`, plus `secrets` when gitleaks
is found; none found → an empty profile and doctor refuses until checks are configured; unresolved slots → `builtin`) → set `adlc.id` when the machine is known → generate skill copies, subagents, hooks, the git fallback (R40), `AGENTS.md`
block and ignore-file lines → print the commit/push/doctor --fix NEXT → publish the config on the default branch → create and push
`adlc/tickets` (markdown) → `doctor` → `NEXT: adlc ticket new "<first thing>"`. It installs no third-party skill; it
prints `npx skills add …` per suggested slot. The README gives host-scheduler recipes (cron, a Claude routine, a CI
`schedule:` job) for intake and the weekly review (§13), and an adoption order, each step useful alone (B31): `init` +
hand-written tickets → hooks and `protect` → CI and branch protection → checks at three levels → `verify-ui` →
orchestrator with a low `max_live_sessions` → scheduled intake.

`init --yes` takes markdown and human merge defaults; interactive answers are validated before writing. The project-map file guide is proposed in `templates/guides.yaml` for manual adoption; no core navigation audit or generator is added (R59). Init automatically proposes skill guides only when the skill resolves in the repository's own `.claude/skills` or `.agents/skills` (a home-folder skill is not a teammate's) and is not already the slot for every selected stage; it prints what it wrote and which guides it proposed.

R62 onboarding also drafts `.adlc/allowed_signers` and protects it. Each human creates a passphrase-protected
SSH key outside agent access, adds one `email namespaces="git" ssh-ed25519 ...` public-key line through a
human-controlled base PR, and keeps `human.key` as a private-file path in their own signing profile.
Never ssh-add the approval key. Doctor reads the base signer file, checks its protection and policy, and
uses an inert signed test object to check Git SSH verification. Adding a human repeats the key/public-key
steps, then publishes the base signer list and reruns doctor. Windows uses Git for Windows/OpenSSH;
README includes Git Bash and PowerShell commands and paths with spaces. Signed approvals are the default (R70.1).
Missing signing setup is a doctor gap; write commands refuse with the setup NEXT before session writes.
Only explicit `human.unsigned: true` selects the accident profile; every command using it warns once on stderr.
The old `human: [merge]` config migrates to `human: {gates: [merge], key: ~/.ssh/adlc_approve}`.

`adlc doctor` is the repo-readiness audit (R46): each check has an area, a `fix` line (`--fix` applies the safe ones)
and ends `ok`, `warning`, `gap` or `unknown` (could not check, e.g. offline; never ok); every row includes an effort estimate (`minutes`, `hours`, `days`) from `templates/doctor.json`; then a table: area / state / fix `auto|manual|none` / effort (`none` for an OK area). Checks are keyed functions over data rows (id, area, description, fix). Configuration choices and installations remain manual; `--fix` generates owned files and creates a missing clone identity only after any required machine name is set. Unreachable services are unknown with a retry/fix, never a pass. A non-hosted repository reports the warning `enforcement is local only` and local doctor can exit 0 after setup (R74). An unavailable hosted repository reports protection as unknown with its reason; absent hosted protection remains a gap (R69). `doctor --ci` remains strict.

| # | Area | Check | Severity |
|---|---|---|---|
| 1 | codebase | Node ≥24; Git ≥2.40; a git author identity; repository/default discovery; `ls-remote --symref origin HEAD` reachability (no fetch), and a local `origin/HEAD` naming another branch warns (ADR 0027) | error/unknown/warn |
| 2 | codebase | `adlc.yaml` valid; present on `origin/<default>` and equal to the working copy (else warn: gates use the base copy) | error/warn |
| 3 | codebase | Installed adlc equals `requires` | error |
| 4 | parallel | `adlc.id` set; `adlc.machine` set if `machines` used; `init` creates `adlc.id` only after that name, so the claim holder and proof name one machine (ADR 0027) | fix |
| 5 | tickets | Tracker: `adlc/tickets` exists on remote / `gh auth status` + repo access | error |
| 6 | codebase | Every named slot resolves per detected agent host; a skill only guides use that is missing warns with its install path (guides are optional, ADR 0023); `disable-model-invocation` warns; installer-lock drift warns | error/warn |
| 7 | codebase | `adlc` itself (the generated host hooks call it), `plan.validate`, `land.archive`, `concurrency.gate`, every check, hook and `on_edit` argv[0] resolve on PATH; OpenSpec in its pinned range (`>=1.17 <2`) when used | error |
| 8 | tests | ≥1 check, `fallback` set, profiles reference real checks; no `secrets`-like check, no `on_edit`, or no `concurrency.gate` → warn | error/warn |
| 9 | parallel | Role models within allowlists; reviewer and builder rung-0 models differ | error |
| 10 | hooks | Git pre-commit fallback installed (it runs the node and CLI paths that installed it, ADR 0027); skipped (existing hook, `core.hooksPath`) is a warning whose fix chains `adlc hook pre-commit` | warn |
| 11 | hooks | Generated files equal a fresh in-memory generation, ignoring whitespace a formatter moves (ADR 0027) | fix |
| 12 | hooks | Claude hooks (SessionStart, PreToolUse, PostToolUse) registered with `\|\| exit 2`; top-level `ADLC_AGENT=1`; `.gitignore` lines; `.prettierignore` lists `.adlc/` | fix |
| 13 | parallel | `env.root` outside repo; temporary-directory creation/removal proves nearest existing ancestor writable; Windows: `core.longpaths=true` or resolved sample root ≤60 characters | error/warn |
| 14 | parallel | Each machine with `ssh`: `ssh -oBatchMode=yes -oConnectTimeout=5 -- <alias> "adlc --version"` equals `requires` (10-second deadline; unreachable/indeterminate is unknown); every `agent` argv has a permission-mode flag | error/warn |
| 15 | codebase (CI) | `gh` present; default branch requires status checks (any merge mode); agent merge → also the witness job among them, and strict or merge queue; auto-delete of merged branches off | error/warn |
| 16 | parallel | No local `adlc/*` ahead of remote (prints `adlc take <key>` to publish) | warn |
| 17 | codebase (CI) | On `origin/<default>`: a workflow triggered on `pull_request_target`, under `protect.paths`, runs `adlc doctor --ci`; the jobs named in `land.ci` run on pull requests | error |
| 18 | parallel | Risk tags describe sequenced shared contracts; no tags warns that file overlap alone is declared | warn |
| 20 | codebase | `env.required` names match `[A-Z][A-Z0-9_]*`; first existing `.env.local`/`.env` yields present/empty/missing per key. Empty/missing is a gap; values never leave the probe; fix: add the key to `.env.local` | error |
| 19 | parallel | A known lockfile at the root with an empty `env.hooks.create` warns: new worktrees have no dependencies (ADR 0027) | warn |
| `--ci` | — | Fetches base and approval refs, then checks version, configured checks/models and §9 history/session authority; no regeneration or `gh` requests | — |

Init refuses a tracker kind different from the published base configuration before generating files (ADR 0018); a human must use a fresh repository to avoid reusing the session key namespace. Fresh origins with no commits use the local symbolic branch while drafting. Init drafts the files, then prints the configure commit/push/doctor --fix sequence. Only after the default branch contains the config does doctor --fix create and push a missing markdown tickets branch (ADR 0028, F6); follow the printed NEXT commands until doctor is green. The static config template protects `.env` and `.env.local`; broader secret patterns remain a human config choice under the literal-segment rule. Absent `.github/workflows/adlc.yml` and `adlc-checks.yml` are drafted from the shipped templates; an existing file is preserved. Doctor checks bash availability and refuses unsafe or malformed local settings overrides; manual dependency/model choices are printed as manual instructions.

## 11. Repository tree and module budgets

```
adlc/
├─ package.json  vite.config.ts  tsconfig.json   # bin adlc → dist/cli.js; node>=24; deps bundled; vp (M0 ADR)
├─ adlc.yaml  AGENTS.md  CLAUDE.md  README.md  CONTRIBUTING.md  CHANGELOG.md  LICENSE
├─ examples/               # tested wave, usage, browser-verify, latency, payback; outside runtime cap
├─ src/  src/tracker/      # runtime source (budget below)
├─ skills/adlc/SKILL.md    # the one skill
├─ cards/                  # intake triage orchestrate office-hours gather grill plan build verify land (.md)
├─ templates/              # agent.md, settings.json, agents-block.md, adlc.yaml, ci.yml; data tables problems.json,
│                          # examples.json, host.json, doctor.json, platforms.json; report.html; guides.yaml (init proposals)
├─ test/                   # flat *.test.ts, helpers/ (bare origins/clones/memory), stubs/*.mjs; test/README.md
├─ .github/workflows/      # ci.yml, release.yml
└─ docs/                   # wiki/ research/ council/ design/ wayfinder/ adr/
```

| Module | Purpose | Lines |
|---|---|---|
| `proc.ts` | cross-spawn wrapper: argv, cwd, env, timeout with tree kill, tail capture, stdin; executable lookup; `spawnDetached` | 120 |
| `contracts.ts` | Pure parsers/validators: Brief (+`Measure:`, `[ui]`), Evidence, Decisions, tasks + box-flip diff, cites, sections, scope/`files` globs, size table; `Refusal` and the problem catalogue lookup (`refuse`, `refusal`); the shared predicates (`terminal`, `hasHeading`, `within`, `isAgent`); admission and readiness; envelope text; the `Command` definition types | 420 |
| `git.ts` | git exec, plumbing write (one or more files), fetch/push classification, worktrees and clean-worktree adoption, diff, ls-tree, lock, atomic file write, the ref and object snapshot (one `for-each-ref`, one `cat-file --batch`) | 320 |
| `config.ts` | zod schema (`version`, `x-*`), load from `origin/<default>`, version check, templating, stage → slot | 210 |
| `session.ts` | Session schema, read/serialise, clone identity, holder and push-first writes, the claim fence (`holds`), park, human stops and answers, the review bar and image decoding, gate and approval types | 340 |
| `claim.ts` | sync-in; shared admission at start, take and plan; commands `start` (readiness, admission, cap, usage gate, `--spawn`), `take`, `handoff` (`--to` via env, ADR 0011) | 310 |
| `proof.ts` | Command `proof`: check runner with before/after guard, selection, freshness, platform labels; M3 adds AC and `[ui]` coverage | 230 |
| `review.ts` | M3. Command `review`: findings merge, complete AC coverage, closure and withdrawal-cite rules, waiver and review bar; the verify gate | 190 |
| `tracker/index.ts` | Adapter interface and factory; command `ticket` | 70 |
| `tracker/markdown.ts` | Markdown adapter: ticket schema, ranking, `ticket.rev`, source dedupe, skeleton, idempotent split, corrupt-ticket isolation | 240 |
| `tracker/github.ts` | M4. GitHub adapter: labels and body lines, zod `gh` parsing | 310 |
| `stages.ts` | Gates office-hours → build and skill stamps; commands `advance`, `regress`, `wait`, `approve`, `drop`, `split`; approval rules; `next`; card text | 590 |
| `env.ts` | M5. Command `env`: ports, `.adlc.env`, env hooks, disposable-file removal; ssh handoff; agent spawn | 330 |
| `land.ts` | M4. Archive and evidence removal, base merge, verify re-entry, protection read, PR, one CI read, merge, measure follow-up; command `update` (base merge before land, ADR 0027) | 400 |
| `status.ts` | Commands `status` and `next`: ready queue, ranking, preflight problems, `--human`, ticket-level and stage cards; metrics and raw session facts | 380 |
| `approval.ts` | R62 shared SSH tag verifier, terminal signing, local trust anchor and capability probe (layer 3) | 280 |
| `host.ts` | M3. Hook handlers (deny list, `protect`, main checkout, post-edit, pre-commit), generated files | 250 |
| `setup.ts` | M3/M6. init (+ pre-commit install), 19 doctor table rows with areas, `unknown` and audit table, `--ci` | 530 |
| `cli.ts` | Static composition of the owners' `commands`; argument parsing, bootstrap dispatch, human-only policy, pre-sync guards, envelope, exit codes, help | 210 |
| **Total** | Hard cap **5,640**; measured **5,640** (ADR 0043, R77 after simplification) | **5,640** |

Shipped agent prose remains under the 900-line hard cap; ADR 0024 records final measurements. The refusal catalogue has its own 303-line cap (ADR 0027). Both caps are tests (`budget.test.ts` counts non-blank lines), and so is every module: a built module's cap is its
measured size rounded up to ten (the override table in `budget.test.ts`, ADR 0007); an unbuilt module's cap is its
number above. The total binds independently of the module caps. Raising any of them takes an ADR.
R72 raises the 5,420 cap to 5,480 after simplification for signed human records and literal shell parsing (ADR 0039). ADRs 0009–0021 retain historical measurements; ADR 0022 records this integration. The problem catalogue is separately counted and capped at its measured size rounded up to ten, so moving a refusal into data does not make its size disappear.

**Composition** (ADR 0006). Each owner module exports `commands`: plain definitions (name, synopsis, purpose,
`humanOnly`, args, positional count, key and session requirements, handler). `cli.ts` only composes them: it parses
with the definition's own args, enforces human-only once, syncs the session the definition asks for and prints the
envelope; `--help` is generated from the definitions. `review` exports `gates` (keyed by stage) and `approveArgs`; `review` and `land` export
`approvals`, which `stages` composes into `advance`, `approve`, `next` and `status`; `land` exports
`doctorChecks` (`local` and `ci` lists, handed to `setup`), `beforeCommands` (guards run before session sync) and
`leave` (run by `regress` and `drop` after validation, before their write); `tracker/index` holds the `adapters`
registry. Adding a command, gate, approval rule, doctor check or adapter edits only its owner, never `cli.ts`,
`contracts.ts` or another owner's table. Ownership: M3 `review.ts`, `host.ts`, `setup.ts`; M4 `land.ts`,
`tracker/github.ts`; M5 `env.ts` and the handoff routing in `claim.ts`.

**Dependency direction** (a module imports only lower layers; enforced by `layers.test.ts` reading imports):

Static JSON under templates is data. CLI, host and setup may also import the bundled package manifest
for the installed version/name (ADR 0041); this adds no source-layer edge.

```
L0  proc, contracts                 (contracts is pure: no I/O)
L1  git → proc, contracts;  config → git, contracts
L2  session → git, config, contracts, proc;  tracker/* → git, proc, config, contracts
L3  approval → session, config, git, contracts; claim → approval, session, tracker, config, git, proc, env (ADRs 0011, 0039);  proof → session, config, proc, git, env (ADR 0018);  review → approval, session, contracts, proof (ADRs 0026, 0039);  env → approval, session, config, git, proc
L4  stages → approval, proof, session, tracker, config, git, proc, contracts
L5  land → approval, stages, claim, proof, tracker, config, session, review;  status → stages, session, tracker, config;  host → config, contracts, git, proc, review;  setup → approval, config, git, host, tracker, session, proc, stages, env
L6  cli → every owner (composition only)
```

Git ref operations have separate jobs: `update` changes a local ref with CAS, `adopt` fast-forwards/reset-adopts a worktree and its ref, `refresh` checks out only the session file.

`cli` loads owner modules on demand; ordinary hook calls avoid loading lifecycle, land, status and setup code. The packed distribution includes all generated `dist/*.js` chunks, with dependencies bundled and no install-time dependencies.

Static JSON tables under `templates/` are inert data below executable modules. `problems.json` is the one home of each problem id's exit code and message (ADR 0019): a refusal site names the id and its next command, and passes only the part of the message that varies. Only explicit `with { type: 'json' }` imports get this data exception in the layer guard (ADR 0014); executable templates and untyped imports retain ordinary layer checks.

## 12. Build plan

Each milestone is releasable to npm and usable alone. Tests run the packed CLI against temp repos with a local bare
`origin`; `gh`, `openspec`, `ssh`, `claude` are PATH stubs that record argv. No network in normal CI.

| M | Ships | Acceptance tests |
|---|---|---|
| **M0** Toolchain spike (≤1 day, written decision in `docs/adr/0001-toolchain.md`) | `vp` scaffold, `adlc --version`, CI matrix, release workflow, budget tests | `spike.packed-bin` (npm pack → install tarball → run, win/linux/mac; shebang bin with zod/yaml bundled); `spike.cmd-spawn`; `spike.expect-absent-push` (bare repo; GitHub run recorded manually in the ADR); `spike.gh-flags` (`--match-head-commit`, `gh pr checks --required`, `gh pr view --json headRefOid`); `spike.openspec-json`; `spike.hook-agent-type` (PreToolUse carries `agent_type` in subagents); `spike.hook-missing-binary-blocks` (`\|\| exit 2` blocks on win/linux); `spike.powershell-tool-payload`. Checklist: `npm view adlc` name free (else rename now), release job has `id-token: write`, Node 26 available. Any failure → fallback recorded once |
| **M1** Local loop, one clone | config, markdown tracker, session file, plumbing writes, `ticket/start/next/advance/regress/proof/wait/approve/status`, gates office-hours→build, cards, skill, README quickstart | `loop.xs-to-build`; `gate.refusal-prints-next`; `json.every-nonzero-exit-has-next-cmd` (table-driven); `brief-hash.edit-stops-session`; `ticket-rev.drift-stops-session`; `ticket-rev.kind-flip`; `version.mismatch-refused`; `proof.only-named-checks`; `proof.dirty-is-diagnostic`; `proof.head-moved-is-diagnostic`; `proof.freshness`; `state-write.ignores-staged-files`; `approve.refused-under-agent-env`; `ticket.agent-cannot-remove-blocker`; `start.unsized-refused`; `gather.cite-out-of-range-refused`; `grill.intent-without-H-refused`; `brief.ml-needs-H`; `plan.ac-uncovered-refused`; `scope.root-glob-refused`; `tasks.only-box-flips-after-plan`; `build.out-of-scope-refused`; `build.size-budget-regresses`; `gate.change-empty-diff-refused`; `rounds.monotonic-across-regress`; `regress.material-clears-later-gates`; `regress.office-hours-clears-brief-hash`; unit tests per `contracts.ts` parser; `budget.src`; `budget.prose`; `layers.imports` |
| **M2·0** M1 follow-ups (first in M2; changes to modules M1 builds: `config`, `contracts`, `tracker/markdown`, `claim` start, `status`, `stages` next, cards, skill) | Config `version`, `x-*` keys, `intake`, `protect`, `verify.on_edit`, `concurrency.gate`, slots `intake`/`verify-ui`; `features` deleted. Ticket `sources`, `files`, priority 0..3, four-heading skeleton, `--source` dedupe, `--add-source`, `needs-review` (human-only removal). Ready predicate with `## Verification`; ranking P0 first; Jaccard and label warnings deleted. Brief `Measure:` and `[ui]` parsing; `gates.*.skill` stamp. Cards: office-hours seeds ACs from Verification, triage sets `files`/`solo`; new `intake` and `orchestrate` cards; skill orchestrator line; `next --card --role` | `config.unknown-major-refused`; `config.x-keys-ignored`; `ticket.source-dedupe-returns-existing`; `ticket.add-source-merges`; `ticket.skeleton-on-new`; `ticket.files-root-glob-refused`; `ticket.agent-cannot-clear-needs-review`; `ticket-rev.frontmatter-edit-no-drift`; `start.no-verification-refused`; `status.ready-excludes-needs-review`; `rank.p0-first`; `brief.measure-optional`; `gate.skill-stamp`; `card.outside-session-roles`; `budget.prose` at 10 cards |
| **M2** Many sessions, many machines | `take/handoff/split/drop`, sync-in/publish on writers, cached reads with explicit refresh, ticket retry, `status` ranking; admission refusal and human `--allow-overlap`; `concurrency.gate`; P0 yield NEXT; `start --spawn` via `proc.spawnDetached` | `race.two-clones-start-same-ticket`; `race.two-takers`; `race.stale-holder-push-parked`; `crash.commit-then-kill-before-push`; `lost-ack.push-accepted-then-error`; `handoff.push-failed-keeps-claim`; `offline.proof-local-then-sync`; `approve.from-clone-without-worktree`; `tickets.concurrent-new-renumbers`; `tickets.edit-conflict-refused`; `split.retry-idempotent`; `split.children-unblock-parent`; `lock.live-pid-not-evicted`; `cap.max-live-sessions`; `live.merged-session-not-counted`; `next.key-from-cwd`; `perf.status-100-branches` (< 5 s; no fetch, one `cat-file --batch`); `admission.files-overlap-refused`; `admission.risk-tag-shared-refused`; `admission.solo-alone` (both directions); `admission.no-files-while-live-refused`; `admission.allow-overlap-human-only`; `gate.nonzero-exit-7-nothing-stored`; `p0.at-cap-next-handoff`; `spawn.start-detached-in-worktree`; `intake.rerun-idempotent` (same `--source` from two clones gives one ticket) |
| **M3** Agents and review | `init`/`doctor --fix` generation, Claude hooks (PreToolUse with `protect` and main-checkout deny, PostToolUse `on_edit`), git pre-commit fallback, generated AGENTS block, `review` (withdrawal cites, evidence commit), `approve --waive`, `[ui]` coverage, verify gate, repair rounds, stuck, escalation | `hook.deny.force-push`; `hook.deny.powershell-force-push`; `hook.deny.session-edit`; `R62.brief-N1`; `hook.courtesy-deny`; `hook.deny.protected-path`; `hook.deny.main-checkout-edit`; `hook.post-edit-feedback` (exit 2, tail returned); `hook.post-edit-nomatch-fast` (< 300 ms); `hook.fail-closed.bad-json`; `hook.missing-binary-blocks`; `review.independence-is-advisory`; `precommit.installed-when-absent`; `precommit.skipped-when-existing`; `precommit.not-authority` (gates identical with the hook bypassed); `agents-block.lists-checks`; `review.independence-is-advisory`; `review.close-needs-change`; `review.withdraw-needs-cite`; `approve.waive-human-only`; `review.major-needs-impact`; `review.repair-two-rounds-then-stuck`; `ui.ac-needs-screenshot`; `ui.evidence-not-staling-proof`; `escalate.red-twice-bumps-rung`; `verify.profile-union`; `verify.unknown-path-fallback`; `verify.machine-labels`; `proof.platform-label-mismatch`; `windows.hook-shell-form`. Dogfooding starts (PRs opened by hand) |
| **M4** Land and GitHub | `land` (gh required; protection read; one CI read; evidence removal; `Unverified:` line; measure follow-up), github tracker (labels and body lines), evidence tickets, `doctor --ci` (`[ui]` cites, `adlc-protected`), CI template with commented `preview` job, doctor 15 and 17 | `land.requires-gh` (exit 7 without it); `land.refuses-without-required-checks` (human merge mode too); `land.pinned-live-head`; `land.no-writes-after-pr`; `land.base-merge-reenters-verify`; `land.archive-idempotent`; `land.conflict-regresses-build`; `land.ci-pending-exit-3` (NEXT is `gh pr checks … --watch`); `land.evidence-removed-before-pr`; `land.pr-body-unverified-line`; `land.measure-files-followup`; `land.ci-list-requires-preview`; `land.branch-kept`; `evidence.done-without-pr`; `tracker.github.stubbed`; `split.github-retry-idempotent`; `R62.authority`; `R62.N2-N3`; `ci.ui-cite-resolves`; `ci.version-from-base`; `doctor.pr-workflow-check`; opt-in `live.github-land` |
| **M5** Environments and remote | `env up/down`, ports, hooks, `handoff --to`, agent spawn through `proc.spawnDetached` | `env.port-bind-collision-next-block`; `env.down-runs-stop-only`; `env.rm-refuses-unlisted-ignored-file`; `env.rm-refuses-unpushed`; `env.compose-name-per-clone`; `env.windows-path-with-spaces`; `env.windows-long-root`; `env.hooks-argv-no-shell`; `remote.ssh-stub-take-and-spawn`; `remote.agent-log-outside-worktree`; `handoff.implement-A-final-test-B` (two clones, `machines: [linux]` check passes only on B) |
| **M6** Onboarding and 1.0 | `init` detection, doctor as audit (areas, `unknown`, table, skill-lock drift), `status --metrics` with raw facts, human touches and top reasons, README adoption order and host-scheduler recipes, Codex files (AGENTS block, skill, git fallback) | `init.fresh-repo-yes` (doctor green with all slots `builtin`); `init.idempotent`; `init.drafts-secrets-check`; `doctor.each-check-has-fix`; `doctor.audit-table-areas`; `doctor.unknown-offline`; `doctor.skill-lock-drift`; `status.metrics-from-gates`; `status.metrics-top-reasons-next`; `codex.agents-block-skill-and-precommit`; `smoke.packed-bin` (install tarball, `init --yes`, `ticket new`, `start`, `next`) on 3 OSes. Guides and the round-5 items (ADR 0013 E, ADR 0021): `guide.list-all-flagged-first`; `guide.plain-next-and-hook`; `guide.reviewer-role-card`; `guide.role-card-orchestrator`; `guide.match-and-across-keys`; `guide.match-preplan-labels-and-files`; `guide.match-gui-check-adds-ui`; `guide.match-ui-ac-adds-ui`; `guide.glob-directional`; `admission.glob-segments`; `guide.load-skill-current-host`; `guide.load-file-default-branch`; `guide.file-size-binary`; `guide.unknown-exit-2`; `guide.during-human-wait`; `config.guide-schema`; `doctor.guide-resolves`; `init.proposes-installed-guides`; `brief.ui-required-for-ui-signal`; `review.axis-required-new`; `review.axis-configured`; `review.axis-removed-open-finding`; `status.metrics-human-touches`; `status.metrics-json-raw-facts`; `hook.deny.protected-command`; `hook.protect-commands-denied`; `hook.protect-commands-denied`; `ticket.x-keys-preserved`; `doctor.parallel-areas-from-risk`; `cards.r56-lines`; `init.questions`; `doctor.identity-machine`; `doctor.working-config`; `doctor.tracker-remote`; `doctor.recommendations-env`; `doctor.openspec-range`; `doctor.remote-permissions`; `doctor.unpublished`; `doctor.runtime-versions`; `ticket.edit-body-validates`; `reads.cached-no-fetch-no-write`; `cli.missing-C-is-repository`; `doctor.github-optional`; `config.default-slots`; `budget.catalogue`. Final pass (ADR 0023): `env.ready-receipt-required-by-check`; `env.port-block-reserved-before-bind`; `land.not-hosted`; `help.per-command`; `doctor.guide-skill-missing-warns`; `init.guides-repo-skills-only`; `refusal.plain-words`; `refusal.readable-schema` |

| **Parity (R64)** | G1–G10, batched usability and R66 restores 2–5 (ADR 0032) | `wave.two-sessions-stop-only-affected`, `wave.resume-from-published-state`, `usage.pause-carries-retry-after`, `usage.status-ready-shows-pause`, `usage.malformed-gate-queues`, `doctor.env-keys-present-empty-missing`, `doctor.env-keys-hide-values`, `browsercheck.runnable-binds-screenshot-and-console`, `browsercheck.compare-needs-five-samples`, `status.html-renders-stages-and-gates`, `status.html-escapes-facts`, `status.html-no-tokens-left`, `latency.derives-verify-to-ci-from-facts`, `payback.edges-at-3-and-12-months`, `payback.weights-confidence`, `cards.r56-lines`, `hook.deny.rm-rf-outside`, `hook.deny.git-reset-hard`, `hook.deny.remove-item-recurse-force`, `hook.deny.terraform-destroy`, `advance.batch-brief-evidence-decisions`, `advance.batch-resume-after-approve`, `advance.batch-stops-at-first-failure`, `advance.prove-runs-selection-then-gate`, `ticket.new-start-folds-start`, `land.rm-removes-clean-worktree`, `land.no-double-run-after-push`, `usability.s1-at-most-18-commands` | Runtime ≤5,350; agent prose ≤900; examples tested outside cap. |

## 13. Self-development

| Area | Practice |
|---|---|
| Tests | Vitest via `vp test`. E2E tests spawn the built CLI; unit tests cover pure validators and command owners with in-memory dependencies. Git races use real bare repos and two clones. Card tests check delivery and selected instructions; behavioral live-agent card evaluations and a nightly workflow are future work, not shipped commands |
| Lint/format/types | `vp check` (oxlint, oxfmt, tsc) with warnings as errors |
| CI (`ci.yml`) | ubuntu, windows, macos × Node 24, 26: `vp check && vp test && vp pack`, then `smoke.packed-bin`. Budget and layer tests run in `vp test`. This repo has no own `adlc doctor --ci` PR workflow; `templates/ci.yml` supplies an adopter template, not an installed witness |
| Release (`release.yml`) | Tag `v*` on main → `vp pack` → `npm publish --provenance`; version only in `package.json`; one `adlc.yaml` migration (§16) per breaking release. **CONTRIBUTING.md** (≤80 lines): setup, dogfood loop, budgets and how to raise one (an ADR naming the feature it buys), tests, release |
| Dogfooding | The post-closing dogfood follow-up (R59 item 5) will run this repo through the loop with signed `human: {gates: [merge], key: ~/.ssh/adlc_approve}`, using the last released `adlc` pinned by `requires`, never `dist/`, so a candidate never runs its own guards. Tracker: markdown in M3, then `tracker: github` from M4. `status --metrics` reports the share of sessions labelled `factory-repair`; above 25% over a release triggers a simplification ticket (a rule, not code) |
| Growing the factory (B29, R46) | `status --metrics` also prints the top 5 `regress --reason` texts and finding titles by axis over merged sessions (no per-finding stage field), outcomes per gate `skill` stamp, and ends `NEXT: adlc ticket new "promote rule: <top>" --label factory-repair`. CONTRIBUTING's weekly rule (a host-scheduled run may print it): read it, fix the skill, move one clear recurring rule into a check, `on_edit` entry, `protect` path or gate |

## 14. Requirements traceability

| # | Brief requirement | Satisfied by |
|---|---|---|
| 1 | Objective guards, gates, workflows | §4 D/J/H gates, §5 refusal-with-next, §7 fail-closed deny hook, §9 proof and CI witness |
| 2 | Mandatory office hours, grilling, gathering | §4 fixed stages; depth scales, nothing skipped (R10); size budget stops under-sizing |
| 3 | Session = ticket lifecycle; many at once | §1, §3 one branch per session, one chat per worktree; `status` ranking; concurrency cap |
| 4 | Checkpoints, recording, remote sync, split across machines | Plain commits + §3 publish; git history; §8 `handoff --to` + machine labels |
| 5 | Parallel envs, also remote starting a subagent | §8 worktree/ports/hooks; ssh take + `agent` spawn |
| 6 | Extensible, no reinvention | §7 slots, OpenSpec CLI, gitleaks as a check, host merge queue, `gh`, existing skills |
| 7 | Triage, in-session progress, subloops | §4 intake, triage and orchestrate cards, preflight, admission; `status` columns; §4 task, repair, cold-read loops, regress, split |
| 8 | Context-appropriate testing | §9 path-rule profiles ∪ plan checks, fallback, AC coverage, machine labels |
| 9 | Best of both references, no stack opinions | `next` + refusals + bounded rounds (Forge); merge gate + exit codes + "no checks = no pass" (super-board); review axes, impact rule, test-placement ladder, success measures, evidence-cited dismissal; no starters |
| 10 | Lean | 20 commands, ≤5,350 runtime source lines for parity (R64, ADR 0032) plus a separately capped refusal catalogue, ≤900 shipped prose lines, tested (§11) |
| 11 | Markdown first; no JSON state; no TOON | §2 (R4) |
| 12 | Structured tool calling | §5 envelope, exit table, `--json`, every refusal's `next.cmd`, help from one table |
| 13 | Swappable skills via one config | §6 `slots`, `roles`, `human`; §16 extension points |
| 14 | Onboarding | §10 `init` (all-`builtin` first run), `doctor` |
| 15 | Repo develops itself | §12, §13 |
| 16 | TypeScript, Node, Vite+ | §11, M0 (R2) |
| 17 | Meets the software-factory baseline (B1–B32) | Table below; B33–B37 (technology opinions) are left out |
| 18 | Progressive disclosure and context-selected guidance | §6–§7 guides; `guide.list-all-flagged-first`, `guide.load-file-default-branch`, `guide.load-skill-current-host` |

| B | Baseline requirement | Section | Test |
|---|---|---|---|
| B1 | Scheduled intake pulls, filters, writes tickets | §4 intake card, §6 `intake`, §10 recipe | `intake.rerun-idempotent` |
| B2 | Duplicate merged by source link | §2 `sources`, §5 `ticket --source/--add-source` | `ticket.source-dedupe-returns-existing`, `ticket.add-source-merges` |
| B3 | One agent-writable ticket system | §2 tracker (R9) | `loop.xs-to-build`, `tracker.github.stubbed` |
| B4 | Structured ticket template | §2 ticket file | `ticket.skeleton-on-new`, `ticket-rev.frontmatter-edit-no-drift` |
| B5 | Criteria before work; else sent back | §1 Ready, §3 Start 1, §4 office-hours | `start.no-verification-refused`, `status.ready-excludes-needs-review` |
| B6 | Parallel only when safe | §3 Admission | `admission.files-overlap-refused`, `admission.risk-tag-shared-refused`, `admission.no-files-while-live-refused` |
| B7 | Migrations, upgrades, refactors run alone | §3 Admission (`solo`), §4 triage | `admission.solo-alone` |
| B8 | P0 first, pause lower work | §4 Ranking, §3 Start 1 | `rank.p0-first`, `p0.at-cap-next-handoff` |
| B9 | Wait until blockers merge | §3 Start 1, §2 derived done | `split.children-unblock-parent` |
| B10 | Worker cap | §6 `concurrency.max_live_sessions` | `cap.max-live-sessions` |
| B11 | Own branch/worktree per worker | §3 Start 4, §8 | `loop.xs-to-build`, `next.key-from-cwd` |
| B12 | Usage check before starting | §3 Usage gate (R39) | `gate.nonzero-exit-7-nothing-stored` |
| B13 | Orchestrator delegates | §4 orchestrate card, §3 `--spawn` | `card.outside-session-roles`, `spawn.start-detached-in-worktree` |
| B14 | Orchestrator writes no code | §7 PreToolUse main-checkout deny | `hook.deny.main-checkout-edit` |
| B15 | Worker report with evidence | §9 PR body, derived session state | `land.pr-body-unverified-line` |
| B16 | Evidence checked against criteria | §9 AC coverage | `plan.ac-uncovered-refused`, `ui.ac-needs-screenshot` |
| B17 | Verification at every stage | §4 gates, §7 hooks, §9 | `gate.refusal-prints-next`, `hook.post-edit-feedback` |
| B18 | Instructions: run the app, one command per check | §7 AGENTS block | `agents-block.lists-checks` |
| B19 | Protected files blocked by hook | §6 `protect`, §7, §9 CI | `hook.deny.protected-path`, `ci.protected-path-needs-label` |
| B20 | Lint and related tests after each edit | §6 `on_edit`, §7 PostToolUse | `hook.post-edit-feedback`, `hook.post-edit-nomatch-fast` |
| B21 | Hooks over instructions; git pre-commit fallback | §7 hooks, git fallback (R40) | `precommit.installed-when-absent`, `precommit.skipped-when-existing` |
| B22 | Tests at the levels the change needs | §4 plan/build, §7 build card | `plan.ac-uncovered-refused`, `proof.only-named-checks` |
| B23 | GUI step with screenshots; no unseen PASS | §7 verify card, §9 AC coverage | `ui.ac-needs-screenshot`, `ui.evidence-not-staling-proof` |
| B24 | Every change through PR CI | §9 Land (R43) | `land.requires-gh`, `land.ci-pending-exit-3` |
| B25 | Required checks; nothing merges red | §9 Land 3, §10 #15 | `land.refuses-without-required-checks` |
| B26 | Secret scanning on every PR | §6 `secrets`, §10 init and #8, §9 CI | `init.drafts-secrets-check` |
| B27 | CI runs lint/types/tests/build/deps/e2e | §6 checks, §9 CI | `verify.profile-union`, `ci.version-from-base` |
| B28 | Preview/staging before production | §9 `preview` job + `land.ci` | `land.ci-list-requires-preview` |
| B29 | Bad calls visible; rules promoted to code | §13 growing, §2 skill stamp | `status.metrics-top-reasons-next`, `gate.skill-stamp` |
| B30 | Tests pass per hook/CI, not say-so | §9 Recording (R30) | `proof.dirty-is-diagnostic`, `proof.head-moved-is-diagnostic` |
| B31 | Incremental adoption order | §10 order, §12 milestones | `init.fresh-repo-yes` |
| B32 | Readiness audit with `unknown` and gaps | §10 doctor | `doctor.audit-table-areas`, `doctor.unknown-offline` |

## 15. Known limits and honest non-guarantees

R77 (ADR 0043): start and take generate a random release secret in clone-local Git config and put only its
hash in the claim. Handoff publishes the preimage; signed history verifies it on holder→null, rejects
unsigned token replacement, and take/admission verify released histories before trusting them. Another
machine cannot release a held claim; same-user access to another clone’s local config remains outside
this boundary. Legacy claims without a token need human `take --steal` before handoff. Non-hosted human
land pushes its signed merge directly; `--rm` leaves the worktree before invoking ordinary guarded cleanup.

R76 (ADR 0042): plan scope is re-admitted against live sessions and must conservatively fit the ticket's
declared files (equal globs, descendants of a declared `/**` directory, or matching literal paths), unless
the signed human `start --allow-overlap` override exists. Empty ticket files impose no additional bound.
Code review confirms every current Brief AC; dropping a requirement uses the existing human-approved
Brief revision, not omission from review. Non-hosted human land reruns selected configured checks on the
integrated tree before signing; stored proof rows alone are not authority. GUI check criteria auto-draft
as `[ui]`. Session history follows the session side of a merge, retaining release/take transitions.

The trust anchor is a base commit recorded once by `doctor --fix` in clone-local `adlc.trustAnchor`
Git config, outside all pushable branches. Anchor creation refuses under the agent marker; deny data
also guards direct anchor and hooksPath writes and Git long-option abbreviations. These are accident
guards. The fresh CI clone provisioned from the owner-managed variable is the enforcement boundary. Doctor, land and CI reject a missing signed-mode anchor or a
base that no longer descends from it; `--fix` never replaces one. The owner must bootstrap from a trusted
base and preserve that local state. Fresh clones/CI do not inherit it through Git: provision CI from the
owner-managed `ADLC_TRUST_ANCHOR` repository variable, as the shipped witness template does. Blindly
bootstrapping a rewritten remote is not verification. An agent controlling the human's machine can edit
local config or the executable; this is outside ADLC's isolation boundary. Hosted protection remains required.

R73/R74 (ADR 0040): stacking on unmerged work is CUT for v1; use overlap checks and `blocked_by` ordering. `ticket new --start` attempts the ordinary Brief gate using the ticket fields and keeps creation on refusal. `update` may merge the base at a human stop without clearing it; stale signing points to `adlc update`. `env down --rm` publishes owned evidence/integration commits before removal, and endpoints report verified state. Unpushed product work still requires an explicit push. A non-hosted remote provides local-only enforcement; local doctor names this warning, while base CI and hosted protection remain strict.

Draft/ready PR choreography and writing-format policy enforcement are cut (R59 item 15). Real self-dogfood and owner conformance remain unverified follow-ups; the auditor reruns aggregate completion after this pass.

Judgement by design: cards ask for test-first work, choosing appropriate tests, actual GUI driving/console/mobile checks, independent hypotheses and second opinions, follow-up triage, prototypes, maps, glossary/ADRs and rule promotion. Gates validate contracts, configured checks and files; printing an instruction is not proof an agent performed it. Intake polling/filtering/scheduling and since cursors belong to the host. No dynamic/plugin skill resolution is supported. Behavioral card evaluations, real self-dogfood/hosted CI and platform conformance remain unverified; this specification does not claim all baseline capabilities independently proved.

B22 judgement: agents choose unit, integration and e2e tests appropriate to each AC; configured checks do not prove that choice.
B23 judgement: agents drive desktop and mobile layouts and inspect console states; a valid screenshot does not prove an unseen step passed.
B29 judgement: agents file friction tickets and promote recurring rules into code; metrics expose reasons but do not perform that triage.

| Limit | What still catches it |
|---|---|
| R75 M1: a same-tree merge replay can change its message or parents and still verify; the merge tag binds the tree, not the commit id | Landed content cannot change; local anchor ancestry and signed base-history checks still apply. Binding the commit id would break the honest push of the signed tree |
| ADLC_AGENT, PreToolUse and pre-commit are accident guards only. Computed environment names, scripts, raw git and a manufactured TTY bypass them | Only SSH-signed tags checked against base-owned allowed_signers authorize Briefs and exact merge trees in the signed profile. Every required base witness must pass with an empty bypass list |
| Reviewer independence and model identity are advisory on both hosts; no same-principal nonce supplies provenance | Findings, substantive review gates, signed human approvals and required base CI |
| A test can be weakened to pass; a scope can list every directory | Reviewer reads the diff; size budget; CI runs the base branch's config |
| A same-named check or admin token can bypass classic check-name protection | In signed mode, doctor checks a required-workflow rule binding this repository id, refs/heads/<base> and .github/workflows/adlc.yml; names and app-only checks are insufficient. Unreadable protection is unknown with the API reason; absent protection fails doctor and land. Doctor reads PR-only requirements, required base check and bypass actors/allowances, including admins. The administrator must enable and preserve these rules, protected workflow source and strict up-to-date checks, including during retargeting. Real GitHub enforcement remains unverified |
| A PR retarget can retain a green check from its previous base, and retargeting can race a merge | The base workflow includes pull_request_target edited and fetches/verifies the current base and approval refs. Required-workflow binding and the host ruleset must prevent merging before that new witness completes; real-host race enforcement is unverified |
| Old markdown session files on the default branch can mark a GitHub issue with the same number done | Use a fresh repository or remove those files in a human PR |
| Secrets in commits reach the remote session branch on push, before verify | The `secrets` check at verify and in CI; host push protection (e.g. GitHub secret scanning) |
| A proof's before/after guard misses files changed and restored during the run; only task-box flips and byte-identical archive moves under `openspec/changes/**` are exempt; semantic spec edits, deletions without a matching archive, and edits of archived files stale proofs | CI reruns every check on the PR head; reviewer reads the PR |
| A busy base can require repeated integration | Any changed tree or signed base invalidates merge approval: re-integrate, review, sign, rerun CI. The signed profile uses strict up-to-date squash/merge, without rebase or merge queue |
| Admission, the cap and the usage gate are check-then-push: two clones starting at the same moment can both pass; two chats in one worktree can drive one session | Each start re-reads live branches first; `status` shows overlaps and the count; the skill says one chat per worktree; the lock serialises writes |
| protect and main-checkout are courtesy guards; shell patterns cover only simple literal writes | Signed approval covers every tracked path, including policy, keys and workflows; the base witness checks the exact tree |
| An agent holding the human unlocked key, signing oracle, modified local CLI/Git/ssh-keygen, or admin token is outside ADLC isolation | Separate signing profile or OS user; passphrase key outside agent access, never ssh-add it. Signing removes SSH_AUTH_SOCK; it is hygiene, not proof that every Windows OpenSSH build avoids the agent service. Keep both key and passphrase secret. Doctor refuses a missing or unencrypted configured private key; CI verifies without that file. Required server rules are the backstop; typed yes alone is not identity |
| Explicit human.unsigned: true has no proof for ordinary product merges or status; an agent can forge session state and a TTY | TTY confirmation is an accident guard only, warned on every command. Protected candidate trees still need signed merge tags; use signed mode for history authority |
| Non-OS machine labels come from clone config and are self-asserted; only OS labels are bound to the recorded process platform. Binding the row to the claim holder prevents renaming the configured machine mid-claim, but physical-host guarantees require independent CI provenance | CI reruns real checks on its own head; claims about physical non-OS hardware still need independent inspection |
| A missing binary or host timeout can prevent a courtesy hook from running | Signed approval tags and the required base witness remain mandatory in signed mode |
| A local process with write access to the worktree can always delete files itself. Native whole-entry removal unlinks links; this is not OS isolation against another writer | Preflight approves whole entries, native removal does not deliberately traverse links, and retained data stays outside disposable entries |
| The PR body is agent-writable through `gh pr edit`, including after a CLI read | Land and approve compare it with the reconstructed body; the human reviews the live PR. A later rewrite remains a same-principal race |
| Remote executable lookup and child-start acknowledgement cannot guarantee that the agent remains alive or its service is healthy | Agent log, ready hooks and fresh proof checks; human recovery on the actual holder |
| A decoded PNG/JPEG proves a file exists, not that a step was captured or the AC satisfied; 1 KiB–20 MiB, each dimension 32–16,384 pixels, at most 32 MP; JPEG decoding also caps memory at 256 MiB | Independent reviewer cites it; the PR links it; human merge |
| No TTL: a crashed clone holding a claim strands the session | `status` shows holder age; human `take --steal` |
| Lock staleness is "pid not alive" (a reused pid keeps a dead lock); the port bind check is check-then-use; port reservations live in the OS user's temp directory, so another user's sessions are unseen | The exit-5 refusal names the lock file; projects bind `ADLC_PORT_BASE` early, so collisions surface as hook failures |
| A host that auto-deletes merged branches loses the attempt log and evidence files behind a squash merge | Doctor #15 warns; the final session file stays on the default branch |
| GitHub split is not atomic across issue creations | Rerunning `split` reuses existing children |
| AC "checkable", cite "resolves" and fact-vs-intent are syntactic or agent-chosen | Independent reviewer; brief approval by a human |
| Cached reads except `doctor --ci` do not see remote changes until a write or `status --sync`; pending local proof/session commits are not the published read model | JSON cache age and one human age line; doctor warns and `take` publishes pending holder commits; status/100 branches and invocation counts remain tested |
| GitHub list snapshots cover at most 1,000 issues and 1,000 pull requests | A list at the 1,000-item ceiling warns on stderr; pagination is not implemented. Missing PR numbers remain null in raw facts, and consumers must skip them |
| Long Windows paths may still fail in child tools even with `core.longpaths`; remote machines must be POSIX and preprovisioned | Doctor #13 (short `env.root`), #14 |

R72 adds a bounded literal tokenizer before the data deny table: separators (`;`, `&&`, `||`, `|`, newlines), shell/eval unwrapping through four recursive levels, env/sudo/command/exec/nohup/assignment prefixes, and executable basenames including Windows suffixes. Command substitution and npx literal dispatch are inspected too. It remains an **accident guard**: arbitrary Node scripts, aliases, computed programs and raw filesystem access are outside this parser.

Literal destructive-shell rules cover recursive forced external deletion (including split flags, parent path segments and plain `sudo rm`), PowerShell recursive external deletion and its common aliases (also targetless Recurse/Force prompts), Windows `del`/`rd` with `/s`, reset/clean, infrastructure destroy and cluster deletion. This is an accident guard, not a security boundary: computed text, unrecognized wrappers, scripts and raw filesystem access bypass it. Forced `git clean` is denied even with an in-worktree path. Signed approvals and base CI remain authoritative (R62; ADR 0034).

Secret-file, environment-dump, recognizable credential-literal, base-push and hook-bypass patterns are also accident guards (R67, ADR 0035). They cover explicit literal forms, not aliases, computed names, scripts or arbitrary filesystem/Git access. There is no repair marker or hook-skipping grant. Pre-commit permits only a valid one-file repair of malformed published config, derived from the actual base/index; land and CI independently require a signed tree for every protected change. Signed tags, land recomputing base history, protected base CI, host PR-only/no-bypass rules and isolated human keys enforce authority. A process with local write access can edit hooks, markers, session records, policy copies and refs or invoke raw Git/API writes. These can bypass local accident guards and forge status/dependency displays in unsigned mode; they cannot supply a valid signature from an isolated human key. Land/base CI reject unexplained signed-base history and unsigned protected trees; the host blocks direct base writes before they happen. A non-hosted bare remote cannot prevent arbitrary writes by a process holding its filesystem access; unfinished session presence no longer satisfies completion or land. Scripted secret dumps remain outside the literal guard; bare env pipes are deliberately conservative (except the ADLC_AGENT self-check), while named printenv reads are allowed.

`advance --prove` runs proof selection only at build or verify; elsewhere it evaluates the ordinary stage gate. `land --rm` preserves the caller's cwd so the shared removal checks refuse calls from inside the session worktree; rerun it from the primary checkout after merging.

R66 card restores ask plain-language questions, challenge Brief/Decisions, separate material decision roles and inspect checkpoint diffs for scope/secrets. These are judgement instructions, not observed agent behaviour. Benchmark re-runs count commands a person or agent types identically across tools, excluding internal dispatch (R66); the independent re-run owns S1–S7 and cross-tool verdicts.

## 16. Extension points

What a third party can add without touching core (R49), and what needs a core PR:

| Point | How to extend | Core change? |
|---|---|---|
| Skill slots | Install any skill, set `slots.<name>`; the CLI checks its output contract (§7), never its method | No |
| Checks and profiles | Any argv in `verify.checks`, `profiles`, `rules`, `on_edit`, `land.ci` (CI jobs, preview deploys) | No |
| Runnable examples | `examples/wave`, `usage`, `browser-verify`, `latency`, `payback`; `--help`, offline tests, project-owned browser dependencies | No |
| HTML projection | `templates/report.html` deterministically projects rows or metrics; no scripts or agent report narrative | No |
| Gates and hooks as argv | `concurrency.gate`, `env.hooks.{create,ready,stop}`, `plan.validate`, `land.archive`, `machines.*.agent` | No |
| Policy | `risk` tags, `protect`, `human` gates, `roles` models and escalation | No |
| Intake sources and schedules | Whatever the host exposes (MCP, `gh`, files) plus the host's scheduler | No |
| Tools around adlc | Read `--json` envelopes and `status --metrics --json` raw facts; `x-*` keys in `adlc.yaml` are kept and ignored by adlc | No |
| Guides | Optional skill/file guidance with selectors and one-line summaries (§6–§7); no lifecycle or gate changes | No |
| Protected shell commands | Add substrings/`*` globs to `protect.commands`; wrappers/scripts/variables and hosts without hooks remain outside the guard | No |
| Tracker adapter | One file in `src/tracker/` plus one line in the `adapters` registry of `src/tracker/index.ts`. The contract is the `Tracker` type there: `list`, `invalid`, `get`, `write` (create or edit, with source dedupe), `split`, `done`, optional `closing`. Extend `MarkdownTracker` and override `readTickets` and `mutate` to keep the shared rules. Keys stay `t-<n>`; `tracker.kind` and `init --tracker` accept any registered name | Yes (adapter file) |
| Ticket metadata | Scalar-only `x-*` frontmatter keys (markdown) or text `x-<name>: <value>` body lines (GitHub) are kept and ignored by adlc; lists/maps refuse in markdown, GitHub values are literal text (ADR 0024 clarification of R58) | No |
| Agent host adapter | A generator in `host.ts` for that host's hooks, agents and skill path, after a conformance run of the §7 hook contract | Yes |
| Config schema | `version` is the schema major; adlc refuses others (exit 2). No migration exists in v1; a migration and CHANGELOG note are deferred until schema v2 (ADR 0024); `doctor --fix` currently regenerates owned files only | Yes (release) |
| Plugins | None: no plugin loader, no runtime code loading. Extension is configuration, argv and skills; code is a PR | — |

## Decision log

- [ADR 0001: M0 toolchain spike](../adr/0001-toolchain.md)
- [ADR 0002: M1 input and milestone boundaries](../adr/0002-m1-contract-boundaries.md)
- [ADR 0003: Preserve mandatory M1 gates during scope changes](../adr/0003-m1-review-fixes.md)
- [ADR 0004: M2 module tripwires](../adr/0004-m2-module-budgets.md)
- [ADR 0005: One build and shared snapshots per test run; every module capped](../adr/0005-fast-suite-and-guardrails.md)
- [ADR 0006: 4,600 runtime lines and independent module ownership](../adr/0006-total-budget-4600.md)
- [ADR 0007: Simplification pass; module caps follow the measured size](../adr/0007-simplification-pass.md)
- [ADR 0008: Safe sync, recovery and admission](../adr/0008-m2-protocol-recovery.md)
- [ADR 0009: M3 review records, hook latency and measured module ceilings](../adr/0009-m3-agents-review.md)
- [ADR 0010: M4 as built: land, the GitHub tracker and their caps](../adr/0010-m4-land-and-github.md)
- [ADR 0011: M5 environments and remote handoff](../adr/0011-m5-environments-and-remote.md)
- [ADR 0012: M3–M5 integration and TEMPORARY source ceiling](../adr/0012-integration-m3-m5.md)
- [ADR 0013](../adr/0013-guides-and-round5-features.md): guides and the round-5 features.
- [ADR 0014](../adr/0014-m3-fix-pass.md): M3 fix pass, host receipts and bootstrap commits.
- [ADR 0015](../adr/0015-m4-fix-pass.md): M4 fix pass: merge integrity, the CI witness, one-file tracker adapters.
- [ADR 0016](../adr/0016-m5-fix-pass.md): M5 fix pass — data safety, remote handoff failures, hidden consoles.
- [ADR 0017](../adr/0017-suite-speed-2.md): Suite back under eight minutes; fast lane; console windows traced to `spawnDetached`.
- [ADR 0018](../adr/0018-integration-fix-passes.md): Integrate the M3, M4 and M5 fix passes.
- [ADR 0019](../adr/0019-simplification-pass-2.md): Simplification pass 2; the problem catalogue; caps follow the measured size.
- [ADR 0020](../adr/0020-fix-round-2.md): Whole-entry removal, precise hook rules and history-bound review.
- [ADR 0021](../adr/0021-guides-m6-build.md): guides, the round-5 items and M6 as built.
- [ADR 0022](../adr/0022-integration-m6-and-audit.md): Integrating M6 and completing the readiness audit.
- [ADR 0023](../adr/0023-final-fix-and-trim.md): Final fix-and-trim pass: M6 review fixes, readiness receipts and port reservations, 5,100 cap.

- [ADR 0024](../adr/0024-closing-pass.md): traceability closing pass, proof identity, evidence decoding and honest scope.
- [ADR 0025](../adr/0025-hook-normalisation.md): hook continuation joining, program matching by basename past wrappers, REST and GraphQL merges denied.

- [ADR 0029](../adr/0029-final-sign-off-fixes.md): final sign-off guard, history-binding and recovery fixes.

- [ADR 0032](../adr/0032-parity-pass-build.md): parity, batched usability, R66 cards and measured budgets.

- [ADR 0033](../adr/0033-r62-hardening.md): signed-approval hardening and permanent baseline checks.
