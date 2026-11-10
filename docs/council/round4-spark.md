# Round 4 — Spark: baseline requirement votes

Owner instruction outranks earlier rulings where they conflict; technology opinions (B33–B37) stay out. All B-votes below are the leanest mechanism that truly MEETS the capability. Totals: **~187 src / ~96 prose** added → ~3,887 src (cap 4,000), ~551 prose (cap 900).

## 1. Votes: PARTIAL / MISSING / CUT B-items and conflicts C1–C5

| # | Vote: exact mechanism | Why it meets it (not a gesture) | Lines | Reuses |
|---|---|---|---|---|
| B1 MISS | `slots.intake: builtin` + 9th card `cards/intake.md` (≤40); schedule delegated to host cron/routine; `since:` stamp in packet | One-shot pull→filter→`ticket new`; no daemon, R12 intact | 0 src, 40 prose | `ticket new`, triage card |
| B2 PART | `ticket new --source <url>`; exit 5 + `NEXT: ticket edit <existing>` when an open ticket has same source | Deterministic key match beats Jaccard guess for same-thread-twice | 12 src | tracker adapters, exit-5 refusal |
| B4 PART | Optional `source`, `files: [globs]` frontmatter; `ticket new` prints body skeleton from `templates/ticket.md` | Template ships structure at intake; globs feed B6 | 15 src, 12 tpl | ticket file schema |
| B5 PART | `start` + `status --ready` require non-empty `## Verification` for `kind: change` (exit 3) | No criteria → no session slot; check left of office-hours | 10 src, 3 prose | gate refusal, office-hours card seeds Brief ACs from it |
| B6 PART | Preflight in `status.ts` compares ticket `files:` vs live `scope` globs + matching `risk` tags; warn-only | Declared-globs comparison is the reference's script, minus refusal (cut list stands) | 15 src | preflight warnings |
| B7 MISS | `solo` label: preflight warns if any live session exists | "Runs alone" as data + warning, no new key | 5 src, 1 prose | B6 overlap code, triage card |
| B8 PART | `p0` ready + at cap → `status` prints `NEXT: adlc handoff <lowest-prio> -m "yield to p0"` | Pausing reuses the existing verb; no new preemption machinery | 8 src | `handoff`, ranking |
| B12 MISS | `concurrency.gate: [argv]`; `start` runs it, non-zero → exit 7 + stderr tail | adlc stores no usage; any plan/host check plugs in; not a token budget (see C2) | 12 src | `start` refusal, `config.ts` |
| B13 PART | 10th card `cards/orchestrate.md` (≤40), printed by `adlc next --card` outside a session; SKILL.md +3 | Queue (`status --ready`) + dispatch rules = orchestrator without a runner | 0 src, 43 prose | `status`, `start`, builder role |
| B14 PART | One SKILL.md line: "The coordinator never edits product code; dispatch the builder." | Stated where the coordinator reads; zero machinery | 0 src, 1 prose | skill |
| B18 PART | AGENTS.md managed block generated from `verify.checks` names+argv (`host.ts`); cap 8 + "see adlc.yaml" | One fact one home; doctor check 11 already diffs the block | 10 src | managed block, doctor 11 |
| B19 PART | `protect: [globs]` in base config; PreToolUse denies Edit/Write/MultiEdit/NotebookEdit on match | Hook-enforced, auditable list beats command-regex; Bash stays best-effort (§15) | 20 src + 2 doctor | deny hook, doctor 8 |
| B20 MISS | `verify.on_edit: {paths, run:[argv with {file}]}`; generated PostToolUse `adlc hook post-edit`; diagnostic only, never proof rows | Same-turn failure feedback; proof stays clean-tree-bound (R30) | 28 src | hook table, `host.ts` |
| B21 CUT | Keep cut (C3-a). Principle half already met by §7 + B20 | Pre-commit re-argues R33 for the one host without hooks | 0 | — |
| B23 MISS | Slot `verify-ui: builtin`; ACs tagged `[ui]` covered only by `ac_confirmed` citing `.adlc/evidence/<key>/` files; verify card +8 | Unseen-step PASS is unrepresentable: coverage rule, not prose | 14 src, 8 prose | `ac_confirmed`, review contracts |
| B25 PART | Doctor #15 warns when default branch lacks required checks, any merge mode | "Nothing merges red" checked even for human merge | 4 src | doctor 15 |
| B28 PART | Commented preview-deploy job in `templates/ci.yml` + README line (add check to `land.ci`) | Deployment stays host's job; adlc only names the gate | 0 src, 8 tpl | `land.ci` list |
| B29 PART | `status --metrics` adds top regress reasons + finding axes per stage from commit text/`findings`; CONTRIBUTING weekly rule | Growth loop gets data: which rule to move into code | 20 src, 3 doc | `--metrics`, git history |
| B32 PART | Doctor #17: warn if no workflow job runs `adlc doctor --ci`; uncheckable (offline) prints `unknown` not error | Distinguishes absent from uncheckable; CI presence verified | 12 src | doctor table |
| C1 | (a) warn-only with `files:` + `solo` | Refusal needs human override plumbing; warning + visible overlap meets lean bar | in B6/B7 | — |
| C2 | (b) `concurrency.gate` argv | Counts/stores nothing → not a token budget; director to confirm reading of R23 | in B12 | — |
| C3 | (a) keep cut | R33 stands; B20 + CI cover the must-hold rules | 0 | — |
| C4 | (a) slot + card, host schedules | A built-in puller reinvents per-source integrations (brief #6) | in B1 | — |
| C5 | (a) ticket `## Verification` required, seeds Brief ACs; agent refines, human approval hashes | Preserves R15: Brief stays the single approved interpretation | in B5 | — |

## 2. Paying for it: deletions and folds

Additions fit the caps as-is (3,887/4,000 src; 551/900 prose), but margin matters. Net with these: **~3,832 src**.

| Cut / fold | Saving | Why safe |
|---|---|---|
| Defer Codex hooks/agents generation (`features.codex_hooks` path in `setup.ts`/`host.ts`) until a conformance run exists | ~35 src | R19 already gates it; AGENTS block + skill ship regardless |
| `land --watch`: print `gh pr checks --watch` instead of owning the 30-min watch loop | ~20 src | Delegates to `gh`; bounded-wait behavior identical |
| Fold B29 metrics into existing `--metrics` (no new flag) and B7 into B6's preflight pass | ~0 new surface | Already counted above; no new commands, flags, or cards beyond intake/orchestrate |

No new commands, no new exit codes, two new cards, three new config keys (`source`/`files` are ticket fields; `protect`, `verify.on_edit`, `concurrency.gate`).

## 3. Non-opinionated comparative-report features still lacking

| # | Feature (matrix row) | Best-form mechanism | Cost |
|---|---|---|---|
| 1 | Verification-only ticket path (QA-only `qa` label; ADAPT) | `ticket new --verify-only`: change ticket whose build gate allows empty product diff but requires full profile + `[ui]` coverage | 12 src |
| 2 | Blocked/stranded sweep (ADAPT) | Doctor #18: warn on sessions with holder age >24h and no publish; `fix` prints `take --steal` | 8 src |
| 3 | Spec success measures + check-back (ADAPT) | Optional Brief `Measures:` line (metric/baseline/target/date, card text only); follow-up via tracker | 0 src, 2 prose |
| 4 | Throwaway prototype excluded from delivery (ADAPT) | `scratch/<key>/` excluded from product paths in the scope/size/empty-diff computation | 5 src |
| 5 | CI/queue wait split in metrics (ADAPT) | `--metrics` adds land wait from gate timestamps (verify-passed → done) | 6 src |
| 6 | Model-free UI checks at desktop/mobile (ADAPT) | Fold into B23 verify-ui card: required widths line | 0 src, 2 prose |
| 7 | Skill pin/freshness lock (ADAPT) | Delegate: doctor reads the skill installer's lockfile if present, warns on drift; adlc owns no lock format | 8 src |
| 8 | Overlap-aware batch land (ADAPT, `land --all`) | Delegate to orchestrate card loop (status → start → land per ticket); no new flag | 0 src, 2 prose |

Weaker-than-reference forms already in spec: metrics lack the CI-wait split (#5 fixes); review axes exist but `axis` is optional in findings YAML — make it required (+2 src, contracts.ts); `status` cold-resume is strong, no GOAL digest needed.

## 4. Attack: naive-implementation failure modes

1. **Intake card becomes a polling daemon in prose.** An agent told to "pull since last run" loops forever watching sources. Guard: card is strictly one-shot (read stamp → pull → write tickets → print count); scheduling lives only in host config; card budget test (≤40 lines) blocks scope creep.
2. **`on_edit` hook melts the loop.** A slow `run` argv (full suite) on every keystroke, or hook output triggering re-edits. Guard: doctor warns if `on_edit.run` names a profile check; `timeout: 120` default; hook output is feedback text only — it can never write proofs or session state, so no feedback cycle into gates.
3. **`## Verification` becomes copy-paste boilerplate.** Agents satisfy B5 with "tests pass" text. Guard: Brief AC checkability syntax (already in `contracts.ts`) applies to the ticket section at `start`; coverage still needs fresh proof rows or cited `ac_confirmed` — prose can open the door but never close a gate.
