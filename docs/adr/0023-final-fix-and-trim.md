# ADR 0023: Final fix-and-trim pass

Accepted, 2026-11-12. Applies the M6 correctness review ([m6-opus](../reviews/m6-opus.md), F*) and
experience review ([m6-spark](../reviews/m6-spark.md), X*, m*, n*) to `bootstrap` at `de16f19`, adds
the parallel-environment receipt and reservation, and trims runtime source from 5,195 to 5,100
non-blank lines. The hard cap in `test/budget.test.ts` drops from 5,200 to 5,100 (R58 lowered).

## Findings

| ID | Disposition | Test |
| --- | --- | --- |
| F1 | Fixed. A skill only guides use that is missing is a doctor `warning` naming the guides and both install paths; `init` proposes a guide only when its skill is in the repository's own `.claude/skills` or `.agents/skills`, and prints `guides: … (only skills in this repository count)` | `init.guides-repo-skills-only`, `doctor.guide-skill-missing-warns`, `doctor.guide-resolves` |
| F2 | Fixed: withdrawn findings are not tallied or promoted | `status.metrics-ignores-withdrawn` |
| F3 | Fixed: metrics read only sessions that exist (one default-branch listing, cached tips) | existing metrics tests |
| F4 | Fixed with X1; README states the built behaviour | `land.not-hosted` |
| F5 | Fixed: a skipped pre-commit fallback is a `warning` whose fix chains `adlc hook pre-commit` | `precommit.skipped-when-existing` |
| F6 | Fixed: the loop list adds `review`, `land`, `ticket new`; entries with extra or edge spaces, `//` or `./` are dead; the schema refuses whitespace-and-`*`-only entries | `config.protect-commands-shape` |
| F7 | Fixed: globs with `.` or empty segments are refused; extglob is wild | `glob.no-dot-or-empty-segments` |
| F8 | Fixed: one rule — glob overlap folds case where the file system does (Windows, macOS), as the hooks do | `glob.case-consistent` |
| F9 | Fixed: lone CR and `\p{Cf}` print as `?`; summaries refuse `\p{Cf}`; the end mark is 12 hex characters | `guide.load-file-default-branch`, `config.guide-summary-format-controls` |
| F10, m4 | Fixed: guide rows name the guide and file | `doctor.guide-resolves` |
| F11 | Fixed: a prose fix becomes the `why`; NEXT is `adlc doctor` | `init.fresh-empty-repo-follows-every-next-to-green-doctor` |
| F12 | Fixed: the first `init` prints `wrote:`, `guides:` and `pre-commit:` | `init.guides-repo-skills-only` |
| F13 | Fixed: `--role` needs `--card` and a role of the context on every path | `triage.ticket-reader` |
| F14 | Fixed in README | README walk-through |
| X1 | Fixed: a "no known GitHub host" reply means no PR can exist, so writes and `regress` at land proceed; `land` exits 3 `gh.not-hosted` with `NEXT: git push origin HEAD:<default>` (a human push marks the ticket done). A real GitHub failure still blocks writes | `land.not-hosted` |
| X2 | Fixed: `adlc <cmd> --help` prints synopsis, flags, exit classes and an example, generated from the command table plus one exit-class string | `help.per-command` |
| X3 | Fixed: the triage packet says `ticket: adlc ticket show <key> --json`; the skill and triage card name it | `triage.ticket-reader` |
| X4, m2 | Fixed: `review` before an approved Brief is `review.brief` (exit 3, NEXT the card); every schema error becomes one line `field: expected` via `reason()`; the full shape stays in `fix` | `review.before-brief`, `refusal.readable-input`, `refusal.readable-schema` |
| X5 | Fixed: the needs-review NEXT uses `--label=` (quoted only for spaces, commas, semicolons) | `start.needs-review-next-pastes`, `ticket.labels-stay-literal-and-review-next-preserves-them` |
| X6 | Already fixed at this tree (`host.ts` calls `commandMatches`, ADR 0022) | `hook.deny.protected-command` |
| m1 | Fixed: an all-unflagged guide list is one line; the full list stays in `--json` | `guide.list-collapses-when-none-match`, `guide.plain-next-and-hook` |
| m3 | Fixed: the admission message names narrowing `--files`, waiting, or a human `--allow-overlap` | catalogue |
| m5 | Fixed for guide skills (install paths); a slot skill keeps `npx skills add <name>` | `doctor.guide-resolves` |
| m6 | Already fixed at this tree | — |
| m7–m10 | Fixed in `cards/grill.md`, `skills/adlc/SKILL.md` | prose budget |
| m11 | Fixed: `build.size` states the size's budget and the diff's size | — |
| m12 | Kept by design; noted as the O1 exception in CODING_STANDARDS | — |
| m13 | Half fixed: an unregistered `--tracker` is refused in a configured repo too. Skipped: adding a problem to every non-zero envelope; DESIGN §5 carries a state (publish, human stop) in `next`, and contract tests rely on `problems: []` there | `init.refuses-tracker-switch-before-generating-files` |
| n1 | Skipped: hook refusals must use the host's stderr protocol; they already end with a NEXT line | — |
| n2 | Partly: Node accepts `-m ''`; PowerShell drops the empty argument, which the CLI cannot see. The parse error is now one readable line | — |
| n3 | Already fixed at this tree (`env.no-worktree` → `adlc status`) | — |
| n4 | Fixed: `review.axis` fix is the full example input | `review.axis-required-new` |
| n5 | Fixed: warnings no longer repeat the `t-N:` prefix | `admission.*` in `m2-admission` |
| n6 | Skipped: changing the shim text would turn every existing install into a foreign "existing hook" | — |
| n7 | Fixed in README (Git Bash, not PowerShell) | — |
| n8 | Fixed: `axes:` prints for reviewer or verify, never at land | `guide.reviewer-role-card` |

