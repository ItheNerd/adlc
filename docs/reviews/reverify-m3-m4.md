# Re-verification of the M3 and M4 fix passes (Opus)

2026-11-12. Commit e8cb55d on `bootstrap`. Checks the fixes for [m3-opus.md](m3-opus.md) and [m4-opus.md](m4-opus.md),
as claimed in ADR [0014](../adr/0014-m3-fix-pass.md), [0015](../adr/0015-m4-fix-pass.md) and
[0018](../adr/0018-integration-fix-passes.md).

Method. Work ran in a private clone (`npm ci --ignore-scripts`, `npm run build`). Hook payloads went on stdin to the built
`dist/cli.js` (`ADLC_TEST_CLI`), through throwaway probe files (`test/zz-*.test.ts`) built on `world()`, `repo()` and
`ready()`, with the scripted `gh` stub. A fresh repository was also run by hand from Git Bash, with an `adlc` shim and an
always-failing `gh.cmd` first on PATH. Its origin was a local bare repo. No real GitHub repository was touched. One probe
used `repo()`, which leaves the real `gh` on PATH. Its origin was a local path, so `gh` had no GitHub repo to reach.

For "fix reverted", each fix hunk was undone in the clone, the CLI rebuilt, the named test run with `-t`, and the file
restored. Windows 11, Node 26, NTFS. Nothing was run in, or written to, the main checkout except this file.

## M3 findings (m3-opus.md)

| ID | Was | Now | Evidence |
|---|---|---|---|
| F1 | blocker | fixed | Fresh repo with one pushed commit (`package.json`), no `adlc.yaml`: `adlc init --yes` → 3, `precommit: installed`, NEXT `git add -A && git commit … && git push -u origin HEAD && adlc init --yes`. Followed by hand: every step exits 0, and the rerun init gives doctor rows all `ok`, except `gh` unknown (offline stub) → 7. Default is now `.env, .env.local` (templates/adlc.yaml:16). |
| F2 | major | fixed differently: one-use receipt, and `ask` | (a) quoted `--"attest"` → 2. Literal `adlc-reviewer` token under `ADLC_AGENT=1` → 8 `review.attestation`. Replay → 8. A plan receipt used for code → 8. A receipt issued before a new commit → 8. (b) The script route still works, as §15 discloses: the builder writes `<common>/adlc/attest/<48 hex>` with the binding `[root (backslashes), key, stage, HEAD]` and passes `--attest` from a script → `attested: hook`. Hook allows `printf x > ../.git/adlc/attest/…`, `sh ./r.sh`, `x=adl; ${x}c review …` and PowerShell splatting. §15 row 2 states it. |
| F3 | major | fixed | The real `git commit -m "Configure ADLC"` through the installed hook → exit 0 with a stderr warning. The regression test does not cover this repro (see Tests). |
| F4 | major | fixed | `touch x; cat f \| adlc review …`, a two-line command, `git status && adlc review …` → 2. An anchored `cat ../../../etc/passwd \| adlc review …` → `ask` (permission prompt kept, acceptable). |
| F5 | major | fixed | Write → 2 for `ADLC.yaml`, `agents.md`, `Claude.md`, `.claude/Settings.json`, `.claude/SETTINGS.JSON`, `PRIVATE/key`, `Private/key`, `.ENV` and `.ADLC/Sessions/t-1.md`. Also → 2: `\\?\C:\…\private\key`, `\\localhost\C$\…`, a junction, `private\key.`, NotebookEdit and MultiEdit. |
| F6 | major | fixed (edit tools, literal shell) | Write `.claude/settings.local.json` → 2. Shell `echo … > .claude/settings.local.json`, `.CLAUDE/Settings.Local.json`, `settings.loc*.json`, `~/.claude/settings.json` → 2. Still allowed: `d=.claude; echo {} > $d/settings.local.json` and `cp /tmp/x .claude/`, covered generally by §15 row 1. Doctor flags an unsafe local file (test `doctor.local-settings-override-is-a-gap`). |
| F7 | major | listed forms fixed; new variants pass | All nine original commands → 2. Also → 2: `--git-dir`, `-C`, backticks, `cmd /c`, `\\?\…git.exe`, mixed slashes, `GIT_DIR=`, `--force-with-lease`, `--repo=`, tab or line-continuation separators. Still allowed: see N3. |
| F8 | minor | listed forms fixed; one variant passes | `env -i …` and `Remove-Item Env:ADLC_AGEN*` → 2. `env --ignore-environment PATH=$PATH adlc ${c}ove t-1` → 0 (N4). |
| F9 | minor | fixed (refs); file writes are §15 | `git push origin HEAD:adlc/tickets`, `refs/heads/adlc/tickets`, `update-ref`, `branch -f` → 2. `echo $sha > ../.git/refs/heads/adlc/tickets` → 0; §15 row 1 names "git refs". |
| F10 | minor | listed forms fixed; one variant passes | `-n`, `-anm`, `core.hooksPath` (also via `GIT_CONFIG_*`) → 2. `git commit --no-verif -m x` → 0, and real git accepts the abbreviation: it committed past a blocking hook (N4). |
| F11 | minor | fixed | Signatures and the 24-byte floor hold. One file for two `[ui]` ACs is refused. |
| F12 | minor | fixed | `cite: http://x` is refused. |
| F13 | minor | documented | §15 row "Non-OS machine labels … self-asserted". ADR 0018 binds the machine to the claim holder. |
| F14 | minor | fixed (cache removed) | No `adlc/host` cache is read. A packed-refs fallback is covered by the test. |
| F15 | minor | fixed | A file symlink → 2 "canonical path". A hardlink passes (N6), but needs a shell to create, as §15 states. |
| F16 | minor | fixed | `adlc hook SessionStart` → 0 with context, also while stopped (test). |
| F17 | minor | fixed | `printf '%s\n' 'findings: []' \| adlc review t-1 --stage code --input -` from the reviewer → `ask`. |
| F18 | minor | fixed | Doctor rows show `executable bash` and `Install npm on PATH; rerun adlc doctor`. |
| F19 | minor | fixed (test only; not re-attacked) | `doctor.malformed-hook-groups-refuse-before-writing`. |
| F20 | minor | partly: deadline and §15 row | An 8 s `process.exit(2)` timer in PreToolUse. A live host timeout is unverified (ADR says so). |
| F21 | minor | mostly fixed | §5 review/proof rows are synced. `approve` exits 4 (`scope.changed`, observed) but §5 lists `0,2,3,5,7,8` (N9). |
| F22 | minor | fixed | `./--fix.ts` (test). |

