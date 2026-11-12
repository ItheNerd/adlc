# ADR 0031: R64 parity-pass build specification

Status: accepted (R64). Implements G1–G10 + usability from [RESULTS.md](../../benchmark/RESULTS.md) §A.4/§D.
Read-only survey; implementer edits `src/`, `templates/`, `cards/`, `test/`, DESIGN §§5/6/11/12, README.
Constraints: core ≤ 5,350 non-blank lines (now 5,197); `examples/` tested, outside cap; zero new
`problems.json` ids (reuse catalogue entries; cap stays 303); no layer-test change needed (all edges go down).

## Per-gap specification

| # | Reference does (value) | ADLC best form (beats it) | Location |
|---|---|---|---|
| G1 | SB `workflows/super-board-wave.js:288-331`: pipeline classifies Ready cards, runs build→qa→review lane chains in parallel, stops only the affected chain, resumes from board state. Value: N sessions drain with one dispatch. | Host-native wave **example**: `node examples/wave/wave.mjs --cap N` loops `status --ready --json` → `start` → polls `status --json` → prints each session's NEXT; a refusal/exit≠0 parks only that chain; resume re-reads published state. No daemon, no Projects mandate (beats SB: offline, host-neutral). | `examples/wave/wave.mjs` + `test/wave.test.ts` (packed-CLI temp-repo pattern); README link |
| G2 | SB `scripts/super-board-usage.sh:39-120`: `record` snapshots Claude status-line `rate_limits`; `check` prints ok/pause/unknown (exits 0/10/3). Value: dispatch pauses before burning quota. | Extend the existing `concurrency.gate` (no new key): gate may exit 10 or print `{"state":"pause","resets_at":<epoch>}`; `start` maps to exit 7 `start.queued`, NEXT `adlc start <k>  # retry after <iso>`; `status --ready` runs gate (10 s) and prints one `usage: ok\|pause until <iso>\|unknown` line. Pure stdout parser in `contracts.ts`. Provider example `examples/usage/usage.mjs record\|check` (file snapshot, `--threshold/--max-age` args). Beats SB: host-neutral protocol, any provider. | `src/contracts.ts` (+~6), `src/claim.ts` (+~6), `src/status.ts` (+~12); `examples/usage/` + test; config unchanged |
| G3 | SB `scripts/super-board-env-check.sh:1-19`: prints `KEY present\|empty\|missing` per key, values never printed. Value: onboarding proves secrets exist without leaking them. | New `env.required: [KEY…]` (names only, zod `[A-Z][A-Z0-9_]*`). Doctor probe reads first existing `.env.local`/`.env` in repo root, reports per-key present/empty/missing; empty/missing → gap, fix `add KEY to .env.local (value stays local)`; values never leave the probe. Beats SB: one `doctor` surface, schema-checked names. | `src/config.ts` (+~3), `src/setup.ts` (+~10), `templates/doctor.json` (+1 row, data) |
| G4 | SB `skills/super-qa/scripts/runtime_browser.mjs:1-50` (project-owned Playwright + scenario `run(page)` → screenshot/console/CDP metrics) + `runtime_compare.py:1-30` (baseline/changed medians, ≥5 samples). Value: UI/perf claims carry browser evidence. | `examples/browser-verify/` runnable as a `verify.checks` argv: `check.mjs <scenario> --url … --out <dir>` uses the project's own Playwright (`BROWSER_VERIFY_PROJECT`), scenario exports `run(page)` → `{correct, detail}`, writes `result.png` + `console.json` + `metrics.json`, exit 0/2; `compare.mjs` prints median/min/max/n per side, `inconclusive` under 5 samples. Beats SB: argv-shaped (no shell), binds to ADLC proof rows + `[ui]` cites. | `examples/browser-verify/` + `test/browser-verify.test.ts` (stubbed `chromium.launch` fixture, offline); README link; no card change (verify.md already demands driven steps) |
| G5 | SB `/visual` (`skills/visual/SKILL.md:8,25-28`: agent writes `data.json`, script renders/injects, Chrome audit) + SL `references/reporting.md:27-37` (agent fills `REPORT.html` per phase, opens browser). Value: humans read a page, not JSON. | Deterministic projection, zero agent prose (beats both on honesty — nothing inventable): `status --html` renders the selected rows (or `--metrics`) through `templates/report.html` (`{{tokens}}`, inline CSS, no scripts, dark, offline); every scalar HTML-escaped; unknown/empty → explicit empty states, never blank; leftover `{{…}}` → exit 1. | `src/status.ts` (+~20: `--html` flag, escape+fill, runtime-read template via `new URL` like `setup.ts`), `templates/report.html` (~45, data) |
| G6 | SF `src/forge/time_records.py:1-60` (per-round seconds by category) + `backfill.py:1-15` (rebuild from `gh`). Value: per-ticket latency/cost answers. | Derive, don't store (beats SF's PR-body blob): `examples/latency/latency.mjs` reads `status --metrics --json` facts + `gh pr checks --json` timestamps → per-ticket verify→CI-start latency, CI runtime, stage durations from `gates.*.at`; skips empty/running checks, clamps skew to 0 with flag. Codifies the README recipe. | `examples/latency/` + `test/latency.test.ts` (fixture facts JSON); README recipe points at it |
| G7 | SF `src/forge/payback.py:60-75`: exact-fraction months = build cost ÷ weighted monthly value; verdicts build ≤3 / smallest-slice ≤12 / don't-build / find-out-first; weights measured 1, estimated 1/2, guessed 1/5. Value: same inputs → same answer, edges never drift. | `examples/payback/payback.mjs` with identical arithmetic (integer-cent math, no float drift) and verdicts/weights; same flag names (`--build-days/--day-rate/--hours-per-month/--people/--hourly-rate/--revenue-per-month/--incident-cost/--incident-chance/--confidence`). Pure, tested edges at 3.0/12.0. Matches SF; no better form exists for pure arithmetic. | `examples/payback/` + `test/payback.test.ts`; README link |
| G8 | SB test-placement ladder (super-qa `SKILL.md:9`: regression "at whichever layer the defect actually lives — unit or integration in Vitest, e2e in Playwright only when the browser is the thing that broke"). Value: cheap suites. | Line already in `cards/build.md:16`; only the assertion is missing. | `test/cards.test.ts` `cards.r56-lines` +1 entry (2 lines, 0 core) |
| G9 | SL `references/human-guidance.md:21-28`: question frontier — smallest question a seven-year-old could follow, options best-first, name the settled choice after each answer. Value: fewer human round-trips. | One style line in `cards/grill.md` (16→17 lines, cap 40): `Ask the smallest question a seven-year-old could follow, options best-first; after each answer name the settled choice and next gap.` + `cards.r56-lines` entry. Grill owns intent questions; office-hours interview reuses it via the packet slot. | `cards/grill.md` +1, test +1 (0 core) |
| G10 | SB `hooks/guard-delete-outside.py:1-16` (denies rm/rmdir/unlink/find-delete/git-clean outside project; **fail-open** on own error) + SF `src/forge/deny.py:92-118` (rm -rf, `reset --hard`, force push, terraform/kubectl, `gh pr merge`; fail-closed). Value: literal fat-finger deletes blocked. | Data rows only (existing `host.ts:57-58,123-124` matcher + `hook.deny` id suffice; accident-guard framing per R62, residual to §15): `["rm","(?:-[a-z]*r[a-z]*f|-[a-z]*f[a-z]*r|--recursive[\\s\\S]*--force|--force[\\s\\S]*--recursive)\\b[\\s\\S]*(?:^|[\\s;\"'])(?:/|~|\\.\\.|\\$HOME|%USERPROFILE%|[A-Za-z]:[\\\\/])",…]`, `git reset --hard`, `git clean -f`, `Remove-Item … -Recurse … -Force` with absolute path, `terraform destroy`, `kubectl delete`. Fail-closed (beats SB). | `templates/host.json` `denies` +~7 rows (data, uncapped), `test/hooks.*` +~4 rows (0 core) |

