# Second mutation campaign: review, hooks, land, env, guides

Base `de16f19`, Windows 11, Node 26, 20 threads, on a machine shared with another full-suite run.
Reviewer: test sub-agent. Only new test files were added (`test/mutation2-*.test.ts` and the
helper `test/helpers/local.ts`); `src/`, config and existing tests are unchanged.

## Method

Same method as [m1-fable-mutation.md](m1-fable-mutation.md), automated for the size:

- **595 first-order mutants** over the code added or rewritten since the first campaign:
  `review.ts` (attestation receipts, verify and plan gates, findings, evidence), `host.ts` (every
  deny-table alternative, every normalisation rule, attestation, fail-closed paths), `setup.ts`
  (init draft, doctor rows, generated files), `land.ts` (merge integrity, reviewed tree bound in
  history, no writes after the PR, CI witness, archive), the tracker adapters, `env.ts`
  (link-safe removal, atomic writes, ports, readiness receipts, remote handoff), `proc.ts`,
  `status.ts` (metrics, ranking, staleness), the guides and config validation in
  `config.ts`/`contracts.ts`/`stages.ts`, and guards the simplification passes rewrote in
  `session.ts`, `claim.ts`, `proof.ts`, `git.ts` and `cli.ts`. Each mutant is one minimal edit:
  delete the check, flip it, widen it, or drop one deny or normalisation rule.
- Every mutant sat behind a switch in a temporary instrumented build. Mutants that weaken a
  refusal were written in lazy form: the switch is read only when the real condition would have
  refused, so a run that never reads it shows that no test reaches the refusing case.
- **Reach map.** Each existing test file ran once, sequentially, recording which switches each
  test read.
- **Before.** Each mutant ran against the existing tests that reach it (up to 30, keyword-matched
  first; disjoint mutants batched). 100 mutants that are read during file setup ran against up to
  40 named tests that reach them. "Survived" means every reaching test that ran stayed green.
  "Untriggered" (U) means no existing test ever reached the refusing case. For the 80 mutants
  capped at 40 tests, the before score is a lower bound.
- **After.** Every mutant the existing suite missed (183) ran, one at a time, against the new
  test files that target its module (`--bail=1`). Each new test was also run on unmutated code:
  it passes there, or it is skipped and recorded as a defect below.
- The instrumentation was reverted and `git diff -- src` is empty. `npm run check`,
  `npm run test:fast` and the new files are green on the clean build.

## Score

**Before: 412 / 595 = 69.2 %** (88 survived, 91 untriggered, 2 unreached, and 2 killed only by
a timeout, which count as survivors). **After: 587 / 595 = 98.7 %.** Without the 6 equivalent
mutants the score is 587 / 589 = 99.7 %. The two that remain are HN0, masked by defect M2-D1,
and PF08, which cannot be tested on Windows without a seam.

| Module | Mutants | Killed before | Score before | Killed after | Score after |
|---|---:|---:|---:|---:|---:|
| review.ts | 44 | 18 | 40.9 % | 44 | 100.0 % |
| host.ts | 89 | 51 | 57.3 % | 86 | 96.6 % |
| setup.ts | 61 | 41 | 67.2 % | 61 | 100.0 % |
| land.ts | 65 | 39 | 60.0 % | 64 | 98.5 % |
| tracker/github.ts | 21 | 16 | 76.2 % | 21 | 100.0 % |
| tracker/index.ts | 5 | 1 | 20.0 % | 5 | 100.0 % |
| tracker/markdown.ts | 13 | 11 | 84.6 % | 13 | 100.0 % |
| env.ts | 52 | 40 | 76.9 % | 52 | 100.0 % |
| git.ts | 6 | 3 | 50.0 % | 5 | 83.3 % |
| proc.ts | 8 | 6 | 75.0 % | 8 | 100.0 % |
| status.ts | 44 | 35 | 79.5 % | 43 | 97.7 % |
| contracts.ts | 36 | 31 | 86.1 % | 36 | 100.0 % |
| config.ts | 19 | 7 | 36.8 % | 19 | 100.0 % |
| stages.ts | 62 | 56 | 90.3 % | 62 | 100.0 % |
| session.ts | 19 | 14 | 73.7 % | 18 | 94.7 % |
| claim.ts | 26 | 22 | 84.6 % | 26 | 100.0 % |
| proof.ts | 20 | 18 | 90.0 % | 19 | 95.0 % |
| cli.ts | 5 | 3 | 60.0 % | 5 | 100.0 % |
| **all** | **595** | **412** | **69.2 %** | **587** | **98.7 %** |

## Real defects

Both fail on unmutated code. Their tests are in `test/mutation2-hooks.test.ts`, marked
`test.skip` with a pointer here. Unskip each test when its defect is fixed.

**Status: both fixed in [ADR 0025](../adr/0025-hook-normalisation.md)**; the tests are
un-skipped and widened. The continuation is now joined in `host.ts` before splitting (the old
rule 0 is gone), so the HN0 mutant is "the join deleted", and the continuation test kills it.

### M2-D1: a continuation line hides a denied command from the host hook