## M4 findings (m4-opus.md)

| ID | Was | Now | Evidence |
|---|---|---|---|
| F1 | major | fixed | Retarget to `release` → `approve`/`land` 5 `land.pr-stray`, NEXT `gh pr close 1`. A second PR into `develop` → 5. Fork PRs are excluded by `isCrossRepository`. A retarget inside one command is a §15 row. |
| F2 | major | fixed for the repro; variant open (N5) | A leftover PR whose tip holds the unarchived plan or `.adlc/evidence/<key>` is closed and steps 1–3 run again (test, and its revert fails). A PR the builder opened itself, with no evidence or archive, is still finished as is. |
| F3 | major | fixed | With the PR open, after a ticket edit: `next`, `land` and `approve` → 4 `scope.changed`, NEXT `adlc regress … grill --kind material`. The origin tip is unchanged. |
| F4 | major | fixed | `approve` runs `integrity` before `finish` (land.ts:259). The revert fails the test. |
| F5 | major | fixed | `doc.meta.human = []` forged, then `ADLC_AGENT=1 land` → 4 `land.merge`. The stop is `config.human ∪ session.human` (land.ts:122). |
| F6 | major | fixed | `pr list` rate-limited: `regress`, `drop` and `approve --no` → 7, nothing written. With `gh` back, `approve --no` closes the PR, then regresses. |
| F7 | major | fixed | `adlc doctor --ci` exists and exits 0 on a clean PR head. It reads config from `origin/<default>`, so a PR that edits `requires` gets `ci.label adlc-config`. |
| F8 | major | fixed | The template runs on `pull_request_target`, outside the checkout. Doctor 17 requires it under `protect.paths`. A PR that adds `.github/workflows/evil.yml` → `ci.label adlc-protected`. Same-named checks from a second workflow are a §15 row (unverified on GitHub). |
| F9 | minor | **still reproduces (variant)** | The literal repro (re-point `gates.verify.sha`) → 3 `land.head-moved`. Re-pointing **both** `gates.verify.sha` and `review.sha` to the unreviewed commit gives: `doctor --ci` has no `ci.gates` gap; `adlc approve t-1` → 0, and `main:src/app.ts` reads `"UNREVIEWED"`. ADR 0015 §1 overstates this as fixed. |
| F10 | minor | fixed | Head moved → 5, policy → 3, outage → 7 with the retry NEXT (test; the revert fails). |
| F11 | minor | fixed (test, code) | 403/Not Found on the strict flag → 7 `land.protection-unreadable`. |
| F12 | minor | fixed (code) | Label schema `^[^-]` (markdown.ts:25). `gh label create --force -- <label>` (github.ts:223). |
| F13 | minor | fixed (code, test) | Body field regex is case-sensitive and requires `#<n>` references. Not re-attacked. |
| F14 | minor | fixed | `cancel` → `gh run rerun <id> && … adlc land` (the revert fails the test). |
| F15 | minor | fixed differently | `init` refuses a tracker kind that differs from the base (setup.ts:314). The rest is a §15 row. |
| F16 | minor | fixed; new loop (N7) | `take`/`take --steal` while the PR is open → 3, NEXT `adlc approve t-1`. |
| F17 | minor | fixed | The workflow reads only the first `requires:` token and validates its characters. Project checks moved to the adopter's own `pull_request` workflow. |

