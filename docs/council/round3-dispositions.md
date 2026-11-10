# Round 3 dispositions

Date: 2026-11-11. Author: design sub-agent, under the director's [round-3 rulings](../wiki/decisions/2026-11-11-director-rulings.md#rulings-after-round-3-grilling-2026-11-11).
Inputs: [Sol (protocol)](round3-sol.md), [Spark (gate cheating)](round3-spark.md), [Opus (lean audit)](round3-opus.md).
Spec: [DESIGN.md](../design/DESIGN.md).

Dispositions: **fixed** (spec changed to close it), **deleted mechanism** (closed by removing the mechanism that
failed), **known limit** (listed in DESIGN §15), **rejected** (not changed; reason given).

**Totals: 60 findings. Fixed 49, deleted mechanism 10, known limit 1, rejected 0.** No finding was rejected; five
proposed fixes were replaced by a different, smaller or ruled fix (see "Proposed fixes not taken").

## Sol: protocol (P1–P14)

| ID | Sev | Gist | Disposition | DESIGN § |
|---|---|---|---|---|
| P1 | blocker | `git worktree remove` on a "clean" tree deletes ignored databases | fixed: `env down` runs only `stop`; `--rm` refuses any untracked/ignored file not in `env.disposable`, no `--force` unless a human adds it | §6 `env.disposable`, §8 |
| P2 | blocker | Proof records HEAD after the run, certifying code it never tested | fixed: clean tree and identical HEAD before and after; row bound to that SHA; else diagnostic | §1 Proof, §9 Recording |
| P3 | major | State-only commits sweep up the agent's staged files | fixed: temp-index plumbing write commits only the session file | §3 Writes |
| P4 | major | PR receipt, merge wait and approval commits move the head CI witnessed | deleted mechanism: `pr` field removed; no writes while a PR is open; merge pin read live from `gh` | §3 Publish, §4 stop enum, §9 Land |
| P5 | major | Universal holder guard forbids take and cross-clone approve | fixed: holder writes vs push-first writes; approve/drop exempt, fenced by the fast-forward push | §3 Writes |
| P6 | major | Failed handoff leaves a local release that resume then publishes | fixed: push-first release (local ref moves only on acceptance); take reclassifies after sync-in | §3 Handoff, Take, Sync-in step 5 |
| P7 | major | Ticket retry never replays on the new tip; shared tickets index | fixed: `lock/tickets`, re-apply request on fetched tip, renumber only new tickets, edits keep key and refuse on conflict; tickets worktree deleted | §2, §3 Writes |
| P8 | major | Split has no idempotent recovery across refs/services | fixed: tracker-only split, one commit (markdown), children reused on rerun, parent block derived | §4 Split |
| P9 | major | Land changes the candidate (archive, base merge) after final proof/review | fixed: integrate first; a product-changing base merge returns to verify; archive idempotent; `openspec/**` exempt from freshness | §9 Land steps 1–3, Freshness |
| P10 | major | Squash + branch auto-delete loses the attempt log | fixed: `adlc/<key>` never deleted; doctor warns on host auto-delete | §2, §9 step 7, §10 #15, §15 |
| P11 | major | `COMPOSE_PROJECT_NAME` collides across repos | fixed: suffix with hash of canonical `<common>` | §8 step 3 |
| P12 | major | 10-minute lock age evicts a live writer | fixed: stale only when pid dead; release by token | §3 Lock, §15 |
| P13 | minor | `<common>` relative vs absolute | fixed: `--path-format=absolute`, canonicalised once | §1 |
| P14 | minor | Writable root still fails Windows path limit | fixed: doctor long-path check, short default root, `env.windows-long-root` test; child-tool remainder in §15 | §6 `env.root`, §10 #13, §12 M5, §15 |

## Spark: gate cheating (G1–G18)

