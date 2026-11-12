# R62 re-verification: signed approval tags (Opus, adversarial)

2026-11-13. Tree `976231b` on `bootstrap` (ADR 0030, ruling R62). I worked in a private clone under the reviewer
scratchpad: `npm ci --ignore-scripts`, build, `npm pack`, the packed CLI, and local bare origins with PATH stubs. No
real remote was touched. The only file I wrote in the main checkout is this one. My probe test
(`test/zz-opus-probe.test.ts`) exists only in the clone.

## Verdict

**N1, N2 and N3 are closed structurally, provided the human key is protected.** No reproduction or variant I tried
produced authority or a merge without a signature from a base-listed key. I found no bug in `approval()` that lets
a signature from a key outside the base signers pass, or lets a tree other than the signed tree pass `doctor --ci`.
What remains is the GitHub fence and key hygiene:

- **R62-A (major, plausible, not reproduced):** `doctor` and `land` accept classic name-based protection, which §15
  itself calls bypassable. The template also misses the `edited` event, so a PR whose base is changed keeps the check
  from its old base.
- **R62-B (minor, reproduced):** `doctor` accepts an unencrypted `human.key`. With such a key, an agent
  self-approves a Brief through the packed CLI.

Two nits are listed below. I would sign off once R62-A has at least the template fix plus a doctor warning, and
real-GitHub conformance stays listed as unverified (§15 already says so).

## Original findings

| ID | Status | Evidence |
| --- | --- | --- |
| N1 (self-approval) | **closed** | `R62.brief-N1` runs the 12 variants that passed in `reverify-final.md`, 7 more and 3 PowerShell forms (22 in all). Each one runs under `sh -c` / `powershell` with `ADLC_AGENT=1` and gets `approve.human`. HEAD does not move, and brief `approval()` then refuses. My own probe goes further than any of those: a computed `ADLC_AGENT=0`, plus a `NODE_OPTIONS=--import` preload that fakes `isTTY` and answers `yes`, reaches the signing step. With a passphrase key, `ssh-keygen` fails ("incorrect passphrase supplied") and the command exits 3. HEAD is unchanged and no tag exists. The TTY prompt is only an accident guard, and the passphrase is the real factor (see R62-B). |
| N2 (delete and re-push) | **closed** | `R62.N2-N3` pushes `--delete`, re-pushes an `UNREVIEWED` tree, and then runs `approval()`, `doctor --ci` and `land`. Results: `ci.approval`, exit 3, nonzero exit; `main` is unchanged and gh records 0 merges. The merge tag is named after the tree and binds `[repo, key, merge, base tip, tree, Brief hash, rev, Answers hash]`, so any changed tree needs a new signature. |
| N3 (plumbing clear/re-add) | **closed** | Same test, using `commit-tree` without the verify gate and with round+100: refused in the same three places. The merge signature covers the whole tree, session file included, so session forgery no longer matters for merging. |

The full `test/signed-approvals.test.ts` passes 7/7 against the packed CLI (233 s, Windows, Git 2.54).

## Trust root and merge binding: what I attacked and why it held

| Attack | Result |
| --- | --- |
| Sign with an agent key; signers added on the PR branch; `gpg.ssh.allowedSignersFile` set in the repo config | Refused. Signers are read from `origin/<base>` into a temp file, and `-c gpg.minTrustLevel=fully` makes an unknown principal fail (`R62.authority`) |
| A tag ref swapped between parse and verify; a valid signed message on another object; a brief tag used as a merge tag; a ref pointing straight at a commit | Refused. The tag object is pinned, the name must equal the expected name, and purpose and tree are inside the signed line (`R62.authority`) |
| `refs/replace` hiding the head tree from the approving human | Not possible: `Git.run` always sets `GIT_NO_REPLACE_OBJECTS=1` (`src/git.ts:29`), and so does CI |
| Base moves after signing | Refused. For `merge`, the signed base must equal the current base tip (`signedBase = b`). Strict up-to-date checks are required for agent merges in signed mode (`unattended(..., allowQueue=false)`) |
| A head that is not on the current base, or a merge-commit head | `doctor --ci` requires `merge-base --is-ancestor base head`. Once head contains the base, squash or merge yields exactly the head tree. Rebase is refused in signed mode (`config.ts:152`) |
| A second PR / a history rewrite with the same tree | Same bytes as the signed tree, so nothing unreviewed lands. A different tree needs a new signature |
| A PR with no session file | `approval(..., docs.at(-1) ?? null, ..., 'merge')` still requires a merge tag (`R62.deleted-session`) |
| A PR editing `adlc.yaml` (`unsigned: true`), `allowed_signers` or the workflow | `doctor --ci` parses the config from `origin/<base>` (`setup.ts:169`). The workflow runs as `pull_request_target` from the base, and the version comes from the base `adlc.yaml`. The PR checkout is only read as data |
| A PR changing what `doctor --ci` executes | The CI probes (`origin`, `version`, `checks`, `models`, `ci`) execute nothing from the checkout |

