# M6 review (Opus): correctness, trust boundaries, first-run reality

Reviewed: `m6` at `4a7a595` (diff `0d396f0..4a7a595`), in a private clone. Built, `npm pack`ed,
installed from the tarball and driven by hand from Git Bash on Windows 11 / Node 26.13.1 in
fresh repositories with local bare origins. Stubs: `gh` (fails, or answers `pr list` from an env
var) and `claude` on PATH; the real `codex` was on PATH, so both hosts were detected; `HOME` and
`USERPROFILE` pointed at an empty scratch home. The main checkout was not touched except for this
file.

Lane: the guide list and matcher (shared with admission), `--guide` loading, review axes, metrics
and facts, the `protect.commands` schema and doctor row, onboarding from the tarball, Codex
files, and whether 20 sampled tests fail when their behaviour is reverted.

## Verdict

**No blockers. 1 major, 13 minor.** The guide list, AND matching, the directional matcher,
`--guide` refusals and the labelled block, review axes and the facts JSON all behave as ADR 0013
and 0021 specify. Admission did not regress: a brute-force comparison found no new false
negatives (below). Every test in the sample failed when its behaviour was reverted. What remains
is mostly about first-run reality: an optional guide can turn a teammate's `doctor` red, doctor
reports a missing pre-commit fallback as `ok`, metrics count withdrawn findings, and the README
gets the NEXT that `land` prints without GitHub wrong. The `protect.commands` hook call is not
wired yet (the integrator is adding it), so the e2e half of `hook.deny.protected-command` still
skips.

## Findings