`normalize` rule 0 deletes the continuation character (`\` in sh, a backtick in PowerShell) but
keeps the newline. The segment splitter then reads one command as two, and neither half matches
a deny rule. The shell joins them and runs the denied command.

```sh
printf '%s' '{"tool_name":"Bash","tool_input":{"command":"git push \\\n  --force origin adlc/t-1"}}' \
  | adlc hook PreToolUse; echo $?        # 0: allowed. Expected 2 (force push is human-only)
```

The same happens for the PowerShell form (a backtick, newline, then `--force origin adlc/t-1`)
and for `adlc \`, newline, `approve t-1`. The CLI's own human-only check still refuses `approve`
under `ADLC_AGENT=1`. For force pushes the hook is the only guard. Fix: replace the continuation
and its newline with a space. Test: `hook.continuation-line-cannot-hide-a-denied-command`. While
this defect stands, HN0 (deleting rule 0) cannot be killed.

### M2-D2: the human-only merge is denied only when it is spelled `gh pr merge`

Only `git` is canonicalised (path prefix, `.exe`/`.cmd`, `Start-Process`, global options). Deny
rule 2 matches the program by its bare name `^(?:gh|adlc)$`, and the REST route is not in the
table. All of these pass the hook (exit 0) in a session worktree:

```text
gh.exe pr merge 1 --squash          (PowerShell)
/usr/bin/gh pr merge 1 --squash
command gh pr merge 1
env gh pr merge 1
gh api -X PUT repos/acme/widgets/pulls/1/merge
```

A pull request can then merge without `adlc approve`, unless branch protection requires a human
review. Fix: canonicalise `gh` and `adlc` the way rule 4 canonicalises `git`, strip
`command`/`env` prefixes, and deny `gh api` writes to `pulls/*/merge`. Test:
`hook.deny: the human-only merge is denied however gh is spelled`.

## Equivalent mutants (no test can kill them)

| ID   | Why |
| ---- | --- |
| H23  | The deny regexes are tested against the arguments with `/` removed and then as written. No real command matches only in the second form. The cases that do (`git push --force/x`) are rejected by git itself. |
| HN3  | Dropping `\` before a space changes only commands like `adlc approve\ t-1`, which sh passes as one argument (`approve t-1`) that the CLI rejects anyway. |
| L69  | The CI check's `recorded` list stops before `verify`, but `verified()` already returns false without a verify gate (L01 is killed). |
| GT03 | `adopt` runs `reset --hard` instead of `merge --ff-only` only after checking the tree is clean and the local tip is an ancestor. Both then land on the same commit. |
| ST10 | `status --ready` also skips a dropped ticket through `readiness()` ("ticket not open"). |
| N16  | A directory cited as evidence reads as zero bytes and fails the 24-byte minimum (N17 is killed). |

## Guards untestable without a seam

- **PF08** (`proof.ts:126`, a timed-out check recorded as exit 0): the mutant changes the result
  only when the killed process has a `null` exit code, which happens with a POSIX signal. On
  Windows, `taskkill /F` leaves exit code 1, so the row is red either way. A Linux CI lane would
  kill it with `proof` over a check that sleeps past its timeout. Otherwise it needs a seam to
  inject `proc`'s result.
- **H62** (hook deadline exits 0) is killed, but only by one test that spawns the packed CLI and
  waits the full 8 s (`hook.deadline: …`). An injectable deadline would make it fast.
- The deny table is tested through `hook()` in-process (`test/helpers/local.ts` swaps
  `proc.stdin` and `process.stderr.write`). Those tests must not run concurrently. A
  `(stdin, stderr)` parameter on the hook command would remove the swap.

## Tests added

7 files, 201 tests (199 run, 2 skipped as defects). Most of them do not start the CLI:

| File | Covers |
| --- | --- |
| `mutation2-unit.test.ts` | Attestation receipts, verify/plan gates over review rows, status ranking and metrics, readiness, card roles, config and guide validation, cite schemes, tracker kind lookup, `proc` timeout and `available`, atomic writes |
| `mutation2-hooks.test.ts` | Every deny-table alternative and normalisation rule, protected commands, managed and protected writes, push targets, edit paths (canonical, links, streams), fail-closed payload, version and config paths, pre-commit, attestation shape, the 8 s deadline |
| `mutation2-review.test.ts` | `adlc review` preconditions, findings validation, prior findings, AC evidence images |
| `mutation2-setup.test.ts` | Doctor rows (CI and local), refusal over broken managed files, init draft and offline refusal, `--fix` keeping the human's settings, hooks, CLAUDE.md and .gitignore |
| `mutation2-env.test.ts` | Port base reuse, quoting, includes, kept files on `--rm`, unpushed and linked refusals, staged renames |
| `mutation2-adapters.test.ts` | Branch protection and agent-merge policy, CI states, GitHub tracker mapping, remote handoff replies |
| `mutation2-land.test.ts` | Verify gate re-run at land, reviewed commits bound in history (L06/L07), the session's merge gate, archive refusals, evidence reopening, PR head and base integrity, no session writes while the PR is open (all six writers), claim held elsewhere, profile proofs out of verify |

**Time:** the seven files take 103 s of wall time alone at 3 workers on a quiet moment, including
the first build of the packed CLI and snapshots that the full suite already builds. On the loaded
machine their file time summed to 496 s, about 83 s across the suite's 6 workers.
`mutation2-land.test.ts` is most of it, because each case drives the real CLI through a pushed
branch and a stubbed GitHub.

## Mutant table

Before and after codes: `K` killed, `S` survived, `U` untriggered (no existing test reached the
refusing case), `N` unreached, `T` killed only by a timeout. "Killed by" names the first failing
test: an existing test when Before is `K`, otherwise the new test.

| ID | Site | Mutation | Before | After | Killed by / note |
|---|---|---|---|---|---|
| R01 | review.ts:41 | attest: token shape check deleted | S | K | mutation2-unit: attest.receipt-is-bound-to-repository-key-stage-and-head-once-for-a-mi |
| R04 | review.ts:45 | attest: token not consumed (copy instead of rename) | T | K | mutation2-unit: attest.receipt-is-bound-to-repository-key-stage-and-head-once-for-a-mi |
| R02 | review.ts:47 | attest: binding (root, key, stage, HEAD) not compared | U | K | mutation2-unit: attest.receipt-is-bound-to-repository-key-stage-and-head-once-for-a-mi |
| R03 | review.ts:47 | attest: expiry not checked | U | K | mutation2-unit: attest.receipt-is-bound-to-repository-key-stage-and-head-once-for-a-mi |
| R05 | review.ts:59 | verify gate: open blocker/major findings do not trigger repair | K | K | m3-review: review.repair-two-rounds-then-stuck |
| R06 | review.ts:61 | verify gate: a plan-stage review counts as the code review | S | K | mutation2-unit: verify-gate.review-row: a plan-stage review |
| R07 | review.ts:61 | verify gate: review of an older product tree accepted (review.stale) | U | K | mutation2-unit: verify-gate.review-row: product changed since the review |
| R08 | review.ts:65 | verify gate: attested need not be hook | S | K | mutation2-unit: verify-gate.review-row: a self-attested row |
| R09 | review.ts:65 | verify gate: agent need not be adlc-reviewer | U | K | mutation2-unit: verify-gate.review-row: a hook row from another agent |
| R10 | review.ts:66 | verify gate: attestation never required | K | K | mutation-gates: verify.gate-refuses-a-self-attested-review-once-the-hook-is-required |
| R11 | review.ts:70 | verify gate: [ui] cite need not be an evidence image | S | K | mutation2-unit: verify-gate.review-row: a [ui] AC whose cite is a source line |
| R12 | review.ts:70 | verify gate: [ui] screenshot need not be committed at review.sha | U | K | mutation2-unit: verify-gate.review-row: a [ui] AC whose screenshot is not in the revie |
| R14 | review.ts:76 | plan gate: m/l cold read never required | K | K | mutation-gates: size-m.plan-waits-for-cold-read-review |
| R15 | review.ts:79 | plan gate: a code-stage review counts as the cold read | S | K | mutation2-unit: plan-gate.cold-read: a code-stage review |
| R16 | review.ts:80 | plan gate: cold read of an older tree accepted | U | K | mutation2-unit: plan-gate.cold-read: the plan changed product paths since the cold rea |
| R17 | review.ts:81 | plan gate: open findings do not block the plan | U | K | mutation2-unit: plan-gate.cold-read: the cold read left an open major finding |
| R18 | review.ts:101 | review: --stage not validated | U | K | mutation2-review: review.refuses-before-it-reads-the-input: stage, stop, worktree, dirty |
| R19 | review.ts:102 | review: allowed during a human stop | K | K | mutation-gates: wait.proof-and-review-refuse-during-a-human-stop |
| R20 | review.ts:106 | review: allowed outside the session worktree | U | K | mutation2-review: review.refuses-before-it-reads-the-input: stage, stop, worktree, dirty |
| R21 | review.ts:107 | review: allowed on a dirty tree | U | K | mutation2-review: review.refuses-before-it-reads-the-input: stage, stop, worktree, dirty |
| R22 | review.ts:110 | review: submit without hook attestation accepted under attest: hook | K | K | mutation-gates: wait.proof-and-review-refuse-during-a-human-stop |
| R24 | review.ts:128 | review: one finding id addressed twice accepted | K | K | m3-review: review.open-id-cannot-disappear-or-be-forged |
| R25 | review.ts:130 | review: a closed/waived id may be addressed again | U | K | mutation2-review: review.prior-findings: each open id is addressed once; close and withd |
| R26 | review.ts:130 | review: unknown ids accepted | K | K | m3-review: review.open-id-cannot-disappear-or-be-forged |
| R27 | review.ts:135 | review: an open finding may be silently omitted | K | K | m3-review: review.open-id-cannot-disappear-or-be-forged |
| R28 | review.ts:140 | review: blank finding title accepted | U | K | mutation2-review: review.findings: title, impact, cite and axis are validated |
| R29 | review.ts:140 | review: blocker/major without impact accepted | K | K | m3-review: review.major-needs-impact |
| R30 | review.ts:141 | review: finding cite not resolved | U | K | mutation2-review: review.findings: title, impact, cite and axis are validated |
| R31 | review.ts:145 | review: axis outside review.axes accepted | K | K | m6-features: review.axis-required-new: a new finding without an axis is refused and |
| R32 | review.ts:152 | review: finding closed although its cited file did not change | K | K | m3-review: review.close-needs-change |
| R33 | review.ts:159 | review: withdrawal without a reason | U | K | mutation2-review: review.prior-findings: each open id is addressed once; close and withd |
| R34 | review.ts:159 | review: withdrawal cite need not be path:line | K | K | m3-review: review.withdraw-needs-cite |
| R35 | review.ts:159 | review: withdrawal cite not resolved | K | K | m3-review: review.withdraw-needs-cite |
| R36 | review.ts:169 | review: two [ui] ACs may share one screenshot | K | K | m3-review: F11 ui.each-ac-needs-a-distinct-screenshot |
| R37 | review.ts:171 | review: ac_confirmed may name an AC the Brief does not have | U | K | mutation2-review: review.ac-evidence: known ACs, resolving cites, one real image per [ui |
| R38 | review.ts:173 | review: a [ui] AC accepted with a non-image cite | K | K | m3-review: ui.ac-needs-screenshot |
| R39 | review.ts:173 | review: a non-image AC cite not resolved | U | K | mutation2-review: review.ac-evidence: known ACs, resolving cites, one real image per [ui |
| R40 | review.ts:180 | review: row always recorded as hook-attested | K | K | mutation-gates: verify.gate-refuses-a-self-attested-review-once-the-hook-is-required |
| R41 | review.ts:184 | review: cold-read cap fires one round early | K | K | m3-review: review.plan-cold-read-and-cap |
| R42 | review.ts:184 | review: a clean cold read counts toward the cap | K | K | m3-review: review.plan-cold-read-and-cap |
| R43 | review.ts:205 | waive: --no accepted | U | K | mutation2-unit: waive.needs-a-reason-an-open-finding-and-no-refusal-flag |
| R44 | review.ts:205 | waive: no reason needed | U | K | mutation2-unit: waive.needs-a-reason-an-open-finding-and-no-refusal-flag |
| R45 | review.ts:205 | waive: blank reason accepted | U | K | mutation2-unit: waive.needs-a-reason-an-open-finding-and-no-refusal-flag |
| R46 | review.ts:213 | waive: a closed finding can be waived | U | K | mutation2-unit: waive.needs-a-reason-an-open-finding-and-no-refusal-flag |
| H67 | host.ts:64 | hook: config read from the working tree, not the default branch | S | K | mutation2-hooks: hook.config-comes-from-the-default-branch-not-the-working-tree |
| H05 | host.ts:97 | hook: blank edit path accepted | K | K | m3fix-security: hook.malformed-input-fails-closed {"tool_name":"Write","tool_input":{" |
| H04 | host.ts:97 | hook: NUL in edit path accepted | U | K | mutation2-hooks: hook.edit-path: blank, NUL, outside, owned, protected, main checkout,  |
| H06 | host.ts:102 | hook: edit of a hard-linked file accepted | K | K | fix2-hooks: hook.hardlink-target-refused |
| H07 | host.ts:103 | hook: alternate-data-stream colon accepted | K | K | fix2-hooks: hook.shell-product-main-and-ntfs-streams |
| H08 | host.ts:103 | hook: path through a symlink/junction accepted | K | K | m3fix-security: F14 F15 hook.ignores-poisoned-cache-and-refuses-file-symlink |
| H09 | host.ts:109 | on_edit: rule runs for files outside its paths | K | K | m3-hooks: hook.post-edit-feedback |
| H10 | host.ts:112 | on_edit: file starting with - passed as a flag | K | K | m3fix-security: F22 hook.feedback-prefixes-option-like-file-names |
| H11 | host.ts:116 | on_edit: failing feedback command ignored | K | K | m3-hooks: hook.post-edit-feedback |
| H63 | host.ts:125 | deny: program match case-sensitive | S | K | mutation2-hooks: hook.deny (H63): GH pr merge 1 |
| H64 | host.ts:126 | deny: argument match case-sensitive | K | K | m3-hooks: F10 hook.deny.hookspath |
| H22 | host.ts:129 | deny: slash-stripped argument form not tested | K | K | m3-hooks: F2 hook.deny.escaped-attest |
| H23 | host.ts:129 | deny: plain argument form not tested | U | S | equivalent: no real command matches only with its `/` kept |
| HD0 | host.ts:130 | deny rule 0 deleted (git push force) | K | K | m3-hooks: hook.deny.powershell-force-push |
| HD1 | host.ts:130 | deny rule 1 deleted (commit --no-verify, hooksPath) | K | K | m3-hooks: F10 hook.deny.hookspath |
| HD2 | host.ts:130 | deny rule 2 deleted (human-only commands and flags) | K | K | m3-hooks: hook.deny.waive |
| HD3 | host.ts:130 | deny rule 3 deleted (--attest, GIT_DIR/GIT_CONFIG) | K | K | m3-hooks: F2 hook.deny.escaped-attest |
| HD4 | host.ts:130 | deny rule 4 deleted (env/unset ADLC_) | K | K | m3-hooks: hook.deny.agent-env-unset |
| HD5 | host.ts:130 | deny rule 5 deleted (ADLC_x= prefix) | S | K | mutation2-hooks: hook.deny (HD5): ADLC_AGENT=0 adlc next |
| HD6 | host.ts:130 | deny rule 6 deleted (git config adlc., worktree, update-ref, branch -f) | K | K | m3-hooks: hook.deny.worktree |
| HD7 | host.ts:130 | deny rule 7 deleted (node cli.js review) | K | K | m3-hooks: F2 hook.deny.cli-review |
| HD8 | host.ts:130 | deny rule 8 deleted ($env:ADLC_AGENT =) | K | K | m3-hooks: hook.deny.implicit-default-push |
| HN0 | host.ts:134 | normalize rule 0 deleted (line continuation) | S | S | masked by defect M2-D1 |
| HN1 | host.ts:134 | normalize rule 1 deleted (caret) | S | K | mutation2-hooks: hook.deny (HN1): git pu^sh --force origin adlc/t-1 |
| HN2 | host.ts:134 | normalize rule 2 deleted (backslash before word) | K | K | m3-hooks: F2 hook.deny.escaped-attest |
| HN3 | host.ts:134 | normalize rule 3 deleted (backslash before space) | S | S | equivalent in effect: ` ` makes one argument the CLI rejects anyway |
| HN4 | host.ts:134 | normalize rule 4 deleted (path/git.exe to git) | K | K | m3-hooks: F7 hook.deny.exe-default |
| HN5 | host.ts:134 | normalize rule 5 deleted (Start-Process git) | K | K | m3-hooks: F7 hook.deny.start-process |
| HN6 | host.ts:134 | normalize rule 6 deleted (comma) | S | K | mutation2-hooks: hook.deny (HN6): Start-Process git -ArgumentList 'push','origin','+adl |
| HN7 | host.ts:134 | normalize rule 7 deleted (git -c/-C/--git-dir options) | K | K | m3-hooks: F7 hook.deny.git-options |
| HN8 | host.ts:134 | normalize rule 8 deleted (whitespace runs) | S | K | mutation2-hooks: hook.shell-guard (HN8): kubectl  delete	pod web |
| H24 | host.ts:139 | normalize: paths not posix-normalized (a/../b) | S | K | mutation2-hooks: hook.deny (H24): ./adlc approve t-1 |
| H62 | host.ts:156 | hook: deadline exits 0 (fail open) | N | K | mutation2-hooks: hook.deadline: a host that never closes stdin is refused after eight s |
| H25 | host.ts:161 | hook: unknown event accepted | U | K | mutation2-hooks: hook.fail-closed: event, payload, tool, version |
| H26 | host.ts:171 | hook: oversized payload accepted | U | K | mutation2-hooks: hook.fail-closed: event, payload, tool, version |
| H27 | host.ts:175 | hook: PostToolUse for a shell tool accepted | U | K | mutation2-hooks: hook.fail-closed: event, payload, tool, version |
| H29 | host.ts:179 | hook: blank command accepted | U | K | mutation2-hooks: hook.command-payload (H29) "   " |
| H28 | host.ts:180 | hook: NUL in command accepted | U | K | mutation2-hooks: hook.command-payload (H28) "git status\u0000 --force" |
| H30 | host.ts:183 | hook: quotes not stripped before matching | K | K | m3-hooks: F7 hook.deny.quoted-push |
| H31 | host.ts:186 | hook: backslash-hidden adlc review accepted | K | K | m3-hooks: F2 hook.deny.escaped-review |
| H32 | host.ts:193 | pre-commit: unpublished config refuses instead of passing | K | K | fix2-onboarding: init.history-before-config-commit-runs-real-hook |
| H34 | host.ts:198 | pre-commit: version mismatch refuses instead of passing | U | K | mutation2-hooks: hook.fail-closed: event, payload, tool, version |
| H35 | host.ts:199 | hook: version mismatch passes (fail open) | U | K | mutation2-hooks: hook.fail-closed: event, payload, tool, version |
| H36 | host.ts:202 | main checkout: any branch counts as a session branch | S | K | mutation2-hooks: hook.edit-path: blank, NUL, outside, owned, protected, main checkout,  |
| H37 | host.ts:202 | main checkout: the main checkout counts as a worktree | U | K | mutation2-hooks: hook.edit-path: blank, NUL, outside, owned, protected, main checkout,  |
| H39 | host.ts:215 | pre-commit: agent may commit protected paths | K | K | m3-setup: precommit.protect-and-on-edit |
| H40 | host.ts:215 | pre-commit: protected match is case-sensitive | S | K | mutation2-hooks: hook.pre-commit: an agent cannot commit protected paths; a human can |
| H42 | host.ts:221 | PostToolUse: file outside the repository accepted | U | K | mutation2-hooks: hook.on-edit-feedback: scope, failure, a file named like a flag, outsi |
| H43 | host.ts:226 | hook: protect.commands ignored | S | K | mutation2-hooks: hook.deny (H43 C21): terraform -chdir=infra apply |
| H45 | host.ts:250 | shell write to an owned file accepted | K | K | m3-hooks: F6 hook.deny.local-settings-shell |
| H46 | host.ts:251 | shell write to .git/ or .claude/settings accepted | K | K | fix2-hooks: hook.precise-denies cp -r notes .claude/ |
| H47 | host.ts:254 | shell write to a protected path accepted | K | K | fix2-hooks: hook.precise-denies Set-Content private/key x |
| H48 | host.ts:255 | shell write in the main checkout accepted | K | K | fix2-hooks: hook.shell-product-main-and-ntfs-streams |
| H49 | host.ts:260 | push --all/--mirror accepted | U | K | mutation2-hooks: hook.shell-guard (H49): git push --all origin |
| H50 | host.ts:264 | push to the default or tracker branch accepted | K | K | m3-hooks: F7 hook.deny.quoted-push |
| H51 | host.ts:262 | push to the tracker branch accepted | K | K | m3-hooks: F9 hook.deny.ticket-push |
| H52 | host.ts:265 | bare push while on the default branch accepted | K | K | m3-hooks: hook.deny.implicit-default-push |
| H53 | host.ts:269 | adlc review attested for any agent type | K | K | m3-hooks: hook.attest-rewrite |
| H54 | host.ts:274 | adlc review attested for a command outside the exact shape | K | K | m3-hooks: F4 hook.review-command-does-not-approve-prefix echo dangerous; cat f | |
| H56 | host.ts:292 | edit outside the repository accepted | U | K | mutation2-hooks: hook.edit-path: blank, NUL, outside, owned, protected, main checkout,  |
| H57 | host.ts:293 | edit of an owned file accepted | K | K | m3-hooks: F5 F6 hook.deny.case-and-local ADLC.yaml |
| H58 | host.ts:294 | edit of a protected path accepted | K | K | m3-hooks: F5 F6 hook.deny.case-and-local PRIVATE/key |
| H59 | host.ts:295 | edit in the main checkout accepted | K | K | m3-hooks: hook.deny.main-checkout-edit |
| H61 | host.ts:304 | hook: any error exits 0 (fail open) | K | K | m3-hooks: F4 hook.review-command-does-not-approve-prefix printf "%s" "$(git stat |
| U01 | setup.ts:60 | generate: malformed settings.json overwritten instead of refused | K | K | m3fix-onboarding: F19 doctor.malformed-hook-groups-refuse-before-writing |
| U02 | setup.ts:66 | generate: the user's own hooks are dropped | S | K | mutation2-setup: doctor.fix-keeps-what-the-human-wrote-in-settings-claude-md-and-gitign |
| U03 | setup.ts:67 | generate: old adlc hook entries kept (duplicates on every run) | K | K | m3-setup: windows.hook-shell-form |
| U05 | setup.ts:77 | generate: other settings keys dropped | S | K | mutation2-setup: doctor.fix-keeps-what-the-human-wrote-in-settings-claude-md-and-gitign |
| U04 | setup.ts:77 | generate: the user's env entries dropped | K | K | m3-setup: agents-block.lists-checks |
| U69 | setup.ts:77 | generate: ADLC_AGENT not set to 1 | K | K | m3-setup: agents-block.lists-checks |
| U06 | setup.ts:93 | generate: unbalanced adlc markers in AGENTS.md accepted | U | K | mutation2-setup: doctor.refuses-to-regenerate-over-a-broken-managed-block-or-settings |
| U07 | setup.ts:98 | generate: AGENTS.md text around the block is dropped | K | K | m3-setup: agents-block.lists-checks |
| U08 | setup.ts:99 | generate: AGENTS.md without a block is replaced, not appended to | K | K | m3-setup: agents-block.lists-checks |
| U09 | setup.ts:106 | generate: CLAUDE.md/.gitignore line appended although present | K | K | m3-setup: windows.hook-shell-form |
| U10 | setup.ts:107 | generate: CLAUDE.md/.gitignore content replaced | S | K | mutation2-setup: doctor.fix-keeps-what-the-human-wrote-in-settings-claude-md-and-gitign |
| U11 | setup.ts:112 | generate: an existing workflow file is overwritten | K | K | m4-ci: doctor.pr-workflow-check: the base branch must run adlc doctor --ci on |
| U12 | setup.ts:116 | doctor without --fix writes generated files | K | K | m6-onboarding: doctor.each-check-has-fix and doctor.audit-table-areas: every row has  |
| U13 | setup.ts:124 | fallback: core.hooksPath ignored | K | K | m3-setup: precommit.skipped-when-existing |
| U14 | setup.ts:129 | fallback: existing pre-commit hook not respected | K | K | m3-setup: precommit.skipped-when-existing |
| U15 | setup.ts:130 | fallback: doctor without --fix installs the hook | S | K | mutation2-setup: doctor.rows: unwritable env.root, missing executable, local settings t |
| U68 | setup.ts:147 | doctor --ci reads config from the PR working tree, not the base | S | K | mutation2-setup: doctor.ci-rows: version, checks, fallback and distinct models come fro |
| U54 | setup.ts:179 | doctor: a refused check is unknown, not a gap | K | K | fix2-land: land.repointed-shas-refused |
| U16 | setup.ts:187 | doctor: unreachable origin reported ok | K | K | m6-onboarding: doctor.unknown-offline: an unreachable origin is unknown, never ok, an |
| U17 | setup.ts:191 | doctor: version row always ok | U | K | mutation2-setup: doctor.ci-rows: version, checks, fallback and distinct models come fro |
| U18 | setup.ts:195 | doctor: no checks configured is ok | U | K | mutation2-setup: doctor.ci-rows: version, checks, fallback and distinct models come fro |
| U19 | setup.ts:195 | doctor: no fallback profile is ok | U | K | mutation2-setup: doctor.ci-rows: version, checks, fallback and distinct models come fro |
| U20 | setup.ts:196 | doctor: same builder and reviewer model is ok | U | K | mutation2-setup: doctor.ci-rows: version, checks, fallback and distinct models come fro |
| U23 | setup.ts:239 | doctor: working config differing from the published one not warned | K | K | integration-m6-doctor: doctor.working-config: malformed or changed local YAML warns, and its  |
| U24 | setup.ts:242 | doctor: missing adlc.machine with machines configured is ok | K | K | integration-m6-doctor: doctor.machine-fix-preserves-identity: the printed repair retains an e |
| U25 | setup.ts:246 | doctor: missing clone identity is ok | K | K | integration-m6-doctor: doctor.identity-machine: detects absent identity and machine, and exec |
| U26 | setup.ts:249 | doctor: missing tracker branch is ok | K | K | integration-m6-doctor: doctor.tracker-remote: missing tracker ref is detected and the printed |
| U27 | setup.ts:251 | doctor: failed gh auth not reported | K | K | integration-m6-doctor: doctor.github-tracker-auth: unavailable auth is unknown and the printe |
| U28 | setup.ts:262 | doctor: missing recommendations not warned | K | K | integration-m6-doctor: doctor.recommendations-env: missing optional guards warn, an inside en |
| U29 | setup.ts:269 | doctor: unwritable env.root is ok | U | K | mutation2-setup: doctor.rows: unwritable env.root, missing executable, local settings t |
| U31 | setup.ts:283 | doctor: any OpenSpec version is ok | K | K | integration-m6-doctor: doctor.openspec-range: old/new majors and unreadable versions fail hon |
| U32 | setup.ts:298 | doctor: remote CLI version mismatch is ok | K | K | integration-m6-doctor: doctor.remote-permissions: SSH failure is unknown, mismatched CLI is g |
| U33 | setup.ts:312 | doctor: agent argv without a permission mode not warned | K | K | integration-m6-doctor: doctor.remote-permissions: SSH failure is unknown, mismatched CLI is g |
| U34 | setup.ts:322 | doctor: unpublished session commits not warned | K | K | integration-m6-doctor: doctor.unpublished: local pending session commits warn; the printed ta |
| U35 | setup.ts:338 | doctor: generated-file drift is ok | K | K | m3-setup: agents-block.lists-checks |
| U36 | setup.ts:343 | doctor: missing pre-commit fallback is ok | S | K | mutation2-setup: doctor.rows: unwritable env.root, missing executable, local settings t |
| U37 | setup.ts:347 | doctor: missing configured executable is ok | U | K | mutation2-setup: doctor.rows: unwritable env.root, missing executable, local settings t |
| U41 | setup.ts:354 | doctor: malformed settings.local.json is ok | S | K | mutation2-setup: doctor.rows: unwritable env.root, missing executable, local settings t |
| U38 | setup.ts:358 | doctor: local disableAllHooks is ok | K | K | m6-onboarding: doctor.each-check-has-fix and doctor.audit-table-areas: every row has  |
| U39 | setup.ts:359 | doctor: local hooks override is ok | U | K | mutation2-setup: doctor.rows: unwritable env.root, missing executable, local settings t |
| U40 | setup.ts:360 | doctor: local ADLC_AGENT override is ok | U | K | mutation2-setup: doctor.rows: unwritable env.root, missing executable, local settings t |
| U46 | setup.ts:379 | doctor: skill missing for one host not warned | K | K | guides-load: doctor.guide-resolves |
| U44 | setup.ts:380 | doctor: disable-model-invocation skill not warned | K | K | m6-onboarding: doctor.skill-lock-drift: a slot skill must resolve; an installer lock  |
| U45 | setup.ts:381 | doctor: skills-lock mismatch not warned | K | K | m6-onboarding: doctor.skill-lock-drift: a slot skill must resolve; an installer lock  |
| U43 | setup.ts:382 | doctor: uninstalled slot skill is a warning, not a gap | K | K | m6-onboarding: doctor.skill-lock-drift: a slot skill must resolve; an installer lock  |
| U47 | setup.ts:388 | doctor: guide files not checked | K | K | guides-load: doctor.guide-resolves |
| U48 | setup.ts:390 | doctor: protect.commands entry with a quote not flagged | K | K | m6-features: config.protect-commands-shape: doctor refuses an entry that can never  |
| U49 | setup.ts:390 | doctor: protect.commands entry blocking the loop not flagged | K | K | m6-features: config.protect-commands-shape: doctor refuses an entry that can never  |
| U53 | setup.ts:405 | doctor: area state is its best row, not its worst | K | K | m6-onboarding: doctor.unknown-offline: an unreachable origin is unknown, never ok, an |
| U51 | setup.ts:411 | doctor: a gap exits 0/7 | K | K | m6-features: config.protect-commands-shape: doctor refuses an entry that can never  |
| U52 | setup.ts:411 | doctor: an unknown exits 0 | K | K | m6-onboarding: doctor.unknown-offline: an unreachable origin is unknown, never ok, an |
| U55 | setup.ts:428 | init: runs offline | U | K | mutation2-setup: init.refused-when-origin-cannot-be-fetched |
| U58 | setup.ts:450 | init: closed stdin not refused | K | K | integration-m6-doctor: init.questions: tracker and merge answers are used; --yes takes defaul |
| U59 | setup.ts:460 | init: unknown merge answer accepted (agent merge) | K | K | integration-m6-doctor: init.questions: tracker and merge answers are used; --yes takes defaul |
| U60 | setup.ts:462 | init: unknown tracker accepted | K | K | m4fix-tracker: tracker.adapter-registry: an unregistered kind is a usage refusal nami |
| U65 | setup.ts:472 | init: attest is self although claude is available | S | K | mutation2-setup: init.draft: human merge by default, hook attestation with claude prese |
| U61 | setup.ts:482 | init: default merge policy drops the human merge gate | S | K | mutation2-setup: init.draft: human merge by default, hook attestation with claude prese |
| U66 | setup.ts:486 | init: guides proposed for skills that are not installed | K | K | m3fix-onboarding: F1 F3 M1 init.fresh-empty-repo-follows-every-next-to-green-doctor |
| U62 | setup.ts:494 | init: tracker kind may differ from the published config | K | K | integration-fix: F15 init.refuses-tracker-switch-before-generating-files |
| U57 | setup.ts:498 | init: an existing adlc.yaml is rewritten | S | K | mutation2-setup: init.draft: human merge by default, hook attestation with claude prese |
| U64 | setup.ts:507 | init: unpublished config does not stop before doctor | K | K | m3fix-onboarding: F1 F3 M1 init.fresh-empty-repo-follows-every-next-to-green-doctor |
| L01 | land.ts:34 | verified: missing verify gate or review not checked | U | K | mutation2-land: land.refused-when-the-verify-gate-is-gone-from-the-session |
| L06 | land.ts:38 | verified: the review round's commit is not bound | S | K | mutation2-land: land.verified-binds-the-commits-that-wrote-the-gate-and-the-round: the |
| L07 | land.ts:38 | verified: the verify gate's commit is not bound | S | K | mutation2-land: land.verified-binds-the-commits-that-wrote-the-gate-and-the-round: the |
| L04 | land.ts:43 | verified: product changes after the gate/review commit accepted | K | K | m4-land: land.pinned-live-head: a head pushed after verify is never merged |
| L05 | land.ts:44 | verified: open blocking findings accepted | K | K | m4-land: land.refuses-open-major: the verify gate must still hold |
| L10 | land.ts:57 | witness: any job counts as the doctor job | S | K | mutation2-adapters: witness.needs-a-protected-pull_request_target-workflow-that-runs-docto |
| L08 | land.ts:58 | witness: workflow need not run on pull_request_target | K | K | m4-ci: doctor.pr-workflow-check: the base branch must run adlc doctor --ci on |
| L09 | land.ts:58 | witness: workflow need not be under protect.paths | K | K | m4-ci: doctor.pr-workflow-check: the base branch must run adlc doctor --ci on |
| L11 | land.ts:65 | witness: no doctor job is accepted | K | K | m4fix-land: land.agent-merge-needs-witness (F8): no base-run witness workflow is e |
| L12 | land.ts:65 | witness: named land.ci jobs need not run on PRs | K | K | m4-ci: doctor.pr-workflow-check: the base branch must run adlc doctor --ci on |
| L13 | land.ts:107 | integrated: PR head need not contain the base | U | K | mutation2-land: approve.refuses-a-pull-request-whose-head-does-not-contain-the-base |
| L14 | land.ts:108 | integrated: PR body may differ from the generated one | K | K | fix2-land: land.agent-opened-pr-redone-and-take-recovers |
| L15 | land.ts:115 | finish: PR head need not equal the session branch tip | U | K | mutation2-land: approve.refuses-a-pull-request-head-that-is-not-the-session-branch-tip |
| L16 | land.ts:115 | finish: PR head need not be verified | K | K | m4-land: land.pinned-live-head: a head pushed after verify is never merged |
| L17 | land.ts:120 | finish: a PR that is not integrated is merged | K | K | fix2-land: land.agent-opened-pr-redone-and-take-recovers |
| L18 | land.ts:125 | finish: required status checks not re-read before merge | K | K | fix2-land: land.open-pr-rechecks-required-protection |
| L19 | land.ts:128 | finish: merge although CI has not passed | K | K | m4-land: land.ci-pending-exit-3: no check reported yet is pending |
| L20 | land.ts:129 | finish: agent merges despite the human merge gate | K | K | m4-land: land.pr-body-unverified-line: waived, minor and withdrawn findings |
| L21 | land.ts:129 | finish: config human merge gate ignored | K | K | m4fix-land: land.merge-stop-from-base-config (F5): a session edit cannot remove th |
| L22 | land.ts:129 | finish: session human merge gate ignored | S | K | mutation2-land: land.a-merge-gate-the-session-carries-holds-after-the-config-drops-it |
| L23 | land.ts:131 | finish: agent merge without the protection check | K | K | m4fix-land: land.agent-merge-needs-witness (F8): no base-run witness workflow is e |
| L24 | land.ts:133 | finish: merge without --match-head-commit | K | K | m4-land: land.branch-kept: the human merges the pinned head; done is derived |
| L25 | land.ts:138 | protection: agent-merge policy not checked for strictness and witness | K | K | m4fix-land: land.agent-merge-needs-witness (F8): no base-run witness workflow is e |
| L27 | land.ts:149 | land: allowed before the land stage | U | K | mutation2-unit: land.refused-before-the-land-stage-outside-the-worktree-and-while-stop |
| L28 | land.ts:149 | land: allowed outside the session worktree | U | K | mutation2-unit: land.refused-before-the-land-stage-outside-the-worktree-and-while-stop |
| L29 | land.ts:153 | land: ticket/Brief integrity not checked | K | K | m4fix-land: land.drift-refused-without-write (F3, F4, S03): next, land and approve |
| L30 | land.ts:154 | land: allowed while not running | U | K | mutation2-unit: land.refused-before-the-land-stage-outside-the-worktree-and-while-stop |
| L31 | land.ts:162 | land: open PR with an unarchived change is finished | K | K | m4fix-land: land.orphaned-pr-redone (F2): an open PR whose head land did not integ |
| L32 | land.ts:163 | land: open PR still carrying evidence is finished | U | K | mutation2-land: land.reopens-a-pull-request-whose-branch-still-carries-evidence |
| L33 | land.ts:164 | land: open PR that is not integrated is finished | K | K | fix2-land: land.agent-opened-pr-redone-and-take-recovers |
| L34 | land.ts:169 | land: dirty tree accepted | S | K | mutation2-land: land.refuses-a-dirty-worktree-and-commits-nothing |
| L35 | land.ts:169 | land: unverified HEAD accepted | K | K | m4-land: land.refuses-open-major: the verify gate must still hold |
| L36 | land.ts:173 | land: verify gate not re-evaluated | S | K | mutation2-land: land.re-runs-the-verify-gate: a review row edited to self-attested is  |
| L37 | land.ts:178 | evidence result without a cite accepted | K | K | m4-land: evidence.done-without-pr: Result on stdin, state done, no PR |
| L38 | land.ts:178 | evidence result with a heading accepted | K | K | m4-land: evidence.done-without-pr: Result on stdin, state done, no PR |
| L39 | land.ts:189 | land: failed archive command ignored | U | K | mutation2-land: land.archive-refused: the archive command fails |
| L41 | land.ts:191 | land: evidence files are not removed before the PR | S | K | mutation2-land: land.reopens-a-pull-request-whose-branch-still-carries-evidence |
| L40 | land.ts:196 | land: archive may change product paths | U | K | mutation2-land: land.archive-refused: the archive command changes a product file |
| L44 | land.ts:208 | land: merge conflict with the base ignored | K | K | m4-land: land.conflict-regresses-build: merge aborted, one repair round |
| L42 | land.ts:208 | land: base merge that changes product paths is not re-verified | K | K | m4-land: land.base-merge-reenters-verify: a product change on the base |
| L46 | land.ts:217 | land: PR opened on an unprotected base | K | K | m4-land: land.refuses-without-required-checks: human merge mode too |
| L47 | land.ts:223 | land: Measure follow-up ticket not created | K | K | m4-land: land.measure-files-followup: one evidence ticket, however often land r |
| L49 | land.ts:251 | leave: open PR not closed on regress, drop or refusal | K | K | m4-land: land.approve-no: closes the PR, records the answer, regresses to build |
| L50 | land.ts:257 | approve: merges while a human stop is open | U | K | mutation2-unit: approve.does-not-merge-a-pull-request-while-a-human-stop-is-open |
| L51 | land.ts:260 | approve: merge without the ticket/Brief integrity check | K | K | m4fix-land: land.drift-refused-without-write (F3, F4, S03): next, land and approve |
| L52 | land.ts:262 | approve --no on a PR needs no reason | K | K | m4-land: land.approve-no: closes the PR, records the answer, regresses to build |
| L53 | land.ts:264 | approve --no leaves the PR open | K | K | m4-land: land.approve-no: closes the PR, records the answer, regresses to build |
| LW-advance | land.ts:274 | advance writes while a PR is open | S | K | mutation2-land: land.no-session-write-while-the-pull-request-is-open |
| LW-proof | land.ts:274 | proof writes while a PR is open | S | K | mutation2-land: land.no-session-write-while-the-pull-request-is-open |
| LW-review | land.ts:274 | review writes while a PR is open | S | K | mutation2-land: land.no-session-write-while-the-pull-request-is-open |
| LW-wait | land.ts:274 | wait writes while a PR is open | S | K | mutation2-land: land.no-session-write-while-the-pull-request-is-open |
| LW-handoff | land.ts:274 | handoff writes while a PR is open | S | K | mutation2-land: land.no-session-write-while-the-pull-request-is-open |
| LW-take | land.ts:274 | take writes while a PR is open | S | K | mutation2-land: land.no-session-write-while-the-pull-request-is-open |
| L57 | land.ts:294 | doctor: GitHub checks skipped although a change session is landing | U | K | mutation2-unit: doctor.github-checks-are-skipped-only-with-no-landing-change-and-a-mar |
| L58 | land.ts:297 | doctor: GitHub checks skipped for a github tracker | U | K | mutation2-unit: doctor.github-checks-are-skipped-only-with-no-landing-change-and-a-mar |
| L60 | land.ts:326 | ci: adlc.yaml change needs no label | K | K | m4-ci: ci.protected-path-needs-label: adlc-protected, and adlc-config for adl |
| L61 | land.ts:327 | ci: protected-path change needs no label | K | K | m4-ci: ci.protected-path-needs-label: adlc-protected, and adlc-config for adl |
| L69 | land.ts:337 | ci: verify gate need not be recorded | S | S | equivalent: `verified()` already refuses a missing verify gate (L01) |
| L67 | land.ts:340 | ci: [ui] cite need not exist at review.sha | K | K | m4-ci: ci.ui-cite-resolves: each [ui] AC needs its own evidence file present  |
| L62 | land.ts:341 | ci: Brief hash not compared | K | K | m4-ci: ci.doctor-detects-forged-brief: a Brief or hash not written by a human |
| L63 | land.ts:342 | ci: Brief approval need not be a human commit | K | K | m4-ci: ci.doctor-detects-forged-brief: a Brief or hash not written by a human |
| L64 | land.ts:343 | ci: gates need not be recorded | K | K | m4-ci: ci.doctor-detects-forged-brief: missing gates, open majors and a re-po |
| L65 | land.ts:343 | ci: head need not be verified | K | K | m4-ci: ci.doctor-detects-forged-brief: missing gates, open majors and a re-po |
| L66 | land.ts:344 | ci: [ui] ACs need no cite | K | K | m4-ci: ci.ui-cite-resolves: each [ui] AC needs its own evidence file present  |
| L70 | land.ts:84 | PR body omits waived findings | K | K | m4-land: land.pr-body-unverified-line: waived, minor and withdrawn findings |
| GR0 | tracker/github.ts:24 | gh: head-moved reply not recognised | K | K | m4fix-land: land.gh-error-classes (F10, S11): a moved head is 5, a policy refusal  |
| GR1 | tracker/github.ts:24 | gh: policy refusal not recognised | K | K | m4fix-land: land.gh-error-classes (F10, S11): a moved head is 5, a policy refusal  |
| GR2 | tracker/github.ts:24 | gh: auth failure not recognised | S | K | mutation2-adapters: gh.failed-replies-are-classified-and-never-read-as-sent |
| G03 | tracker/github.ts:28 | gh: a failed write is treated as sent | K | K | m6-features: status.metrics-rejects-malformed-pr-data: invalid shapes and nonzero r |
| G04 | tracker/github.ts:51 | PR into another base accepted | K | K | m4fix-land: land.wrong-base-refused (F1): a retargeted or second PR is never merge |
| G05 | tracker/github.ts:51 | cross-repository PR accepted | U | K | mutation2-adapters: pr.exactly-one-open-pr-into-the-default-branch-from-this-repository |
| G06 | tracker/github.ts:51 | second open PR accepted | S | K | mutation2-adapters: pr.exactly-one-open-pr-into-the-default-branch-from-this-repository |
| G09 | tracker/github.ts:72 | CI: no checks reported counts as passed | K | K | m4-land: land.ci-pending-exit-3: no check reported yet is pending |
| G10 | tracker/github.ts:72 | CI: a named check that is absent counts as passed | K | K | m4-land: land.ci-list-requires-preview: every job named in land.ci must pass |
| G11 | tracker/github.ts:72 | CI: pending counts as passed | K | K | m4-land: land.ci-pending-exit-3: NEXT is gh pr checks --watch |
| G12 | tracker/github.ts:74 | CI: a failed check reads as pending | K | K | m4-land: land.ci-pending-exit-3: NEXT is gh pr checks --watch |
| G13 | tracker/github.ts:75 | CI: a cancelled check reads as pending | K | K | m4fix-land: land.ci-cancelled-reruns (F14): a cancelled check is rerun, not a repa |
| G14 | tracker/github.ts:88 | base branch without required checks accepted | K | K | m4-land: land.refuses-without-required-checks: human merge mode too |
| G17 | tracker/github.ts:98 | agent merge: non-strict checks accepted | K | K | m4-land: land.agent-merge: exit 8 without strict checks or a merge queue |
| G18 | tracker/github.ts:101 | agent merge: any branch rule counts as a merge queue | U | K | mutation2-adapters: protection.required-checks-and-the-agent-merge-policy |
| G19 | tracker/github.ts:104 | agent merge: unreadable protection not distinguished | K | K | m4fix-land: land.agent-merge-needs-witness (F8, F11): unattended merge only on a s |
| G16 | tracker/github.ts:107 | agent merge: neither strict nor queue needed | K | K | m4-land: land.agent-merge: exit 8 without strict checks or a merge queue |
| G15 | tracker/github.ts:107 | agent merge: witness job need not be required | K | K | m4fix-land: land.agent-merge-needs-witness (F8, F11): unattended merge only on a s |
| G21 | tracker/github.ts:141 | github: kind:evidence label ignored | S | K | mutation2-adapters: github-tracker.issues-map-to-tickets-and-one-bad-issue-is-isolated |
| G20 | tracker/github.ts:149 | github: a closed issue reads as open | K | K | m4-github: tracker.github.stubbed: issues are tickets; labels and body lines are  |
| G23 | tracker/github.ts:192 | github: one invalid issue fails the whole list | K | K | m4fix-tracker: tracker.github-body-grammar (F13): only `#n` tokens are blockers; pros |
| T01 | tracker/index.ts:44 | tracker kind matched against inherited keys | S | K | mutation2-unit: tracker.kind-names-a-registered-adapter-not-an-object-property |
| T02 | tracker/index.ts:88 | ticket list/show: extra positionals accepted | U | K | mutation2-unit: ticket.usage-and-offline-writes |
| T03 | tracker/index.ts:99 | ticket write allowed offline | S | K | mutation2-unit: ticket.usage-and-offline-writes |
| T04 | tracker/index.ts:101 | ticket: unknown subcommand accepted | K | K | mutation-gates: usage.errors-name-the-problem-and-a-next-command |
| T05 | tracker/index.ts:103 | ticket: missing title or key accepted | U | K | mutation2-unit: ticket.usage-and-offline-writes |
| K11 | tracker/markdown.ts:28 | ticket: label starting with - accepted | S | K | mutation2-adapters: github-tracker.issues-map-to-tickets-and-one-bad-issue-is-isolated |
| K06 | tracker/markdown.ts:94 | ticket: key may differ from its path | K | K | mutation-unit: status.ticket-key-must-match-its-path |
| K07 | tracker/markdown.ts:112 | done: an unknown ticket can be done | K | K | mutation-unit: status.blockers-clear-on-merge-or-finished-evidence-only |
| K08 | tracker/markdown.ts:120 | done: a finished change session counts without a merge | K | K | mutation-unit: status.blockers-clear-on-merge-or-finished-evidence-only |
| K09 | tracker/markdown.ts:120 | done: an unfinished evidence session counts | K | K | mutation-unit: status.blockers-clear-on-merge-or-finished-evidence-only |
| K10 | tracker/markdown.ts:132 | ticket edit: incomplete body accepted | K | K | integration-audit: ticket.edit-body-validates: malformed bodies refuse before writes; the |
| K03 | tracker/markdown.ts:145 | ticket: concurrent edit not detected | K | K | m2-protocol: tickets.edit-conflict-refused |
| K05 | tracker/markdown.ts:147 | ticket: a dropped ticket absorbs a new one with its source | K | K | mutation-claim: tracker.edits-keep-human-fields-dedupe-by-source-and-split-adds-blocke |
| K04 | tracker/markdown.ts:148 | ticket: same source creates a duplicate | K | K | m2-followups: ticket.source-dedupe-returns-existing |
| K01 | tracker/markdown.ts:151 | agent may remove needs-review | K | K | m2-followups: ticket.agent-cannot-clear-needs-review |
| K02 | tracker/markdown.ts:152 | agent may remove a blocker | K | K | m4-github: tracker.github.stubbed: issues are tickets; labels and body lines are  |
| K12 | tracker/markdown.ts:188 | tracker write allowed offline | U | K | mutation2-unit: ticket.usage-and-offline-writes |
| K13 | tracker/markdown.ts:237 | split: children do not block the parent | K | K | m4fix-tracker: split.github-titles-are-data (S01): a child titled like a key keeps it |
| E01 | env.ts:15 | ports: a block in use is reported free | K | K | m5-env: env.port-bind-collision-next-block |
| E04 | env.ts:48 | links: no path is ever a link | K | K | m5fix-env: env.rm-refuses-tracked-files-behind-a-link (S1, final git removal) |
| E05 | env.ts:60 | dotenv: a linked .adlc.env is read and written through | K | K | m5fix-env: env.write-never-follows-linked-dotenv (S2) |
| E12 | env.ts:66 | dotenv: a value with a single quote is refused instead of backtick-quoted | K | K | m5fix-env: env.dotenv-quotes-reach-hooks (S5: O'Brien root) |
| E10 | env.ts:67 | dotenv: newline in a value accepted | U | K | mutation2-env: env.up: a value that cannot be quoted is refused before anything is wr |
| E11 | env.ts:67 | dotenv: value containing its own quote accepted | U | K | mutation2-env: env.up: a value that cannot be quoted is refused before anything is wr |
| E14 | env.ts:78 | env hook: missing executable not refused | K | K | m5fix-env: env.flags-and-human-output (D4, D5, T2) |
| E15 | env.ts:80 | env hook: failure ignored | K | K | m5fix-remote: handoff.env-up-fails-on-box-box-holds-next-retries-there |
| E16 | env.ts:83 | env up allowed offline | K | K | fix2-env: env.offline-up-refuses-before-hook |
| E17 | env.ts:89 | env up allowed for a non-holder | K | K | m5fix-env: env.up-requires-holder; down stays local (S4) |
| E18 | env.ts:93 | env up: .adlc.env need not be ignored | K | K | m5fix-env: env.unignored-refusal-next-recovers (T1, S10) |
| E06 | env.ts:104 | env up: include copy follows a link in the worktree | U | K | mutation2-env: env.up: included files are copied once, never over a worktree file or  |
| E20 | env.ts:105 | env up: include copy overwrites an existing worktree file | S | K | mutation2-env: env.up: included files are copied once, never over a worktree file or  |
| E21 | env.ts:110 | ports: saved base below 20000 kept | U | K | mutation2-env: env.up: a saved port base is kept only when it is a free block in rang |
| E22 | env.ts:110 | ports: saved base above range kept | U | K | mutation2-env: env.up: a saved port base is kept only when it is a free block in rang |
| E23 | env.ts:110 | ports: saved base off the 10-block grid kept | U | K | mutation2-env: env.up: a saved port base is kept only when it is a free block in rang |
| E24 | env.ts:111 | ports: a saved base is kept although in use and not owned | K | K | m5fix-env: env.port-block-reallocates-unless-owned (S8) |
| E25 | env.ts:111 | ports: an owned (up) block is re-probed and moved | K | K | m5-env: env.port-bind-collision-next-block |
| E27 | env.ts:122 | env up: block marked up before the create hook succeeded | K | K | m5fix-env: env.port-block-reallocates-unless-owned (S8) |
| E28 | env.ts:124 | env up: block never marked up | K | K | m5-env: env.port-bind-collision-next-block |
| E07 | env.ts:136 | rm: tracked files behind a linked directory not kept | K | K | m5fix-env: env.rm-refuses-tracked-files-behind-a-link (S1, final git removal) |
| E29 | env.ts:140 | rm: rename source field read as an entry | U | K | mutation2-env: env.down --rm: a staged rename is kept under its new name only |
| E30 | env.ts:143 | rm: tracked changes discarded without --force | K | K | m5fix-env: env.rm-force-keeps-retained-data (S6) |
| E31 | env.ts:151 | rm: untracked file beside tracked ones in a directory not kept | U | K | mutation2-env: env.down --rm: an untracked file beside tracked ones is kept, even in  |
| E32 | env.ts:152 | rm: untracked files outside env.disposable deleted | K | K | m5-env: env.rm-refuses-unlisted-ignored-file |
| E33 | env.ts:152 | rm: disposable dir/** does not cover the directory itself | K | K | m5-env: env.windows-long-root |
| E35 | env.ts:158 | env down --force without --rm accepted | K | K | m5fix-env: env.flags-and-human-output (D4, D5, T2) |
| E36 | env.ts:159 | env down --force allowed for an agent | K | K | human-only: policy.human-only: env --force exits 8 under ADLC_AGENT=1 (H2) |
| E37 | env.ts:164 | env down --rm from inside the worktree | K | K | m5fix-env: env.rm-inside-worktree-refused-before-deleting (S3, D1) |
| E68 | env.ts:167 | env down: recovery vars not used when .adlc.env is gone | K | K | fix2-env: env.locked-removal-retry-keeps-stop-variables |
| E38 | env.ts:169 | env down: block stays marked up | K | K | m5fix-env: env.port-block-reallocates-unless-owned (S8) |
| E39 | env.ts:170 | env down without --rm removes the worktree | K | K | m5-env: env.down-runs-stop-only |
| E08 | env.ts:171 | rm: a linked worktree path is followed | U | K | mutation2-env: env.down --rm: unpushed commits, flags and a linked worktree path are  |
| E40 | env.ts:174 | rm: kept files deleted anyway | K | K | m5fix-env: env.rm-refuses-tracked-files-behind-a-link (S1, final git removal) |
| E41 | env.ts:177 | rm: unpushed commits removed without --force | K | K | m5-env: env.rm-refuses-unpushed |
| E66 | env.ts:182 | rm: recovery env not saved before deletion | K | K | fix2-env: env.locked-removal-retry-keeps-stop-variables |
| E46 | env.ts:205 | start --spawn: missing agent executable not refused before the claim | K | K | m2-fixes: spawn.missing-binary-refuses-before-publishing |
| E47 | env.ts:209 | quote: embedded single quote not escaped | K | K | integration-m6-doctor: doctor.machine-fix-preserves-identity: the printed repair retains an e |
| E49 | env.ts:223 | remote: control characters in ssh alias/path accepted | K | K | m5fix-remote: handoff.machine-alias-and-path-validated-before-release (S13, N1) |
| E51 | env.ts:224 | remote: blank or control path accepted | K | K | m5fix-remote: handoff.machine-alias-and-path-validated-before-release (S13, N1) |
| E50 | env.ts:224 | remote: alias starting with - or holding a space accepted | K | K | m5fix-remote: handoff.machine-alias-and-path-validated-before-release (S13, N1) |
| E52 | env.ts:228 | remote: missing ssh not refused before the release | K | K | fix2-remote: handoff.ssh-missing-preserves-holder |
| E53 | env.ts:229 | remote: no -- before the ssh alias | K | K | m5-remote: remote.ssh-stub-take-and-spawn |
| E57 | env.ts:238 | remote: ssh exit code ignored | K | K | fix2-remote: handoff.lost-ack-next-runs-on-holder stdout-lost=false |
| E58 | env.ts:238 | remote: failed env up envelope ignored | U | K | mutation2-adapters: handoff.remote-reply: take and env up must both succeed and name the w |
| E59 | env.ts:242 | remote: the remote refusal's exit code is replaced by 7 | K | K | m5fix-remote: handoff.env-up-fails-on-box-box-holds-next-retries-there |
| E60 | env.ts:253 | remote: reply without a worktree accepted | U | K | mutation2-adapters: handoff.remote-reply: take and env up must both succeed and name the w |
| E61 | env.ts:257 | remote: agent launched without ADLC_AGENT=1 | K | K | m5-remote: remote.ssh-stub-take-and-spawn |
| E62 | env.ts:258 | remote: agent executable not probed before launch | K | K | m5fix-remote: handoff.spawn-failure-reported-box-holds (S11) |
| E63 | env.ts:261 | remote: failed agent launch ignored | K | K | m5fix-remote: handoff.spawn-failure-reported-box-holds (S11) |
| E64 | env.ts:279 | env: unknown subcommand runs up | K | K | m5fix-env: env.flags-and-human-output (D4, D5, T2) |
| E65 | env.ts:285 | env up: --rm/--force accepted | K | K | m5fix-env: env.flags-and-human-output (D4, D5, T2) |
| GT01 | git.ts:135 | update-ref without the expected old value | K | K | m1-minor: git.cas-conflict-and-external-failure-are-classified |
| GT02 | git.ts:145 | adopt: dirty worktree accepted | K | K | m2-fixes: sync.dirty-worktree-refuses-before-moving-ref |
| GT03 | git.ts:146 | adopt: reset --hard instead of a fast-forward | S | S | equivalent: adopt runs only when the local tip is an ancestor of a clean tree |
| GT06 | git.ts:184 | guardFile: edited session file overwritten | K | K | m1: state-write.preserves-edited-session |
| W01 | git.ts:228 | writeAtomic: writes in place (through links) | S | K | mutation2-unit: write-atomic.replaces-the-name-not-the-linked-file-and-exclusive-never |
| W02 | git.ts:232 | writeAtomic: exclusive write replaces an existing file | S | K | mutation2-unit: write-atomic.replaces-the-name-not-the-linked-file-and-exclusive-never |
| P12 | proc.ts:25 | proc: stdin left open when no input | K | K | m4fix-tracker: tracker.github-body-grammar (F13): only `#n` tokens are blockers; pros |
| P05 | proc.ts:33 | proc: output tail not capped | K | K | proc: argv, cwd, env, output tails and exit codes survive spawning |
| P02 | proc.ts:36 | proc: timeout not reported | K | K | proc: timeout terminates a direct child |
| P03 | proc.ts:36 | proc: timed-out child not killed | K | K | proc: timeout.terminates-cmd-descendants-and-drains-pipes |
| P04 | proc.ts:44 | proc: pipes held by a descendant are never released after a timeout | S | K | mutation2-unit: proc.timeout-returns-although-an-orphaned-descendant-holds-the-pipes |
| P07 | proc.ts:72 | available: a directory counts as an executable | U | K | mutation2-unit: available.a-directory-named-like-the-tool-is-not-an-executable |
| P09 | proc.ts:91 | spawnDetached: agent launched without ADLC_AGENT=1 | K | K | m2-fixes: spawn.executable-template-resolves-before-preflight |
| P10 | proc.ts:102 | spawnDetached: child not detached | K | K | m2-fixes: spawn.executable-template-resolves-before-preflight |
| ST02 | status.ts:44 | status: one invalid session fails the whole listing | K | K | m1-review: status.isolates-corrupt-session-with-recovery-yaml |
| ST03 | status.ts:56 | status: unfinished blockers not reported | K | K | mutation-unit: status.ready-excludes a ticket blocked by an unfinished ticket |
| ST04 | status.ts:60 | status: admission conflicts not reported | K | K | mutation-unit: status.ready-excludes a ticket overlapping a live session |
| ST06 | status.ts:65 | status: cap warning also for held sessions | K | K | integration-audit: reads.cached-no-fetch-no-write: status, next, ticket reads, doctor and |
| ST05 | status.ts:65 | status: cap warning one session late | K | K | mutation-unit: status.ready-at-the-live-cap-is-empty-and-released-sessions-do-not-cou |
| ST07 | status.ts:70 | ready: tickets with warnings listed | K | K | mutation-unit: status.ready-excludes a ticket without Verification |
| ST08 | status.ts:71 | ready: done tickets listed | K | K | mutation-unit: status.ready-excludes a ticket with a merged session |
| ST09 | status.ts:72 | ready: ended sessions listed | K | K | mutation-unit: status.rows-name-state-and-next-command |
| ST10 | status.ts:73 | ready: dropped tickets listed | U | S | equivalent: `readiness()` already warns on a ticket that is not open |
| ST11 | status.ts:74 | ready: tickets with a session listed | K | K | mutation-unit: status.ready-excludes a ticket with a live session of its own |
| ST12 | status.ts:74 | ready: held sessions listed as released | K | K | mutation-unit: status.ready-at-the-live-cap-is-empty-and-released-sessions-do-not-cou |
| ST13 | status.ts:81 | status: merge prompt without a human merge gate | U | K | mutation2-adapters: status.merge-prompt-needs-a-human-merge-gate-and-passed-ci |
| ST14 | status.ts:84 | status: merge prompt although CI has not passed | U | K | mutation2-adapters: status.merge-prompt-needs-a-human-merge-gate-and-passed-ci |
| ST15 | status.ts:94 | status --ready does not filter | K | K | mutation-unit: status.ready-excludes a ticket with a merged session |
| ST16 | status.ts:94 | status --human does not filter | K | K | mutation-unit: status.rows-name-state-and-next-command |
| ST18 | status.ts:116 | status --ready/--human list invalid tickets | U | K | mutation2-unit: status.invalid-tickets-are-listed-but-never-offered-as-ready-or-human- |
| ST22 | status.ts:124 | staleness: a running session is aged from its first gate | S | K | mutation2-unit: status.running-sessions-are-ordered-by-their-latest-progress |
| ST19 | status.ts:127 | status: rows not ranked by wait/running/rest | K | K | mutation-unit: status.rows-name-state-and-next-command |
| ST20 | status.ts:131 | status: newest human stop first | K | K | mutation-unit: status.rows-name-state-and-next-command |
| ST21 | status.ts:133 | status: freshest running session first | K | K | m2-admission: status.sessions-ranked-by-wait-and-stage-age |
| ST23 | status.ts:140 | card: unknown role outside a session accepted | K | K | m2-followups: card.outside-session-roles |
| ST24 | status.ts:163 | card: role matched against inherited keys | S | K | mutation2-unit: card.role-names-are-own-keys-of-the-config |
| ST25 | status.ts:171 | card: escalation rung off by one | K | K | m3-proof: escalate.red-twice-bumps-rung |
| ST26 | status.ts:192 | guide: name matched against inherited keys | K | K | guides-load: guide.unknown-exit-2 |
| ST27 | status.ts:197 | guide: missing skill not refused | K | K | guides-load: guide.load-skill-current-host |
| ST41 | status.ts:222 | metrics: every gate counts as a human gate | K | K | m6-unit: status.metrics-json-raw-facts: one fact per ticket with a session; a s |
| ST42 | status.ts:224 | metrics: evidence sessions count a human merge | U | K | mutation2-unit: metrics.a-human-merge-is-counted-only-for-a-merged-change-under-a-huma |
| ST43 | status.ts:224 | metrics: merge counted without a human merge gate | U | K | mutation2-unit: metrics.a-human-merge-is-counted-only-for-a-merged-change-under-a-huma |
| ST30 | status.ts:243 | metrics: one invalid session fails the report | K | K | m6-unit: status.metrics-json-raw-facts: one fact per ticket with a session; a s |
| ST31 | status.ts:257 | metrics: every session counts as factory-repair | K | K | m6-unit: status.metrics-from-gates: sessions, done and outcomes per gate skill  |
| ST32 | status.ts:263 | metrics: unfinished sessions counted as done | K | K | m6-unit: status.metrics-json-raw-facts: one fact per ticket with a session; a s |
| ST33 | status.ts:265 | metrics: answers not counted as touches | K | K | m6-unit: status.metrics-json-raw-facts: one fact per ticket with a session; a s |
| ST34 | status.ts:265 | metrics: human gates not counted as touches | K | K | m6-unit: status.metrics-json-raw-facts: one fact per ticket with a session; a s |
| ST35 | status.ts:265 | metrics: human merge not counted as a touch | K | K | m6-unit: status.metrics-json-raw-facts: one fact per ticket with a session; a s |
| ST36 | status.ts:267 | metrics: max-touch tie names the highest key | K | K | m6-unit: status.metrics-human-touches: answers, human gates and a human merge p |
| ST38 | status.ts:206 | metrics: least frequent first | K | K | m6-unit: status.metrics-from-gates: sessions, done and outcomes per gate skill  |
| ST37 | status.ts:272 | metrics: six top reasons | S | K | mutation2-unit: metrics.lists-the-five-most-frequent-regress-reasons |
| ST39 | status.ts:274 | metrics: shell metacharacters kept in the NEXT command | K | K | m6-unit: status.metrics-top-reasons-next: top regress reasons and finding title |
| ST48 | status.ts:335 | next: ui label/GUI check does not select ui guides | K | K | guides-unit: guide.match-gui-check-adds-ui: a GUI check line in ticket Verification |
| ST49 | status.ts:335 | next: [ui] AC does not select ui guides | K | K | guides-unit: guide.match-ui-ac-adds-ui: a [ui] AC in the Brief makes the session a  |
| ST50 | status.ts:338 | next: guides matched on ticket files although a scope is planned | K | K | guides-unit: guide.match-preplan-labels-and-files: before a scope is set the ticket |
| ST44 | status.ts:363 | next: ticket/Brief drift not inspected | K | K | mutation-gates: wait.agent-stop-blocks-next-and-advance-until-answered |
| ST46 | status.ts:368 | next: exit 0 during a human stop | K | K | mutation-gates: wait.brief-under-approval-cannot-be-replaced |
| ST45 | status.ts:370 | next: a released session is not routed to take | K | K | m2-admission: p0.at-cap-next-handoff |
| C38 | contracts.ts:24 | key: malformed key accepted | K | K | m2-fixes: key.invalid-prints-actionable-next |
| C04 | contracts.ts:67 | hasHeading: only the first line is checked | K | K | mutation-unit: input.gather-accepts-only-its-own-key |
| C01 | contracts.ts:70 | within: another drive/absolute path is inside | U | K | mutation2-unit: within.another-drive-is-outside |
| C02 | contracts.ts:70 | within: ../ is inside | K | K | m1-review: start.occupied-worktree-does-not-publish-file |
| C03 | contracts.ts:70 | within: a name starting with .. is outside | S | K | mutation2-unit: within.another-drive-is-outside |
| C40 | contracts.ts:73 | terminal: done is not terminal | K | K | m6-unit: status.metrics-json-raw-facts: one fact per ticket with a session; a s |
| C41 | contracts.ts:73 | terminal: dropped is not terminal | K | K | mutation-unit: status.ready-excludes a ticket with a dropped session |
| C07 | contracts.ts:174 | globs: .. segment accepted | K | K | contracts: contracts.scope |
| C08 | contracts.ts:175 | globs: brace group holding a slash accepted | K | K | guides-unit: config.guide-schema: slash in braces is refused |
| C09 | contracts.ts:176 | globs: no literal segment needed | K | K | mutation-unit: scope.rejects: ./* |
| C10 | contracts.ts:176 | globs: . counts as a literal segment | K | K | mutation-unit: scope.rejects: ./* |
| C11 | contracts.ts:198 | matcher: a context ** absorbs a guide literal | K | K | guides-unit: guide.glob-directional: guide src/ui/** against context ** is false |
| C12 | contracts.ts:199 | matcher: a prefix matches | K | K | guides-unit: guide.glob-directional: guide src/ui/** against context ** is false |
| C13 | contracts.ts:200 | matcher: two wild segments do not meet | K | K | guides-unit: admission.glob-segments: src/a*/x.ts and src/*b/x.ts overlap is true |
| C14 | contracts.ts:200 | matcher: a wild segment meets any literal | K | K | guides-unit: admission.glob-segments: src/*.ts and src/app.md overlap is false |
| C16 | contracts.ts:206 | uiTicket: ui label ignored | K | K | guides-load: brief.ui-required-for-ui-signal |
| C17 | contracts.ts:207 | uiTicket: GUI check line ignored | K | K | guides-unit: guide.match-gui-check-adds-ui: a GUI check line in ticket Verification |
| C19 | contracts.ts:215 | guides: paths matched undirected | S | K | mutation2-unit: guides.a-broad-context-does-not-select-a-narrower-guide |
| C45 | contracts.ts:216 | guides: every wanted value must be present | K | K | guides-unit: guide.match-and-across-keys: every key in `when` must hold; values wit |
| C18 | contracts.ts:217 | guides: any one `when` key suffices | K | K | guides-unit: guide.match-and-across-keys: every key in `when` must hold; values wit |
| C20 | contracts.ts:219 | guides: matching guides not listed first | K | K | guides-unit: guide.list-all-flagged-first: 16 guides all print, matches first, each |
| C22 | contracts.ts:226 | protect.commands: entry is case-sensitive | K | K | guides-unit: hook.deny.protected-command: an entry is a case-folded substring or a  |
| C21 | contracts.ts:228 | protect.commands: parts may match out of order | S | K | mutation2-hooks: hook.deny-reasons-name-the-rule |
| C23 | contracts.ts:274 | evidence image outside .adlc/evidence/<key>/ accepted | K | K | contracts: contracts.review-image-path .adlc/evidence/t-2/screen.png |
| C24 | contracts.ts:275 | evidence image path with .. or backslash accepted | K | K | contracts: contracts.review-image-path .adlc/evidence/t-1/../screen.png |
| C25 | contracts.ts:276 | evidence file need not be an image type | K | K | contracts: contracts.review-image-path .adlc/evidence/t-1/screen.txt |
| CI1 | contracts.ts:306 | isLive: released sessions are live | K | K | mutation-unit: status.ready-at-the-live-cap-is-empty-and-released-sessions-do-not-cou |
| CI2 | contracts.ts:306 | isLive: ended sessions are live | K | K | m2-admission: drop.terminal-preserves-claim-and-cannot-resume |
| CI3 | contracts.ts:306 | isLive: merged sessions are live | K | K | mutation-unit: status.ready-at-the-live-cap-is-empty-and-released-sessions-do-not-cou |
| C28 | contracts.ts:323 | admission: a child conflicts with its live parent | K | K | m2-fixes: split.children-start-without-overlap-override |
| C31 | contracts.ts:327 | admission: a ticket without files runs beside others | K | K | mutation-unit: admission: ticket without files runs alone |
| C32 | contracts.ts:328 | admission: a session without files/scope does not block | U | K | mutation2-unit: admission.a-live-session-without-files-or-scope-blocks-everything |
| C29 | contracts.ts:329 | admission: solo ticket admitted | K | K | mutation-unit: admission: solo ticket |
| C30 | contracts.ts:330 | admission: live solo session does not block | K | K | mutation-unit: admission: live solo session |
| C46 | contracts.ts:331 | admission: overlapping files admitted | K | K | guides-unit: admission.glob-segments: src/** and src/api/** overlap is true |
| C33 | contracts.ts:332 | admission: shared risk class admitted | K | K | guides-unit: admission.glob-segments: a risk tag sequences two tickets only when bo |
| V01 | config.ts:30 | guide summary: control characters accepted | S | K | mutation2-unit: config.guides-refuse a summary with a control character |
| V02 | config.ts:30 | guide summary: longer than 80 accepted | S | K | mutation2-unit: config.guides-refuse a summary over 80 characters |
| V04 | config.ts:33 | when lists: empty list accepted | S | K | mutation2-unit: config.guides-refuse an empty when list |
| V03 | config.ts:33 | when lists: duplicates accepted | K | K | guides-unit: config.guide-schema: duplicate values is refused |
| V12 | config.ts:34 | review axis: any name accepted | S | K | mutation2-unit: config.guide-names-axes-and-protected-commands-are-bounded |
| V05 | config.ts:45 | guide skill: any name accepted (path characters) | S | K | mutation2-unit: config.guides-refuse a skill name with path characters |
| V18 | config.ts:46 | guide file: absolute or .. path accepted | S | K | mutation2-unit: config.guides-refuse a file outside the repository |
| V07 | config.ts:48 | guide: both or neither of skill/file accepted | K | K | guides-unit: config.guide-schema: neither skill nor file is refused |
| V08 | config.ts:50 | guide: empty when accepted | K | K | guides-unit: config.guide-schema: empty when is refused |
| V09 | config.ts:50 | guide: path without a literal segment accepted | K | K | guides-unit: config.guide-schema: root glob is refused |
| V14 | config.ts:86 | protect.commands: one-character entry accepted | S | K | mutation2-unit: config.guide-names-axes-and-protected-commands-are-bounded |
| V17 | config.ts:86 | protect.commands: entry over 200 chars accepted | S | K | mutation2-unit: config.guide-names-axes-and-protected-commands-are-bounded |
| V15 | config.ts:86 | protect.commands: all-star entry accepted | S | K | mutation2-unit: config.guide-names-axes-and-protected-commands-are-bounded |
| V16 | config.ts:86 | protect.commands: more than 32 entries accepted | S | K | mutation2-unit: config.guide-names-axes-and-protected-commands-are-bounded |
| V13 | config.ts:90 | review.axes: more than 12 accepted | S | K | mutation2-unit: config.guide-names-axes-and-protected-commands-are-bounded |
| V10 | config.ts:93 | guide name: any name accepted | S | K | mutation2-unit: config.guide-names-axes-and-protected-commands-are-bounded |
| V11 | config.ts:94 | guides: more than 16 accepted | K | K | guides-unit: config.guide-schema: 17 guides is refused |
| V19 | config.ts:136 | protect.paths without a literal segment accepted | K | K | mutation-unit: config.rejects: protected path without a literal segment |
| V20 | config.ts:180 | loadConfig: version mismatch accepted | K | K | m1: version.mismatch-refused |
| S14 | stages.ts:66 | changed: ticket revision not compared | K | K | m1: ticket-rev.drift-stops-session |
| S15 | stages.ts:67 | changed: Brief hash not compared | K | K | m1: brief-hash.edit-stops-session |
| S09 | stages.ts:77 | integrity: work continues during a human stop | K | K | mutation-gates: wait.agent-stop-blocks-next-and-advance-until-answered |
| S10 | stages.ts:79 | integrity: scope change not detected | K | K | m1: brief-hash.edit-stops-session |
| S11 | stages.ts:82 | integrity: a read-only inspection writes the stop | K | K | m4fix-land: land.drift-refused-without-write (F3, F4, S03): next, land and approve |
| S12 | stages.ts:82 | integrity: a frozen (PR open) session is written | K | K | m4fix-land: land.drift-refused-without-write (F3, F4, S03): next, land and approve |
| S13 | stages.ts:91 | integrity: unfinished blocker ignored mid-session | K | K | m2-protocol: split.children-unblock-parent |
| S36 | stages.ts:113 | verify: risk class does not add its human gates | N | K | mutation2-unit: verify.a-risk-class-touched-by-the-change-adds-its-human-gates |
| S38 | stages.ts:116 | verify: build gate not re-evaluated | S | K | mutation2-unit: verify-gate.re-runs-the-build-gate-before-the-proofs |
| S39 | stages.ts:117 | verify: profile proofs not required | S | K | mutation2-land: advance.out-of-verify-needs-proof-of-every-profile-check-not-only-the- |
| S06 | stages.ts:128 | guide file read from HEAD, not the default branch | K | K | guides-load: guide.load-file-default-branch |
| S01 | stages.ts:132 | guide file: missing blob not refused | K | K | guides-load: guide.file-size-binary |
| S02 | stages.ts:133 | guide file: no byte cap | K | K | guides-load: guide.file-size-binary |
| S03 | stages.ts:133 | guide file: exactly 16 KiB refused | K | K | guides-load: guide.file-size-binary |
| S04 | stages.ts:136 | guide file: binary accepted | K | K | guides-load: guide.file-size-binary |
| S05 | stages.ts:138 | guide file: control characters printed | K | K | guides-load: guide.load-file-default-branch |
| S08 | stages.ts:145 | gate stamp: missing slot skill accepted | U | K | mutation2-unit: gate.stamp-needs-the-slot-skill-installed |
| S16 | stages.ts:156 | office-hours: m/l Brief needs no human answer | K | K | mutation-gates: wait.brief-under-approval-cannot-be-replaced |
| S17 | stages.ts:156 | office-hours: cited H<n> need not exist | K | K | mutation-gates: wait.brief-under-approval-cannot-be-replaced |
| S18 | stages.ts:161 | office-hours: ui ticket needs no [ui] AC | K | K | guides-load: brief.ui-required-for-ui-signal |
| S19 | stages.ts:173 | gather: m/l depth not required | K | K | mutation-gates: size-m.gather-needs-three-evidence-rows |
| S20 | stages.ts:174 | gather: cites not resolved | K | K | m1: gather.cite-out-of-range-refused |
| S21 | stages.ts:176 | gather: contradicts-brief accepted | K | K | mutation-gates: gather.refuses-unresolved-cites-and-contradiction |
| S22 | stages.ts:194 | grill: decision cites not resolved | K | K | mutation-gates: grill.refuses-decision-cites-that-do-not-resolve |
| S24 | stages.ts:220 | plan: failed plan.validate ignored | K | K | mutation-gates: plan.refuses-failed-validation-and-stops-for-human-plan-gate |
| S25 | stages.ts:231 | build: dirty tree accepted | K | K | mutation-gates: build.refuses-input-unticked-tasks-dirty-tree-and-file-count |
| S26 | stages.ts:232 | build: unticked tasks accepted | K | K | mutation-gates: build.refuses-input-unticked-tasks-dirty-tree-and-file-count |
| S28 | stages.ts:240 | build: tasks edited beyond box flips accepted | K | K | m1: tasks.only-box-flips-after-plan |
| S29 | stages.ts:247 | build: out-of-scope paths accepted | K | K | m1: build.out-of-scope-refused |
| S32 | stages.ts:258 | build: binary files count zero lines | K | K | mutation-gates: build.refuses-binary-product-file-and-product-diff-on-evidence-ticket |
| S30 | stages.ts:261 | build: file budget dropped | K | K | mutation-gates: build.refuses-input-unticked-tasks-dirty-tree-and-file-count |
| S31 | stages.ts:261 | build: line budget dropped | K | K | m1: build.size-budget-regresses |
| S33 | stages.ts:263 | build: empty change / evidence with product diff accepted | K | K | mutation-gates: build.refuses-binary-product-file-and-product-diff-on-evidence-ticket |
| S34 | stages.ts:269 | build: stale task proof accepted | K | K | m1: proof.freshness |
| S35 | stages.ts:275 | build: unpublished HEAD accepted | K | K | mutation-gates: build.refuses-unpublished-product-commits-while-offline |
| S43 | stages.ts:287 | approve: defer/cancel Brief advances | K | K | mutation-unit: approve.brief-with-disposition-defer-refused |
| S44 | stages.ts:303 | scope-change --no: ticket drift accepted | K | K | mutation-unit: scope-change.rejection-restores-the-approved-brief-and-needs-an-unchan |
| S41 | stages.ts:347 | approve: fewer answers than questions accepted | K | K | mutation-unit: approve.needs-one-answer-per-question |
| S40 | stages.ts:348 | approve: blank answers accepted | U | K | mutation2-unit: approve.blank-answer-refused-for-any-stop |
| S42 | stages.ts:352 | approve --no needs no reason | K | K | mutation-unit: approve.no-needs-a-reason-and-never-advances |
| S46 | stages.ts:361 | regress: narrow repair not counted | K | K | mutation-gates: rounds.repair-over-cap-stops-as-stuck |
| S48 | stages.ts:362 | regress: narrow repair keeps the verify gate | K | K | m4-land: land.conflict-regresses-build: merge aborted, one repair round |
| S49 | stages.ts:363 | regress to office-hours keeps the approved Brief hash | K | K | m1: regress.office-hours-clears-brief-hash |
| S47 | stages.ts:367 | regress: repair cap never stops | K | K | mutation-gates: rounds.repair-over-cap-stops-as-stuck |
| S50 | stages.ts:405 | advance: allowed outside the session worktree | K | K | m1-minor: advance-and-proof.require-session-worktree |
| S51 | stages.ts:406 | advance: allowed at land | U | K | mutation2-unit: advance.refused-at-land-and-outside-the-worktree |
| S52 | stages.ts:407 | advance: integrity not checked | K | K | m1: brief-hash.edit-stops-session |
| S53 | stages.ts:408 | advance: allowed while not running | K | K | mutation-gates: wait.brief-under-approval-cannot-be-replaced |
| S54 | stages.ts:410 | advance: --input accepted at a stage without input | K | K | mutation-gates: build.refuses-input-unticked-tasks-dirty-tree-and-file-count |
| S55 | stages.ts:414 | advance: plan gate skipped when a review gate is registered | K | K | m1: plan.ac-uncovered-refused |
| S57 | stages.ts:425 | advance: human plan/verify gate skipped | K | K | mutation-gates: plan.refuses-failed-validation-and-stops-for-human-plan-gate |
| S58 | stages.ts:446 | regress: allowed during a human stop | K | K | mutation-unit: regress.refused-during-a-human-stop |
| S59 | stages.ts:451 | regress: material may target build | K | K | mutation-unit: regress.refuses: material to build |
| S60 | stages.ts:455 | regress: forward accepted | K | K | mutation-unit: regress.refuses: forward |
| S61 | stages.ts:456 | regress: open PR not closed first | K | K | m4-land: land.no-writes-after-pr: writers refuse, regress closes the PR first |
| S62 | stages.ts:473 | wait: CLI-only reasons accepted from the agent | K | K | mutation-unit: wait.refuses-cli-reasons-and-empty-questions: stuck ["Help"] |
| S63 | stages.ts:479 | wait: second stop overwrites the first | K | K | mutation-unit: wait.refuses-a-second-stop |
| S64 | stages.ts:499 | approve: allowed offline | K | K | mutation-gates: build.refuses-unpublished-product-commits-while-offline |
| S65 | stages.ts:513 | approve: Brief approved although it or the ticket changed | K | K | m2-fixes: push-first.accepted-write-parks-concurrent-local-commit-and-warns |
| S66 | stages.ts:534 | drop: open PR not closed | K | K | m4fix-land: land.closers-read-strictly (F6, S03): gh down means no write; a bad re |
| S68 | stages.ts:548 | split: allowed from build on | K | K | mutation-gates: build.refuses-input-unticked-tasks-dirty-tree-and-file-count |
| S69 | stages.ts:553 | split: blank titles accepted | K | K | mutation-gates: usage.errors-name-the-problem-and-a-next-command |
| N05 | session.ts:95 | blocking: closed findings still block | K | K | m4-land: land.pr-body-unverified-line: waived, minor and withdrawn findings |
| N04 | session.ts:95 | blocking: minor findings block | K | K | m4-land: land.pr-body-unverified-line: waived, minor and withdrawn findings |
| N01 | session.ts:97 | cite: any URL scheme accepted | T | K | mutation2-unit: cite.only-a-web-link-stands-without-a-file-line |
| N02 | session.ts:100 | cite: line beyond the file accepted | K | K | m1: gather.cite-out-of-range-refused |
| N08 | session.ts:129 | holds: any clone holds the claim | K | K | mutation-claim: fences.unpublished-commits-of-a-lost-claim-are-parked-not-pushed |
| N07 | session.ts:129 | holds: a stale epoch holds the claim | K | K | mutation-claim: fences.unpublished-commits-of-a-lost-claim-are-parked-not-pushed |
| N10 | session.ts:167 | write: session moved under the command accepted | K | K | mutation-claim: fences.stale-document-and-foreign-claim-cannot-write |
| N11 | session.ts:169 | write: a terminal session is written | K | K | m2-fixes: session.dropped-holder-cannot-publish-proof |
| N12 | session.ts:170 | write: a holder write can change the human Answers | K | K | m2-fixes: race.stale-holder-push-parked-after-proof-push-rejection |
| N13 | session.ts:171 | write: edited session file overwritten | K | K | m1: state-write.preserves-edited-session |
| N14 | session.ts:173 | write: lost claim not detected | K | K | mutation-claim: fences.stale-document-and-foreign-claim-cannot-write |
| N15 | session.ts:180 | evidence: linked file accepted | U | K | mutation2-review: review.evidence-through-a-linked-directory-refused |
| N16 | session.ts:181 | evidence: non-file accepted | U | S | equivalent: a directory reads as no bytes and fails the size check (N17) |
| N17 | session.ts:182 | evidence: tiny file accepted | S | K | mutation2-review: review.ac-evidence: known ACs, resolving cites, one real image per [ui |
| N18 | session.ts:184 | evidence: non-image bytes accepted | U | K | mutation2-review: review.ac-evidence: known ACs, resolving cites, one real image per [ui |
| N20 | session.ts:207 | write: offline gate write reported as published | K | K | mutation-claim: publish.human-write-retries-agent-write-parks-offline-refuses |
| N21 | session.ts:231 | pushFirst: runs offline | K | K | mutation-claim: publish.human-write-retries-agent-write-parks-offline-refuses |
| N23 | session.ts:233 | pushFirst: edited session file overwritten | K | K | mutation-claim: fences.edited-session-file-survives-fast-forward-and-human-write |
| N22 | session.ts:314 | answers: newlines kept (forged H lines) | K | K | mutation-unit: approve.needs-one-answer-per-question |
| A02 | claim.ts:50 | sync: holder without a local branch not sent to take | U | K | mutation2-unit: sync.a-holder-without-its-local-branch-is-sent-to-take |
| A03 | claim.ts:52 | sync: another holder's session is writable | K | K | mutation-claim: fences.stale-document-and-foreign-claim-cannot-write |
| A08 | claim.ts:81 | admit: any priority is told to preempt | K | K | m2-fixes: race.stale-holder-push-parked-after-proof-push-rejection |
| A04 | claim.ts:82 | admit: live session cap ignored | K | K | mutation-claim: cap.only-a-p0-ticket-is-told-which-running-session-should-yield |
| A05 | claim.ts:85 | admit: admission conflict ignored | K | K | m2-admission: admission.solo-alone: incoming |
| A09 | claim.ts:90 | take: dirty worktree accepted | K | K | mutation-claim: handoff-and-take.fence-stale-claims-dirty-trees-and-park-local-commits |
| A11 | claim.ts:97 | start: occupied worktree path accepted | K | K | m1-review: start.occupied-worktree-does-not-publish-directory |
| A12 | claim.ts:122 | start: unsized ticket | K | K | mutation-unit: start.refuses an unsized ticket before it writes |
| A13 | claim.ts:127 | start: ticket without Verification | K | K | mutation-unit: start.refuses a ticket without Verification before it writes |
| A14 | claim.ts:132 | start: needs-review ticket | K | K | mutation-unit: start.refuses a needs-review ticket before it writes |
| A15 | claim.ts:137 | start: blocked ticket | K | K | mutation-unit: start.refuses a ticket blocked by open work before it writes |
| A16 | claim.ts:140 | start: existing session not detected | K | K | mutation-unit: start.refuses a ticket that has a session before it writes |
| A17 | claim.ts:145 | start --allow-overlap allowed for an agent | K | K | human-only: policy.human-only: start --allow-overlap exits 8 under ADLC_AGENT=1 (H |
| A18 | claim.ts:154 | start: failing concurrency gate ignored | K | K | m2-admission: gate.nonzero-exit-7-nothing-stored |
| A19 | claim.ts:165 | start: config human gates not copied into the session | K | K | mutation-gates: start.records-configured-human-gates-and-repair-cap |
| A21 | claim.ts:185 | take --steal allowed for an agent | K | K | human-only: policy.human-only: take --steal exits 8 under ADLC_AGENT=1 (H2) |
| A22 | claim.ts:190 | take: terminal session | K | K | m2-admission: drop.terminal-preserves-claim-and-cannot-resume |
| A23 | claim.ts:197 | take: released session skips admission | K | K | m2-fixes: take.rechecks-cap-after-release |
| A24 | claim.ts:207 | take: a held claim is taken without --steal | K | K | mutation-claim: handoff-and-take.fence-stale-claims-dirty-trees-and-park-local-commits |
| A26 | claim.ts:210 | take: epoch not incremented | K | K | m2-protocol: race.stale-holder-push-parked |
| A28 | claim.ts:228 | handoff: dirty worktree accepted | K | K | mutation-claim: handoff-and-take.fence-stale-claims-dirty-trees-and-park-local-commits |
| A29 | claim.ts:229 | handoff: terminal session | U | K | mutation2-unit: handoff.refused-for-a-terminal-session-and-a-claim-that-changed |
| A30 | claim.ts:236 | handoff: changed claim released | U | K | mutation2-unit: handoff.refused-for-a-terminal-session-and-a-claim-that-changed |
| A32 | claim.ts:268 | start: allowed offline | U | K | mutation2-unit: start-and-take.refused-offline |
| A33 | claim.ts:286 | take: allowed offline | K | K | mutation-gates: build.refuses-unpublished-product-commits-while-offline |
| A34 | claim.ts:314 | handoff --to: a failed remote leaves the claim released | K | K | m5fix-remote: handoff.remote-version-mismatch-keeps-install-next |
| PF17 | proof.ts:18 | land: tasks read from HEAD, not the verified commit | K | K | flow: flow.ticket-to-landed |
| PF18 | proof.ts:58 | fresh: a red row is fresh | K | K | mutation-unit: proof.fresh: a red row |
| PF19 | proof.ts:60 | fresh: product change does not stale a row | K | K | mutation-unit: proof.fresh: product changed since |
| PF15 | proof.ts:66 | fresh: machine label not required | K | K | mutation-unit: proof.fresh: a machine without the label |
| PF14 | proof.ts:66 | fresh: platform not compared | K | K | mutation-unit: proof.fresh: another platform than the label names |
| PF02 | proof.ts:74 | proof: empty selection passes | K | K | mutation-gates: proof.none-red-timeout-and-failed-ready-hook-never-pass |
| PF03 | proof.ts:80 | proof: check name matched against inherited keys | K | K | m2-fixes: race.stale-holder-push-parked-after-proof-push-rejection |
| PF04 | proof.ts:86 | proof: runs outside the session worktree | K | K | m1-minor: advance-and-proof.require-session-worktree |
| PF05 | proof.ts:96 | proof: adlc.machine may disagree with the claim holder | K | K | integration-fix: S9 proof.machine-is-the-fenced-holder-before-any-check-runs |
| PF06 | proof.ts:109 | proof: env: ready check runs without env up | K | K | integration-fix: D2 D3 D6 proof.ready-environment-refuses-missing-file-and-recovers |
| PF07 | proof.ts:111 | proof: failed ready hook ignored | K | K | mutation-gates: proof.none-red-timeout-and-failed-ready-hook-never-pass |
| PF08 | proof.ts:126 | proof: a timed-out check records exit 0 | S | S | untestable on Windows without a seam (see below) |
| PF09 | proof.ts:145 | proof: dirty-before run recorded | K | K | mutation-gates: proof.check-that-cleans-or-dirties-the-tree-is-diagnostic |
| PF10 | proof.ts:145 | proof: moved HEAD run recorded | K | K | m1: proof.head-moved-is-diagnostic |
| PF11 | proof.ts:145 | proof: dirty-after run recorded | K | K | mutation-gates: proof.check-that-cleans-or-dirties-the-tree-is-diagnostic |
| PF12 | proof.ts:150 | proof: two reds never escalate | K | K | m2-fixes: race.stale-holder-push-parked-after-proof-push-rejection |
| PF13 | proof.ts:154 | proof: exhausted escalation does not stop | K | K | m3-proof: escalate.red-twice-bumps-rung |
| PF01 | proof.ts:185 | proof: allowed during a human stop | K | K | m2-fixes: race.stale-holder-push-parked-after-proof-push-rejection |
| PF20 | proof.ts:203 | verify: no selected checks passes | U | K | mutation2-unit: verify.no-selected-check-is-never-a-pass |
| PF16 | proof.ts:206 | verify: stale profile proof accepted | K | K | m3-proof: verify.selected-profile-is-required-beyond-task-checks |
| X01 | cli.ts:83 | human-only commands run under ADLC_AGENT=1 | K | K | m1: approve.refused-under-agent-env |
| X03 | cli.ts:112 | extra positionals accepted | K | K | mutation-gates: usage.errors-name-the-problem-and-a-next-command |
| X07 | cli.ts:141 | key not validated | K | K | m2-fixes: key.invalid-prints-actionable-next |
| X05 | cli.ts:143 | before-command guards (PR freeze) not run | S | K | mutation2-land: land.no-session-write-while-the-pull-request-is-open |
| X06 | cli.ts:155 | every session command syncs as a human (no claim check) | S | K | mutation2-land: claim.an-agent-command-on-a-session-held-elsewhere-is-refused |
| HC01 | host.ts:124 | deny: git push --force / --force-with-lease allowed | S | K | mutation2-hooks: hook.deny (HD0 HC01): git push --force origin adlc/t-1 |
| HC02 | host.ts:124 | deny: git push -f allowed | K | K | m3-hooks: hook.deny.powershell-force-push |
| HC03 | host.ts:124 | deny: git push +refspec allowed | K | K | m3-hooks: hook.deny.plus-ref |
| HC04 | host.ts:124 | deny: git commit --no-verify allowed | K | K | m3-hooks: hook.deny.worktree |
| HC25 | host.ts:124 | deny: abbreviated --no-ver allowed | S | K | mutation2-hooks: hook.deny (HC25): git commit --no-ver -m x |
| HC05 | host.ts:124 | deny: git commit -n allowed | K | K | m3-hooks: F10 hook.deny.commit-n |
| HC06 | host.ts:124 | deny: git -c core.hooksPath/alias allowed | K | K | m3-hooks: hook.deny.worktree |
| HC26 | host.ts:124 | deny: git -c alias.x allowed | S | K | mutation2-hooks: hook.deny (HC26): git -c alias.ci=status ci |
| HC07 | host.ts:124 | deny: git config core.hooksPath allowed | S | K | mutation2-hooks: hook.deny (HC07): git config core.hooksPath .husky |
| HC08 | host.ts:124 | deny: gh pr merge allowed | S | K | mutation2-hooks: hook.deny (HD2 HC08): gh pr merge 1 --squash |
| HC09 | host.ts:124 | deny: adlc approve allowed | K | K | m3-hooks: hook.deny.waive |
| HC10 | host.ts:124 | deny: adlc drop allowed | S | K | mutation2-hooks: hook.deny (HC10): adlc drop t-1 --reason done |
| HC11 | host.ts:124 | deny: adlc hook allowed | S | K | mutation2-hooks: hook.deny (HC11): adlc hook PreToolUse |
| HC12 | host.ts:124 | deny: --steal allowed | S | K | mutation2-hooks: hook.deny (HC12): adlc take t-1 --steal |
| HC13 | host.ts:124 | deny: --allow-overlap allowed | K | K | m3-hooks: hook.deny.allow-overlap |
| HC15 | host.ts:124 | deny: adlc --force allowed | S | K | mutation2-hooks: hook.deny (HC15): adlc env down t-1 --rm --force |
| HC16 | host.ts:124 | deny: --attest on any program allowed | K | K | m3-hooks: F2 hook.deny.escaped-attest |
| HC17 | host.ts:124 | deny: GIT_DIR=/GIT_CONFIG_*= argument allowed | S | K | mutation2-hooks: hook.deny (HC17): env GIT_DIR=/tmp/other git status |
| HC18 | host.ts:124 | deny: env -i allowed | K | K | m3-hooks: F8 hook.deny.empty-environment |
| HC19 | host.ts:124 | deny: unset/export ADLC_ allowed | K | K | m3-hooks: hook.deny.agent-env-unset |
| HC20 | host.ts:124 | deny: Remove-Item Env:* allowed | S | K | mutation2-hooks: hook.deny (HC20): Remove-Item Env:ADLC* |
| HC21 | host.ts:124 | deny: git config adlc.* allowed | K | K | m3-hooks: hook.deny.git-config |
| HC22 | host.ts:124 | deny: git worktree add/remove allowed | K | K | m3-hooks: hook.deny.worktree |
| HC23 | host.ts:124 | deny: git update-ref/symbolic-ref allowed | K | K | m3-hooks: F9 hook.deny.ticket-update-ref |
| HC24 | host.ts:124 | deny: git branch -f allowed | S | K | mutation2-hooks: hook.deny (HC24): git branch -f adlc/t-1 HEAD |