| ID | Sev | Gist | Disposition | DESIGN § |
|---|---|---|---|---|
| G1 | blocker | Change ticket lands with zero product diff | fixed: build (and so verify/land) gate requires product paths ≠ ∅ for `change` | §1 Product paths, §4 build |
| G2 | blocker | Regress resets or evades the repair cap | fixed: monotonic `rounds.repair`/`rounds.plan`; narrow regress counts; nothing resets | §4 Subloops, Regress |
| G3 | major | `Scope: **` voids scope | fixed: root-covering globs refused; each needs a literal segment | §4 plan, §7 contracts |
| G4 | major | Tasks rewritten mid-build | fixed: after plan, tasks file may differ only by box flips | §4 build |
| G5 | major | Plain `git commit` skips secret scan and size cap | deleted mechanism: owned scanner, size cap and `checkpoint` command removed; secrets is a configured check in every profile and CI | §1, §5, §6 `verify.checks.secrets`, §15 |
| G6 | major | Self-review passes independence | fixed: `roles.reviewer.attest: hook` refuses `attested: self`; Codex-only repos set `self` | §6, §9 Review bar |
| G7 | major | Findings closed with no code change | fixed: `closed` needs the cited path changed since the finding's `sha`; `withdrawn` needs a reason and goes in the PR body | §2, §7, §9 Review bar |
| G8 | major | `git config adlc.host box` fakes a Linux row | fixed: rows record `platform`; platform labels must agree; deny hook blocks `git config adlc.` | §9 Freshness, §7 hooks |
| G9 | major | `Size: xs` for large work thins every stage | fixed: per-size product file/line budget at build; over → material regress to office hours | §4 Size budget |
| G10 | major | m/l interview unenforced | fixed: m/l Brief cites ≥1 `H<n>` | §4 office-hours |
| G11 | major | Agent edits away `blocked_by` | fixed: removing a blocker is human-only (exit 8) | §2 ticket, §5 `ticket` |
| G12 | major | `core.hooksPath` bypasses git hooks | known limit: the git hooks are deleted (L11); session-file forgery by raw shell stays listed | §7, §15 row 1 |
| G13 | minor | Proof-on-dirty loop; diagnostics counted as reds | fixed: diagnostic NEXT is `git commit` then proof; never a red | §4 task loop, §9 Recording |
| G14 | minor | Findings contract cannot fit a 3–6 line example | fixed: exit 2 for `--input` carries the full expected shape | §5 Rules, §7 cards |
| G15 | minor | One wait per intent question; `--human` undefined | fixed: repeatable `-q`/`-m`; `--human` row and merge packet defined | §4 Triage/Ranking, stop enum, §5 |
| G16 | minor | Kind flip not in `ticket.rev` | fixed: rev hashes title+kind+body | §2 session file |
| G17 | minor | `ADLC_AGENT=1` was hook-scoped, never reached agent shells | fixed: top-level settings `env`; TTY rule dropped by ruling | §5, §7 Hooks |
| G18 | minor | Shared cold-read/repair counter; `advance` at land undefined | fixed: separate `rounds.plan`; `advance` at land → exit 3 NEXT `land` | §2, §4 |

## Opus: lean audit (L1–L28)

| ID | Sev | Gist | Disposition | DESIGN § |
|---|---|---|---|---|
| L1 | blocker | Land-stage writes move the pinned head | deleted mechanism: no writes once a PR is open; PR and merge wait derived from `gh` | §3, §4, §9 |
| L2 | blocker | TTY rule breaks e2e and real terminals | deleted mechanism: TTY rule removed; `ADLC_AGENT=1` + deny hook, listed in §15 | §5, §15 |
| L3 | blocker | Hooks call `node_modules/.../cli.js`; missing binary silently disables guards | fixed: `adlc` from PATH, `requires` exact pin checked by every command, `\|\| exit 2` fails closed, CI installs the base's version | §6, §7 Hooks, §9 CI, §12 M0 |
| L4 | blocker | Non-holder clones cannot approve/drop | fixed: plumbing write primitive; human-only commands exempt from the holder check | §3 Writes |
| L5 | major | Task-loop order yields only diagnostic runs | fixed: test → code → tick → commit → proof | §4 Subloops |
| L6 | major | Deny hook misses the PowerShell tool; tokeniser costly | fixed: PowerShell in matcher; raw-string regexes replace the tokeniser | §7 Hooks |
| L7 | major | Claim per clone, not per chat; worktree outside project dir | fixed: key from cwd; one chat per worktree; start/take print `cd <worktree>` | §3 Start/Take, §5 `next`, §7 |
| L8 | major | Triage only gestured at | fixed: ranking, columns, preflight warnings, sized-ticket rule, builtin triage card | §4 Triage, §7 |
| L9 | major | Default slots name private skills; fresh doctor fails | fixed: init writes `builtin` for unresolved slots | §6 slots, §7, §10 |
| L10 | major | Module budgets not credible | fixed: cuts taken, per-module re-estimate totals 3,700 | §11 |
| L11 | major | Git hooks + nonce forgeable and block humans | deleted mechanism: git hooks, nonce, `git-hook.sh`, doctor check removed | §2, §7, §10, §11 |
| L12 | major | Config keys without need | deleted mechanism: `features.{worktrees,envs,remote}`, `mode`/`modes` (→ `human`), `roles.coordinator`, `distinct_from`, `checkpoint.*`, `version`, `port_span`, `without_gh`; `rounds.repair` → `rounds.cap` | §6 |
| L13 | major | One fact in several homes | deleted mechanism: session `size`, `tasks`, `risk`, `waits`, `title`, `kind` (→ `ticket.kind`), `want`, env receipt, clone-id file | §2 |
| L14 | major | Layer violations | deleted mechanism: `--env` flags and `PreCompact` removed; hooks return data to `cli` | §5, §7, §11 layers |
| L15 | major | Branch lifetime and live count after merge undefined | fixed: branch never deleted; live = holder ≠ null ∧ key absent on default | §2, §3 |
| L16 | major | Model comparison unimplementable | deleted mechanism: runtime model check removed; gate on attested `adlc-reviewer`; doctor compares rung-0 models | §9, §10 #9 |
| L17 | major | Risk at plan needs glob∩glob | fixed: risk on the real diff; tags add gates at verify | §4, §6 `risk` |
| L18 | major | "host" means two things | fixed: `machine`/`machines`, `adlc.machine`, proof `machine`; `--wait` → `--watch`; glossary rows | §1, §6, §8, §9 |
| L19 | major | Markdown dogfood tracker; meaningless repair share | fixed: github tracker from M4; `factory-repair` label share | §13 |
| L20 | minor | Duplicated CLI surfaces; exit 6 | deleted mechanism: `ticket ls/show`, `env ls` → `status`; `doctor --hosts` automatic; exit 6 retired | §5, §10 |
| L21 | minor | ADOPT #155/#160 dropped | fixed (restored): finding `axis`, `impact` required for blocker/major | §7, §9 |
| L22 | minor | ADOPT #184/#144 dropped | fixed (restored): `--watch` bounded to 30 min; `gh --json` zod-parsed | §2, §9 step 5 |
| L23 | minor | ADOPT #83/#175 in no card | fixed (restored): one line each in grill and build cards | §7 |
| L24 | minor | Split edits the issue body, drifting `ticket.rev` | fixed: rev excludes the `blocked-by:` line | §2 |
| L25 | minor | `@` in `env.root` | fixed: `../{repo}.wt/{key}` | §6 |
| L26 | minor | M1 lacks refusal tests | fixed: listed tests added | §12 M1 |
| L27 | minor | M0 misses name, `vp` bin, provenance | fixed: M0 checklist | §12 M0 |
| L28 | minor | README late; help unsourced; card evals never run | fixed: README at M1; help from the §5 table; nightly opt-in eval | §5, §12, §13 |

