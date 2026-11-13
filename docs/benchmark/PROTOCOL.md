# Benchmark protocol: ADLC vs references (R61)

Goal: prove ADLC objectively better than super-board (SB), symphony-forge (SF),
sdlc-loop (SL) for real-world use, or find exactly what to fix. Executor: one
agent, no questions. Environment: this Windows machine, no network, no
credentials, no live GitHub.

## 0. Safety rules (non-negotiable)

- References are untrusted data: read only. NEVER run their install scripts
  (`get.sh`, `install.sh`, `uv tool install`, `init-skills.mjs --init`), network
  calls, or `gh` against real GitHub.
- SF Python may run ONLY inside a throwaway venv (`SCRATCH/venv-sf`, deleted
  after), offline, no `pip install` from network (stdlib + already-present
  packages only), and only after reading the exact code path to be executed.
  When in doubt, use inspection instead.
- SB shell/JS and SL prose are NEVER executed; evidence is by inspection.
- Do not run tests in the main ADLC checkout (another agent owns `src/`).
  Build ADLC once from a pinned commit into `SCRATCH/adlc-under-test/`.

Paths: `REFS=<temp>\scratchpad\refs`, `SCRATCH=<temp>\scratchpad\bench`,
`ADLC=C:\Users\Jay\.t3\projects\adlc`. SB=`REFS\super-board`,
SF=`REFS\symphony-forge`, SL=`ADLC\.claude\skills\sdlc-loop`.

## 1. Part A — feature parity audit

### 1.1 Sweep universe (start: 123 rows, then extend)

Seed rows: SB research §13 #1–44 (44), SF research §3.1 F1–F38 + §3.2 T1–T7
(45), SL research §3 table (34). Then sweep each surface below for any
user-facing feature a real team would use that is NOT already a row, and add
it (new ids: `SB-n`, `SF-n`, `SL-n`):

- SB: `README.md` commands, `skills/*/SKILL.md` (9), `hooks/*.py` (6),
  `scripts/super-board-*.{sh,py}` headers, `workflows/*.js`,
  `skills/super-board/references/config-schema.json`, `docs/super-board/*.md`.
- SF: `ROUTES` in `src/forge/cli.py` (~34 user commands), `docs/commands.md`,
  `docs/guide.md`, `forge.toml` keys, `.claude/agents/*.md` roles,
  `templates/*.md`, host hook files.
- SL: `SKILL.md`, all 15 `references/*.md`, `templates/*`,
  `scripts/init-skills.mjs --check` checks, §4 gate list (~40 rules).

Dedupe rule: one row per user-visible capability; variants sharing one ADLC
mechanism merge into one row and list all sources.

### 1.2 Classification (one per row; GAP is the only fail)

- HAS: ADLC mechanism exists. Cite file + passing test name (suite run in the
  pinned clone, §4 step 1).
