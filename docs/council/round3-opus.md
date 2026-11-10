# Council round 3: Opus lean audit of DESIGN.md

Author: Opus 5.5 (fresh reviewer, no stake in the design). Inputs: `docs/wiki/brief.md`, director rulings
R1–R24, `.claude/skills/ponytail/SKILL.md` (ultra), `docs/design/DESIGN.md` (all 700 lines), comparative report
§§3–5. Section refs (§n) are to DESIGN.md. A ruling is challenged only where a concrete failure is shown.

## Findings

| ID | Sev | § | Problem (one line) | Smallest spec change |
|---|---|---|---|---|
| L1 | blocker | §9 land, §4 approve | Every land-stage write (`pr:` record, `awaiting-human(merge)`, `approve`) is a commit on the PR head, so the head moves after CI and `--match-head-commit` never matches | After `gh pr create`, nothing is written to `adlc/<key>`; PR and merge-wait are derived |
| L2 | blocker | §5, §12 M1 | "stdin is not a TTY → refuse" makes `approve` impossible in e2e (piped stdin), so `loop.xs-to-build` cannot pass; also refuses real humans in Git Bash/mintty and IDE terminals | Delete the TTY condition; keep `ADLC_AGENT=1` (session-wide settings `env`) + deny hook |
| L3 | blocker | §7, §6, §9 CI | Hooks call `node_modules/adlc/dist/cli.js`: absent in non-Node repos, in fresh worktrees before `npm ci`, and in the adlc repo itself. A failing hook command does not block in Claude Code, so guards go silently off | Call `adlc` from PATH; pin an exact version in `adlc.yaml`; CI installs that version from base |
| L4 | blocker | §3 Commit vs §4 approve | Commit refuses unless the clone is holder, yet `approve`/`drop`/`take --steal` must run from the human's clone, which may have no worktree on `adlc/<key>`. M2 test `approve.from-other-clone…` cannot pass as written | One plumbing write primitive (temp index); human-only commands exempt from the holder check |
| L5 | major | §4 task loop, §9 | Loop order "code → proof → tick → checkpoint" yields only diagnostic runs (dirty tree), and ticking `tasks.md` after proof invalidates every row | Reorder: test → code → tick → checkpoint → proof |
| L6 | major | §7 hooks | Deny hook matches `Bash` only; Claude Code on Windows also has a `PowerShell` tool, so `git push --force` passes. The `sh -c` tokeniser is costly and still incomplete | Add `PowerShell` to the matcher; replace the tokeniser with fail-closed regexes over the raw string |
| L7 | major | §1 claim, §5 `next` | Claim is per clone, not per chat: two chats in one clone both get "my session t-3" from `next` and drive it at once. Worktree outside the repo also sits outside `CLAUDE_PROJECT_DIR`, so builder edits prompt or are denied | The session key comes from cwd (`adlc/<key>` branch); one chat per worktree, launched in it |
| L8 | major | §5 `status`, R10, req 7 | Triage is gestured at: "ranking (§4)" points to nothing, `slots.triage: null`, no duplicate, overlap or size preflight (ADOPT #61), no per-session progress | Define ranking and columns; `start` requires a sized ticket; `triage: builtin` + card |
| L9 | major | §6 slots, §10 | Defaults name the owner's private skills (`research`, `grilling`, `tdd`, `code-review`), so a fresh user's first `doctor` fails required slots | `init` writes `builtin` for every slot that does not resolve; `builtin` always satisfies |
| L10 | major | §11 budgets | Estimates are not credible: stages ~650, setup ~450, host ~400, tracker ~350; checkpoint, secret scanner, `next` and help text are unbudgeted. Realistic total 4,300–4,700 > 4,000 cap | Take cuts L11–L14 (~600 lines); re-estimate at M1 end |
| L11 | major | §7 git hooks | Git hooks + nonce are forgeable (§15 admits it); `pre-push` blocks humans' own pushes to main; adds hooksPath chaining and `sh` on Windows | Delete git hooks, nonce, doctor #14, `hook` git events, `templates/git-hook.sh` |
| L12 | major | §6 config | Many keys have no need to exist (list below) | Delete or fold 11 keys |
| L13 | major | §2 session file | One fact has several homes: size ×3, scope ×2, `tasks`, `risk`, `waits` (derivable), `title`/`kind` (copied), env receipt vs `.adlc.env`, clone-id file vs git config | Delete the duplicates (list below) |
| L14 | major | §11 layers | `claim` (L3) calls `env` (L4) for `start/take --env`; `host` (L5) runs checkpoint (`PreCompact`) and `next`; `start`'s cap count needs `status` | "Import only lower layers"; delete `--env` flags and `PreCompact`; command-calling hooks go through `cli` |
| L15 | major | §3, §9, R6 | Branch lifetime after merge is undefined: merged sessions keep `claim.holder`, so `max_live_sessions` never frees; deleting the branch after squash erases R6's attempt log | Never delete `adlc/<key>`; live = holder ≠ null ∧ key absent on `origin/<default>` |
| L16 | major | §9 review, §7 | "Reviewer model ≠ builder model" cannot be implemented: no builder model is recorded, and attestation yields `agent_type`, not a model | Gate on attested `agent_type == adlc-reviewer`; doctor checks the role models differ |
| L17 | major | §4 plan | Risk is "recomputed at each gate" from the diff, but at plan there is no diff. Matching risk globs against Scope globs is glob∩glob, which is undefined | Risk evaluated on the real diff only; a risk tag adds its human gate at verify |
| L18 | major | §5, §6, §8 naming | "host" means two things: agent host (Claude/Codex/T3, `host.ts`, doctor #7) and machine (`env.hosts`, `--to`, proof `host`, `adlc.host`). The glossary defines neither | Rename the machine sense to `machine` everywhere |
| L19 | major | §13 dogfood | Dogfooding on the markdown tracker locks out outside contributors and leaves the github adapter stub-only. "Share of sessions that fixed adlc" is 100% in this repo | Use `tracker: github` for this repo; repair share = sessions labelled `factory-repair` |
| L20 | minor | §5 CLI | `ticket ls/show` and `env ls` duplicate `status`; `--env` flags duplicate `env up`; `doctor --hosts` should be automatic; exit 6 duplicates 3 | Fold; 20 commands → 20 verbs with 5 fewer surfaces |
| L21 | minor | §9 review | ADOPT #155 (review axes) and #160 (preference cannot block) were dropped without a ruling | Finding gets optional `axis`; blocker/major require `impact` |
| L22 | minor | §9 land | ADOPT #184 / #144: `land --wait` is unbounded and the `gh` JSON is not validated | `--watch` is bounded to 30 min, then exits 3 with the same NEXT; zod-parse `gh --json` |
| L23 | minor | cards | ADOPT #83 (glossary/ADR) and #175 (test-placement ladder) appear in no card | One line each in the grill and build cards |
| L24 | minor | §2 github | `split` edits the parent issue body (`blocked-by:` line), so `ticket.rev` drifts → spurious `scope-change` | Hash excludes the `blocked-by:` line |
| L25 | minor | §6 `env.root` | `../{repo}@{key}`: `@` in paths trips some resolvers (scoped-package parsing) | `../{repo}.wt/{key}` |
| L26 | minor | §12 tests | M1 lacks tests for most refusals it ships | Add the listed tests |
| L27 | minor | §12 M0 | Spike misses npm name availability, `vp` maturity, `--provenance` permissions | Add to M0 checklist |
| L28 | minor | §10, §13 | README quickstart lands only at M6; CLI help has no single source; card evals never run | README at M1; help from the §5 table; nightly opt-in eval job |

Count: 4 blocker, 15 major, 9 minor.

## Details

**L1 — land rewrites its own pinned head.** §9 step 4 "Record `pr: {number, head}`" is a state write, and §3 says
every state write is a commit, published. The recorded head is therefore never the branch head. Step 6 writes
`awaiting-human(merge)` (another commit). `approve` at merge (§4 table) is a commit, then "performs the pinned merge".
Each commit pushes a new PR head and restarts CI; `--match-head-commit <pr.head>` fails or loops. Change: once the PR
exists, `land` and `approve` never commit to `adlc/<key>`. The PR number comes from `gh pr view adlc/<key> --json
number,headRefOid`. The merge-wait is derived as "stage land ∧ PR open ∧ CI green ∧ merge ∈ human gates". `status`
treats the session file on `origin/<default>` (which stays `stage: land`) as done. Delete the `pr` field.

**L2 — TTY rule.** `process.stdin.isTTY` is false for every `spawn` in the e2e suite and for node under mintty.
Testing it would need a native pty dependency (R3 forbids one). Sol (round 2) already showed a TTY is not identity.
Also make explicit that `ADLC_AGENT=1` goes in the **top-level** `env` of `.claude/settings.json`, which reaches the
Bash tool, not a hook-scoped env. Approval integrity remains what §15 already says it is: deny hook, visible commit,
CI, human merge.

**L3 — hook binary path.** The fix is three lines of spec: (a) hooks run `adlc hook <event>` from PATH
(`npm i -g adlc@<v>`); (b) `adlc.yaml` `requires: 1.4.2` (exact; doctor #4 compares it); (c) `templates/ci.yml`
reads that version from the base branch's `adlc.yaml` and runs `npx -y adlc@<v> doctor --ci`. The schema comment
uses a pinned jsdelivr URL. Dogfood uses the last released `adlc`, never `dist/`, so a candidate cannot run its own
guards (ADOPT #268).

**L4 — writes from a non-holder or worktree-less clone.** Spec one primitive in `git.ts`:
`writeFile(ref, path, text, expectTip)`. It is `GIT_INDEX_FILE=tmp git read-tree <tip>` → `update-index --cacheinfo`
→ `write-tree` → `commit-tree -p <tip>` with trailers → push `<sha>:<ref>`, refused if the tip moved. It serves the
ticket branch (deletes `<common>/adlc/tickets-wt`, a worktree inside `.git`), human-only commands from any clone
(exempt from the holder check, fenced by `expectTip`), and holder writes. After a holder write, run
`git checkout <sha> -- <session file>` so the worktree's index matches. This also fixes a silent bug: `git add file &&
git commit` sweeps up anything the agent had staged.

**L5 — task loop order.** §4 subloop 1 should read: "next unchecked task → test → code → tick → `checkpoint` per task
group → `proof`." Per-task proofs before checkpoint are diagnostic only (§9), which is fine for red/green, and the
card should say so. Gate rows come after the last checkpoint.

**L6 — deny hook surface.** Matcher: `Bash|PowerShell|Edit|Write|MultiEdit|NotebookEdit`. A raw-string regex set
(e.g. `\bgit\b.*\bpush\b.*(--force|-f\b|\s\+)`, `--no-verify`, `\badlc\s+(approve|drop)\b`, `take\s+--steal`,
`ADLC_AGENT=`) denies false positives instead of letting bypasses through. Fail-closed is the stated goal, so a
quoted false positive is acceptable. This deletes the recursive tokeniser (~80 lines).

**L7 — chat ↔ session binding.** Rules: (1) `next` with no key infers it from cwd's branch `adlc/<key>`. Outside a
session worktree it never returns a session held by this clone. It returns only ready tickets and released sessions.
(2) `start` and `take` end with `NEXT: cd <worktree> && claude` (per host). (3) SessionStart reads the key from cwd.
This also keeps edits inside the host's project dir without widening `additionalDirectories` (R20 unchanged).

**L8 — triage, concretely.**
- Ticket rank: unblocked first, then priority, then number of tickets it unblocks, then age.
- Session rank: `awaiting-human` (oldest wait) > `stuck` > running by time in stage.
- Status columns: `key stage state holder tasks x/y repair n/cap wait-age`.
- Preflight warnings printed by `status` and `start`: open tickets with title-token Jaccard ≥ 0.6 (duplicate),
  shared labels/scope with a live session (overlap), missing `size`.
- `start` refuses a ticket with no `size`. That makes triage a real, checkable step (R10).
- `slots.triage: builtin` with an 8th card (≤40 lines, prose budget fine).

**L9 — first-run slots.** At `init`, every slot whose default does not resolve on a detected host is written as
`builtin`, with a comment naming the suggested skill. Doctor #7 then never fails on a fresh repo. Swapping a skill in
stays one line (R18).

**L10 — budget realism.**
- `stages.ts` 420 must hold 7 gate sets, advance, regress, split, the 7-row approve table, rounds and `next`.
- `setup.ts` 260 must hold init detection plus 20 doctor checks, each with a fix line (~10 lines each), branch
  protection via `gh api`, and skill resolution across 6 locations including plugins.
- `host.ts` 280 must hold the tokeniser, attestation, settings merge, skill/agent/Codex generation.
- `checkpoint` (scope + builtin secret scanner) has no row at all.
- With L6, L11, L12, L13, L14 and L20 the cap is reachable. Without them, expect a budget-raise ADR in M3, which is
  what F's ADR 0106 history warns against.

**L11 — git hooks.** What they add over the Claude deny hook, CI `doctor --ci` and branch protection is a forgeable
nonce. They also break the solo developer who pushes to main. Codex v1 is already CLI-guarded only (§15). Delete;
update §15's first row.

**L12 — config deletions.**
- `features.worktrees`: always use a worktree; in-place mode is a second code path.
- `features.envs`: implied by non-empty `env.hooks`; ports are always allocated.
- `features.remote`: implied by `machines.<m>.ssh`.
- `mode` + `modes`: replace with `human: [merge]` and `start --human plan,verify`.
- `roles.coordinator`: the main session, which adlc cannot pin.
- `distinct_from`: a fixed rule (L16).
- `checkpoint.secret_scan: builtin`: an owned scanner reinvents gitleaks (req 6). Use an argv `secret_scan: []`,
  which init fills with `gitleaks protect --staged` when found.
- `checkpoint.max_file_kb`: hosting already rejects huge files.
- `version`: `requires` already governs.
- `env.port_span`: fixed at 10.
- `land.without_gh: stop`: keep only `ff-push`.
- Rename `rounds.repair` (a cap) to `rounds.cap`; the session's `rounds.repair` is a count.

**L13 — session-file fields to delete.**
- `size`: lives in the Brief's `Size:` line.
- `tasks`: from `plan.tasks`.
- `risk` and `waits`: derived from the diff and gate timestamps (R23).
- `title` and `kind`: from the tracker, with the evidence rule read at start into `ticket.kind`.
- `want`: the `## Handoff` note names the target. `--for` is cut; `--to` remains.
- Scope moves to frontmatter only (drop it from `## Plan`).
- Delete `<common>/adlc/env/<key>.yaml` (read `.adlc.env` via `git worktree list`).
- Clone id moves to `git config adlc.id`.

**L15 — after merge.** Define it: `land` never deletes `adlc/<key>`. "Live" = `claim.holder ≠ null` and the key is
absent from `git ls-tree origin/<default> .adlc/sessions/`. That is one call for all keys, which also serves
`perf.status-100-branches`.

**L16 — reviewer independence.** The attested `agent_type` is `adlc-reviewer` whose generated frontmatter pins
`reviewer.models[0]`. Doctor #10 already checks reviewer and builder rung-0 models differ. Runtime model comparison
needs data nobody records; delete it from §9 and §4's verify J-gate text.

**L17 — risk at plan.** Keep the plan cold read for m/l. A touched risk tag (on the real diff at build/verify) adds its
`human` gate at verify. Config `risk.<tag>.human` then only allows `[verify, merge]`. This removes glob∩glob.

**L18 — naming table.** `env.hosts` → `machines`; `--to <machine>`; proof row `host` → `machine`;
`git config adlc.host` → `adlc.machine`; `doctor --hosts` → automatic. Keep "host" = agent host and add both to the
glossary. Also `land --wait` → `--watch` (matches `gh`; `wait` is already a command, a field and a stop). Also define
the undefined `session at` in §3 Checkpoint (use `claim.at`).

**L20 — CLI surface.** `status` absorbs `ticket ls --ready`, `ticket show`, `env ls`. `ticket` keeps `new|edit`. Exit 6
becomes exit 3 with problem `proof.none`; the agent action is identical ("human adds a check" is a problem fix line).
Nothing else folds without merging distinct authorities: `approve`, `drop` and `take --steal` are human-only;
`advance` and `review` take different inputs. 20 verbs is near minimal; the waste is in sub-surfaces.

**L21.** Finding schema `{id?, sev, axis?: spec|standards|simplicity|security, title, cite, impact?}`. The CLI refuses
a blocker/major without `impact` (a concrete consequence), which is ADOPT #160's rule in one predicate.

**L26 — missing M1 tests.** `checkpoint.out-of-scope-exit-8`, `checkpoint.secret-exit-8`,
`regress.material-clears-later-gates`, `regress.office-hours-clears-brief-hash`, `gather.cite-out-of-range-refused`,
`grill.intent-without-H-refused`, `plan.ac-uncovered-refused`, `json.every-nonzero-exit-has-next-cmd` (table-driven
over every refusal), unit tests for each `contracts.ts` parser.

**L27 — M0 additions.** `npm view adlc` (name free, else pick now: it is in every path and hook); `vp pack` emits a
working shebang bin with zod/yaml bundled; release job has `id-token: write`; Node 26 in matrix exists at spike time.
`spike.expect-absent-push` on GitHub needs a scratch repo; record it in the ADR as manual.

### Buildability questions (recommended answers)

| Q | Question | Recommended answer |
|---|---|---|
| Q1 | Does `advance` at stage land run land? | No; it exits 3 with `NEXT: adlc land <key>` |
| Q2 | Does the plan cold-read share the verify repair counter? | Separate `rounds.plan`, same cap |
| Q3 | A grill frontier has 3 intent questions; one `wait -q` each? | `-q` repeatable; `approve -m` repeatable, one `H<n>` per answer in order |
| Q4 | Can a dropped ticket be restarted? | No; dropped is terminal. File a new ticket (`--blocked-by` none). `--defer` is the resumable path |
| Q5 | §9 "runs the argv … on `origin/<default>`" | The config comes from `origin/<default>`; the argv runs in the session worktree at HEAD |
| Q6 | Which module owns `next`? | `stages.ts` (next action = first failing gate predicate's fix) |
| Q7 | How does `status` read 100 sessions? | One `git fetch origin +refs/heads/adlc/*:refs/remotes/origin/adlc/*`, then one `git cat-file --batch` |
| Q8 | Where do no-gh land proof rows go? | Nowhere; the scratch-merge run gates the push and is printed (no write after merge, as L1) |
| Q9 | CI `doctor --ci` when base has no `adlc.yaml` yet? | Pass with a notice; session checks start once base has config |
| Q10 | "Review at current candidate"? | `review.sha` fresh by the same rule as proof (only session-file commits since) |
| Q11 | Gather cites resolve at which HEAD? | Session worktree HEAD (= base before build) |
| Q12 | Lock "pid start-time" on Windows? | Drop start-time; stale = pid dead (`process.kill(pid, 0)`) or mtime > 10 min |
| Q13 | Generated-file drift "by hash" — stored where? | Nowhere: regenerate in memory and compare |
| Q14 | Remote agent log `.adlc-agent.log` lives in the worktree | Move to `<common>/adlc/logs/<key>/agent.log`; otherwise the tree is dirty and every proof on B is diagnostic, so "final test on B" can never record |
| Q15 | Remote `claude -p` without a permission mode stalls on tool prompts | The example `agent` argv includes `--permission-mode acceptEdits` (or host equivalent); doctor warns when absent |

Q14 is a real defect in the req-5 headline path; it is listed here only because the fix is one path.

### Requirements coverage verdict (brief 1–16)

| # | Met? | Note |
|---|---|---|
| 1 Guards/gates | Yes | §4 D/J/H with validators; weakened by L6 on Windows |
| 2 Mandatory stages | Yes | Fixed order, depth by size |
| 3 Many sessions/tickets | Partly | Branch-per-session is sound; per-chat binding missing (L7); live count broken after merge (L15) |
| 4 Checkpoint/sync/split machines | Yes after L4 | Plumbing writes make cross-clone approve work |
| 5 Parallel envs, remote subagent | Partly | Mechanism exists; Q14 dirty-tree bug and Q15 permission stall break the remote path as written |
| 6 Extensible, no reinvention | Mostly | Builtin secret scanner is reinvention (L12) |
| 7 Triage, progress, subloops | Partly | Subloops concrete (after L5); triage and progress gestured (L8) |
| 8 Context-appropriate verification | Yes | Path rules ∪ plan checks, fallback, machine labels |
| 9 Best of both | Partly | ADOPT #61, #83, #155, #160, #175, #184 dropped without a ruling (L8, L21–L23) |
| 10 Lean | Not yet | Budget will not hold without cuts (L10) |
| 11 Formats | Yes | |
| 12 Structured CLI | Yes | Envelope + exit table + next.cmd; help needs one source (L28) |
| 13 Swappable skills via one config | Yes | Plan swap touches 4 keys; acceptable, documented |
| 14 Onboarding | Partly | Fresh-user doctor fails (L9); hooks break off-Node (L3); git hook blocks main pushes (L11) |
| 15 Self-development | Mostly | Strong test/CI plan; dogfood tracker choice weak (L19) |
| 16 Stack | Yes | M0 + fallback |

## What is already right

- Branch-per-session with expect-absent push as the claim and epoch fencing. There is no shared write ref and no TTL.
  This is the right distributed design and it is small.
- The exit table + `next.cmd` invariant, and refusal-with-remedy, are the main agent interface.
- Proof runs only named argv, with SHA-based freshness, "no checks = exit, never pass", and machine labels that turn
  "final test on B" into a gate.
- Fixed stages with depth by size, and slots checked by output contract, not method.
- Gates read config from `origin/<default>`, so a branch cannot loosen its own policy.
- E2E against real bare repos + PATH stubs, Windows in the matrix, packed-bin smoke: the right test architecture.
  No clock or filesystem seams are needed; mtimes and fixtures cover it.
- No daemon, no runner. §15 is honest about forgeability.

## Verdict

**Build after fixes.** The four blockers are local spec edits (L1 removes writes, L2 removes a condition, L3 changes
a path and pins a version, L4 adds one primitive and deletes the tickets worktree); none needs a redesign. Apply
L5–L19 in the same pass: most are deletions, and they are what makes the 4,000-line cap real.