### "No writes after the PR": every command, with PR #1 open

Origin `adlc/t-1` and the local HEAD were compared after each command. Nothing moved the session branch.

- Allowed, read-only: `next`, `next --card`, `status`, `status t-1` → 0.
- Refused, 3 `land.pr-open`: `advance`, `proof`, `review` (with a valid receipt), `wait` and `handoff`, NEXT `adlc land t-1`; `take` and `take --steal`, NEXT `adlc approve t-1`.
- Refused for other reasons: `start` → 5 `start.exists`; `split` → 3 `split.stage`; `env up` → 3 `env.unignored`; `env down` → 0.
- `land` again → 4 `land.merge`. `ticket new` → 0, on the tickets branch only.
- `doctor`, `doctor --fix` and `init --yes` → 3. They write uncommitted generated files into the worktree, not the branch.
- `approve -m` merged #1 at the pinned head.

## New findings

| ID | Sev | Where | Reproduction | Smallest fix |
|---|---|---|---|---|
| N1 | major | templates/host.json:34, 38, 46 | Introduced by the F7/F8/F10 fix. These patterns apply to **every** command, case-insensitive. Each of these honest commands → 2: `rm -rf node_modules dist`, `git clean -fdx dist`, `tar -xzf x.tgz`, `grep -rF TODO src`, `docker compose -f compose.yml up -d`, and in PowerShell `Remove-Item -Recurse -Force dist`, `New-Item -ItemType Directory -Force out` and `'{0}' -f 1` ("Force pushes … are human-only"). Also → 2: `git commit -m wip && git log -n 3`, `git commit -m "handle -n flag"`, `grep -rn ADLC_PORT_BASE src`, `adlc env up t-1 && curl -i localhost:3000`. On Windows the agent then routes around the hook through scripts, the §15 path. No test checks a single honest command beyond `git status`. | Limit the short-flag force cluster and `+ref` to a `git push` segment (`\bgit push\b[^;&\|\n]*\s-[a-z]*f`). Limit `-n` to the `commit` segment (`[^;&\|\n]*`, not `[^\r\n]*`). Match `ADLC_` only next to an assignment or removal (`ADLC_\w*=`, `unset`, `-u`, `Env:`). Match `env … -i` only when `env` is the command word. Add a "must allow" table to `m3-hooks.test.ts`. |
| N2 | minor | src/host.ts:17-22, 213 | Shell text that **mentions** a managed name is refused, reads included: `cat AGENTS.md`, `cat adlc.yaml`, `git show HEAD:.adlc/sessions/t-1.md` → 2. `git diff -- adlc.yaml` → 2, and the CLI prints it as NEXT (config.ts:174, env.ts:87, tracker/index.ts:37), so the agent gets a NEXT it cannot run. | Apply `managed` only to write forms (redirects, `tee`, `cp`/`mv` targets, `Set-Content`/`Out-File`/`Add-Content`), or point those NEXTs at `adlc doctor`. |
| N3 | minor | src/host.ts:146-151 | F7 residue. Each → 0 and pushes to the default branch: `git --no-pager push origin HEAD:main`, `git --work-tree=. push origin HEAD:main` (both confirmed with real git), `git -c alias.p=push p origin HEAD:main`, `G=git; $G push …`, `$(echo git) push …`, PowerShell `$a='push','origin','HEAD:main'; git @a`, `C:\PROGRA~1\Git\cmd\GIT~1.EXE push …`. ADR 0014 says "git global options" are normalized, but only `-c`/`-C` pairs are. §15 names "scripts and pre-existing aliases", not inline `-c alias.*`, variables or splatting. | Drop every `--[a-z-]+(=\S+)?` option between `git` and the subcommand, and deny `-c alias\.`. Add "shell variables, command substitution, splatting and inline aliases" to the §15 row. Host protection stays the fence. |
| N4 | minor | templates/host.json:38, 46 | F8/F10 residue. `git commit --no-verif -m x` → 0, and git accepts the abbreviation: the commit passed a blocking pre-commit. `env --ignore-environment PATH=$PATH adlc ${c}ove t-1` → 0, and the CLI then sees no `ADLC_AGENT`. Also → 0: `k=core.hooks; git -c ${k}Path=x commit -m y`. | Match `--no-ve(r(i(fy?)?)?)?\b` and `--ignore-env`. List variable indirection in §15 row 1. |
| N5 | minor | src/land.ts:156-157 | F2 residue. At the land stage, the builder runs `gh pr create --base main --head adlc/t-1 --body-file -` (no deny), and `main` moves. Then `adlc land t-1` → 4 `land.merge` with gh calls `pr list`, `pr checks` only. The base is not an ancestor of the PR head, and the agent's body ("All ACs verified … Unverified: none") is what the human reads. The base merge, the `required()` read and the Measure follow-up (land.ts:193-221) are all skipped. Also, `gh pr edit --body` can rewrite land's own body at any time, and §15 does not say the PR body is agent-writable. | Add the half of the original fix that was left out: accept an open PR only when `origin/<default>` is an ancestor of its head **and** its body equals `prBody(…)`. Otherwise close it and redo steps 1–3. Add a §15 line on the PR body. |
| N6 | minor | src/host.ts:109-119 | Writing to an **absent** protected or managed file through an NTFS stream name is allowed: Write `<wt>/AGENTS.md::$DATA` → 0, and Node's `writeFileSync` created `AGENTS.md`. The same holds for `.env::$DATA` while `.env` is absent. Existing targets are refused ("canonical path"). Also, a hardlink (`src/hard.ts` → `private/key`) → 0 and overwrote `private/key`; creating the link needs a shell, as §15 states. | On win32, refuse a path with `:` after the drive prefix. Optionally check `nlink > 1` for existing targets. |
| N7 | minor | src/land.ts:281, src/session.ts:191 | A human force-pushes `adlc/t-1` after land opened PR #1. `approve`, `land` and `next` → 5 `claim.lost`, NEXT `adlc take t-1`. `take` and `take --steal` → 3 `land.pr-open`, NEXT `adlc approve t-1`. The NEXTs point at each other; the only way out is a manual `gh pr close`. Nothing merged (safe). | When `land.pr-open` refuses `take`, NEXT `gh pr close <n>`. Or let `take --steal` call `leave()` (close the PR) before it writes. |
| N8 | minor | docs/design/DESIGN.md §5 (`approve` row) | `approve` exits 4 (`scope.changed`, and the `wait ? 4 : 0` path in land.ts:268), but the row lists 0,2,3,5,7,8. | Add 4. |

