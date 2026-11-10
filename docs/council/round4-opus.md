# Council round 4: Opus (baseline B1–B37 as the floor)

Inputs: [baseline](../research/software-factory-baseline.md), [DESIGN.md](../design/DESIGN.md),
[director rulings](../wiki/decisions/2026-11-11-director-rulings.md), [comparative report §3](../research/comparative-report.md).
Rule I applied: the owner's instruction ("every factory capability must be met") outranks R12/R16/R23 and the cut list.
"Meets" means a deterministic check or an argv the CLI runs. A card sentence alone does not count. Estimates are in non-blank
lines: src = runtime TS (cap 4,000, spec 3,700); prose = shipped agent prose (cap 900, spec 455).

## 1. Votes on every non-MET item and C1–C5

| Item | Vote: exact mechanism | Why it meets the requirement, and why this is the leanest form | src | prose | Reuses |
|---|---|---|---|---|---|
| **B1** intake | New slot `slots.intake: builtin` and `cards/intake.md` (≤25 lines). Config `intake: { sources: ["<free-text hint>", …] }` is passed to the card packet as hints. adlc never executes it. The card says: pull with whatever the host exposes (MCP, `gh`, files); for each real item run `adlc ticket new --source <url> --label needs-review`. **Scheduling is delegated** to the host scheduler (Claude routine, cron, CI `schedule:` running the host CLI), with one README recipe. No `since:` state: B2's source dedupe makes reruns idempotent, so pulling overlapping windows is harmless. "Human reviews intake at first" = `needs-review` keeps the ticket out of `--ready`, and removing that label is human-only | Pull, filter, write and schedule all happen with no daemon and no per-source code. Making the run idempotent removes the cursor state entirely | 6 | 25 | slot table, `next --card` packet, human-only field guard used for blocker removal |
| **B2** dedupe by source | Frontmatter `sources: [url]` (GitHub: `source:` body lines). `ticket new --source U` when an open ticket already lists U → exit 0, `data.merged_into: <k>`, no write. A duplicate from a *different* link: the agent runs `ticket edit <k> --add-source U` | An exact key match is deterministic and is the reference's own "rule into code" example. It is a no-op success, not a refusal, so the intake loop never stalls | 15 | 0 | adapter `new`/`edit`, push-first ticket write |
| **B4** template | Ticket frontmatter adds `sources`, `files: [globs]` (each glob needs a literal segment, the same rule as `scope`) and `priority: 0..3` (zod, shown as `P0..P3`). `ticket new` without `--body` writes a fixed skeleton constant: `## Problem`, `## Outcome`, `## Out of scope`, `## Verification`. "Touches same files as" is derived from `files` overlap, never stored | Every template field gets a home. Dependencies are derived, following one-fact-one-home | 14 | 0 | `contracts.ts` scope-glob validator, GitHub `p0..p3` labels |
| **B5** criteria before work | `start` and `status --ready` require a non-empty `## Verification` on every ticket, all kinds (an evidence ticket's verification is its question). A missing one → exit 3, `NEXT: adlc ticket edit <k> --body -`. `status --human` lists these as "not ready: no verification". The office-hours card seeds the Brief ACs from it | "Sent back" becomes a refusal with a next command before any worktree or claim exists | 10 | 3 | start precondition list, `--human` rows |
| **B6** parallel only when safe | **Refuse, do not warn** (see C1). `start` exit 3 when the ticket's `files` intersect a live session's `scope` (or its ticket `files` before plan), or when both touch paths in the same `risk` tag. That second test is the "shared contract" rule: projects tag schema/API/config paths as risk. Intersection = literal-prefix comparison of globs (every glob has a literal segment), so it is conservative and needs no glob engine. If any session is live, a ticket with no `files` is refused: unknown is not free | The reference's own example is "refuse to start the second worker". A warning does not satisfy "only when" | 22 | 3 (triage card: fill `files`, `solo`) | `scope` globs, `risk` paths, live-session query, exit 3 |
| **B7** runs alone | Label `solo`. `start` refuses a `solo` ticket while any session is live, and refuses any ticket while a `solo` session is live | One label, no new key | 4 | 1 | same check as B6 |
| **B8** P0 first, preempt | Ranking key becomes (P0 first, number unblocked desc, priority, age). If `start` of a P0 hits the cap, the exit 3 carries `NEXT: adlc handoff <lowest-priority running key> -m "yield to P0"` | Handoff is the existing pause. The worker's next command sees `holder: null` and stops (exit 5), so the pause is enforced by the fence, not by asking | 8 | 0 | `status.ts` sort, `handoff`, sync-in step 5 |
| **B12** usage check | `concurrency.gate: [argv]`. `start` runs it once: exit 0 = capacity; non-zero = exit 7 (retryable, i.e. "queued", not a ticket failure) with its stderr tail. Doctor check 8 warns when it is unset. adlc reads, stores and counts no usage data | The requirement is met by delegating to any usage tool. It is not a token budget because adlc measures nothing (C2b) | 12 | 0 | `proc.ts`, exit 7 semantics |
| **B13** orchestrator role | `cards/orchestrate.md` (≤30 lines), printed by `adlc next --card` with no key outside a worktree, which is next's existing "outside a session" branch. Loop: `status --ready --json` → `start <k> --spawn` → re-read `status`. **`start --spawn`** runs `machines.<this>.agent` argv (nohup, log under `<common>/adlc/logs/<key>/agent.log`) in the new worktree, through **the same function** as `handoff --to` remote spawn | Real delegation on any host with a CLI. The worker's report-back is the session's derived state (gates, proof, findings), so the orchestrator reads facts, not prose | 6 (spawn code exists) | 30 + SKILL 3 | env.ts spawn, `machines.*.agent`, `status --json` |
| **B14** orchestrator writes no code | PreToolUse denies Edit/Write/MultiEdit/NotebookEdit whose target is inside the **primary** checkout (not a linked `adlc/<key>` worktree) under `ADLC_AGENT=1`, with the message "edit in a session worktree". Escape: `protect.main_checkout: false`. The skill also gets one line | Enforced by a hook, not a request. The spec already says all product work happens in worktrees, so this removes nothing legitimate | 8 | 1 | deny hook, `git worktree list` |
| **B18** how-to-run in AGENTS.md | The managed block body is generated from config: one line per `verify.checks` name → argv (max 8, then "see adlc.yaml"), plus "run the app: `adlc env up <key>`". Block cap 15 → 20 lines. Drift = doctor check 11 | One fact, one home: commands live in config and the block is a projection | 10 | 5 | generated-file drift check |
| **B19** protected files | `protect: { paths: [globs], main_checkout: true }`. The PreToolUse handler denies matching edits. **Plus a CI backstop:** `doctor --ci` fails a PR that touches `protect.paths` unless it carries the label `adlc-protected`, generalising the existing `adlc-config` rule. The pre-commit fallback (B21) checks staged paths | Hook for feedback; CI for a guarantee that also holds for Codex and raw shells | 26 | 0 | `adlc-config` label rule, deny hook, base config |
| **B20** edit-time lint/tests | `verify.on_edit: [{ paths, run: [argv with {file}] }]`. A generated `PostToolUse` hook runs `adlc hook post-edit` on a matching path with a 60 s timeout and a 40-line stderr tail, and exits 2 on failure. Never writes proof rows. `{file}` joins the template allowlist | Same-turn feedback. Related-test selection is delegated to the project's own runner (e.g. a `related {file}` argv) | 28 | 0 | `proc.ts`, hook dispatcher, templating |
| **B21** hook fallback | **Reopen C3 (b).** `doctor --fix` installs `<common>/hooks/pre-commit` = `adlc hook pre-commit`, which runs `protect` against staged paths plus the `on_edit` argv for staged files. It is skipped with a printed line when `core.hooksPath` or an existing hook is found (husky etc.); it never chains or overwrites | This is not the cut "git hook as fence": CI stays the witness and R33 still holds (nothing depends on it). It is feedback for hookless hosts (Codex v1), exactly what B21 asks for | 18 | 0 | B19/B20 handlers |
| **B23** GUI verification | Slot `slots.verify-ui: builtin`, used when an AC is tagged `[ui]`. A `[ui]` AC is covered **only** by a reviewer `ac_confirmed` whose cite is a PNG under `.adlc/evidence/<key>/`, present at the review SHA (no screenshot = no PASS, checked deterministically). `adlc review` commits the cited evidence files in the review commit (plumbing write, multi-file). `.adlc/**` is already outside product paths, so this does not stale proofs. Land's integrate commit `git rm`s `.adlc/evidence/` so binaries never reach the default branch, and the PR body links them at the kept branch SHA. The verify card adds: console clean, mobile width, empty/loading states, PASS/FAIL per step | Attested reviewer + resolvable artifact = "never PASS an unseen step" as code. The browser driver stays the skill's choice (B36) | 20 | 10 | `ac_confirmed`, attestation, land integrate commit |
| **B25** nothing merges red | Doctor check 15 warns whenever the default branch lacks required checks, whatever the merge mode, and prints the `gh api …/protection` command as the fix. It never applies it: that is a remote policy change | Detection plus an exact fix. Applying it is the owner's call | 4 | 0 | doctor 15 |
| **B28** preview/staging | Delegated to CI. `templates/ci.yml` gets a commented `preview` job, and the README says to add its name to `land.ci`, which makes it a required witness before merge | Preview becomes a merge precondition with zero adlc code | 0 (+8 template) | 0 | `land.ci` list |
| **B29** grow it | `status --metrics` adds the top 5 `regress --reason` texts and finding titles grouped by stage/axis over merged sessions, and ends `NEXT: adlc ticket new "promote rule: <top>" --label factory-repair`. Gate entries record `skill: <slot>@<sha8 of SKILL.md>` so a skill revision is visible against outcomes (§3 #3) | Bad calls become observable and the promotion loop becomes a printed next command, not a CONTRIBUTING wish | 22 | 0 | metrics, `factory-repair` label |
| **B32** audit | Each doctor check gets an `area` (codebase, hooks, tests, CI, tickets, parallel) and a third state, `unknown` (could not check, e.g. offline). Doctor ends with a table: area / ok·gap·unknown / fix `auto` (`doctor --fix`) or `manual`. New check 17: a workflow on PRs runs `adlc doctor --ci` | The reference's audit table, with "effort" stated honestly as auto/manual instead of a guess | 20 | 0 | doctor fix lines, `--json` problems |
| **C1** overlap admission | **(b'), refuse by default** (not opt-in). Human-only `start --allow-overlap` (exit 8 under the agent). Strike "cross-session path-overlap admission" from the cut list | A warning does not meet B6/B7. The human override keeps it from becoming a deadlock | in B6 | — | human-only flag guard |
| **C2** usage | **(b)**, as in B12. Record that a gate argv is not a token budget | Meets B12 with no measurement | in B12 | — | — |
| **C3** pre-commit | **(b) amended**: diagnostic only, never chained, and it replaces Codex hook generation (§2) | The fallback is in the base requirement and costs less than what it replaces | in B21 | — | — |
| **C4** scheduled intake | **(a)**: host scheduler, slot and card | No daemon | in B1 | — | — |
| **C5** who authors ACs | **(a)**: ticket `## Verification` is required and seeds the Brief. Editing it after start already drifts `ticket.rev` → scope-change stop | Criteria are first and the human still approves the interpretation (R15) | 0 | in B5 | `ticket.rev` |

Additions: **src ≈ 253**, **prose ≈ 81** (455 → ~536).

## 2. Deletions and folds that pay for it

| Delete / fold | Why it is now safe or required | src saved |
|---|---|---|
| **Land without `gh`** (scratch merge, unrecorded `full` run, ff-push, retry; test `land.no-gh.*`) | It merges with no PR and no CI, which **violates B24/B25**. The baseline forbids it, and R16's clause falls under the owner's rule. No `gh` → `land` exits 7 | ~55 |
| **Codex `.codex/hooks.json` + `.codex/agents/*.toml` generation** and `features.codex_hooks` | Never on until a conformance run. The B21 pre-commit fallback plus the CI backstops cover hookless hosts. Re-add with that conformance run | ~30 |
| **Jaccard title-duplicate preflight** | Replaced by source dedupe (B2) plus intake/triage judgment | ~15 |
| **Label-overlap warning** | Replaced by the `files`/`scope` refusal (B6) | ~8 |
| **Separate spawn code for `start --spawn`** | Folded into the existing `handoff --to` spawn function (counted as 6 above, not ~20) | (14, already netted) |
| Doctor 10 (OpenSpec range) folded into check 7 (argv resolves + `--version` range) | One check per tool | ~6 |

Saved ≈ **114**. Net: 3,700 + 253 − 114 + 40 (§3) ≈ **3,879 src** (121 headroom). Prose ≈ **536 + 2 (§3) = 538 / 900**.
Cut-list edits: remove "cross-session path-overlap admission" and "Git hooks" (pre-commit, diagnostic only); add "no-`gh` land
path" and "Codex hook generation before conformance".

## 3. Non-opinionated features still missing or weaker (ADOPT/ADAPT rows)

| # | Feature (report row) | Best-form mechanism | src | Spec today |
|---|---|---|---|---|
| 1 | Known issues / spotted out-of-scope findings | Reviewer finding flag `followup: true` (minor only). `land` files each as `ticket new --source adlc:<key>#R<n>`. B2 dedupe makes reruns idempotent | 12 | Weaker: minors are only listed in the PR body and then lost |
| 2 | Evidence-based dismissal / accepted risk | Human-only `approve <key> --waive R<n> -m "<why>"` → finding `status: waived`, an `H<n>` cite, listed in the PR body. `doctor --ci` accepts waived only with an `Adlc-By: human` commit | 12 | Missing: a disputed major can only burn repair rounds into `stuck` |
| 3 | Skill pin/freshness (and B29) | `gates.<stage>.skill: <name>@<sha8>` stamped at advance. Metrics group outcomes by it | 6 | Missing: no record of which skill version judged |
| 4 | Human touches in metrics | `status --metrics` counts `Adlc-By: human` commits per session | 4 | Weaker: only wall time and repair rounds |
| 5 | Spec success measures / check-back | Optional Brief `Measure:` line. `land` files a follow-up evidence ticket "check <measure>" (same code path as #1) | 6 | Missing |
| 6 | Multi-source intake with read-only preview | B1 `needs-review` label (human-only removal) is the preview | in B1 | Missing before this round |
| 7 | Validated external reads: unknown ≠ success | Doctor `unknown` (B32). `concurrency.gate` failure = exit 7, never a pass | in B32 | Weaker: doctor conflated unreachable with failed |
| 8 | Model-free UI checks at desktop/mobile | Prose only in the verify-ui card: mobile width and console. A project may also add a plain `verify.checks` argv | 0 (+2 prose) | Missing |

Rejected as not worth the cost: draft PR early (conflicts with R26's no-writes-after-PR window), adversarial second reviewer
(#2 waiver plus the human is cheaper), machine resource caps (`machines` labels plus `max_live_sessions` cover the case).

## 4. Attack: how a naive build of these additions bloats or breaks

1. **`ticket.rev` drift storms.** `ticket.rev` hashes title+kind+body. If intake appends source lines to the body, triage sets
   `files`, or someone adds `solo`, every live session halts as `scope-change`. *Guard:* `sources`, `files`, `labels` and `priority`
   live in frontmatter and are outside `rev`. GitHub `source:` lines are stripped like `blocked-by:`. Only `## Verification`
   and the problem text drift. Tests: `ticket-rev.add-source-no-drift`, `ticket-rev.files-edit-no-drift`.
2. **Hook blast radius.** Fail-closed hooks (`|| exit 2`) on PostToolUse, `protect` and main-checkout deny can lock agents and
   humans out, or make every edit run the whole lint. *Guard:* `on_edit` runs only when the path matches, with a 60 s cap and a
   tail-only output, and is diagnostic only. A no-match costs one config read; test `hook.post-edit-nomatch-under-300ms`. All
   denies apply only under `ADLC_AGENT=1`. Pre-commit is never chained or forced, and an existing hook means "print, do not write".
   Overlap refusal has a human override, so it cannot deadlock the queue.
3. **Runner creep.** `--spawn`, `concurrency.gate`, scheduled intake and P0 preemption invite polling loops, worker records,
   retries and a supervisor: the cut "agent runner / daemon / job records" coming back. *Guard:* each one runs once and stores
   nothing. Spawn is the existing fire-and-forget nohup. The gate runs once per `start`. Preemption is a printed `NEXT`. The
   orchestrator's only state is `status --json`, derived from git. Add test `no-process-outlives-command` (stubs assert no
   child remains besides the spawned agent). Any new key that would persist worker or quota state is refused at review by R12.
   Evidence screenshots get the same rule: they stay on the kept branch and never reach the default branch.
