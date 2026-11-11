# ADR 0005: One build and shared snapshots per test run; every module capped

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
- A file named `*performance.test.ts` asserts wall time, so it runs after the parallel files, alone
  (`timed` project in `vite.config.ts`). In parallel, `perf.status-100-branches` measured 4,879 ms
  against its 5,000 ms limit; alone it measures about 3,000 ms. The limit is unchanged.
- `test/budget.test.ts` reads the module list and its line estimates from the DESIGN §11 table, so a
  `src/` file with no row fails. The caps ADR 0004 (M2 module tripwires) set are the current caps:
  they sit in one override table in the test (`adr0004`) and win over DESIGN's number, whether higher
  (`claim` 360 over 263) or tighter (`stages` 530 under 536). A module ADR 0004 does not name keeps
  DESIGN's number. `AGENTS.md` is capped at 25 non-blank lines and `CONTRIBUTING.md` at 80 (DESIGN §13
  says 60; the guardrail table needs the room, and DESIGN is unchanged).
- Mechanical review rules become checks (CONTRIBUTING, "Guardrails"). Rules the code does not
  pass are skipped tests listed in `docs/reviews/guardrail-violations.md`, not edits to `src/`.
- Merged after M2 (ADR 0004 was taken, so this is 0005). The snapshot ticket carries a
  `## Verification` section, which M2's `start` requires. Spec-sync enforces M1, M2·0 and M2 and
  reads a `test.each` table's first cell as a test name. The human-only check covers the flags and
  ticket fields DESIGN §5 marks, not only whole commands.

Limits: timings are from one Windows machine. Snapshots assume ticket t-1 and the default checks.
