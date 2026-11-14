# ADR 0044: Ship safely (R79 package A)

Status: accepted. Implements R79 package A from local `bootstrap` commit
`7c6f637c56f90bfb31ea264966cae87d2302122d`, on `feat/ship-safely` in an isolated worktree.

## Decision

- Ship `templates/release.yml`: a tag resolves to its commit; every configured, exact required
  check/status must be successful on that SHA before a separate write-enabled job calls
  `gh release create --verify-tag --generate-notes`. Missing, running, skipped, neutral and
  failed checks refuse. No publish stack, version file, registry or deployment tool is imposed.
- Extend the adopter checks template with package-cache, matrix, slow-last and headed-browser
  guidance. Keep its existing base-config witness separation and execution unchanged.
- Add file-fed backlog import for JSON/gh issue exports and quoted UTF-8 CSV, and file-fed
  `npm outdated --json` maintenance intake, including conservative stable same-major filtering.
  Both validate their whole input before writes and use one shared example argv/stdin launcher.
  The existing tracker's `--source` deduplication is the only ledger. Tickets keep `needs-review`;
  partial failures propagate the CLI exit code and can be retried without duplicate source tickets.
- Add literal PowerShell release, dependency-audit, maintenance and backlog recipes to README.
  Scratch exports live in `.scratch` and are removed in `finally`; examples create no temp files.
- Add stub-only `test/examples-adopt.test.ts` to the fast lane. It exercises both executables,
  rerun idempotency, partial-failure recovery, malformed-input atomicity, missing dependencies,
  CSV quoting/CRLF and the parsed release gate against offline GitHub API fixtures.

R64 puts examples/templates outside the core source cap. This package changes **zero core
lines**, adds no dependency, changes no schema/spec, and touches no `src/` file, shared test
helper, `.claude/` or `.agents/` file. No budget or import-layer adjustment is needed.

## Limits

Required check names are adopter-owned and must include the full suite and expanded matrix jobs.
Use unique names and protect tags from replacement; the release gate is an observation, not a
lock against an administrator moving a tag. A tag arriving before CI finishes needs a workflow
rerun. Existing releases refuse rather than being replaced. Live GitHub execution is unverified.

Intake copies title/source/body only, does not start sessions, and keeps no scheduler/cursor.
Source dedupe reuses non-dropped tickets, without refreshing their text. Stable maintenance
sources deliberately require human triage between updates. Minor-only skips missing, unknown
and prerelease installed versions. Advisory auditing remains the project's configured check.

## Verification

The new file was run before implementation: all six initial cases failed on the missing examples
and release template. Tests use local stubs only, and clean their per-case scratch in `finally`.
Test-run scratch and npm cache were confined to this worktree's `.scratch`.

An initial fast-lane-plus-docs run passed 396 tests but failed `docs.command-table-generated`:
the unchanged packed helper runs npm install inside a directory without its own package.json.
With scratch under this worktree, npm selected the enclosing project and installed there instead
of the helper's expected directory. Its generated self-dependency was removed, package-lock
restored byte-for-byte, and pinned tools restored with offline `npm ci`. No helper was edited.
The supported `ADLC_TEST_CLI` override points the docs rerun at the locally built CLI, avoiding
that unrelated install path. This does not claim packed-install coverage.

Validation uses worktree-local `ADLC_TEST_TMPDIR`, `TEMP`, `TMP`, `npm_config_cache`, offline npm,
and `ADLC_TEST_CLI` pointing to the built `dist/cli.js`:

- `npm run build`: passed.
- `npm run typecheck`: passed.
- Scoped `npm run lint --` on all three new example modules and the new test file: passed.
- `npm run test:fast -- test/closing-docs.test.ts`: 15 files, 398 tests passed, including all
  budget/layer/docs checks and all eight new example tests.
- `npm test -- --project parallel test/examples-adopt.test.ts`: eight tests passed separately.

The full lifecycle suite is omitted because it is expensive; the requested fast lane, docs file
and new examples cover this package.
Independent review by another model (R79) remains the coordinator's integration step; this
implementation sub-agent did not launch a child reviewer, push, or merge into bootstrap.
