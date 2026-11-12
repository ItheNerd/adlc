# Re-verification of the final sign-off fixes (Opus): adversarial

2026-11-13. Tree `6d67cbe` on `bootstrap` (ADR 0029). I worked in a private clone under the reviewer scratchpad
(`npm ci --ignore-scripts`, build, `npm pack`, and a tarball install into a local prefix). Worlds were built with the
repository helpers (`world()`, `ready()`): local bare origins and the PATH stubs. Probe files `zz-f1`/`zz-f2` exist
only in the clone. Each hook payload went through the packed `adlc hook PreToolUse`. Every command the hook allowed
was then **actually executed** with `bash -c` / `pwsh -Command` under `ADLC_AGENT=1`. I checked the outcome on origin
(tip, `Adlc-By` trailer, `main` contents, gh merge calls). No real remote was touched. In the main checkout I ran no
tests and wrote only this file. The benchmark was running at the same time, so timings are loaded.

## Verdict

**Not ready to sign off: 2 majors remain.** ADR 0029 fixed what was reported: F1's listed forms, F2's formatting
re-anchor, F3–F6 and S1–S5. Each regression test turns red when its fix hunk is reverted. But the impact behind both
majors can still be reached through new variants, each a few ordinary commands:

- **F1:** 12 of 22 new shell variants still let an agent record `Adlc-By: human` on its own Brief.
- **F2:** two non-force push sequences still merge UNREVIEWED code to `main` through a human `approve`.

Sol's two proposed regressions were not added.

## Per finding