Every catalogued refusal now states what happened in words (`refusal.plain-words`); a message
`What: {}` reads as `What` when the call site adds nothing, so static detail strings that repeated
the catalogue were deleted. The `handoff.note` mojibake is fixed.

## Parallel environments: receipt and reservation

Built in about 25 source lines (`env.ts` grew 285 → 307; `proof.ts` changed 4 lines), reusing the atomic exclusive-link write
(`writeAtomic(…, true)`) and the existing `.adlc.env` session file:

- **Readiness receipt.** `env up` runs `hooks.create`, then `hooks.ready`; only when both succeed it
  writes the `# up` mark with `ADLC_READY_AT` and `ADLC_READY_HEAD`. Any check with `env: ready`
  requires the receipt (`env.not-up`, NEXT `adlc env up <key>`), whether or not a ready hook is
  configured; a configured hook still probes before the check. `env down` drops the mark.
  Test: `env.ready-receipt-required-by-check`.
- **Port reservation.** Before a block is handed out it is reserved with an exclusive file
  `<tmpdir>/adlc-ports/<base>` naming the worktree; another live worktree's reservation skips the
  block without counting as one of the 20 bind collisions (the scan stops at the 1,000 blocks); a
  reservation whose worktree is gone is stale and reclaimed; `env down --rm` releases it.
  Test: `env.port-block-reserved-before-bind` (two repositories of the same name, same key).
- Limits (`shortcut:` comment, DESIGN §15): the directory is per OS user; reclaiming a stale
  reservation is remove-then-exclusive-create, so two processes reclaiming the same stale block at
  once can both win; the receipt records the head but does not require it to equal HEAD at proof.

## Trim

| Module | Before | After | Cap |
| --- | ---: | ---: | ---: |
| claim.ts | 318 | 285 | 290 |
| cli.ts | 180 | 200 | 200 |
| config.ts | 189 | 194 | 200 |
| contracts.ts | 386 | 402 | 410 |
| env.ts | 285 | 307 | 310 |
| git.ts | 328 | 313 | 320 |
| host.ts | 306 | 306 | 310 |
| land.ts | 341 | 321 | 330 |
| proc.ts | 114 | 114 | 120 |
| proof.ts | 206 | 201 | 210 |
| review.ts | 228 | 216 | 220 |
| session.ts | 319 | 306 | 310 |
| setup.ts | 521 | 508 | 510 |
| stages.ts | 557 | 514 | 520 |
| status.ts | 369 | 372 | 380 |
| tracker/github.ts | 224 | 228 | 230 |
| tracker/index.ts | 84 | 84 | 90 |
| tracker/markdown.ts | 240 | 229 | 230 |
| **Total** | **5,195** | **5,100** | **5,100** |

Doctor is one ordered table: `templates/doctor.json` gives each row its id, area, description and
fix, and `setup.ts` has one probe per id and a single runner (no per-check `row`/`attempt`
boilerplate). Other cuts: one `regressCmd` helper for every repair command, `verifyProofs` shared
by the build and verify gates, a `current` helper for review staleness, and multi-line refusal
calls folded once their messages carried the words. Growth: help generation (cli), `reason()`,
the glob and guide rules (contracts), the receipt and reservation (env). The catalogue is 290
lines (cap 290); shipped prose 253 lines.

## Verification

Windows 11, Node 26.13.1, Git 2.54.0, while two other agents loaded the machine (about 70 node
processes, 65% CPU). Check, lint, format check, typecheck, build, pack and the packed-bin smoke
passed. Fast lane: 319 tests. One full `npm test` run (1,381 s): 788 passed, 1 skipped (the opt-in
live GitHub test), 4 failed. Two were a real defect, fixed afterwards: live reservations from the
suite's many same-named worlds used up the 20 tries (`env.ports`), so a reserved block no longer
counts as a try. Two were timing limits missed under that load (`hook.post-edit-nomatch-fast`
337/650/420 ms against 300; `reads.cached-no-fetch-no-write` 11.4 s against 10 s). After the fix
the env, remote and mutation-gate files, `integration-audit`, `flow` and the `timed` project
(performance tests alone) all passed; a second complete run of the whole suite was not made.

README quickstart run literally from the packed tarball in a fresh repository with a local bare
origin (real `gh` 2.98 on PATH): first `init` exit 3 printing `wrote:`, `guides: none proposed …`,
`pre-commit: installed`; publish and second `init` → doctor exit 0; Brief stop exit 4; every gate
to land; `land` exit 3 `gh.not-hosted`, `NEXT: git push origin HEAD:main`; after that push
`adlc status t-1 --sync` shows `done`; `adlc advance --help` prints flags, exits and the example.