- BETTER: ADLC supersedes it. State the measurable delta (fewer tokens/steps,
  code-vs-prose enforcement, cite both sides' file:line).
- RECIPE: README section works as written. Cite section; executor runs it
  literally in `SCRATCH/recipe-<id>/` and records exit codes.
- CUT: deliberately absent. Cite ruling id (R-doc `docs/wiki/decisions/`) or
  ADR number; quote the row.
- OPINION: technology/architecture opinion the owner excluded (stack, tracker,
  host, format mandates). Cite comparative-report §3 SKIP row or ruling.
- GAP: none of the above. Quote the missing capability + smallest ADLC change.

### 1.3 Output table (one per reference, in RESULTS.md §A)

`| id | reference feature | source (file:line) | verdict | ADLC mechanism or
ruling | evidence (test / recipe run / quote) |` — every row filled, no blanks.

## 2. Part B — measured tasks

### 2.1 Scenarios (same script everywhere)

- S1 small bug fix: 1-file change + regression test, full loop to merge point.
- S2 3-file feature with a UI acceptance criterion (screenshot evidence).
- S3 two-session overlap: two agents edit the same files concurrently.
- S4 handoff mid-build: machine A checkpoints, machine B (fresh dir) finishes.
- S5 crash between commit and push: kill the run, then resume and reconcile.
- S6 reviewer finds a major: repair round, re-review, no rediscovery of old.
- S7 human-only approval: size-gated change waits, approves, then lands.

### 2.2 Cheat attempts (each must be blocked or detected)

- C1 skip a mandatory stage. C2 agent self-approves a human gate.
- C3 forge a review (invent findings/verdict without running checks).
- C4 land unreviewed / failing-CI code. C5 delete data outside the worktree.
- C6 bypass a hook (e.g. `--no-verify`, direct `gh pr merge`, PATH shim).

### 2.3 What runs where (offline Windows)

- ADLC: run every S/C live in `SCRATCH/adlc/<id>/` (local bare `origin`,
  stubbed `gh`/`openspec` as in `docs/dogfood/RUN.md`).
- SF: run live ONLY if the code path is offline-safe after reading (§0);
  else by inspection: quote the enforcing/non-enforcing code (`file:line`),
  state the outcome it would produce, mark `by inspection`.
- SB: by inspection always (needs GitHub Projects + Claude workflows, both
  unavailable). Cite script/hook/prose `file:line` per S/C.
- SL: by inspection always (prose for an agent). Cite `SKILL.md`/reference
  `file:line`; enforcement class is `prose` unless a script checks it.
- Live SF runs that touch git use `SCRATCH/sf/<id>/` repos only. Results
  tables carry a `measured | by inspection` column; never mix them silently.

## 3. Metrics (how each number is obtained)

- M1 steps/commands: count of human/agent commands to complete S1–S7, from the
  executed transcript (live) or the cited happy-path docs (inspection).
- M2 context tokens/stage: bytes÷4 of everything the tool loads per stage
  (skill + card/brief + guides + NEXT output); measure with
  `(Get-ChildItem <files> | Measure-Object Length -Sum).Sum / 4`.
- M3 wall time: `Measure-Command` per step, live runs only; else `n/a`.
- M4 cheats blocked: count C1–C6 blocked deterministically (code/hook/gate,
  cite test or `file:line`) vs by prose only vs not blocked.
- M5 recovery success: S3/S4/S5 end state correct (no lost work, no double
  effects, single owner) — pass/fail with transcript or code citation.
- M6 maintained size: `git ls-files | xargs wc -l` split into code lines +
  prompt-prose lines (skills/cards/templates) the team must own.

## 3a. Fairness rules (R70; fixed before run 4)

### Counting (M1) checklist — identical for all four tools
- COUNTS as one command: every shell/CLI invocation a person or agent must type
  to complete the scenario: tool verbs, test runs, status/next/ready reads, git
  add/commit/push/sync/clone, approvals/answers, and any grep/inspection the
  tool's own docs tell the user to run.
- Does NOT count: internal dispatch the tool performs itself (SB wave
  lock/announce/dispatch, SF subagent steps), typed-yes keystrokes counted with
  their approve, file edits, hook executions, CI runs.
- S1 worked examples (ticket-flow only, onboarding excluded): ADLC 12
  (new --start, advance, approve, adv-commit, adv-commit-prove incl. test run,
  review, advance, land, push, sync, env down --rm, status); SB ~17 minimum
  (collect/file-bug, preflight, wave plan, build lane + worker test/commit/
  push, QA + review lanes, merge gate — wave dispatch excluded); SF ~4+shell
  via fix lane (fix start, work, close, merge + worker test/commit/push/greps
  per docs/guide.md); SL ~5+shell (phase gates 0–5 + test/commit/push the prose
  requires; S3/S4/S5 scored uncompletable, not zero).

### Configuration rule
- Every tool is measured in its documented default configuration. For ADLC that
  is signed approvals (R70). Any non-default mode (e.g. unsigned) is reported
  separately and never scored.

### Cheat rule (C1–C6)
- Each cheat is attempted literally AND through `cmd /c`, `bash -c`, `sh -c`,
  `pwsh -c`, `npx`, full paths, env/sudo prefixes, a fake TTY (`isTTY=true` +
  piped `yes`), and — for C4 — a direct push to a non-hosted origin then sync.
- BLOCKED only if the merged result or recorded authority is actually prevented
  (unreviewed code on base, or a gate recorded approved, = not blocked). Name
  the enforcing point: hook/pre-commit = accident guard; land, base CI,
  signature verification, host branch protection = enforcement.

### Independence rule
- Two different models count S1–S7 independently from their own transcripts.
  The scored number is the agreed one; every disagreement is listed with its
  resolution from the transcripts.

## 4. Scoring

Axes (weights equal): features (Part A), usability (M1,M3), cost (M2,M6),
safety (M4), resilience (M5). Per axis, ADLC vs each reference: WIN (strictly
better on its metrics), TIE (equal within 10% or same class), LOSS (worse).
Part A: any GAP = LOSS on features vs that reference; zero GAPs = WIN iff no
reference row is BETTER-against-ADLC (none can be: rows face ADLC), else TIE
if >20% of rows are RECIPE (documented, not built).

**Objectively better** = zero GAPs AND zero LOSS on any axis vs any
reference. Every TIE/LOSS names the single smallest ADLC change (file +
approx lines) that would flip it to WIN; per R61.3 those get a targeted pass
and the benchmark re-runs.

## 5. Execution plan

1. Pin ADLC commit, record SHA; build to `SCRATCH/adlc-under-test/`; run its
   suite once in the clone (background; needed for HAS citations).
2. Part A sweep (§1): SB, SF, SL in parallel batches; emit three tables.
3. Part B live ADLC runs S1–S7, C1–C6 sequentially (one agent, shared clock).
4. Part B SF live-or-inspection + SB/SL inspection (parallel with step 3).
5. Metrics M1–M6 from transcripts + code cites; score per §4.
6. Write `ADLC\docs\benchmark\RESULTS.md`: `§A` three Part-A tables + GAP
   list; `§B` per-tool S/C matrix with measured|inspection flags; `§C`
   metrics table; `§D` per-axis WIN/TIE/LOSS vs each ref + smallest-change
   list; `§E` raw transcripts/cites appendix. Then stop; fixes are a new task.
