# ADR 0021: guides, the round-5 items and M6 as built

Accepted, 2026-11-12. Records what the build of [ADR 0013](0013-guides-and-round5-features.md)
and the DESIGN §12 M6 row produced, where it departs from either, and the caps it raises. Built
in a worktree from `bootstrap@0d396f0`, in parallel with a fix pass that owns `env`, `claim`,
`proc`, `host`, `land`, `tracker/*`, `git`, `session` and `proof`.

## Built

| ADR 0013 | Where | Tests |
| --- | --- | --- |
| A1 schema | `config.ts` (`guides`, strict selectors) | `config.guide-schema` |
| A2 matcher `meet`; brace rule | `contracts.ts` (`overlaps`, `literalGlobs`) | `guide.glob-directional`, `admission.glob-segments`, `guide.match-*` |
| A3 one list on every `next` surface | `contracts.ts` (`guideList`, `guideBlock`, `human`), `status.ts`, `host.ts` | `guide.worked-example`, `guide.list-all-flagged-first`, `guide.plain-next-and-hook`, `guide.reviewer-role-card`, `guide.role-card-orchestrator` |
| A4 `next --guide` | `status.ts` (`guide`), `stages.ts` (`skillFile`, `guideFile`) | `guide.load-*`, `guide.file-size-binary`, `guide.unknown-exit-2`, `guide.during-human-wait` |
| A5 B42 `[ui]` rule | `stages.ts` office-hours gate, `contracts.uiTicket` | `brief.ui-required-for-ui-signal` |
| A6 init proposals | `templates/guides.yaml`, `setup.ts` | `init.proposes-installed-guides` |
| A7 doctor: skills and guide files | `setup.ts` | `doctor.guide-resolves`, `doctor.skill-lock-drift` |
| A10, B6 prose | cards, skill, agent template | `cards.r56-lines` |
| B1 review axes | `config.ts`, `review.ts`, `session.ts` (one line), `status.ts` packet | `review.axis-*` |
| B2 facts and human touches | `status.ts` (`fact`, `metrics`) | `status.metrics-human-touches`, `status.metrics-json-raw-facts` |
| B3 `protect.commands` | schema in `config.ts`, matcher `contracts.commandMatches`, doctor row; hook call not wired (below) | `config.protect-commands-shape`, `hook.deny.protected-command` |
| B5 ticket `x-*` | built by the fix pass | `ticket.x-keys-preserved` |
| B7 recipes | `README.md` | run by hand (below) |
| C parallel areas | `setup.ts`, `templates/doctor.json` | `doctor.parallel-areas-from-risk` |

M6 (DESIGN §12): `init` drafts a `secrets` check when `gitleaks` is on PATH and proposes guides;
`doctor` rows carry an area and a fix, an unreachable origin is `unknown` (exit 7), the envelope
has `data.areas` (area, worst state, `auto|manual|none`) and the text ends with that table;
`status --metrics` prints sessions and done, the `factory-repair` share, outcomes per gate skill
stamp, the top five regress reasons and finding titles, human touches, and
`NEXT: adlc ticket new "promote rule: …" --label factory-repair`; the packed smoke script runs
`init --yes`, `ticket new`, `start`, `next` on a fresh repository. Codex files already existed;
`codex.agents-block-skill-and-precommit` now tests them. `M6` joins `built` in the spec-sync
guardrail, and the M6 row of DESIGN §12 lists the ADR 0013 E ids.

## For the integrator: `src/host.ts`

`protect.commands` matching belongs to the hook. Add to the import from `./contracts.js`
`commandMatches`, and as the first statement of the `else if (shellTools.includes(tool)) {`
branch (after the base config is parsed; `text` is the normalised command):

```ts
for (const entry of config.protect.commands)
  refuse(!commandMatches(text, entry), 'hook.deny', 'adlc next', 'protected command: ask a human');
```

`hook.deny.protected-command` in `test/m6-features.test.ts` skips its hook half until `host.ts`
contains `commandMatches(`; with these lines applied it passed here. `host.ts` is then about
306 lines, so its cap is raised to 310 below.