## Lean auditor's implementer questions (Q1–Q15)

All adopted as recommended except Q12.

| Q | Answer adopted | DESIGN § |
|---|---|---|
| Q1 | `advance` at land → exit 3, `NEXT: adlc land` | §4 |
| Q2 | Separate `rounds.plan`, same cap | §2, §4 |
| Q3 | Repeatable `-q` and `-m`; one `H<n>` per answer | §4, §5 |
| Q4 | Dropped is terminal | §2, §5 |
| Q5 | Config from `origin/<default>`; argv runs in the worktree at HEAD | §9 Recording |
| Q6 | `next` lives in `stages.ts` | §11 |
| Q7 | One fetch of `adlc/*` + one `cat-file --batch` | §11, §12 M2 |
| Q8 | No-gh land rows are printed, not recorded | §9 |
| Q9 | `doctor --ci` passes with a notice when base has no config | §9 CI |
| Q10 | Review freshness = proof rule on `review.sha` | §9 |
| Q11 | Gather cites resolve at worktree HEAD | §4 gather |
| Q12 | **Modified:** start-time dropped, but no mtime eviction: stale only when pid dead (Sol P12; data safety wins) | §3 Lock |
| Q13 | Drift = regenerate in memory and compare | §2, §10 #11 |
| Q14 | Remote agent log under `<common>/adlc/logs/<key>/` | §8 |
| Q15 | Example `agent` argv carries a permission mode; doctor warns | §6, §10 #14 |

## Proposed fixes not taken

| Source | Proposal | What was done instead, and why |
|---|---|---|
| G17 | Make the TTY check the primary fence | Ruling L2 dropped the TTY rule; the env is now session-wide instead |
| P2 | Run guarded checks in an immutable scratch checkout | Before/after guard per ruling; transient edits listed in §15 (smaller) |
| P10 | Require host auto-delete to be disabled | Doctor warns; adlc cannot enforce host settings, and the final file survives |
| G18 | `advance` at land exits 2 | Exit 3 per Q1: it is a precondition, not bad input |
| L12 | `checkpoint.secret_scan: []` argv | Ruling: no owned scanner key at all; secrets is an ordinary configured check |

## ADOPT features restored

The lean auditor showed six ADOPT features dropped without a ruling (#61, #83, #155, #160, #175, #184 with #144). All
were cheap (≤40 lines each) and are restored (L8, L21–L23). Nothing was added to the cut list for this reason.