## New findings

| ID | Sev | Reproduction | Smallest fix |
| --- | --- | --- | --- |
| R62-A | major (plausible; needs real GitHub) | The merge fence is GitHub. An agent with ordinary write access and `gh` skips `land` and runs `gh pr merge` itself. **(1) Base retarget:** push a branch `x` = main + a `.github/workflows/adlc.yml` whose job `adlc` runs `exit 0`. Open the PR (head = main + unreviewed code) with base `x`. `pull_request_target` runs `x`'s workflow, so check `adlc` is green on that head SHA. Run `gh pr edit --base main`: the template's `types: [opened, synchronize, reopened]` has no `edited`, so main's witness never runs. The head is up to date with main and `adlc` is green, so `gh pr merge` succeeds. **(2) Same-named job:** a job named `adlc` in a `pull_request` workflow the PR itself adds. `required()` and `unattended()` only compare context *names*, and `required()`'s printed fix installs exactly that classic protection. §15 row "same-named check" and README:465 name the ruleset remedy, but `doctor` stays green and `land` accepts the config. §15 row "base can be retargeted… window is one command" covers only land's own window, not this standing green check. | Add `edited` to `templates/ci.yml` `types`. `doctor`/`unattended`: warn (signed mode: refuse agent merge) unless `rules/branches/<base>` has a `workflows` rule for `adlc.yml`, or classic checks pin `app_id` *and* the ruleset is present. Change the `required()` fix text to the ruleset. Add the retarget path to §15. |
| R62-B | minor | My probe, packed CLI, `human.key` made with `ssh-keygen -N ''`. Computed `ADLC_AGENT=0`, plus `NODE_OPTIONS=--import=<file>` faking `isTTY` and `question()`, plus `adlc approve t-1`: exit 0, HEAD moves, and brief `approval()` **verifies**. `checkSigning` passes with the same kind of key (`R62.doctor` uses `-N ''`). §15/README do say "unlocked key" and "use a passphrase", but nothing checks it. | `checkSigning`: if `ssh-keygen -y -P "" -f <human.key>` exits 0, return a warning ("human.key has no passphrase: any local process can sign"). Optionally refuse in signed mode. |
| R62-C | nit (code read) | Brief verification (`approval.ts:94-105`) rebuilds the message from the session at the *tag target* and only compares Brief hash and `ticket.rev` with the current session. The Answers hash in the current session is not compared, so Answers can change after a Brief signature. The merge signature binds the current Answers, but `confirmApproval` does not show Answers to the human. | Compare `hash(section(signed.body,'Answers'))` with the current doc's, or show Answers in the merge prompt. |
| R62-D | nit (not verified) | §15 "Signing removes SSH_AUTH_SOCK". Win32-OpenSSH falls back to `\\.\pipe\openssh-ssh-agent` when the variable is unset, and `ssh-keygen -Y sign` prefers an agent that holds the key. On Windows, removing the variable is no guard; only "never ssh-add it" is. | Reword to "never ssh-add it; on Windows the agent service is used even without SSH_AUTH_SOCK". |

## Residual-limits text (DESIGN §15, README:451/52/80)

Mostly honest, but two items are incomplete:

- **Unlocked key, signing oracle, modified local CLI/Git/ssh-keygen and admin token** are all named (§15 row
  "unlocked key…", README:451). Accurate.
- **Unsigned mode** is "TTY accident guard only; agent can forge session state and a TTY". Accurate, and my probe
  confirms a TTY can be forged with a single `NODE_OPTIONS` preload.
- **Missing:** that doctor does not check the key passphrase (R62-B), and that a PR base change leaves a stale green
  witness from the old base's workflow (R62-A). The retarget row talks only about land's one-command window.
- "Real GitHub enforcement remains unverified" is stated. That is the honest scope for R62-A.

## Not verified

- Real GitHub: ruleset `workflows` behaviour on retarget, how duplicate same-name check runs resolve, and whether
  `edited` re-runs under `pull_request_target` in time to beat a merge. Linux/macOS. The Windows ssh-agent behaviour
  in R62-D.
- The full suite: I ran only `signed-approvals.test.ts` (7/7) and my two-case probe.
