# M4 review: merge correctness, gate integrity, trust boundaries (Opus)

Scope: `git diff d6a0220 8d3c82b` (branch `m4`), "Land and GitHub". Reviewed in a private clone at 8d3c82b
(`npm ci --ignore-scripts`, `npm run build`). The M4 suites pass there (`vp test run test/m4-*.test.ts`: 30 passed,
1 skipped, 414 s). Every attack below ran against the packed CLI in temp repos, with a local bare origin and the
scripted `gh` stub (`test/stubs/gh.mjs`), through the repo's `ready()` and `world()` helpers. The scratch test files
(`test/zz-review*.test.ts`) exist only in that clone. Nothing touched a real GitHub repository.

Reproductions are written as CLI steps. "stub:" means a direct edit of `gh.json`, standing in for a GitHub UI or API
action. `ready()` means ticket t-1 at the land stage with branch protection green (`test/m4-ready.ts`). Outputs are
the `--json` envelope as `{code, id, next}`.

## Findings

| ID | Sev | Where | Problem |
|---|---|---|---|
| F1 | major | `src/tracker/github.ts:32-38`, `src/land.ts:88` | The PR's base is never read. A retargeted PR, or a second open PR for `adlc/<key>`, gets merged into the wrong branch |
| F2 | major | `src/land.ts:124-125` | An open PR left over from earlier skips land steps 1–3 entirely. Evidence binaries reach `main`, and the PR body is stale |
| F3 | major | `src/land.ts:122`, `src/status.ts:229`, `src/stages.ts:96` | Writes still happen after the PR exists. `integrity()` writes a scope-change stop from `next` and `land`. Approving it regresses to grill and leaves the PR open |
| F4 | major | `src/land.ts:220-224`, `88-110` | The `approve` merge path never runs `integrity()`. A PR whose ticket or Brief changed after verify gets merged |
| F5 | major | `src/land.ts:89,101` | The merge stop is read from the session file's `human` field, which plain git can edit, not from the base config's `human` list. The existing `land.agent-merge` test relies on exactly that edit |
| F6 | major | `src/land.ts:244-245` | The guard reads the PR leniently even for `regress`/`drop`. While `gh` fails, they write and leave the PR open (this feeds F2) |
| F7 | major | `src/setup.ts:5-7` | `adlc doctor --ci` does not exist (exit 2). The shipped workflow fails every PR, and the `ci.*` tests call the check functions directly |
| F8 | major | `templates/ci.yml:4` | `on: pull_request` runs the PR's own copy of the workflow. A PR can delete the `doctor --ci` step, which is also the only thing that enforces `adlc-protected` on `.github/workflows/**` |
| F9 | minor | `src/land.ts:43-46`, `302-305` | Land and CI trust whatever `gates.verify.sha` says. A session-only commit pushed after the PR re-points it, and unreviewed code merges (a §15 limit, but see F5) |
| F10 | minor | `src/tracker/github.ts:18-22` | Every `gh` failure becomes exit 7 with `NEXT: gh auth status`: a moved head, a merge refused by policy, a rate limit |
| F11 | minor | `src/tracker/github.ts:72-83` | A non-admin cannot read `…/required_status_checks`. "Unknown" then comes out as policy deny (exit 8) instead of exit 7 |
| F12 | minor | `src/tracker/github.ts:188`, `markdown.ts:24` | A label is passed as a positional argument to `gh label create`, so a label beginning with `--` is parsed as a flag (argument injection) |
| F13 | minor | `src/tracker/github.ts:104,109` | Body lines are parsed loosely. `blocked-by` takes every number on the line (removing a blocker is human-only), and `Source:` prose is read as an intake identity |
| F14 | minor | `src/tracker/github.ts:45-52` | A `cancel` bucket regresses to build and burns a repair round. "No required checks reported" leads to a NEXT whose `gh … --watch` fails at once, so the `&& adlc land` part never runs |
| F15 | minor | ADR 0010 §2 | Keys do collide when a repo switches from the markdown tracker to GitHub: an old `.adlc/sessions/t-5.md` on `main` makes issue #5 read as done |
| F16 | minor | `src/land.ts:236` | `take --steal` refuses at land while the PR is open and points to `adlc land`, which only the holder can run. Agent-merge sessions strand when the holder's clone is gone |
| F17 | minor | `templates/ci.yml:24-26,40-41` | Project checks are a hardcoded `npm ci`/`npm test`, not the base's `verify.checks`. A `requires: 1.2.3 # pin` comment turns the rest of the `npx` line into a comment |

