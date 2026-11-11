# ADR 0010: M4 as built: land, the GitHub tracker and their caps

Accepted with the M4 commit, 2026-11-11. DESIGN.md is not edited here; its author syncs it, as for
ADRs 0006 and 0008. Runtime source is 3,736 of 4,600 lines after M4.

## 1. Module caps follow the measured size

| Module | DESIGN §11 | Built | New cap |
|---|---:|---:|---:|
| `land.ts` | 193 | 312 | 320 |
| `tracker/github.ts` | 327 | 206 | 210 |
| Both | 520 | 518 | |

The two rows together stay inside what §11 gave them; the split moved. Two reasons:

- The GitHub adapter is a subclass of the markdown tracker. It replaces only reading
  (`gh issue list` to tickets) and persisting (one `gh issue create|edit` per changed ticket), so
  source dedupe, the human-only field guards, body validation and the idempotent split are the
  markdown rules, not a second copy. That took about 120 lines out of the adapter.
- `land.ts` exports doctor checks 15 and 17 and the `--ci` session checks (about 75 lines) that
  §11 counted under `setup.ts` (384). `setup.ts` should come in that much under its row.

`tracker/github.ts` also holds every `gh` call and its zod schema (PR view, checks, branch
protection, repo view): zod object schemas may only live in boundary modules
(`guardrail.schemas-at-boundaries`), and `land.ts` is not one.

## 2. A GitHub issue's key is `t-<number>`, not `gh-<number>`

§2 says `gh-<n>`. The key grammar `t-<n>` is one schema in `contracts.ts` and is matched in
`git.ts`, `claim.ts`, `cli.ts`, the markdown tracker and the session schema. A second prefix would edit all
of them for no behaviour: a repository has one tracker, so the keys cannot collide. Issue 12 is
ticket `t-12`, session branch `adlc/t-12`.

Body lines are written as `source: <url>` (one line each), `files: a, b`, `blocked-by: #9, #10`,
`parent: #12`; labels are `p0`..`p3` (none for the default P2), `size:<s>`, `kind:evidence`. A
closed issue reads as `dropped`. Limits: one page of 1,000 issues; no compare-and-swap on an
edit beyond re-reading the issue list first; sessions are read one `git show` each, because the
batch snapshot is keyed by the markdown ticket branch.

## 3. What "the verify gate holds" means in land

Land does not call M3's gate function. It checks the gate's record: `gates.verify` exists, no
product path changed between `gates.verify.sha` and the head in question (the §9 freshness rule),
and no finding is an open blocker or major. The same predicate judges HEAD before the PR and the
live PR head before the merge.

## 4. Smaller choices

- **CI read.** `gh pr checks <n> [--required] --json name,bucket`, parsed, instead of exit codes.
  "No checks reported" is pending. `skipping` counts as passed, `cancel` as failed.
- **`land --input`** takes only `-` (stdin), as the §5 synopsis shows.
- **Base fetch.** Land uses the fetch every command already makes; it does not fetch again.
- **No writes after the PR.** `proof`, `wait`, `handoff`, `take`, `review` and `advance` refuse
  (exit 3, `adlc land <key>`); `regress` and `drop` close the PR first. The pre-sync guard reads
  the PR leniently (any `gh` failure means "no PR") so a clone without `gh` can still work in
  earlier stages; `land` and `approve` read it strictly.
- **`doctor --ci` inputs.** PR labels arrive in `ADLC_PR_LABELS` (comma-separated), set by the
  template from the event payload: no network. The approval commit is the newest commit that
  changed the session file's `brief_hash` text (`git log -S`), and must carry `Adlc-By: human`.
  `[ui]` cites are every `.adlc/evidence/<key>/…` path named anywhere in the session file; each
  must exist at `review.sha`, and a Brief with a `[ui]` AC needs at least one. That does not
  depend on where M3 stores `ac_confirmed`.
- **Doctor check contract.** `land.doctorChecks` is `[15, 17, --ci session checks]`. A check
  resolves (a string is a warning) or throws a `Refusal`: code 7 is `unknown`, any other code a
  gap, `cmd` is the fix. `doctor --ci` runs the third.
- **Template.** `templates/ci.yml` runs `npx -y adlc-loop@<requires>` (the published package
  name), on the PR head with full history.

## 5. Not verified

Real GitHub: the `gh` flags and JSON fields were checked against the installed `gh` help only.
Whether `branches/<default>` reports checks required by a ruleset rather than classic protection,
the `gh api -X PUT …/protection` fix line, and merge-queue detection through
`rules/branches/<default>` have not run against GitHub. `live.github-land` is opt-in and
read-only (`ADLC_LIVE_GITHUB=<clone path>`); it has not been run.