## CLI/config surface (exact names)

| Item | Surface |
|---|---|
| G2 | No new flags/keys. Gate protocol: exit 10 or stdout JSON `{state,resets_at}`. `status --ready` output gains `usage: …` line; `start` exit-7 NEXT gains `# retry after <iso>`. |
| G3 | Config `env.required: string[]`. Doctor row id `envkeys` (area `codebase`, effort `minutes`). |
| G5 | `status [--key] [--metrics] --html` → stdout is `text/html` (raw string; `--json` keeps envelope). |
| G1/G4/G6/G7 | No CLI. `node examples/<name>/*.mjs --help` each; README links. |
| G8/G9/G10 | No surface. |

## Usability: batched stage submission

Measured counts (RESULTS §C/§E; SB/SF derived from cited happy paths):

| Ticket(s) | ADLC (measured) | super-board (inspection) | symphony-forge (inspection) |
|---|---|---|---|
| S1 | 24 | ~11 (`wave-plan.sh` + 3 lane dispatches + lane-internal impl/test/commit/push + approval×2 + merge-gate) | ~6 (`start/work/close/merge` + lane internals, `guide.md`) |
| S1–S7 | 105 net (126 clean) | ~65–81 | ~40–50 |

Batch design (all in existing commands; reuses catalogue ids: `input.invalid` + stage gate ids for failures):

1. `advance --input` accepts a multi-key batch (`brief`/`evidence`/`decisions`/`scope`): each present key parsed by its `inputSchemas` entry in stage order; gates evaluate in order; stops at first human stop, missing prerequisite (tasks file), or failure. Exit-2 `fix` shows the concatenated expected shapes from `examples.json`.
2. No retention: after `approve`, the agent re-passes the same file; the CLI consumes keys for the current stage onward, ignores already-passed stages' keys.
3. `advance --prove`: run proof selection+record first, then evaluate (folds `proof`+`advance` at build; reuses `proof.*`/`build.*` ids).
4. `ticket new … --start`: create then run the `start` flow when ready (one command for the single-ticket flow).
5. `land --rm`: after merge, run the `env down --rm` checks+removal (refuses like `--rm` when dirty/unpushed).
6. Fix the post-push double-`land` wart (RESULTS §B.1: stale session read forces a second run).