### Reproductions and smallest fixes

**F1: wrong-base merge.** `openPr` asks only for `number,headRefOid,state`, and `gh pr view <branch>` returns
whichever PR it picks for that head branch.

- Retarget: `ready()`, then `adlc land t-1` gives `{4, land.merge}`. Then stub: `gh pr edit 1 --base release`.
  `adlc approve t-1` gives `{0, merged: e03f5ff1}`, and PR #1 is now MERGED into `release`, where
  `.adlc/sessions/t-1.md` lands.
- The next `adlc land t-1` opens PR #2 into `main` (`{4, "PR #2 awaits a human"}`).
- Second PR: after `land`, stub: add an OPEN PR #2 with head `adlc/t-1` and base `develop`. `adlc approve t-1` merges
  #2 into `develop`, and #1 into `main` stays OPEN.
- Fix: read the PRs with `gh pr list --head adlc/<key> --state open --json number,baseRefName,headRefOid,isCrossRepository`.
  Require exactly one, with `baseRefName === git.branch` and `!isCrossRepository`. Otherwise refuse with exit 5,
  naming the PRs (`NEXT: gh pr close <n>`).

**F2: an orphaned PR skips integration.** `land()` returns `finish()` whenever a PR is open, so archive,
`.adlc/evidence/<key>` removal, the base merge, the protection read, the measure follow-up and the PR body are all
skipped.

- Repro (gh working throughout):
  1. `ready()` with `land.archive` set, then `adlc land t-1` gives `{4}`.
  2. `adlc ticket edit t-1 --title Renamed`, then `adlc next t-1` gives `{4, scope.changed}`.
  3. `adlc approve t-1` gives `{0, stage: grill}`. The PR is still OPEN.
  4. The session goes back to land with a fresh verify gate, after a commit of `.adlc/evidence/t-1/shot.png`.
  5. `adlc land t-1` gives `{4, land.merge}`. The only gh calls are `pr view` and `pr checks`, with no
     `pr create` and no archive.
  6. `adlc approve t-1` gives `{0}`. `git ls-tree main .adlc/evidence` now shows `.adlc/evidence/t-1/shot.png`.
- Fix: every transition out of land closes the PR (see F3 and F6). In `land()`, accept an open PR only when its head
  is the tip land published (head tree lacks `.adlc/evidence/<key>`, base is an ancestor). Otherwise close it and
  rerun steps 1–3.

**F3: writes after the PR.**

- Repro: `ready()`, then `adlc land t-1` gives `{4}` with origin tip `c9cedcc5`.
- `adlc ticket edit t-1 --title Renamed`, then `adlc next t-1` gives `{4, scope.changed}`. The origin tip is now
  `24d334bf` and the PR head has moved.
- `adlc land t-1` gives the same result. `adlc approve t-1` gives `{0, stage: grill}`, the tip is now `431b82d5`, and
  PR #1 is still OPEN.
- With the GitHub tracker, the issue author alone can trigger this by editing their own issue.
- Fix:
  - While a PR is open, `integrity()` must refuse without writing (exit 4, `NEXT: adlc regress … --kind material`,
    which closes the PR).
  - The guard must also cover `approve` (non-merge stops) and `next`.
  - Or make every regress path, including the scope-change approve, close the PR first.

**F4: approve merges past drift.** `ready()`, then `adlc land t-1` gives `{4}`. Then `adlc ticket edit t-1 --title
Renamed`, and immediately `adlc approve t-1` gives `{0, merged: f370432b}`: PR MERGED. That holds because no stop has
been written yet and `finish()` checks only the head and CI. Fix: in `finish()`, run the read-only `integrity` check
(ticket rev and brief_hash) before reading CI. For both callers, refuse with exit 4 `scope.changed` and write
nothing.

**F5: the merge stop lives in a forgeable field.** In `test/m4-land.test.ts`, `land.agent-merge` sets
`doc.meta.human = []` with plain git while the base `adlc.yaml` keeps `human: [merge]`. Then
`ADLC_AGENT=1 adlc land t-1` merges (`{0, pr: 1}`). §15 names "human merge is the default" as what catches
raw-shell session forgery, so this removes the last line of defense. Fix: `stops = config.human ∪ doc.meta.human`
in `finish()`, and make that test change the config instead.

