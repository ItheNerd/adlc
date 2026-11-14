# Package A "Ship safely" review (`feat/ship-safely` @ `d638382`)

Reviewer: Claude Sonnet 5.5 (not the author). Method: clean clone at `d638382`, `npm ci`, `npm run build`, isolated
HOME/GIT_CONFIG_GLOBAL, real `dist/cli.js` against a scratch ADLC project (bare origin, `human.unsigned: true`),
gh/npm stubs for the recipes. No network beyond `npm ci`. Scratch deleted afterwards.

Summary: 0 blockers, 3 major, 6 minor. `src/` is unchanged (`git diff --name-only bootstrap...d638382 | grep ^src/` is empty).
New test: 8/8 pass; `adlc-*` entries in the OS temp folder: 13 before, 13 after. It leaves an empty `.scratch/` in
the cwd when `ADLC_TEST_TMPDIR` is unset (not in `.gitignore`; empty dirs are invisible to git).

## Major

1. **Release gate cannot go green on squash/merge-commit adopters (default templates).** `templates/checks.yml` triggers
   only on `pull_request`, and `templates/ci.yml` (job `adlc`) only on `pull_request_target`. Check runs attach to the PR
   head SHA. `land.method` is squash or merge (signed mode), so the commit on the default branch that gets tagged is a new
   SHA with no `checks`/`adlc` runs. `release.yml` defaults `REQUIRED_CHECKS` to `checks`/`adlc` and fails closed with
   "Required checks are not green". Neither the README nor the template tells the adopter to add a
   `push: branches: [main]` trigger. Repro: static (`grep -n '^on' -A3 templates/checks.yml templates/ci.yml templates/release.yml`).
   Live GitHub behaviour: not proven (no network), but it follows from how GitHub associates PR check runs.
