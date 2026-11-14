# ADR 0044: Ship safely (R79 package A)

Status: implemented on `feat/ship-safely`, based on local `bootstrap` at `7c6f637`.
Independent review: `pkgA-review.md` at bootstrap `b3455b3`, read in the main checkout.

## Decision

Ship adopter release/checks templates, file-fed backlog import and maintenance intake,
README recipes and stub-only fast-lane tests. Examples/templates are outside the R64 core
cap: zero `src/` lines, no dependency, schema, budget, layer or shared-helper changes.
Tracker-owned sources provide idempotency; intake keeps `needs-review` and starts no work.

## Review fixes

- Major 1: checks run on default-branch pushes, including new squash/merge SHAs; release
  requires that commit's `checks`, not the PR-only `adlc` witness. Missing policy fails on pushes.
  `adopt.release.merge-sha` runs the checks shell and stubbed gh API/release command for both
  merge methods: green PR checks alone refuse; green commit checks permit release.
- Major 2: README prompts for a separate built checkout and uses absolute joined paths from
  the adopter cwd. `adopt.recipes` runs the literal PowerShell with gh/npm/git stubs and a
  checkout path containing spaces, checking copied workflows, tickets and export cleanup.
- Major 3: maintenance source is `adlc:outdated:<package>:<target-version>`.
  `adopt.maintenance.targets` proves same-target dedupe and new-target intake after done work.
- Minor 1: delegated stdout/stderr and exit status propagate without replacing the recovery
  command with example help; `adopt.intake.diagnostics` checks the refusal and NEXT.
- Minors 2/3: minor-only keeps 0.x within its minor; workspace arrays are accepted.
  `adopt.maintenance.zero-major` and `.workspaces` cover patch/break filtering and dedupe.
- Minor 4: unsorted check fixtures and colliding success statuses strengthen `adopt.templates`.
  Removing newest-run sorting or overriding check runs with statuses now fails that test.
  Removing BOM stripping also fails `adopt.maintenance.targets`; all mutants restored byte-for-byte.
- Minor 5: comments describe a single gate observation; SemVer RC tags use `--prerelease`,
  exercised through the actual release shell in `adopt.release.prerelease`.
- Minor 6: condensed this ADR and repeated README deduplication text.

Re-verification at bootstrap `d824696` confirmed all prior fixes. Its three new minors have
failing-first regressions: `adopt.checks.bootstrap` allows a first-policy PR without executing
head policy but keeps pushes fail-closed; `adopt.maintenance.supersedes` notes older unfinished
tickets and adds `needs-review`/`superseded`, preserving original labels, Verification, done and
unrelated tickets, with no repeated edits or stale-export reactivation; `adopt.recipes` now
checks both unset and existing CLI overrides. README restores the override in command-local
`finally` blocks. Supersession edits use the public CLI, never human-only drop or stop commands.

## Verification and limits

New defect regressions failed before their fixes. Validation and mutation runs are offline;
all scratch/cache stays in the worktree and per-case scratch/exports use `finally` cleanup.
`npm run typecheck` and scoped example/test lint passed. `npm run test:fast --
test/closing-docs.test.ts` passed all 409 tests in 15 files, including budget/layers/docs
and all 19 example tests. Docs use the supported built-CLI
`ADLC_TEST_CLI` override; the existing packed-helper scratch-placement issue is outside scope.
The full lifecycle suite is expensive and is not rerun for this example/template fix round.
Live GitHub and non-Windows recipe execution remain unverified. Protect tags from replacement,
require the full suite's exact names, and rerun the release workflow if tagged before CI finishes.
