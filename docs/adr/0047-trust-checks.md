# ADR 0047: Trust the checks (R79 package C)

Status: implemented on `feat/trust-checks`, from local `bootstrap` at `e8e5646`.

## Decision

Add a dependency/security audit doctor row using the existing preview/scan name heuristic:
required CI job names, plus non-environment `verify.checks` when `checks` is required.
Names matching `audit|deps|dependabot` clear the warning; names do not prove execution.
The manual fix offers `npm audit`, `pip-audit` and `cargo audit` without selecting a tool.

For GitHub trackers only, read `GET repos/{owner}/{repo}` via `gh api`, inspecting
`security_and_analysis.secret_scanning.status` and
`security_and_analysis.secret_scanning_push_protection.status`. Only `enabled` and
`disabled` are recognized. Unavailable fields, permission/offline failures, absent gh,
malformed JSON and other values are `unknown`. Both settings appear in the detail.
Disabled settings warn. The new security area is advisory: even unknown leaves doctor's
exit/NEXT governed by the existing readiness rows. Other gaps and unknowns still block.
No API writes, auto-enablement, scanner implementation or approval authority is added.
This follows the assignment's warning-only contract over Spark's earlier gap suggestion.

The standalone flake example reads Vitest/Jest or converted JUnit JSON files, one per run,
and prints ranked JSON. Identity is suite/file plus test name. Mixed pass/fail observations
have flake rate failures / executed observations; consistent failures remain explicit,
all-skipped rates are null, and skips/missing runs never count as passes. Within-run
duplicates/retries count once with failure winning. No runner, writes, quarantine or bypass.

## Budget and integration

Simplify existing setup first: consolidate a duplicate contracts import, return early from
tracker-branch setup, use a direct warning tuple, and reuse the already-read published
config instead of spawning a second git show during init. The security JSON read uses
one promise boundary for command and parse errors.

Measured nonblank runtime: `setup.ts` 530 -> 543 (**+13**); core 5,640 -> 5,653 (**+13**).
Authorize total ceiling **5,653** and setup ceiling **550**, within the assigned +20 maximum.
The director owns integration of `test/budget.test.ts` and DESIGN §11; both are outside this
package's explicit edit boundary. Until then, the two corresponding budget assertions
are expected to fail. No imports/layers, dependencies or other module budgets change.

## Verification

New tests first observed missing audit/protection rows and the missing flake script.
Tests use fixture reports and the existing gh stub, with no live GitHub calls.
Scratch/cache/temp roots are under this worktree's `.scratch`; per-case files are removed
in finally. The existing packed helper's npm install resolved into the worktree root on
this machine; its package/lock mutations were restored. Use `ADLC_TEST_CLI` with a local
build for iteration, and an explicitly installed offline packed CLI for final verification.
Independent review belongs to the director; this implementation child starts no delegate.

Scoped lint, formatting, TypeScript checking and build passed. The fast lane plus
`test/doctor-rows.test.ts` finished with **408 passed, 2 failed** in 407.16 seconds;
the failures were exactly the pending total/setup budget-table changes. All four new
doctor/flake tests passed. An offline tarball was explicitly installed under
`.scratch/installed` and supplied through `ADLC_TEST_CLI` for the full run.
The owner requested a restart pause during that run: its process tree was killed,
and no final JSON report was produced. Only the two budget failures had been reported
before interruption; the full suite remains unverified and must be rerun after restart.