## Edits outside the owned modules

| File | Edit | Why |
| --- | --- | --- |
| `src/session.ts` | `findings[].axis` is a slug, not the four-value enum (one line) | B1: a project axis such as `architecture` must be storable |
| `src/host.ts` | SessionStart keeps 15 lines of state, then the guide block and NEXT (+4 lines) | A3; no other place can keep the list past the cut |
| `test/budget.test.ts` | caps below; `templates/guides.yaml` counted as prose | ADR 0013 A6 |
| `test/guardrails.test.ts` | `built` includes `M6` | spec-sync |
| `test/m4-ci.test.ts` | one expectation filters the new `parallel` warning row | C adds a warning when `risk: {}` |
| `package.json` | `test:fast` runs `guides-unit` and `m6-unit` | fast lane |
| `scripts/packed-bin.mjs` | the smoke steps | `smoke.packed-bin` |
| `docs/design/DESIGN.md` | §5 `next` synopsis, §11 line counts, §12 M6 ids | the rest of the fold is the director's |
| `test/helpers/fresh.ts` | new: a repository `init` has never seen | shared by the M6 and guide tests |

## Deviations from ADR 0013

1. **`init` proposes a guide when its skill resolves for either agent host** (A6 said the current
   host). `init` is run by a human in a plain terminal, where the current host is `.agents`; a
   Claude Code user would never be offered a guide. Doctor still warns per host.
2. **`guide.skill-missing` returns to the card** (`adlc next <key> --card`); A4 names no NEXT for
   it. The file refusals keep `adlc doctor` as specified. A guide is never required, so the card
   is the command that makes progress.
3. **Detected hosts** (A7) are the hosts whose CLI (`claude`, `codex`) is on PATH; with neither,
   both. A missing skill for a host nobody runs would otherwise warn forever.
4. **Skill-lock drift compares names**, not hashes: doctor warns when `skills-lock.json` lists a
   used skill the repository does not have, or omits one it has. adlc owns no lock format and a
   guessed hash would warn on every run.
5. **Facts carry the session's own records**: `gates` (with `sha` and `skill`), `rounds` (with
   `plan`, `cap`, `red`) and `findings` (with `cite`, `impact`, `resolution`) are supersets of
   the fields B2 lists, so a script can also recompute the per-stamp outcomes.
6. **Finding titles are tallied by axis**, not by stage and axis (DESIGN §13): a finding does not
   record the review stage that raised it.
7. **`templates/guides.yaml` is block YAML, 21 lines**, not five flow lines: two summaries contain
   commas, which a flow mapping reads as separators, and the formatter expands flow maps.
8. **`ticket.x-scalars-kept`** is the fix pass's `ticket.x-keys-preserved`; the M6 row names that.
9. **Triage context** uses the ticket's labels as written (A2 table, row 2); the `GUI check:`
   and `[ui]` signals apply once a session exists.
10. **The control scrub** replaces every `Cc` character except tab, LF and CR, so C1 controls and
    DEL print as `?` too.
11. **Doctor refuses dead `protect.commands` entries** (not in ADR 0013): one containing a quote,
    caret or backslash can never match the normalised text, and one matching a lifecycle command
    (`adlc next`, `adlc advance`, `adlc proof`, `git commit`, `git push origin adlc/<key>`)
    would stop every session.

## Behaviour changes to existing code

- `next()` no longer takes the gate table: the "Verification implementation is pending" fallback
  and the unreachable `milestone.boundary` refusal are gone (ADR 0019 left both for M6). `adlc
  land <key>` at verify now prints `adlc advance <key>`.
- A new review finding without `axis` is refused (`review.axis`); the input default `spec` is gone.
- `literalGlobs` refuses a `/` inside braces for scope, ticket `files`, `protect.paths` and guide
  paths: the segment matcher splits on `/`.
- Admission uses the segment matcher: `packages/web/src/**` and `packages/api/src/**` no longer
  conflict; a path both globs can match still does.
- The gate stamp looks for a slot skill under `.claude` (repository, then home) before `.agents`;
  before, both repository copies came first.