**F6: lenient closers.** `ready()`, then `adlc land t-1`. Stub: `gh pr view` fails with "API rate limit exceeded".
`adlc regress t-1 build --kind narrow --reason x` gives `{0, stage: build}`, and PR #1 stays OPEN with its head on
the regress commit. Fix: for `regress`/`drop` of a change session at stage land, read the PR strictly. If `gh`
fails, refuse with exit 7 before writing. Keep the lenient read for the other writers if wanted.

**F7: `doctor --ci` is missing.** Running `node dist/cli.js doctor --ci --json` gives `{"code":2,…"Unknown option
'--ci'"}`, because `setup.ts` ignores `_checks` and registers no `doctor`. With `ci` required (as land demands), no
adlc PR can go green. Fix: wire `doctor [--ci]` to `land.doctorChecks` now, or gate the M4 release on M3's doctor.
Add one CLI-level test that runs `adlc doctor --ci` in a PR-head checkout.

**F8: the CI witness can be removed by the PR it judges.** A PR edits `.github/workflows/adlc.yml` and deletes the
"Session, config and protected paths" step. GitHub then runs that edited file for the `pull_request` event, and the
`ci` check passes. The `adlc-protected` check that should flag the workflow change is the step that was deleted.
Fix: run the doctor job from `pull_request_target`, or from a ruleset "required workflow" defined on the base. It
should check out the base's workflow and only read the PR head with git (`git fetch origin pull/<n>/head`), with no
PR code executed.

**F9: forged verify record.** `ready()`, then `adlc land t-1`.

1. Push a product commit P (`greeting = "UNREVIEWED"`). `adlc approve t-1` gives `{3, land.head-moved}`, which is
   correct.
2. With plain git, set `gates.verify.sha: P` in the session file, commit and push.
3. `adlc approve t-1` gives `{0, merged: e4d935ce}`, and `main:src/app.ts` now reads `"UNREVIEWED"`.

`doctor --ci` checks only that gates exist. Its `Adlc-By: human` test is plain commit text: `test/m4-ready.ts`
writes it itself. Fix (cheap hardening): `doctor --ci` refuses when the history from `gates.verify.sha` to the head
holds a product change, and also when `proof[*].sha`/`review.sha` are not ancestors of the head. The real answer
stays F5, human merge.

**F10:** with stubbed `gh pr merge` failures:

- "Head branch was modified" gives `{7, gh.failed, NEXT: gh auth status}`. It should be exit 5 with
  `NEXT: adlc land <key>`.
- "base branch policy prohibits the merge" also gives 7. It should be exit 3 or 4, since a retry cannot succeed
  (O2).
- A rate limit on `pr view` gives 7 with `NEXT: gh auth status`. The next command should be the retry (O1).

Fix: map the known stderr classes, and pass the retry command into `failed()`.

**F11:** with `human: []` and stub `…/protection/required_status_checks` returning 403,
`ADLC_AGENT=1 adlc land t-1` gives `{8, land.agent-merge}`. Fix: 403/404 on that endpoint, with no merge queue,
should give exit 7, "cannot read; run as admin or `adlc status --human`".

**F12:** with the GitHub tracker, `adlc ticket new Labels --size xs --label=--repo=evil/other --body -` sends gh the
argv `["label","create","--repo=evil/other","--force"]` and then `["issue","create",…,"--label","--repo=evil/other"]`.
Fix: label schema `^[^-\s,][^,]*$` (refuse with exit 2), and/or `gh label create -- <name>`.

**F13:** an issue body line `blocked-by: #1 see 2024 PR 4512` reads as `blocked_by: [t-1, t-2024, t-4512]`. A
non-existent blocker is "not done", so the ticket is blocked forever, and only a human can clear it. A body line
`Source: our customer said so` is read as `sources: ["our customer said so"]`. Fix: parse only `#\d+` tokens,
refuse lines that do not match the grammar, and match the line names case-sensitively.

**F14:**

- Stub checks `[{ci: cancel}]`: `adlc land t-1` gives `{3, land.ci-failed, NEXT: adlc regress … narrow}`. A
  cancelled (superseded or timed-out) run deserves a rerun (`gh run rerun`), not a repair round.
- Stub `pr checks` reporting "no required checks reported": land gives `{3, land.ci-pending, NEXT: gh pr checks 1
  --required --watch && adlc land t-1}`. That `gh` call fails immediately, so the `&& adlc land` part never runs.

**F15:** not run (reasoned). `tracker.done` treats `.adlc/sessions/t-<n>.md` on `origin/main` as done, whichever
tracker wrote it. Fix: let doctor refuse a tracker switch while sessions exist, or have `init --tracker github`
refuse in that state.

