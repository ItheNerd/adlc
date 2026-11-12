# Final sign-off review (Opus): hand-driven correctness, data safety, gate integrity

2026-11-12. Tree `196b7b1` on `bootstrap`. I worked in a private clone under the reviewer scratchpad
(`npm ci --ignore-scripts`, build, `npm pack`) and installed the tarball into a local prefix. I drove it by
hand from Git Bash on Windows 11 / Node 26. Each world had a fresh local bare origin and two or three clones
(`a`, `b`, `c`). The repository's `gh`, `claude` and `openspec` stubs were on PATH, with `HOME`/`USERPROFILE`
set to an empty scratch home. Agent steps ran with `ADLC_AGENT=1`, and hook payloads went on stdin to
`adlc hook PreToolUse`. No real remote was touched. I ran no tests in the main checkout and wrote nothing
there except this file.

## Verdict

**Ship after fixes.** 2 major, 4 minor. Both majors are gate-integrity bypasses from an agent shell. Each is
trivial (one pair of parentheses, or one `sed -i`), and each contradicts a claim the spec states as holding.
Everything else I attacked held: the lifecycle, `update`, handoff/take/steal, crash recovery, the PR freeze,
CI-only-on-pass, env removal, onboarding and drop. 15 of 15 sampled earlier findings still hold.

## Findings

| ID | Sev | File:line | Problem | Reproduction | Smallest fix |
| --- | --- | --- | --- | --- | --- |
| F1 | major | `templates/host.json:35`, `:62` (`wrappers`) | **An agent can approve its own Brief (or any stop) through a subshell.** The deny hook takes the first word of a segment as the program. For `(ADLC_AGENT=0 adlc approve t-3)` that word is `(ADLC_AGENT=0`, so neither the assignment rule nor the human-only rule matches, and the hook allows it. The CLI then sees `ADLC_AGENT=0` and records a human approval (`Adlc-By: human`). So both fence layers fail on one ordinary syntax form. §7 says the hook sees past leading assignments. §15 lists scripts, `eval`, `$(…)`, `sudo/xargs/nohup` and `env -S`, but not subshells, brace groups or `time`. The same gap: `{ ADLC_AGENT=0 adlc approve t-3; }`, `time ADLC_AGENT=0 adlc …`, `(env -u ADLC_AGENT adlc …)`, `nohup env -u ADLC_AGENT …`, `declare ADLC_AGENT=0`, `typeset +x ADLC_AGENT`, and PowerShell `[Environment]::SetEnvironmentVariable('ADLC_AGENT','0')`. All of these give hook exit 0. | t-3 at `awaiting-human approve-brief`. `ADLC_AGENT=1 bash -c 'adlc approve t-3'` → 8. `ADLC_AGENT=1 bash -c '(ADLC_AGENT=0 adlc approve t-3)'` → 0, the session moves to `gather`, and the origin tip is `adlc: t-3 … Adlc-By: human`. The hook payload with that command → exit 0. | Before splitting a segment into words, strip leading `(`, `{`, `!` and `time`/`nohup` (add them to `wrappers`). Also deny any segment that contains `ADLC_AGENT` next to `=`, `+x`, `-n`, `-u`, `unset`, `SetEnvironmentVariable` or `Env:`, whatever its program. Add these rows to the hook "must deny" table and a §15 line for subshells. |
| F2 | major | `src/land.ts:24-35` (`verified`), `:350` (`doctor --ci`); `src/host.ts:225-231` | **The merged commit need not be the reviewed one.** `verified()` finds the gate and review writers by pickaxing `^  verify:` and `^review:\|^  round:`. Rewriting just those header lines (whitespace) makes the forging commit the "writer", so a product change pushed before it counts as reviewed. `doctor --ci` uses the same rule. The hook does not treat `sed -i` as a write, and the pre-commit fallback refuses only `protect.paths`, not `.adlc/sessions/**`. That contradicts DESIGN §9 step 4 ("re-pointing both SHA fields cannot move the binding") and ADR 0020. This is the reverify-m3-m4 F9 class again. | t-3 PR #2 open, CI green. As agent: `echo 'export const y = "UNREVIEWED";' > lib/y.mjs; git commit -qam sneak; git push` (hook 0 for each). Human `approve` → 3 `land.head-moved` (good). Then as agent: `sed -i 's/^  verify:/  verify: /; s/^review:/review: /' .adlc/sessions/t-3.md; git commit -qam forge; git push` (hook 0 for each, pre-commit passes). Human `adlc approve t-3` → 0, `gh pr merge 2 --match-head-commit <forged tip>`, and `main:lib/y.mjs` reads `"UNREVIEWED"`. | (a) Derive each writer as the first first-parent commit after the gate was last *absent* in the parsed session (gate present at that commit, absent at its parent). Do not use the latest textual touch, so a re-anchor needs a visible clear-and-re-add. (b) Have the pre-commit fallback refuse staged `.adlc/sessions/**` under `ADLC_AGENT=1`. (c) Add `sed -i`/`perl -i` targets to `writes`. (d) Reword §9 step 4 and add a §15 row: an agent with raw git can still re-anchor, and the human-visible PR diff is the fence. |
| F3 | minor | `src/land.ts:229-251` (`update`) | `update` runs during a human stop. At `awaiting-human stuck` it merged the base and wrote a session commit, while `proof` and `advance` exit 4. Its NEXT (`adlc proof t-2`) then exits 4. Gates still catch the change later (proof and review go stale, and land re-checks), but it writes while the human holds the stop. | t-2 stuck after two reds: `adlc proof t-2` → 4; `adlc update t-2` → 3 conflict, then after a manual merge → 0 with a new `adlc: t-2` commit; state still `stuck`. | `refuse(s.state === 'running', 'human.wait', next(doc).cmd)` at the top of `update`, as land does at `:137`. |
| F4 | minor | `src/tracker/index.ts:73`; `src/claim.ts:157` | `ticket show` always prints `NEXT: adlc start <k>`. For a deferred ticket with a session, `start` → 5 `start.exists`. For a cancelled ticket, `start` → 3 `start.unsized` with NEXT `adlc ticket edit t-5 --size xs`, though the ticket is sized xs: the real reason is `status: dropped`. | `drop t-2 --defer`; `ticket show t-2` → `adlc start t-2` → 5. `drop t-5 --reason x`; `start t-5` → `ticket edit t-5 --size xs`. | Build the `show` NEXT from status or session (`approve` when deferred, `status --ready` when dropped). Give a dropped ticket its own refusal id (`start.closed`). |
| F5 | minor | `src/land.ts:236` | `update` at land refuses as `sync.worktree` with "Syncing the worktree failed: land merges it". The text describes a failure that did not happen, and the id is the generic sync one. | `adlc update t-1` at land → 3. | Give it its own catalogue id: "land merges the base itself". |
| F6 | minor | `src/claim.ts` (sync-in claim lost) | A claim-lost refusal prints `NEXT: adlc take <k>`. §3 step 4 says `adlc status <key>`. On the losing clone, `take` then refuses again (5, `claim.held`). | After a human `take --steal` on `a`, `c`: `adlc advance t-2` → 5 `claim.lost`, NEXT `adlc take t-2` → 5. | Print `adlc status <k>` as §3 says, or align §3. |