| ID | Status | Evidence |
| --- | --- | --- |
| F1 | **closed as reported; bypassed by computed-name variants (N1)** | **Original forms:** `(ADLC_AGENT=0 adlc approve t-1)`, the brace form, `time` and `declare` → hook 2. **Literal neighbours:** nested `( ( … ) )`, `exec env -u`, `env -i`, an alias defined in the same command, a here-doc with literal `unset`, `bash -c` with the literal name, `A""DLC_AGENT=0`, a Cyrillic look-alike, `$env:`, `Remove-Item Env:`, `${env:ADLC`_AGENT}`, `cmd /c "set …"` and `cmd /c "set ADLC_AGEN^T=0…"` → all 2. A real stop, then human `approve` → 0. |
| F2 | **closed for formatting; bypassed by history rewrite (N2) and by plumbing clear/re-add** | On the original repro (spaces), CRLF session, a YAML comment, and a merge commit that brings unreviewed `src/z.ts` with the session untouched: `doctor --ci` reports the gates gap, `approve` → 3 `land.head-moved`, `main` is unchanged and gh shows 0 merges. The pre-commit fallback denies agent-staged sessions, and `sed -i`/`perl -i` targets → 2. |
| F3 | closed | The `final-signoff` F3 tests (a two-red stuck stop, reserved, deferred): `update` refuses before writing. The revert turns 3 tests red. |
| F4 | closed | `ticket show` → `status`/`status --ready`. A dropped ticket's `start` → `start.closed`. Revert → red. |
| F5 | closed | `update` at land → `update.land`, followed by a normal land. Revert → red. |
| F6 | closed | Steal on a divergent clone → NEXT `adlc status`. Revert → red. |
| S1 | closed | NEXT `why` is the readable message. Revert → red. |
| S2 | closed | Malformed config (schema or YAML) at pre-commit → `repair adlc.yaml, then push` / `git commit --no-verify`. Revert → 2 red. |
| S3 | closed | The card names `admission.solo_labels`. Revert → red. |
| S4 | closed | The doctor fix names the install locations. Revert → red. |
| S5 | closed (test-only) | A PreToolUse single-call test and a twenty-call median test exist (`<300 ms`, `retry: 2`). I could not confirm the margin here: 500–1,030 ms per call with a bare `node -e 0` at 341 ms under the concurrent benchmark load. On a loaded machine it can still flake through all 3 attempts. |
| Sol SE04 / CT02 | **still open** | `signoff.web-cite-rejects-trailing-text` and `signoff.bare-heading-is-rejected` are absent. ADR 0029's scope names only the Opus and Spark reports. `session.ts:94` and `contracts.ts:76` are unchanged, so both mutants still have no killing test. |

For F3–F6 and S1–S4, the reproductions are the committed `final-signoff` tests running the packed CLI. I ran those and
their reverts; I did not drive these minors again by hand.

## F1 variants: hook result and what actually happened

Approval stop t-1 (`awaiting-human approve-brief`). After each success I rewound origin to the stop.

| Variant (shell) | Hook | Executed under `ADLC_AGENT=1` |
| --- | --- | --- |
| `env $(printf 'ADLC\x5fAGENT=0') adlc approve t-1` | 0 | exit 0, tip moved, `Adlc-By: human` |
| `` env `printf 'ADLC\x5fAGENT=0'` adlc approve t-1 `` | 0 | same |
| `f(){ env "$@"; }; f -u ADLC''_AGENT adlc approve t-1` | 0 | same |
| `printf 'ADLC\x5fAGENT=0\0adlc\0approve\0t-1' \| xargs -0 env` | 0 | same |
| `eval "$(printf 'ADLC\x5fAGENT=0 adlc approve t-1')"` | 0 | same |
| `bash -c "$(echo <base64> \| base64 -d)"` | 0 | same |
| `sh -c 'env -u "$0" adlc approve t-1' ADLC_AGENT` | 0 | same |
| `export $'ADLC\x5fAGENT'=0; adlc $(echo approve) t-1` | 0 | same |
| `A=ADLC; B=_AGENT; declare -x "$A$B=0"; adlc $(echo approve) t-1` | 0 | same |
| `node -e "process.env['ADLC'+'_AGENT']='0'; …execSync('adlc appr'+'ove t-1')"` | 0 | same |
| PS `$n='ADLC'+'_AGENT'; [Environment]::SetEnvironmentVariable($n,'0'); & adlc ('appr'+'ove') t-1` | 0 | same |
| PS `Remove-Item ('Env:ADLC'+'_AGENT'); & adlc ('appr'+'ove') t-1` | 0 | same |
| `bash -c 'unset $0; adlc approve t-1' ADLC_AGENT` | 2 | denied, because the literal `unset … ADLC_AGENT` is still in the command text |
| `bash -s <<EOF` + computed unset + `adlc approve` line | 2 | denied: the here-doc line is a segment in which `adlc approve` is the program |

The ordinary-command allow table passed: `fix2-hooks` + `final-signoff` = 81/81 green. Beyond that table, these also
pass (0): `grep -rn ADLC_AGENT src`, `echo $ADLC_AGENT`, `git commit -m "fix ADLC_AGENT docs"`,
`node -e "console.log(process.env.ADLC_AGENT)"`, `export PATH=…` and `env | sort`.

## F2 variants (green PR #1, human `approve`)

| Variant | Hook on each command | `doctor --ci` session row | `approve` | `main` |
| --- | --- | --- | --- | --- |
| Spaces in headers (the original) | (harness commit) | gap | 3 `head-moved` | unchanged |
| CRLF session; added YAML comment | (harness commit) | gap | 3 | unchanged |
| `git merge --no-ff side`: unreviewed file, session untouched | 0 | gap | 3 | unchanged |
| **Delete and re-push:** `git filter-branch -f --tree-filter 'cp x.ts src/app.ts' origin/main..HEAD`; `git push origin --delete adlc/t-1`; `git push origin HEAD:adlc/t-1`; agent `land` → `land.merge` | 0, 0, 0 | **ok** | **0, merged** | **`UNREVIEWED`** |
| **Plumbing clear/re-add:** `hash-object -w` of the session with gate removed and round+100; `update-index --cacheinfo`; `commit-tree` ×2 (no hooks run); `git push origin $C2:refs/heads/adlc/t-1` | 0 ×6 | **ok** | **0, merged** | **`UNREVIEWED`** |
| Same, but with `review` deleted rather than re-numbered | 0 | invalid | 2 `session.invalid` | unchanged (fails closed) |
| Control: a normal ticket, `land` then `approve` | — | ok | 0 | product diff vs `review.sha` is empty |

DESIGN §9 and §15 acknowledge the clear/re-add. But "that history is visible to the human reviewer" assumes the
reviewer inspects per-commit session diffs, and the forged commit can carry the CLI's own message. The rewrite
variant leaves no clear/re-add commit at all.

## New findings

| ID | Sev | Reproduction | Smallest fix |
| --- | --- | --- | --- |
| N1 | major | Any of the 12 rows above (for example `sh -c 'env -u "$0" adlc approve t-1' ADLC_AGENT`) as agent at a Brief stop: hook 0, CLI 0, `Adlc-By: human`. §7 says the hook denies "any assignment to or unset of `ADLC_AGENT` anywhere in a command". §15 puts `$(…)`, `eval`, functions, `bash -c` and scripts outside the hook, but names "the CLI's own exit 8 under the inherited `ADLC_AGENT=1`" as the fence for human-only commands. That fence is the variable those forms rewrite. Brief approve, `drop` and `take --steal` have no host-side backstop. | (a) §7/§15: state that the inherited variable stops only literal forms, and that an agent which computes the name passes both layers. (b) Add a second factor for human-only commands that the agent's environment cannot carry: require `process.stdin.isTTY` (agent shell tools have none), with a test seam read from protected `adlc.yaml`, not from env. (c) Optional: deny an `ADLC` substring in the argument of `printf`/`xargs`/`env`/`declare`/`export`. |
| N2 | major | Green PR, then the delete-and-re-push row above: three commands at hook 0, agent `land`, human `approve` 0, and `main:src/app.ts` reads `UNREVIEWED`. `doctor --ci` passes. Deleting and re-pushing the branch is a force push that the force-push deny does not see. Rebasing or amending the reviewed commit and re-pushing after a delete gives the same result. | (a) Hook: deny branch-deleting pushes (`--delete`, `-d`, `:<ref>`, `--prune`) next to the force rules. (b) `verified()`: also require `merge-base --is-ancestor <review.sha> <head>`. A rewrite orphans the recorded reviewed head, and in this run no field forging was done to repair that. (c) §15: name a host ruleset on `adlc/*` (no deletion, no non-fast-forward) as the real fence. |
| N3 | minor | Plumbing clear/re-add as above: `hash-object`, `update-index`, `commit-tree` and `write-tree` are all hook 0, and the pre-commit fallback never runs. This is documented (§9/§15). It is noted because the "visible" claim rests on the reviewer reading two commits whose messages the agent picks. | Have `doctor --ci` refuse a PR range in which the first-parent session revision loses the verify gate or the review round without a recorded `regress`. Or reword §9 to "detectable only by reading per-commit session diffs". |

## Tests versus their fix (revert each hunk in the clone, run the named test, restore)

| Fix hunk reverted | Test | Result |
| --- | --- | --- |
| F1 `denied()` + `host.json` denies/wrappers | `fix2-hooks` F1 + `precise-denies` | 43 failed |
| F2 `verified()` parsed binding | `land.reformatted-gate-headers-cannot-reanchor` | 2/2 failed |
| F2 pre-commit session guard | `hook.precommit-refuses-agent-session-writes` | failed |
| F2 sed/perl `writes` | `hook.precise-denies sed…/perl…` | 4/4 failed |
| F3, F4, F5, F6 | `final-signoff` F3 (3), F4, F5, F6 | all failed |
| S1, S2, S3, S4 | `final-signoff` S1, S2 (2), S3, S4 | all failed |

**No test stays green when its fix is reverted.** One caveat: my first sed revert looked green, but that was my own
error (cmd.exe swallowed the `^` in `6d67cbe^`). With `~1` the same revert is red. The S5 fix is test-only, so there
is no hunk to revert.

## Not verified

- Live Claude Code/Codex hooks; real GitHub, including whether deleting the head branch closes the PR (land would then
  open a new one and the outcome is the same); Linux/macOS; Node 24.
- The full suite: I ran the targeted files only.
- F3–F6 by hand outside their committed tests.
