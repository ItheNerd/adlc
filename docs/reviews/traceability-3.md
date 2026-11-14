# Traceability audit 3: 26cd8c4 (2026-11-14, Opus)

Frozen source `26cd8c4`. The code is byte-identical to `d3b0128`; the diff since then is four docs files.
This audit picks up a Spark draft that was cut off. It reuses none of that draft's verdicts unchecked.

**Workspaces.** Every test ran in the isolated clone `scratchpad/trace3/repo`. Every mutation ran in a second
clone, `scratchpad/trace3/mut`, which shares the first clone's `node_modules`. For every git or vitest command,
`HOME`, `USERPROFILE` and `GIT_CONFIG_GLOBAL` pointed at `trace3/home`. This audit did not run or edit anything
in the main checkout and wrote only this file there.

**Load.** The machine was heavily loaded the whole time: another agent ran the full suite in the main checkout,
and dev servers were up. Run times below are inflated by that load.

**Scope.**

- Factory capabilities B1–B48. Of these, B33–B37 are technology opinions that the owner excluded (brief #17),
  and B49–B50 are advice rows. That leaves 43 rows in scope.
- The owner-guide rows B51–B55 from TRACE.yaml, which feed brief #18.
- The 18 requirements in `docs/wiki/brief.md`.

**Verdicts.**

- **met**: a mechanism exists, its named test passed in this audit's own run, and, where spot-checked, that test
  failed once the mechanism was broken.
- **partial**: the capability is only a recipe, a recorded judgement or a configuration seam. The owner's
  rulings (R59) allow that, but no test proves the capability itself.
- **not met**: no mechanism exists.

## 0. Does `test/baseline.test.ts` verify the evidence? No. It checks that a test name exists.

For each `met` row in TRACE.yaml, `test/baseline.test.ts:110-119` asks two things of each cited name:

1. Does some test title in `test/**/*.ts` contain that name as a substring (`title.includes(name)`)?
2. Is none of those matching tests statically skipped (`.skip`, `.todo`, `.skipIf`, `x*`, or `{skip}`)?

It does not check any of the following:

- **Whether the test passes.** A failure is caught only because `npm test` runs the same file.
- **Whether the test ever runs.** `test.runIf(false)` is not counted as skipped.
- **Which file the test is in, or what it asserts.** The name is matched as a substring, so a citation also
  matches longer names. Some titles also bundle two cited names, for example
  `intake.source-defaults-needs-review and ticket.incomplete-body-not-ready`.

For `recipe` rows it checks only that a README heading starts with the cited string. For `judgement` rows it
checks only that a cited line exists in DESIGN §15 and in the card.

**Demonstrated** in a scratch copy (`trace3/bl`):

1. Renamed the real titles `ticket.source-dedupe-returns-existing` and `start.no-verification-refused` to other
   names.
2. Added `test.runIf(false)('ticket.source-dedupe-returns-existing', ...)`, which never runs.
3. Added `test('start.no-verification-refused (vacuous)', () => expect(1).toBe(1))`, which asserts nothing.

`npx vitest run test/baseline.test.ts` then reported **49 passed (49)**. B5 now rests entirely on the vacuous
test.

The `baseline.coverage` test does still pin the TRACE ids to the requirement tables, so a requirement that is
dropped fails loudly. In short, the file is a reference ledger, not a proof. This audit makes up for that by
running every cited test and by mutation-testing 21 mechanisms (section D).

## A. Factory capabilities B1–B48

**Run results**

- **Pass**: the cited test ran and passed at 26cd8c4 in this audit (logs in `trace3/logs3` and `trace3/logs4`).
- **Pass, raised timeout**: the test first failed by hitting the 240 s default timeout. It passed in 388 s
  with `--testTimeout` raised.

**Mutation column**

- **KILLED**: the cited test failed once the mechanism was broken, so it counts as evidence.
- **SURVIVED**: the cited test still passed with the mechanism broken.

| id | verdict | mechanism | cited test(s) | run | mutation |
|---|---|---|---|---|---|
| B1 | partial (recipe, R59/6) | `cards/intake.md` and the README "Scheduled intake." recipe. The host does the polling, filtering and scheduling. | — (only a README heading is checked) | n/a | n/a |
| B2 | met | `src/tracker/markdown.ts:147-150`: dedupe by exact source; the union of sources is kept at `:162` | `ticket.source-dedupe-returns-existing`, `ticket.add-source-merges` | pass | M1 KILLED |
| B3 | met | `src/tracker/index.ts`: markdown and GitHub adapters | `tracker.github.stubbed`, `loop.xs-to-build` | pass | — |
| B4 | met | `src/contracts.ts:170` ticket skeleton; readiness check at `:374` | `ticket.incomplete-body-not-ready` (one title bundled with B44's test) | pass | — |
| B5 | met | `src/claim.ts:184`, refusal `start.no-verification` | `start.no-verification-refused` | pass | M2 KILLED |
| B6 | met | `src/contracts.ts:342-370` `admission()`, enforced at `src/claim.ts:74` | `admission.files-overlap-refused` (×3), `admission.risk-tag-shared-refused`, `wave.two-sessions-stop-only-affected` | pass | M16 KILLED |
| B7 | met | `contracts.ts` `solo()` plus the `admission.solo_labels` config. It works from labels: an unlabelled migration is not detected. | `admission.solo-labels-from-config` | pass | M3 KILLED |
| B8 | met (gap in cited evidence) | `src/tracker/markdown.ts:38-49` `ranked()`; the P0 yield is in `claim.ts:66-71` | `rank.p0-first`, `p0.at-cap-next-handoff` | pass | M4 (P0 rule) KILLED. M5 ("most-unblocking first") SURVIVED the cited test; only the uncited `mutation-unit` `rank: unblocking more before priority` caught it. |
| B9 | met (gap in cited evidence) | Session gate `src/stages.ts:86` (`ticket.blocked`) and the start gate `src/claim.ts:191` (`start.blocked`) | `split.children-unblock-parent` | pass, raised timeout | M23 (stages gate) KILLED. M22 (start gate) SURVIVED the cited test; only uncited tests cover it (`m4-github.test.ts:71`, the `mutation-unit` table). |
| B10 | met | `src/claim.ts:71`, refusal `start.cap` | `cap.max-live-sessions` | pass | M6 KILLED |
| B11 | met | `src/claim.ts:92-94`: a worktree on branch `adlc/<key>` | `loop.xs-to-build` | pass | — |
| B12 | met (seam) | `src/claim.ts:198-210` runs the `concurrency.gate` command and refuses with `start.queued`; `contracts.ts:269` parses its usage output. The usage source itself is supplied by the project. | `gate.nonzero-exit-7-nothing-stored`, `usage.provider-record-check` | pass | M14 KILLED |
| B13 | met | `status.ts` role cards; `start --spawn` (`env.ts:248`) | `spawn.start-detached-in-worktree`, `card.outside-session-roles`, `wave.resume-from-published-state` | pass | — |
| B14 | met (caveat) | `src/host.ts:185` denies edits in the main checkout. The rule covers any agent outside a session worktree, not specifically the orchestrator. | `hook.deny.main-checkout-edit` | pass | M7 KILLED |
| B15 | met | `src/land.ts:62-89` `prBody`: AC→evidence table and the `Unverified:` line (`:84`) | `land.pr-body-unverified-line` (×3) | pass | M9 KILLED |
| B16 | met | `src/stages.ts:217-223` `uncovered()` | `brief.omitted-ticket-criterion-refused` | pass | M19 KILLED |
| B17 | met | Stage gates, hooks, proof, and CI as the final check | `loop.xs-to-build`, `flow.ticket-to-landed` | pass | (covered by the B5/B16/B30 mutations) |
| B18 | **met; TRACE under-claims it** | `src/setup.ts:85` fills the generated AGENTS block (`templates/agents-block.md`) with the run-app command and one command per configured check. TRACE files this row as `judgement`, citing an unrelated card line ("Read Brief and relevant source at HEAD."). | `agents-block.lists-checks` (exists but not cited) | pass | — |
| B19 | met | `src/host.ts:184,201`, refusal `hook.protected`; signed approvals | `hook.deny.protected-path`, `R62.authority`, `R62.N2-N3` | pass | M8 KILLED |
| B20 | met | `src/host.ts:67` `feedback()` runs on PostToolUse | `hook.post-edit-feedback` | pass | M20 KILLED |
| B21 | met | Pre-commit fallback (`setup.ts`), hooks fail closed, typed Brief approval | `precommit.installed-when-absent`, `precommit.not-authority`, `R62.brief-N1` (×6) | pass | — |
| B22 | partial (judgement, R59/8) | `cards/build.md` test ladder. Every task must name a check (tested), but choosing the right tests is the agent's judgement. | — | n/a | n/a |
| B23 | partial (judgement, R59/8) | `cards/verify.md`. The screenshot file is validated (`ui.ac-needs-screenshot`); actually driving the app is the agent's job. | — | n/a | n/a |
| B24 | met (stubbed `gh`) | `land` goes through `gh`, plus `templates/ci.yml`. The hosted run `live.github-land` is skipped. | `land.requires-gh` | pass | — |
| B25 | met (stubbed `gh`) | `src/tracker/github.ts:95-110` `required()`; workflow binding | `land.refuses-without-required-checks`, `R62-A.workflow-binding`, `R62-A.retarget-template` | pass | M15 KILLED |
| B26 | **partial (seam)** | `hook ci` runs whatever checks are configured, and doctor warns when no secret scan is a required check. ADLC ships no scanner, and `init` drafts gitleaks only when it is installed. Trace-2 rated this met under R59/3; this audit disagrees. | `ci.hook-runs-configured-checks` | pass | — |
| B27 | met (seam) | Same configured-check seam. "CI can run…" is satisfied. | `ci.hook-runs-configured-checks` | pass | — |
| B28 | **partial (seam)** | Doctor only checks that a required check is named like a preview (`setup.ts:392-393`). Nothing deploys a preview. | `doctor.audit-required-scan-and-preview` | pass | — |
| B29 | partial (judgement, R59/10) | `cards/land.md` friction ticket; `status --metrics` top reasons | (`status.metrics-top-reasons-next` passes but is not cited) | pass | — |
| B30 | met | `src/proof.ts:74-95` `fresh()`; `advance --prove` | `proof.freshness`, `advance.prove-runs-selection-then-gate` | pass | M13 KILLED by `proof.freshness`. The second test survived, which is expected because it tests the runner, not staleness. |
| B31 | met | `init --yes`, folded start, batch advance | `init.fresh-repo-yes`, `loop.xs-to-build`, `ticket.new-start-folds-start`, `advance.batch-resume-after-approve`, `usability.s1-at-most-18-commands` (×2) | pass | — |
| B32 | met | `src/setup.ts` doctor rows, effort, `unknown` | `doctor.rows-carry-effort`, `R62.doctor`, `R62-A.doctor-warning`, `doctor.env-keys-present-empty-missing`, `R62-S1.local-ci-fetches` | pass | — |
| B33–B37 | excluded | Technology opinions (brief #17) | — | — | — |
| B38 | met | 10 cards, plus the `slots` config | `card.outside-session-roles` | pass | — |
| B39 | met | `config.guides`, including an orchestrator-rules guide | `guide.role-card-orchestrator`, `guide.load-file-default-branch` | pass | — |
| B40 | met | Role cards and queue rows; code edits denied by the B14 hook | `card.outside-session-roles` | pass | — |
| B41 | met | `src/status.ts:165`: the packet opens with `criterion V<n>` lines | `card.ticket-criteria-shown-first` | pass | M10 KILLED |
| B42 | met | `contracts.ts:209` `uiTicket()` → `stages.ts:109` `brief.ui` | `brief.ui-required-for-ui-signal`, `ui.ac-needs-screenshot` | pass | M21 KILLED |
| B43 | met | File and skill guides loaded for the verify step | `guide.load-file-default-branch`, `guide.reviewer-role-card` | pass | — |
| B44 | met | `src/tracker/markdown.ts:161`: `needs-review` is the default label; `claim.ts:186` | `intake.source-defaults-needs-review` | pass | M12 KILLED |
| B45 | partial (recipe, R59/6 + R44) | The host keeps the "since last run" cursor. Re-running is idempotent (`intake.rerun-idempotent` passes, uncited). It cites the same README heading as B1. | — | n/a | n/a |
| B46 | met | `src/setup.ts:387`: doctor's `parallel` row | `doctor.parallel-areas-from-risk` | pass | — |
| B47 | met | `src/env.ts:176` `down()` runs `hooks.stop` | `env.down-runs-stop-only` | pass | — |
| B48 | met | `[ui]` review gate, repair/regress loop, browser-verify example | `ui.ac-needs-screenshot`, `review.repair-two-rounds-then-stuck`, `browsercheck.runnable-binds-screenshot-and-console` | pass | — |

**Counts for B1–B48 (43 in-scope rows): 36 met, 7 partial, 0 not met.**

- Recipes: B1, B45.
- Judgements: B22, B23, B29.
- Seams: B26, B28.

Trace-2 counted 37 MET, 2 RECIPE and 4 JUDGEMENT. This audit moves B18 from judgement up to met, and B26 and B28
from met down to partial.

## B. Owner guide rows B51–B55

| id | verdict | mechanism | test(s) | run | mutation |
|---|---|---|---|---|---|
| B51 | met | `src/config.ts:98-100` `guides:` map | `config.guide-schema: …` | pass | — |
| B52 | met | `stages.ts:189,196`: a skill is read from the current host, a file from the default branch | `guide.load-file-default-branch`, `guide.load-skill-current-host` | pass | — |
| B53 | met | `contracts.ts:213-229` `guideList`/`guideBlock` | `guide.list-all-flagged-first` | pass | M11 KILLED |
| B54 | met | `when:` matching, routed by role and stage | `guide.match-and-across-keys`, `guide.reviewer-role-card` | pass | — |
| B55 | met | UI guide entries | `guide.worked-example: …`, `guide.match-gui-check-adds-ui` | pass | — |

## C. Owner brief requirements 1–18

| # | ask (condensed) | verdict | evidence (all cited tests passed in this audit) |
|---|---|---|---|
| 1 | Objective guards and gates | met | `loop.xs-to-build`, `flow.ticket-to-landed`, plus the mutation kills in section D. Agent behaviour that remains is recorded judgement (DESIGN:922). |
| 2 | Office hours, grilling, gathering are mandatory | met | `gather.cite-out-of-range-refused`, `grill.intent-without-H-refused`, `loop.xs-to-build` |
| 3 | Many sessions and tickets at once | met | `cap.max-live-sessions`, `wave.two-sessions-stop-only-affected`, admission tests (M6 and M16 KILLED) |
| 4 | Checkpoints and sync; one session across machines | met (local transport) | `handoff.implement-A-final-test-B` uses two clones. A live second machine was not tested. |
| 5 | Parallel environments, including a remote machine spawning a subagent | met (ssh stub) | `env.compose-name-per-clone`, `remote.ssh-stub-take-and-spawn`. Live SSH needs the owner. |
| 6 | Extensible, no reinvention | met | `tracker.github.stubbed`, `land.archive-idempotent` (OpenSpec CLI) |
| 7 | Triage, progress, subloops | met | `status.sessions-ranked-by-wait-and-stage-age`, `rounds.monotonic-across-regress`, `split.children-unblock-parent` (raised timeout) |
| 8 | Context-appropriate testing | partial (judgement, R59/8) | Only the seam is tested: `verify.profile-union` |
| 9 | Best of both references | **partial / not proven** | The five rows trace-2 left open have passing tests now: `review.semantic-edit-after-reproof`, `land.semantic-edit-after-reproof`, `land.openspec-semantic-edit-stales`, `doctor.skill-lock-drift`, and `docs/dogfood/RUN.md` with `dogfood.minors`. The 141-row C ledger itself was not re-audited here, so the aggregate is not proven. |
| 10 | Lean | met | `budget.*` (26 passed), `layers.imports` |
| 11 | Markdown and OpenSpec; JSON only if required | met | `land.archive-idempotent`, `docs.config-yaml-parses`. TOON was considered and declined (DESIGN, R4). |
| 12 | Documented CLI | met | `docs.command-table-generated` |
| 13 | Swappable skills from one config | met | `gate.skill-stamp`, `gate.skill-stamp-current-host`, `config.default-slots`, `card.size-starts-rung` |
| 14 | Onboarding | met | `init.fresh-repo-yes`, `init.idempotent`, `readme.quickstart-literal-windows` |
| 15 | The repo develops itself | met (hosted CI not observed) | `release.guard-refuses-bad-tag-version-ancestry`, `spike.packed-bin`, `config.dogfood`, `dogfood.minors`; the local dogfood run is in `docs/dogfood/RUN.md`. No hosted CI or release run was observed (owner-only). |
| 16 | TypeScript, Node, Vite+ | met | `spike.packed-bin`; `package.json` |
| 17 | B1–B32 as the base requirement | **partial** | Section A: B1, B22, B23, B26, B28 and B29 are partial. |
| 18 | Progressive disclosure | met | B51–B55 above (M11 KILLED) |

**Brief counts: 15 met, 3 partial (#8, #9, #17), 0 not met.**

## D. Mutation spot-checks: 21 mechanisms, 19 killed, 2 survived

Each mutation was applied with a regular expression in `trace3/mut`. Each diff is saved as
`logs4/mut-*.diff` or `logs4/mgroup-*.diff`, and the source was restored afterwards. Where several mutations
ran together in one group, every failure was checked: each targeted test failed on the assertion specific to
its own mechanism.

| M | row | mechanism broken | cited test result |
|---|---|---|---|
| M1 | B2 | dedupe (`duplicate = false && …`) | KILLED (returned t-2, expected t-1 merged) |
| M2 | B5 | `refuse(true,'start.no-verification')` | KILLED |
| M3 | B7 | config `solo_labels` ignored | KILLED |
| M4 | B8 | P0-first sort clause removed | KILLED |
| M5 | B8 | unblock-count sort clause removed | **SURVIVED** `rank.p0-first`; caught only by the uncited `mutation-unit` |
| M6 | B10 | `start.cap` never refuses | KILLED |
| M7 | B14 | main-checkout deny removed | KILLED |
| M8 | B19 | protected-path deny removed | KILLED |
| M9 | B15 | `Unverified:` line removed | KILLED (3 tests) |
| M10 | B41 | criterion prefix removed | KILLED |
| M11 | B53 | guide sort (matches first) removed | KILLED |
| M12 | B44 | `needs-review` default removed | KILLED |
| M13 | B30 | `fresh()` ignores changes since the proof | KILLED (`proof.freshness`) |
| M14 | B12 | usage gate always `ok` | KILLED |
| M15 | B25 | `requireProtection` removed | KILLED |
| M16 | B6 | file-overlap and risk-overlap admission removed | KILLED (3 tests; the disjoint control still passes) |
| M19 | B16 | `uncovered()` always empty | KILLED |
| M20 | B20 | `feedback()` iterates over nothing | KILLED |
| M21 | B42 | `brief.ui` never refuses | KILLED |
| M22 | B9 | `start.blocked` never refuses | **SURVIVED** `split.children-unblock-parent` |
| M23 | B9 | session `ticket.blocked` never refuses | KILLED |

## Findings

### Blocker

None. Every cited test exists and passes at 26cd8c4, and no capability lacks a mechanism.

### Major

1. **`baseline.test.ts` + TRACE.yaml prove that test names exist, not that tests pass or check anything (§0).**
   A `test.runIf(false)` that never runs and a test that asserts nothing were enough to satisfy B2 and B5:
   49/49 passed. Only `npm test` running the same files catches a failing test; nothing ever catches a vacuous
   one. Fix:
   - match the whole title or an `id:` prefix, not a substring;
   - treat `runIf`/`skipIf` as skipped;
   - cross-check the cited names against a JSON reporter run so they must have passed.
2. **Brief #9 is not proven complete.** The five rows trace-2 left open (F1, F2, C139) now have passing tests
   or a run record. However, nobody has re-audited the 141-row reference-feature ledger since cc0bd7f.
   Claiming #9 as met without that re-audit would be an assumption.

### Minor

3. **Cited evidence misses part of two mechanisms.**
   - B8: the cited `rank.p0-first` cannot tell "most-unblocking before priority" apart from priority-only
     ordering (M5 survives).
   - B9: the cited split test never exercises `start.blocked` (M22 survives).

   In both cases uncited tests cover the gap. Cite `rank: unblocking more before priority` and
   `m4-github.test.ts:71` in TRACE.yaml.
4. **B18 is filed as judgement although it has a mechanism and a passing test.** Its judgement evidence is
   also unrelated: `cards/gather.md` "Read Brief and relevant source at HEAD." More generally, B18, B22, B23
   and B29 all cite the same long DESIGN line, so the judgement check proves nothing specific to any of them.
   Re-file B18 as met with `agents-block.lists-checks`.
5. **B26 and B28 are rated met only at the seam.** No secret scan or preview deploy runs; doctor merely warns
   when none is required. That is honest under R59/3, but it is partial against the literal baseline.
6. **`split.children-unblock-parent` exceeds the 240 s `testTimeout` under load.** It timed out once, then
   took 388 s (and 252 s during a mutation run) with the limit raised. It is a flake risk on a busy host.
7. **Combined titles and shared headings hide what each row actually rests on.**
   - Shared titles: B4 and B44 rest on one test; so do B28 and B32's `doctor.rows-carry-effort`.
   - Shared heading: B1 and B45 cite the same README heading.
8. **Live conformance is still owner-only and unchanged since trace-2:** hosted CI, real `gh` landing
   (`live.github-land` is skipped), live SSH, and live Claude Code and Codex hosts. B24, B25 and brief #4, #5
   and #15 rest on stubs.

## Comparison with earlier audits

- **traceability.md (de16f19):** 28 met and 15 partial for the baseline; 12 met and 6 partial for the brief.
  Its ledger was not re-run row by row here. Only the B rows were re-verified, through section A.
- **traceability-2.md (cc0bd7f):**
  - Agree: trace-2's recipe and judgement rows (B1, B45, B22, B23, B29); its MET rows otherwise hold, and 19
    of them were mutation-confirmed here.
  - Disagree: B18 should be met. B26 and B28 should be partial.
  - Brief #15 moves from PARTIAL to met, now that the local dogfood run is recorded.
  - Brief #9 stays partial.
- **What trace-2 did not do:** it ran no mutations and did not examine what `baseline.test.ts` actually checks.

## Runs appendix

- Cited tests, per file:
  - `trace3/runs3.txt`: 17 files, from the cut-off attempt; its logs were spot-checked.
  - `trace3/runs4.txt`: the remaining 7 files, plus a combined run of 14 files with 37 passed and 0 failed.
  - Every cited name in TRACE.yaml and in section C passed.
- `split.children-unblock-parent` failed only through a timeout at the 240 s default.
- Mutations: `trace3/mutations.txt`. Logs: `trace3/logs4/mut-*`, `trace3/logs4/mgroup-{A,B,C,D}.*`.