## Tests that do not fail when their fix is reverted

All 22 reverted hunks were run. One test passes with its fix removed:

- **`F1 F3 M1 init.fresh-empty-repo-follows-every-next-to-green-doctor`** still passes with
  `if (event === 'pre-commit' && !raw) return unavailable();` (host.ts:218) deleted. The test uses an **unborn**
  origin, which reaches the `git.default` catch (host.ts:291) instead. The original F3 reproduction (origin with history,
  no `adlc.yaml`) is untested. Add a variant that pushes one commit before `init`.

Every other revert fails its test:

| Milestone | Fix | Result |
|---|---|---|
| M3 | F7 normalize | 5 fail |
| M3 | F4 anchor | 4 fail |
| M3 | F5 fold | 4 fail |
| M3 | F6 owned row | 4 fail |
| M3 | F2 role token | 1 fail |
| M3 | F15 full realpath | 1 fail |
| M3 | F16 exit 0 | 1 fail |
| M3 | F22 `./` prefix | 1 fail |
| M3 | F12 path:line | 1 fail |
| M3 | F11 distinct file, and signatures | 1 fail each |
| M4 | F1 stray | 1 fail |
| M4 | F2 leftover | 1 fail |
| M4 | F3 frozen | 1 fail |
| M4 | F4 approve integrity | 1 fail |
| M4 | F5 config human | 1 fail |
| M4 | F6 strict leave | 1 fail |
| M4 | F8 `pull_request_target` | 1 fail |
| M4 | F9 `review.sha` | 1 fail |
| M4 | F10 classes | 1 fail |
| M4 | F14 cancel | 1 fail |