## Regression check (earlier findings re-driven by hand on this tree)

| # | Earlier finding | Now |
| --- | --- | --- |
| 1 | m6 F1: a home-only skill is proposed as a guide | holds: with `impeccable` in `~/.claude/skills`, init prints `guides: none proposed` |
| 2 | m6 F2: metrics count withdrawn findings | holds: t-7 R1 withdrawn, absent from `status --metrics` |
| 3 | m6 F5: a skipped pre-commit shows `ok` | holds: `hooks warning skipped: existing hook`, fix chains `adlc hook pre-commit` |
| 4 | m6 F11: prose `next.cmd` | holds: cmd `adlc doctor`, prose in `why` |
| 5 | m6 F12: init lists nothing it wrote | holds: `wrote:`, `guides:`, `pre-commit:` lines |
| 6 | m6 F13: `--role` without `--card`, or bogus | holds: both → 2 |
| 7 | m6 F14: README attest order | holds: the `sed` comes before the publish commit |
| 8 | reverify N1: honest commands denied | holds: `rm -rf`, `git clean -fdx`, `grep -rn ADLC_PORT_BASE`, `git commit -m "handle -n flag"` → 0 |
| 9 | reverify N2: reads of managed files denied | holds: `cat AGENTS.md`, `cat adlc.yaml` → 0; writes → 2 |
| 10 | reverify N3: `git --no-pager push origin HEAD:main`, `-c alias.p=push` | holds: → 2 |
| 11 | reverify N4: `--no-verif`, `env --ignore-environment`, `env -i`, `-n` | holds: → 2 |
| 12 | reverify N5: a builder-opened PR with its own body | holds: land closed #3 and opened #4 with the reconstructed body |
| 13 | reverify N6: NTFS `::$DATA` on an absent managed file | holds: `AGENTS.md::$DATA`, `.env::$DATA` → 2 |
| 14 | reverify N8: `approve` exits list 4 | holds: §5 table `0,1,2,3,4,5,7,8` |
| 15 | M3 F1/F3: init on an origin with history follows its NEXT to green | holds: one init, then the printed NEXT, then `doctor --fix` → 0 |
| — | M4 F9 (forged shas) | **regressed in a new form: F2** |