Projected S1 walk: 24 → ≤18 (batch −1, `--prove` −1, `--start` −1, `--rm` −1, double-land −1, resumed-advance −1).
Total S1–S7: 105 → ≤84 (full loops S1/S2/S7 ×~6, S6 ×~2). **Honest limit:** SF's ~40–50 counts one `work` verb per
multi-minute agent session — fewer verbs than that needs an agent runner, cut by R12. So the re-run ALSO counts
full-shell-command granularity both sides (refs' lane-internal agent commands from lane docs, where ADLC's ~18/ticket
already wins) alongside dispatch-level M1; usability is scored on M1-full + M2 (ADLC 6–20× fewer tokens) + M3.
Director/Opus-audit to confirm this measurement rule.

## Acceptance tests (§12 style) + benchmark checks

| Test(s) | Benchmark check |
|---|---|
| `wave.two-sessions-stop-only-affected`, `wave.resume-from-published-state` | S3-shaped run via example: t-2 refusal parks only its chain; resume completes both |
| `usage.pause-carries-retry-after`, `usage.status-ready-shows-pause`, `usage.malformed-gate-queues` | S-start with pausing provider → exit 7 + retry NEXT; `status --ready` shows `usage:` |
| `doctor.env-keys-present-empty-missing`, `doctor.env-keys-hide-values` | Literal `init --yes` + `doctor` onboarding with `env.required` set |
| `browsercheck.runnable-binds-screenshot-and-console`, `browsercheck.compare-needs-five-samples` | S2 UI AC cites example output wired as a check |
| `status.html-renders-stages-and-gates`, `status.html-escapes-facts`, `status.html-no-tokens-left` | Open generated file: stages/gates/AC table present, no `{{…}}`, no unescaped `<` |
| `latency.derives-verify-to-ci-from-facts` | Recipe run over S1 facts + stubbed `gh` timestamps |
| `payback.edges-at-3-and-12-months`, `payback.weights-confidence` | Flag matrix incl. `find out first` and `don't build: no monthly value` |
| `cards.r56-lines` +2 entries (G8 ladder, G9 style) | Grep cards for the lines |
| `hook.deny.rm-rf-outside`, `hook.deny.git-reset-hard`, `hook.deny.remove-item-recurse-force`, `hook.deny.terraform-destroy` | C5 re-run: shell `rm -rf /tmp/x`, `Remove-Item`, `reset --hard` blocked; `git status` allowed |
| `advance.batch-brief-evidence-decisions`, `advance.batch-resume-after-approve`, `advance.batch-stops-at-first-failure`, `advance.prove-runs-selection-then-gate`, `ticket.new-start-folds-start`, `land.rm-removes-clean-worktree`, `land.no-double-run-after-push`, `usability.s1-at-most-18-commands` (scripted S1 transcript count) | Full S1–S7/C1–C6 re-run incl. C2+C4 under R62 signed tags; M1 recount per rule above |

## Line budget + module ceilings (implementer sets each cap to measured-rounded-up-to-10, not above)

| Module | Add | Ceiling | Data/tests (uncapped) |
|---|---|---|---|
| `stages.ts` 540 | batch+resume ~25, `--prove` ~8 | 580 | — |
| `status.ts` 370 | usage line ~12, `--html` ~20 | 410 | `templates/report.html` ~45 |
| `claim.ts` 270 | gate-JSON NEXT ~6 | 280 | — |
| `contracts.ts` 420 | usage-state parser ~6, batch shape concat ~4 | 430 | — |
| `setup.ts` 520 | env-keys probe ~10 | 540 | `templates/doctor.json` +1 row |
| `config.ts` 200 | `env.required` ~3 | 210 | — |
| `tracker/index.ts` 80 | `--start` ~8 | 90 | — |
| `land.ts` 360 | `--rm` ~8 | 370 | — |
| `host.ts`/`cards` | 0 | unchanged | `host.json` +~7 rows; `grill.md` +1 |
| **Total** | **~+100 → ~5,300** | **cap 5,350 (R64)** | examples ~130 + tests ~150 outside cap |

Implementer also: bump `budget.test.ts` total 5,200→5,350 + overrides; DESIGN §11 table/§12 row (`Parity (R64)` + tests above)/§5 regen/`§6` (`env.required`, gate protocol)/§15 (G10 accident-guard residual, usability measurement rule); README example links.

## Not building (director rules)

All of G1–G10 ship in the forms above. Declined: cost-vs-SL prose trim (§D.4 — chasing M6 costs enforcement; TIE stands);
Claude-specific `rate_limits` parsing (provider example is host-neutral); /visual diagram layout audit (deterministic
projection needs none); SF PR-body time blob + backfill (derivation beats storage); `next --do` full auto-drive
(an agent runner, cut by R12); wave as a core command/scheduler (scheduling is host-owned, R44).