2. **README recipes do not run as written.** "From this checkout, PowerShell: `Copy-Item templates/release.yml
   .github/workflows/release.yml`" run in an initialized adopter project fails (`Cannot find path ...\templates\release.yml`);
   run in the adlc checkout it writes into adlc's own `.github`. The maintenance and import recipes say "targeting the
   initialized ADLC project in your current directory" yet call `node examples/...` relative to cwd. In the adopter
   project, `node examples/import/import.mjs --file x.json` gives MODULE_NOT_FOUND. `examples/` is not in package.json
   `files`, so an npm-installed adopter has neither. With the checkout path substituted the recipes work (stubbed gh/npm
   created tickets and removed their scratch files). Fix: define `$ADLC = <checkout>` and use `$ADLC\examples\...`.
3. **Done tickets silence maintenance intake forever.** `src/tracker/markdown.ts:149` dedupes on any non-`dropped`
   ticket with the source, and the source is `adlc:outdated:<pkg>` (no version). After the first update ticket for `zed`
   is merged, every later run exits 0 printing `merged_into` and creates nothing until a human drops the old ticket.
   Documented in ADR and README, but it defeats the "monthly schedule" recipe. Repro: run `outdated.mjs` twice with a
   different `latest`; the second run prints `merged_into` the old key. Cheap fix: put `latest` in the source.

## Minor

1. Delegated CLI failures lose their reason. With config unpublished, `ticket new` fails with `config.missing` JSON on
   stdout, which `execFileSync` swallows; the user sees `Command failed: <node> <cli> ticket new ...` and
   `NEXT: ... --help`, exit code preserved (3). Repro: run import in an initialized project before `git push`.
2. `--minor-only` treats `0.1.0 -> 0.2.0` as safe (major-only compare). Repro: `{"a":{"current":"0.1.0","latest":"0.2.0"}}`
   with `--minor-only` creates a ticket.
3. `npm outdated --json` may return arrays per package in workspaces; `outdated.mjs` aborts the whole run with
   "Invalid dependency: a" on an array value (proven). That npm emits arrays: not proven (no network).
4. Gate tests do not pin two behaviours. Removing `.sort((a,b)=>b.id-a.id)` ("latest run wins") and making statuses
   override check runs (`if (true)`) both leave `test/examples-adopt.test.ts` 8/8 green; fixtures list newest first and
   never combine a check run with a same-named status. The BOM-strip mutation also stayed green, but my sed may not
   have applied: not proven.
5. `release.yml` comment says `timeout-minutes: 5` makes it "fail rather than waiting"; the gate never waits. A tag pushed
   before CI finishes fails and needs a manual rerun (in the ADR). Prerelease tags (`v1.0.0-rc1`) get a normal release.
   Resolving `refs/tags/<t>` via `repos.getCommit` for annotated tags: not proven live.
6. ADR 0044 is 68 lines, about half a test-run narrative that belongs in the PR (see packed-runner verdict).

## Checked and fine

- Release template: parses (yaml lib; `on.push.tags`), gate job read-only, only `release` has `contents: write`, tag text
  passed via env, `--verify-tag --generate-notes`, no registry or toolchain imposed. The test's gate model refuses
  failure, pending, skipped, neutral, missing, stale-success and empty config. Mutations (drop `needs`, drop
  `--verify-tag`, accept neutral/skipped, accept missing, drop `--generate-notes`) each fail the test.
- Import with the real CLI: JSON, `gh --json` shape and CSV (quoted comma/quote, CRLF, multiline body, BOM, no trailing
  newline, non-ASCII) all create tickets; rerun gives `merged_into` for each (no duplicates). Malformed input (missing
  field, non-array, empty, numeric body, ftp URL, blank title, missing file, no flag) exits 2 before any ticket is
  written. Nothing is written outside the repo; the example creates no temp files.
- Maintenance with the real CLI: rerun-safe; filtering correct for stable/prerelease/major; test path offline (stub CLI).
- Mutations on label, `--source`, `--body` flags and minor-only all fail the new test; the no-op control passes.

## Packed-runner issue (ADR 0044 Verification)

Verdict: not a package A defect and not reproduced (clean clone, default npm cache, tests green). The ADR says
`docs.command-table-generated` failed because the packed helper runs npm install in a directory without its own
package.json, so with scratch under the worktree npm picked the enclosing project. That is a test-helper bug tied to
scratch placement, in the packed-install helper under `test/` used by `test/closing-docs.test.ts` (exact file not
inspected: not proven). Fix there by giving the helper dir its own `package.json` or using `npm install --prefix`.
Not in `src/`; file it separately.

## Bloat

Tests (231 lines) and the two scripts are proportionate. `import.mjs`'s hand-rolled CSV parser (~35 lines) is the only
sizeable piece and is tested. Trim ADR 0044's verification narrative and the README's repeated "no cursor / reruns reuse
non-dropped tickets" sentences (said three times).

## Re-verification of a7a62a5 (2026-11-14)

Fresh clone at `a7a62a5`, `npm ci`, build, scratch HOME, same real-CLI project as before. `src/` still unchanged.
New test: 16/16 pass; `adlc-*` in the OS temp folder 13 before, 13 after (also 13 after all mutation runs).

| Finding | Result | Evidence |
| --- | --- | --- |
| Major 1 gate vs squash/merge SHA | fixed (static) | `checks.yml` gains `push: branches: [main]`; `release.yml` requires only `checks` (not the PR-only `adlc`); README says to wait for the push run. Live GitHub: not proven. |
| Major 2 recipes | fixed | Ran all three recipes from the adopter dir with `$ADLC` = checkout: templates copied, maintenance and import created tickets, `.scratch` left empty. |
| Major 3 done-ticket silence | fixed | Source is `adlc:outdated:<pkg>:<latest>`; same target gives `merged_into`, newer target `1.3.0` created a ticket. |
| Minor 1 swallowed reason | fixed | Unpublished config now prints the `config.missing` JSON and keeps exit 3. |
| Minor 2 0.x minor | fixed | `0.1.0->0.2.0` skipped, `0.1.0->0.1.5` ticketed. |
| Minor 3 workspace arrays | fixed | Array entries accepted and deduped; a malformed array entry still gives `Invalid dependency`. npm emitting arrays: still not proven. |
| Minor 4 untested gate rules | fixed | Mutants "no sort" and "status overrides check" now each fail 1 test. BOM mutant not re-run (still not proven). |
| Minor 5 comment, prereleases | fixed; annotated-tag peel not proven | Comment corrected; `--prerelease` for `-rc` tags, mutant fails the test. |
| Minor 6 ADR bloat | fixed | 68 to 45 lines. |

Extra breaks that each fail the new tests: version dropped from the source (2 fail), 0.x minor accepted, `--prerelease`
removed, push trigger removed (2 fail), CLI output swallowed.

New findings (minor):
1. `checks.yml` now exits 1 when the base branch has no `adlc.yaml` (was a notice and exit 0). The PR that first adds
   `adlc.yaml` and the workflow fails a required `checks` job (chicken and egg; needs admin bypass). Static reading, not proven live.
2. Per-target sources leave one open ticket per newer version for the same package if earlier ones are not resolved
   (`1.1.0` and `1.2.0` both ticketed in my run). Likely acceptable noise; a human drops stale ones.
3. The recipes set `$env:ADLC_CLI` for the whole PowerShell session; later adlc runs in that session use that CLI.