| ID | Sev | File:line | Problem | Reproduction | Smallest fix |
| --- | --- | --- | --- | --- | --- |
| F1 | major | `src/setup.ts:342`, `:252-257` | `init` proposes a guide when its skill is in the **home** directory only. The guide is committed, so on every teammate's machine without that personal skill, doctor row `skill` is `gap` and exits 3. That holds `init` and `doctor` red over an *optional* guide, which goes against "guides are never required". Deviation 1 (either host) makes this more likely. | Put `impeccable` in `~/.claude/skills` only. In a fresh repo run `adlc init --yes`: 3 `skill: impeccable` guides are drafted. Commit and push, then `HOME=<empty> USERPROFILE=<empty> adlc doctor` prints `codebase gap skill impeccable is not installed`, NEXT `npx skills add impeccable`, exit 3. | Propose only when the skill resolves **in the repository** (`f && !f.path.startsWith('~')`). Or make a guide-only skill (one that fills no slot) that is missing everywhere a `warning`, not a gap. |
| F2 | minor | `src/status.ts:278-279` | Metrics tally finding titles across all statuses, so `withdrawn` (not real) findings count too. The weekly NEXT then proposes promoting one into a rule. | Repo b: `t-1` raises R1 `[architecture] arch issue`, then withdraws it. After the squash-merge, `adlc status --metrics` prints `finding 1x: [architecture] arch issue` and `NEXT: adlc ticket new "promote rule: [architecture] arch issue" --label factory-repair`. | `f.findings.filter((x) => x.status !== 'withdrawn')` (or `open`, `closed` and waived only). |
| F3 | minor | `src/status.ts:252-257` | `--metrics` spawns `git rev-parse`/`show` for **every ticket**, sessions or not, plus `loadSession` and `tracker.done` (a `git ls-tree` each) per session. It is linear in tickets: 27 tickets with 3 sessions took 4.5 s against 2.2 s for `status`. At 1,000 tickets that is minutes. Only `--metrics` is affected; plain `status`, `next` and the hook keep their previous call pattern (`next <key>` now reads the ticket once more in a session). | `time adlc status --metrics` with 27 tickets. | Run `git for-each-ref refs/remotes/origin/adlc/` once and `ls-tree origin/<default> .adlc/sessions/` once, then read only the sessions that exist and pass `done` from that listing. |
| F4 | minor | `README.md:155`; ADR 0021 l.164 | Both say that without GitHub `land` exits 7 with `NEXT: gh auth status`. As built it prints `NEXT: adlc land t-1  # gh: not logged in`. | README quickstart run literally up to `adlc land t-1` with a failing `gh`. | Change the README and ADR text to the NEXT as built, or make the refusal's cmd `gh auth status`. |
| F5 | minor | `src/setup.ts:133,138,206` | When the git pre-commit fallback is skipped (an existing `.git/hooks/pre-commit` or `core.hooksPath`), doctor prints `hooks ok skipped: existing hook`. Codex then runs with no adlc pre-commit guard, and the audit table says `hooks / ok / none`. This is a false pass in the "honest audit" (the row predates M6, but M6 owns the audit table). | Repo b (own pre-commit hook) and repo c (`core.hooksPath=.husky`): `adlc doctor`. | Make a `skipped:` result a `warning`, with the fix "call `adlc hook pre-commit` from your hook". |
| F6 | minor | `src/setup.ts:262-265`; `templates/doctor.json` `commands[3]` | The dead-entry check for `protect.commands` misses entries that block the loop: `adlc review` (the verify card), `adlc land`, `adlc ticket new` (the cards' friction and spotted lines). It also misses entries that can never match after `normalize()` collapses whitespace and runs `posix.normalize` on paths: `"  "`, `"git  push"`, `"./x"`. The schema also accepts `" *"`, `"* *"` and `"  "`. | `protect.commands: [" *", "migrate deploy", "rm 'x'", "adlc review", "  ", "git  push", "npm test", "adlc land"]`, then `adlc doctor`: only ` *` and `rm 'x'` are flagged. | Add `adlc review t-1 --stage code --input -; adlc land t-1; adlc ticket new x` to the loop list. Flag an entry where `normalize(e) !== e.trim()` or that has a run of whitespace. |
| F7 | minor | `src/contracts.ts:178-186`, `:199` | `literalGlobs` accepts `./src/a/**`, `src/a/` and `src//a`, and `wild()` ignores extglob (`@(`, `!(`, `+(`), which `matchesGlob` honours. So `./src/a/**` vs `src/a/**` and `src/@(ui\|web)/**` vs `src/ui/**` do not overlap, both for admission and for guides, though one path matches both. This predates M6: the prefix test had the same gaps. | Unit probe: `overlaps(['src/a/**'],['./src/a/**'])` and `overlaps(['src/@(ui\|web)/**'],['src/ui/**'])` are both `false`, while `matchesGlob('src/ui/a','src/@(ui\|web)/**')` is `true`. `ticket new … --files "./src/ui/y/**"` is accepted. | Refuse `.` and empty segments in `literalGlobs`; add `(` and `!` to `wild`. |
| F8 | minor | `src/contracts.ts:211` | Case is inconsistent. Literal segments compare case-sensitively, but `matchesGlob` on a single segment matched `ui` against `U*` (on Windows and through `posix`). So `src/U*/**` meets `src/ui/**`, but `src/UI/**` does not. | Unit probe: `overlaps(['src/U*/**'],['src/ui/x/**'],true)` is `true`; `overlaps(['src/UI/**'],['src/ui/**'])` is `false`. | Decide on one rule and document it. Cheapest: compare wild segments with `matchesGlob(a, b, …)` on whole paths, as `inScope` does. |
| F9 | minor | `src/stages.ts:158-161` | The guide scrub keeps CR, and `\r` redraws the line in a terminal. The `<blob7>` end mark is 28 bits, so a committed file can be ground until it contains its own blob prefix. The ADR's "its text cannot contain" is not strictly true. Bidi controls (`Cf`, U+202E) pass both the scrub and the `summary` rule. Low risk, because guide files pass default-branch review. | `docs/agents/ui-verify.md` containing `cr\rOVERWRITE` prints `cr^MOVERWRITE` inside the block. The schema accepts the summary `a‮b`. | Print a lone `\r` (not `\r\n`) as `?`; add `\p{Cf}` to both rules; use 12 hex characters for the mark. |
| F10 | minor | `src/setup.ts:258-259`; `templates/doctor.json` `guide` | The doctor `guide` and `skill` ok rows do not name the guide. A config with 12 file guides prints 12 identical `guide file resolves on the default branch` lines, and the gap rows name the file only in the message. | `adlc doctor` on repo b. | Make the detail `guide <name>: <file> resolves`. |
| F11 | minor | `src/setup.ts:285-290`, doctor fixes | `next.cmd` is often prose, not a command: `Configure verify.checks and fallback in adlc.yaml; commit and publish`, `Commit the guide file … rerun adlc doctor`. The envelope contract ("Run `next.cmd`") and `test/helpers/fresh.ts onboard()` run it in a shell. | Empty repo: `adlc init --yes` twice prints `NEXT: Configure verify.checks …`, exit 3. | For prose fixes, set `cmd: 'adlc doctor'` and move the prose into `why`. |
| F12 | minor | `src/setup.ts:363-370` | The first `init` prints a blank line and the NEXT, with no list of the files it wrote or what it skipped (for example `skipped: existing hook`). | `adlc init --yes` in a fresh clone. | Have `human()` render `precommit` and the drafted files, or a one-line summary. |
| F13 | minor | `src/status.ts:337` | In triage, `next <key> --card --role reviewer` silently ignores `--role` and prints the triage card. Plain `next --role bogus` (outside a session) is not validated and just flags no role guides. | `adlc next t-5 --card --role reviewer` prints `role: explorer`; `adlc next --role bogus` exits 0. | Refuse `--role` without `--card`, and validate it against the role enum on every path. |
| F14 | minor | `README.md:92-96` | The by-hand demo says to set `attest: self` "before the Configure ADLC commit", but this sits in step 3, after step 2 has already made and pushed that commit. Read literally, the reader must commit and push again; the README does not say so. | Follow steps 2 then 3 in order. | Move the sentence into step 2, or add "commit and push it". |

Not findings (checked): a symlink guide file prints its link text and never follows it. A guide
file only on the session branch is never read (config and file both come from `origin/main`, as
shown by the `source:` SHA). `..`, absolute, drive, UNC, `:` and newline `file` paths are
refused. `skill: ../x` and `C:x` are refused. `__proto__` and `constructor` as guide names
return `guide.unknown`. `--guide` writes nothing and exits 0 or 2/3, never 4, so it cannot pass
for a gate. `commandMatches` handled 200 KB of text against a 99-piece pattern in 8 ms.

## Admission regression check

A brute-force comparison over 845 globs (13 segment forms, depth 2–3; 714,025 pairs) used
`matchesGlob` on 4,680 sample paths as ground truth. The new symmetric `overlaps` had **0 false
negatives** and 38,314 conservative false positives (wild against wild, and `**` against dot
segments, by design). The ADR's six A2 results all hold in both directions, and
`packages/web/src/**` × `packages/api/src/**` no longer conflicts. Remaining gaps: F7 (`./`,
extglob), which the prefix test shared, and F8 (case).

## Guides walk-through (repo b: the A8 example plus `pkg-ui: packages/*/src/ui/**`, `any-ui: **/ui/**`)

| Context | Flagged | As specified |
| --- | --- | --- |
| Outside a session, plain `next` and `--card` (orchestrator) | `orchestrator-rules` | yes; path-only guides fail with no ctx paths |
| Triage `t-1` (ui, `src/ui/settings/**`) | `any-ui` | yes (the label is used as written; `ui-*` need a stage) |
| Triage `t-2` backend `src/api/billing/**` | none (`api-conventions` needs a stage) | yes |
| Triage `t-3`, no labels and no files | none | yes |
| Triage `t-4`, 41 file globs | `any-ui` (from `src/ui/x/**`) | yes |
| Triage `t-5` `packages/web/src/ui/**`; `t-7` `packages/api/**` | `pkg-ui`, `any-ui`; none | yes (A9 monorepo) |
| `t-1` office-hours, gather, grill | `any-ui` | yes |
| `t-1` plan (builder and `--role reviewer`) | `ui-direction`, `any-ui`; the reviewer card adds `axes:` | yes |
| `t-1` build, scope `src/**, test/**` | `ui-build`, `ui-motion` (`any-ui` no longer: `**/ui/**` × `src/**` directional) | yes |
| `t-1` verify (reviewer default) | `axes:` line, then `ui-critique`, `ui-verify`; `--role builder` keeps `axes:` and drops `ui-critique` | yes |
| SessionStart hook with 24 ready rows | 15 state lines, then all 16 guide lines and NEXT | yes |
| `brief.ui` | A `ui` ticket whose Brief has no `[ui]` AC: exit 3, `brief.ui`; passes with `[ui]` | yes |
| `--guide`: over 16,384 B (ASCII, and multibyte 16,386 B), NUL, a directory, missing | exit 3 `guide.file-size`, `guide.file-binary`, `guide.file-missing`; exactly 16,384 B multibyte prints in full | yes |
| `--guide`: fake `NEXT:`, fake END mark, `## Answers`, ANSI, BEL, DEL, C1 CSI | inside the block; controls print `?`; the real mark is the blob id | yes, except F9 (CR) |
| `--guide` skill for the other host only | exit 3 `guide.skill-missing` with an install hint; NEXT returns to the card (deviation 2) | yes |

Review axes: a new finding with no axis gets `review.axis` (exit 2), and the fix lists the axes.
An unknown slug gets `review.axis`; a malformed one gets `review.input`. After `architecture`
was removed from config, the open R1 could still be repeated (any input axis is ignored and the
stored one kept) and withdrawn. The packet prints the current axes.

Metrics and facts: mid-flight, dropped (`state: dropped`, `done: false`), corrupt frontmatter
(`{key, invalid: true}`, isolated; the text silently says `sessions: 2`), and squash-merged with
the branch deleted (`state: running`, `done: true`, `pr: 7` from one `gh pr list`). One `gh`
call per run. The facts carry every field the README recipes use, under `data.facts`.

## Onboarding

- (a) Empty clone with no commits: `init --yes` exits 3 and prints only the NEXT. Following it,
  the second `init` exits 3 at `tests gap`, whose NEXT is prose (F11). With no package.json that
  gap is correct.
- (b) A repo with `.claude/settings.json` (own hook, env and permissions), `AGENTS.md`, its own
  pre-commit hook, `ci.yml`, `impeccable` (`.claude` only) and `emil-design-eng` (`.agents`
  only). Nothing user-owned was lost: the settings were merged (keys reordered), the `AGENTS.md`
  block appended, and the hook and `ci.yml` left alone. All four UI guides were proposed. Doctor
  warned once per missing host, then stopped at `gh` (`unknown`, exit 7, honest). A second
  `init` and plain `init` changed no file. The hook skip showed `ok` (F5).
- (c) `CLAUDE.md` with user content and `core.hooksPath=.husky`: `@AGENTS.md` was appended once.
  A user-edited `.agents/skills/adlc/SKILL.md` was overwritten. That file is adlc-owned, but it
  is replaced silently. The husky hook was untouched, and doctor said `ok` (F5).
- Codex: the AGENTS block, `.agents/skills/adlc/SKILL.md` and the git fallback were generated,
  and a rerun of each was idempotent.

## README quickstart, literally

| Step | Result |
| --- | --- |
| 1 `npm i -g adlc-loop` | Not published (the README says so). The fallback `npm ci --ignore-scripts && npm run pack` produced `dist/adlc-loop-0.0.0.tgz` (prepack builds). I installed it locally, not with `-g`, to keep the machine clean |
| 2 `adlc init --yes` | exit 3: a blank line, then the NEXT the README quotes (F12) |
| 2 commit, push, `init --yes` | Doctor ran; exit 7 on `gh: not logged in`, as the README warns. The `attest: self` sed had to be done before this commit (F14) |
| 3 `ticket new … <<EOF`, `start t-1` | ok; `cd` printed |
| details: `cd ../app.wt/t-1`, `next --card`, brief, `approve`, evidence, decisions | ok (exit 4 at the approval, as documented) |
| tasks, commit, push, `advance` with scope | ok, moves to build |
| edit, tick, commit, push, `proof`, `advance` | ok. "edit test/greeting.test.mjs" is a manual step with no command |
| `review … findings: []`, `advance` | ok, moves to land |
| 4 `adlc land t-1` | exit 7, but NEXT is `adlc land t-1  # gh: not logged in`, not the `gh auth status` the README says (F4) |
| Recipes: Verify-to-CI | `facts.json` is the envelope; the facts are under `.data.facts`, which the recipe does not say |

## Tests reverted (20 sampled; each behaviour was reverted in the clone, its test run alone, then restored)

All 20 failed when their behaviour was reverted. The baselines were green (`guides-load` 9/9;
`m6-features` + `m6-onboarding` 13 passed, 1 skipped).

| Reverted | Test that failed |
| --- | --- |
| `meet`: context `**` absorbs a literal guide segment | `guide.glob-directional` (4) |
| AND→OR across `when` keys | `guide.match-and-across-keys` |
| no matches-first sort | `guide.list-all-flagged-first` |
| `GUI check:` regex broken | `guide.match-gui-check-adds-ui` |
| Brief `[ui]` AC regex broken | `guide.match-ui-ac-adds-ui` |
| command text not case-folded | `hook.deny.protected-command` (unit half) |
| brace `/` rule removed | `config.guide-schema` |
| `summary` line rule removed | `config.guide-schema` (4) |
| human-touch tie-break reversed | `status.metrics-human-touches` |
| `done` forced false | `status.metrics-json-raw-facts` |
| `Regression (…)` regex broken | `status.metrics-top-reasons-next` |
| corrupt session not isolated | `status.metrics-json-raw-facts` |
| reviewer role loses `axes:` | `guide.reviewer-role-card` |
| file cap 16,384→16,385 | `guide.file-size-binary` |
| control scrub removed | `guide.load-file-default-branch` |
| `brief.ui` refusal removed | `brief.ui-required-for-ui-signal` |
| repeated ID re-validates its axis | `review.axis-removed-open-finding` |
| doctor dead-command check disabled | `config.protect-commands-shape` (e2e) |
| init proposes a slot-filling guide | `init.proposes-installed-guides` |
| offline origin `gap` instead of `unknown` | `doctor.unknown-offline` |

Gaps that no test covers: withdrawn findings in the tallies (F2), and CR in guide text (F9). The
hook half of `hook.deny.protected-command` skips until `host.ts` calls `commandMatches`, so the
deny path is untested on this branch.

## Verified working

- The guide schema: name, summary, `use`, skill pattern, file rule, xor, empty or duplicate
  selectors, unknown stage or role, the cap of 16, the brace rule, and the root-covering `**`
  and `./**` refused.
- `next` on every surface (plain text, `--json` `data.guides`, `--card`, `--role`, SessionStart):
  the full list, matches first, each group in config order, keys honoured.
- `--guide`: read-only. Config and file both come from `origin/<default>`, so a worktree or
  session-branch edit changes neither. Labelled block, size, binary, missing, unknown name,
  current-host skill lookup, and a NEXT back to the card.
- B42: the office-hours `brief.ui` gate, plus the `ui` context from a `GUI check:` line or a
  `[ui]` AC.
- B1 axes: required, configured, a removed axis on an open finding, and `axes:` on the reviewer,
  verify and land packets.
- B2 facts: merged with the branch deleted, dropped, corrupt and mid-flight. `pr` comes from one
  `gh` call and is `null` when `gh` fails.
- `protect.commands`: the schema limits, a matcher linear in its input, and doctor flags quotes
  or backslashes and loop-blocking entries (partly; F6).
- Doctor: `data.areas` and the closing table; offline origin `unknown`, exit 7; per-host skill
  warnings; guide file checks.
- `init`: idempotent, never edits an existing `adlc.yaml`, skips a guide whose skill fills a slot,
  and preserves user settings, the `AGENTS.md` text and hooks.