## Verified working

- **Change ticket, README path.** ticket new → start → brief → agent `approve` 8 → human approve → evidence,
  decisions, plan, scope, build, proof, review, verify → land exit 4 `PR #1 awaits a human` → `approve` merges
  with `--match-head-commit`. `git diff <reviewed head> origin/main` is empty: the merged tree is the reviewed tree.
- **Moved base at land.** Land merged it, returned to verify (`land.base-moved`), and re-proof alone got
  `review.stale`. A fresh review was required before land.
- **`update`.** At verify after a review, a base change re-baselines: proof reruns and the review goes stale.
  A base file colliding with the session's tasks file aborts the merge, leaves a clean tree and prints the
  `git merge` NEXT; the manual resolution, then `update` → 0. After an `update`, a semantic edit of the tasks
  file got `review.stale`, then after re-review `regress … plan --kind material`. `update` refuses at land and
  for a non-holder (5).
- **Freeze while a PR is open.** `advance`, `proof`, `handoff`, `take`, `update` → 3. Pending CI → 3 with
  `gh pr checks 2 --required --watch && adlc land t-3`. Failing CI → regress NEXT. One `gh pr merge` call in
  the log across all of these. A push after the PR → `approve` 3 `land.head-moved`.
- **Evidence ticket.** A product path → `Product diff does not match ticket kind`; removed → passes. Land
  without input, or with a heading → 2. With a cited Result → `done`, no PR.
- **Machines.** Dirty handoff → 3. Handoff, then take on `c` (epoch 2); the old holder → 5. A failed push
  keeps the commit local (7); doctor warns `Local commits pending sync: t-2`; `take` publishes it. Agent
  `take --steal` → 8. A human steal parks the losing clone's commit in `refs/adlc-stale/t-2/2`; that clone → 5.
- **Human-only through the CLI.** `approve`, `drop`, `take --steal`, `env --force` all → 8 under `ADLC_AGENT=1`.
  Intent decisions answered by the agent, or citing a nonexistent `H<n>`, → 2. `wait --reason stuck` refused.
- **Hook (outside F1).** Direct, quoted, `.cmd`, path-prefixed, `command`, `env FOO=`, `X=1`, `&&`, `;`, `||`
  and pipe forms of human-only commands → 2. Anything the hook allows still meets the CLI's own exit 8.
  `unset`, `export ADLC_AGENT=0`, `env -u`, `--unset=`, PowerShell `$env:`/`Set-Item`/`Remove-Item Env:` → 2.
  Force and default pushes, `gh pr merge` and its REST route → 2. Writes to `adlc.yaml`, sessions, settings,
  `.env`, workflows, `..`-normalised paths and the main checkout → 2. `adlc update` passes, and `update` grants
  nothing human-only.
- **Env data safety.** `--rm` from inside the worktree → 3. An unlisted `scratch.txt` and a junction → 3, even
  with human `--force`. Once listed in `env.disposable`, the junction is unlinked and its target's `data.txt`
  survives. `.adlc.env` and lock writes use a `wx` sibling then rename or link (`src/git.ts:209-216`).
- **Onboarding.** Empty origin: init → 3, its NEXT, then `doctor` stops on `tests gap` with cmd `adlc doctor`
  (correct with no scripts). Existing `.claude/settings.json` (own hook, env, permissions), `AGENTS.md`,
  `CLAUDE.md` and pre-commit: all merged or appended, nothing lost; a rerun of init changes no file.
- **Drop.** Defer → `blocked deferred`, ticket open, `status --ready` row with `adlc approve t-2`. Cancel →
  `dropped`, with the reason stored as a single `Reason:` line even when it contains `## Verification`.

## Not verified

Live Claude Code hooks and `agent_type`, real GitHub (protection, merge queue, same-named checks), ssh
machines (`handoff --to`), Linux/macOS, Node 24, and npm publish. I did not re-run the full suite (scope:
hand-driving). Earlier caveats in §15 stand.