- `doctor` offline: the origin row is `unknown` and the exit is 7 (was `gap`, 3).
- `plan.tasks` and guide `file` share one repository-relative rule; the message is now
  "Repository-relative path".

## Not built

- Doctor rows 1 (Node and git versions), 2 (working copy differs from base), 4 (`adlc.id`,
  `adlc.machine`), 5 (tracker reachable), 8 (the warnings), 13 (`env.root`, long paths), 14 (ssh
  machines), 16 (local `adlc/*` ahead) and the OpenSpec range check of row 7. None has an M6
  acceptance id; each costs lines the cap does not have to spare after ADR 0013.
- `init` questions (it behaves as `--yes`), slot suggestions and the commented example when no
  script is found.
- The version stays `0.0.0`; cutting 1.0 is a release step.

## Budget

ADR 0013 estimated 111 source lines for its items; ADR 0019 allowed about 300 for guides, the
round-5 items and M6 together. Measured: **4,836 → 5,109** (+273), under the 5,200 cap.

| Module | Before | After | Cap | Buys |
| --- | ---: | ---: | ---: | --- |
| `config` | 162 | 195 | 200 | guide schema, `review.axes`, `protect.commands` |
| `contracts` | 356 | 402 | 410 | `meet`, guide list and block, `uiTicket`, `commandMatches`, `human` tails |
| `stages` | 563 | 577 | 580 | `skillFile`, `guideFile`, the `[ui]` Brief rule |
| `status` | 256 | 377 | 380 | guide context and `--guide`; facts and `--metrics` |
| `setup` | 328 | 380 | 380 | skill, guide, command and parallel rows; audit table; init proposals |
| `review` | 236 | 239 | 240 | axis rule |
| `host` | 298 | 302 | 310 | SessionStart keep; room for the matcher call |

The ADR 0013 items take about 200 of the 273 and M6 about 70. The estimate missed the formatted
size of the zod schema (33 lines against 16), the context computation and three return shapes in
`next`, the `human()` rendering, and the skill audit doctor row 6 needed in any case. Prose:
221 → 253 of 900 (cards +11, skill 0, agent template +1, `guides.yaml` +21).

## Verification (Windows 11, Node 26.13.1)

`npm run check`, `lint`, `fmt -- --check`, `typecheck`, `build`, `pack` and
`smoke:packed-bin` (now with `init --yes`, `ticket new`, `start`, `next`) pass on the final
tree. `npm run test:fast`: 8 files, 309 tests.

`npm test`, one foreground-equivalent run of the whole suite: 46 files, **717 passed, 2 failed,
2 skipped** in 829 s. The two failures, both rerun green on the final tree:

- `doctor.branch-protection-check` expected exactly one warning row; the new `parallel` row
  (`risk: {}`) is a second. The expectation now filters that area.
- `hook.post-edit-nomatch-fast` measured over its 300 ms limit while a second CLI session (the
  README run) was using the machine. Alone it measured 223 ms. CLI start-up is unchanged: 155 ms
  before, 157 ms after (median of 25, bundle 595.91 → 610.52 kB). The limit has no headroom on
  this machine, as ADR 0019 records.

After those two fixes the new and affected files were rerun together (7 files, 41 passed, 2
skipped); the whole suite was not run a second time. Skipped: `live.github-land` (opt-in) and
the hook half of `hook.deny.protected-command` (above; it passed with the three lines applied).

By hand, from the installed tarball in a scratch repository with a local bare origin: the README
quickstart through `init`, one change ticket gate by gate to the land stage (`adlc land` then
exits 7, `NEXT: gh auth status`, as the README says), and an evidence ticket to `done`. Found
and fixed while doing so: nothing in `src/`; the README states that `attest: hook` needs the
reviewer subagent and that a ticket without `--files` runs alone.

Not verified: Linux, macOS, Node 24, live Claude Code hooks and subagents (so the SessionStart
guide block in a real host), Codex, live GitHub, real ssh, npm publish. No mutation sample was
run on this change; that is the next review step.