Two weak spots:

- `land.forged-verify-sha` re-points one sha only. Re-pointing both still merges (F9 above).
- The hook tables assert denials only, which is why N1 shipped.

## §15 check for what matching cannot close

| Bypass | Covered by §15? | Later gate |
|---|---|---|
| Forged receipt file or raw-shell review (F2) | Yes, row 2 | Human merge. Status and the PR body show `attested: hook` for a forgery, so they cannot tell it apart. |
| Shell indirection to `.claude/settings.local.json`, refs, the tickets ref (F6, F9) | Yes, row 1 | Doctor `local` row; host protection. |
| Push variants N3 | Partly: "scripts and pre-existing aliases" | Host protection; none without it, as stated. |
| Forging `gates.verify.sha` + `review.sha` (F9) | Row 1 in general | Only human merge: `doctor --ci` and land accept it. Say so in row 1 or the F9 ADR row. |
| Agent-written PR body (N5) | **No** | None. Add a row. |

## Not verified

- Live Claude Code `agent_type` propagation and `ask` handling.
- GitHub behaviour: merge queues (`gh pr merge` may only enqueue while land reports `merged`), draft PRs (the merge error is
  unclassified, giving exit 7 with an `adlc land` retry), ruleset-only protection (`branches/<b>` shows no contexts, which
  would be `land.unprotected`), and two same-named required checks.
- Linux/macOS case policy.
- M3 F18–F20 and M4 F11–F13 and F17 were checked by test or code reading, not re-attacked.

## Verdict

- **M3: blocker and majors closed.** Every original reproduction now refuses or succeeds as intended. The receipt holds
  against injection, replay, stage and stale HEAD. F2's raw-shell forgery is honestly in §15. Before release, fix **N1**:
  the widened deny patterns block `rm -rf`, `Remove-Item -Force`, `tar -xzf` and similar, which pushes honest agents
  toward scripts. N2–N4 and N6 are small regex or §15 edits. Add the origin-with-history init test.
- **M4: all eight majors closed.** Retarget and second PRs, drift, the forged stop, strict closers, `doctor --ci` and the
  base-run witness all hold through the CLI, and no command writes the session branch while a PR is open. F9 still
  reproduces with both shas re-pointed: correct ADR 0015 and §15, since human merge is the only fence. N5 (agent-opened
  PR) and N7 (NEXT loop after a force-push) are minor.
