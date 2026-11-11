# ADR 0004: One build and shared snapshots per test run; module caps read from DESIGN §11

- Date: 2026-11-11
- Status: accepted for the test infrastructure (no runtime source changes)

Measured on Windows before the change: 796 s for the suite, files in series, two tests at a time.
One CLI step costs 1.5 to 4 s there, because it starts 12 to 34 git processes and a process start
costs about 85 ms. Most of a test was repeating the same steps: build and pack per file, `git init`
and a commit per test, then up to ten CLI steps to reach the stage under test.

Decisions:

- The CLI is built, packed and installed from its tarball once per run, on first use, and shared by
  every file and worker (`test/helpers/cli.ts`, `once`). E2E tests still run the packed CLI (Q5).
- The default test repo and ticket t-1 at each M1 stage are produced once per run by that CLI and
  copied per test (`test/helpers/repo.ts`). A repo a test has already changed, or one with its own
  checks, still runs every step. The state is reached through the CLI (Q3); only the repetition goes.
- The default repo's `env.root` is relative (`../worktrees/{key}`) so every copy commits the same
  config. Snapshot repos have `origin/HEAD` set, as a clone does; repos with custom checks and every
  `world()` do not, so the `ls-remote` fallback stays covered.
- Test files run in parallel, at most four workers and three tests per file. More only stretches
  each test: process creation is the bottleneck. The per-test timeout drops from 120 s to 90 s, not
  lower, because the longest test runs eleven CLI steps on an edited repo (about 45 s).
- A run fails at teardown if a temp repo started a `git fsmonitor--daemon`.
- Module line caps in `test/budget.test.ts` are read from the DESIGN §11 table instead of a second
  list in the test. The hard-coded list held tighter numbers measured at M1 (for example `proc` 70,
  `stages` 520); DESIGN's are the budgets (80, 536). One home for the number; a `src/` file with no
  row fails. `AGENTS.md` is capped at 25 non-blank lines and `CONTRIBUTING.md` at 80 (DESIGN §13
  says 60; the guardrail table needs the room, and DESIGN is unchanged).
- Mechanical review rules become checks (CONTRIBUTING, "Guardrails"). Rules the M1 code does not
  pass are skipped tests listed in `docs/reviews/guardrail-violations.md`, not edits to `src/`.

Limits: timings are from one Windows machine. Snapshots assume ticket t-1 and the default checks.
