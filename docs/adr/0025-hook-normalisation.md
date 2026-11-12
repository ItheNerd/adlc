# ADR 0025: Hook continuation joining and program matching

Accepted, 2026-11-12. Merges `test/mutation-2` (the second mutation campaign,
[docs/reviews/mutation2.md](../reviews/mutation2.md)) and fixes its two real defects, M2-D1 and
M2-D2, in `src/host.ts` and `templates/host.json`. Changes DESIGN §7 (PreToolUse row) and §15 (the
deny-hook limit row). No cap is raised: runtime source is 5,197 of R58's 5,200; `host.ts` is 312
of its 320.

## Merge

The branch was cut from `de16f19`; the closing pass (ADR 0024) changed `src/` since. Git merged
without textual conflicts. Seventeen tests failed against the new code and were updated so each
still reaches its mutant:

- `ci.state` (6): `land.ci: required` now names the branch protection's contexts, so the stubbed
  `gh` gets a protection; a `skipping` bucket is `skipped`, not `passed` (ADR 0024: only `pass`
  passes). `status.merge-prompt` likewise.
- `handoff.remote-reply`: the message is now catalogued as "Remote handoff failed/refused: …".
- `review.*` (6): `adlc review` requires an approved Brief (`brief_hash`); the evidence image must
  decode and be at least 1 KiB, so the tests use `test/helpers/image.ts`. N17 (the size floor) is
  killed by a valid blank 64×64 PNG under 1 KiB (new `noise` parameter); a truncated PNG is a
  separate case.
- `env.down --rm --force`: removal checks the path is the configured `env.root` one, so
  `test/helpers/local.ts` puts the worktree at `../repo.wt/t-1`, where `adlc.yaml` puts it.
- `status.invalid-tickets…`: readiness needs the four ticket sections; `gate.stamp…`: approving a
  Brief reads the ticket, so the fixture is a `memoryGit` with that ticket.

## Decisions

- **Continuations (M2-D1).** The old rule 0 deleted the continuation character and kept the
  newline, so `git push \`⏎`--force` split into two harmless segments. Now the hook joins a
  continuation with its newline into a space before any normalisation, quote stripping or
  splitting, and only the running tool's own joiner: `\`⏎ for Bash, backtick ⏎ (or CRLF) for
  PowerShell. A joiner of the other shell is left alone, so its next line stays a command of its
  own and is matched as one (`echo` backtick ⏎ `git push --force` in Bash is still denied). `^`
  is deleted everywhere, as before.
- **Programs (M2-D2).** One helper, `denied(words)`, is the only place the deny table meets a
  program. For each word it tests the rules with the program as written and by basename (path
  removed, `.exe`/`.cmd`/`.bat`/`.ps1` removed); if the word is a wrapper (`command`, `env`, `exec`,
  `builtin`, `&`, `.` or a `NAME=value` assignment, data in `host.json` `wrappers`) it skips the
  wrapper's options (and the value of `-u`, `-C`, `-a`, `--unset`, `--chdir`) and repeats on the
  next word. Testing the as-written form too keeps rules that match a raw word: `ADLC_X=…`
  assignments and `adlc.cmd review`. `Start-Process [-FilePath] <program> -ArgumentList` is
  rewritten for any program, not only git.
- **REST and GraphQL merge.** The human-only `gh`/`adlc` rule also denies `gh api` naming
  `pulls/<n>/merge` (any method: the GET merge-check is not needed by an agent and the method has
  too many spellings), `mergePullRequest` and `enablePullRequestAutoMerge`, and `gh pr <opt
  value>… merge`. Reads pass: `gh pr view`, `gh api repos/x/y/pulls/1`, `command -v gh`,
  `gh pr list --search merge`. The allow table grows from 72 to 78 commands, including
  `env FOO=1 npm test`.
- **Paying for it.** `protect.commands` read only the whole command text, yet were evaluated once
  per segment as pseudo-rules; they are now one check before the segment loop (same exit, same
  reason; when a command also trips a write guard, the protected-command reason now comes first).
  The deny table is compiled to regex triples and matched inside `denied`. Net: `host.ts` 314 → 312,
  total 5,199 → 5,197.

## Not caught

DESIGN §15 lists what text matching still cannot see — scripts the agent writes and runs, aliases
or functions defined earlier in the same shell, encoded or computed commands, other wrappers
(`sudo`, `xargs`, `nohup`, `env -S`), a GraphQL query read from a file, HTTP clients other than
`gh` — and which later gate catches each: host review protection for merges, host branch
protection plus land's reviewed-head pin and CI for pushes, and the CLI's own exit 8 and visible
commits for human-only `adlc` commands.

## Verification

`hook.continuation-line-cannot-hide-a-denied-command` and `hook.deny: the human-only merge is
denied however gh is spelled` are un-skipped and widened; both fail on the code before this change
and pass after. The allow table (`hook.allows-ordinary-commands`, 78 commands) stays green.

- `npm run check`, `lint`, `fmt -- --check`, `typecheck`, `build`, `pack`, `smoke:packed-bin`: pass.
- Full suite, in seven foreground file groups on Windows 11 / Node 26: 66 files, 1,029 tests,
  1,028 passed, 1 skipped (the existing platform skip), none failed.
- PreToolUse no-match latency, `hook.twenty-pre-tool-no-match-measurements` with only the
  performance files running, median of 20 warm calls, three runs each on the same quiet machine:
  before 224.5 / 227 / 224.5 ms, after 227.5 / 223 / 226.5 ms. No measurable change; the
  300 ms budget holds.
- Budget: `host.ts` 312 (cap 320, unchanged), runtime total 5,197 ≤ 5,200. Other modules are
  untouched.