**F16:** `adlc take t-1 --steal` gives `{3, land.pr-open, NEXT: adlc land t-1}`. Fix: let `take` through the guard,
since it writes only the claim and is human-only with `--steal`. Or have `NEXT` name `adlc approve` / `gh pr merge`
for the human.

**F17:** fix by generating one step per base `verify.checks` entry, and cutting the `requires` value at `#` or
whitespace.

## Tests (21 M4 ids)

- The acceptance ids are present and pass. Weak spots:
  - The `gh` stub's `checks` are not keyed by head SHA, so "CI green on an old head" cannot be expressed.
  - No test covers a retargeted or second PR (F1), drift before approve (F4), the `gh` merge error classes (F10),
    an orphaned PR (F2), or `next`/`land` writing after the PR (F3).
- `land.no-writes-after-pr` tries only `proof`/`wait`/`handoff`/`regress`. It misses `next`, `land` and `approve`
  under drift, which are exactly the writers that leak.
- `land.agent-merge` passes because it forges `doc.meta.human` (F5). It should edit the config.
- `ci.*` and `doctor.*` call `doctorChecks[i]` in-process. Nothing runs `adlc doctor --ci`, which does not exist
  (F7). `ci.version-from-base` does execute the template's shell, which is good.
- `test/m4-ready.ts` and the GitHub land test commit the verify-gate record with plain git and an `Adlc-By: human`
  trailer. That is a documented stand-in for M3. It also shows that land and `doctor --ci` accept a verify gate no
  CLI ever wrote (F9). Replace it with `adlc review` + `adlc advance` once M3 merges.
- `ci.doctor-detects-forged-brief` proves only that a forger who omits the trailer is caught.

## Verified working

- `land` without `gh` returns exit 7 `gh.missing` and archives, merges and publishes nothing.
- A product commit pushed after the PR: `land` and `approve` both give exit 3 `land.head-moved` with a regress NEXT,
  and nothing merges. The merge is sent with `--match-head-commit <live head>`, and the stub refuses a stale one.
- Base moves:
  - A product change on the base gives `stage: verify`, clears the verify gate and updates `base.sha`, publishes,
    and opens no PR.
  - A base change outside product paths lands.
  - A conflict runs `merge --abort`, leaves a clean tree, regresses to build with repair+1 and opens no PR.
- Archive runs once across reruns. The PR head tree has no `.adlc/evidence/<key>`, the PR body links evidence at
  `review.sha`, and the `Unverified:` line, waived findings and minor findings render as specified.
- No status checks required gives exit 3 before any publish or PR. An unreadable protection API gives exit 7. Agent
  merge without strict checks or a merge queue gives exit 8, and with a merge queue it merges.
- CI: pending gives exit 3 with the `--watch` NEXT. Failed gives exit 3 with a regress NEXT. The `land.ci` list mode
  waits for `preview`.
- While the PR is open, `proof`, `wait`, `handoff` and `take --steal` refuse with exit 3 `land.pr-open` and leave the
  branch unmoved. With `gh` working, `drop` and `regress` close the PR, and `approve --no` closes it, records `H<n>`
  and regresses.
- Every `gh` JSON reply goes through zod. A malformed reply gives exit 7.
- Hostile issue text is carried as data and never reaches a shell: titles with a newline, `$(rm -rf ~)`, backticks
  or a leading `--repo=`. Bodies go via `--body-file -`. An invalid issue is a status row, not a crash. A closed
  issue reads as dropped.
- GitHub split rerun reuses the children, and the parent's `blocked-by` is edited last. The measure follow-up is
  idempotent across a failed `pr create`.
- Evidence tickets:
  - A Result needs cites and no headings; `## Result` input is refused with exit 2, the fix being a complete
    example.
  - Landing writes `state: done`, makes no `gh` call and opens no PR.
  - The kind comes from the session; a tracker kind flip drifts `ticket.rev` and produces a scope-change stop.
- Every non-zero exit observed carried a non-null `next.cmd`, and envelope `code` matched the process exit.

## Verdict

**Not ready to merge.** The head pin itself is sound: a product commit after verify is never merged. But F1, F2, F4
and F5 are four independent ways a merge happens that is not the reviewed change, into the intended base, under the
intended human stop. F3 and F6 break "no writes after the PR". F7 and F8 mean the CI final witness does not work yet
and could be removed when it does. Each fix is local (`openPr`/`finish`/guard in `land.ts`, the workflow trigger,
wiring `doctor`). Re-review F1–F8 with tests that drive them through the CLI.
