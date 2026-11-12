# Council round 7 (Opus): human approval as a signed git object

## Chosen design: (a) SSH-signed approval tags, verified only against the base branch

`ADLC_AGENT` and the hook stop being a fence. They become a courtesy: an honest agent still gets exit 8. The fence
is a signature the agent cannot make, checked by a base-run job the agent cannot edit, over the merged **tree**.

1. **Trust root.** `.adlc/allowed_signers` (OpenSSH format, one line per human) on the default branch, inside
   `protect.paths`. Verifiers read only `git show origin/<default>:.adlc/allowed_signers` into a temp file. They
   never read the worktree copy or local git config.
2. **Brief approval.** At `approve-brief`, `approve` writes its session commit as today. It then signs and pushes
   `git tag -s -f -m "Adlc-Approve: brief" adlc/<key>/brief/<brief_hash> <tip>`. The signed tag body contains its own
   `tag` line, so the signature covers the key and the Brief digest.
3. **Merge approval.** A human `approve` at land (`land.approvals.external`) computes `T = <PR head>^{tree}`. It prints
   head, `T`, `git diff --stat <review.sha> <head>` and the base...head stat. It refuses `land.head-moved` if
   `review.sha` is not an ancestor of head (N2 orphans it). It then signs `adlc/merge/<T>` targeting head, pushes the
   tag, adds a label to re-trigger the base-run job, and exits 4 through the existing `ciRead` pending path. The next
   `approve` sees the tag and green CI, and merges with `--match-head-commit <head>`. The binding is the tree: the tag
   name is `T` and `tag^{tree}` must equal `T`. Nothing else is trusted: not branch names, not `review.sha`, not
   session history.
4. **CI (`doctor --ci`, pull_request_target, base workflow).** `verifyTag` passes only if
   `git -c gpg.ssh.allowedSignersFile=<base file> -c gpg.ssh.program=ssh-keygen verify-tag <name>` succeeds, the tag
   object's internal `tag` line equals `<name>` (a ref cannot be pointed at another approval), and, for merge, the
   tree matches. Rules:
   - Each session in the diff needs `adlc/<key>/brief/<brief_hash>`, with `brief_hash === hash(Brief at head)`.
     This replaces the `Adlc-By: human` trailer check (N1).
   - `adlc/merge/<head^{tree}>` is required when the base config's `human` has `merge`, or the diff touches
     `protect.paths`, `adlc.yaml` or `.adlc/allowed_signers`. This replaces the `adlc-protected`/`adlc-config` label
     check, which the agent's `gh` token can satisfy. It is strictly stronger and costs fewer lines.
   - Keep `adlc` required, under a default-branch ruleset with an **empty bypass list**, so `--admin` cannot skip it.
5. **Local `land`/`approve`** run the same `verifyTag`, but only to give good messages. The same OS user can tamper
   with local binaries; item 4 is the authority.

Agent merges (no `merge` gate, no protected path) need only the signed Brief. The configured trust there is agent
review plus CI, so N2's impact ("unreviewed code merged after a **human** approve") cannot arise.

## Hostile agent vs (a)

| Attack | Result |
|---|---|
| N1's 12 computed-env rows, or any future variant | The CLI runs, but signing needs the approval key. That key is passphrase-protected and in no agent, so `ssh-keygen` needs a TTY prompt and fails. With no tag, CI fails `ci.approval` and the PR cannot merge |
| Reads the human's ssh-agent socket or the Windows `openssh-ssh-agent` pipe | Works **only if the approval key is loaded there**. Setup forbids that, and `doctor` warns when `ssh-add -L` lists an allowed_signers key |
| Adds its own key to allowed_signers, or edits `adlc.yaml`, on its branch | CI reads the base copy. The PR touches protected files, so it needs a tag signed by a key **already** on base |
| N2 (delete, rewrite, re-push), N3 (plumbing), amend, rebase | The tree changes and no `adlc/merge/<T'>` exists. Rewritten before signing: the orphaned `review.sha` gives a refusal, and the diff is shown. Rewritten after: `--match-head-commit` and CI's tree check both fail |
| Replays an old or another ticket's tag, or retargets a ref | Wrong tree or digest, or a mismatched internal `tag` line. Fails |
| Deletes approval tags or squats on their names | Denial of service only, failing closed. Human `approve` force-pushes the tag |
| Opens PRs, sets labels, runs `gh` as the human | Labels no longer gate anything. An admin token can still change rulesets (see residuals) |
| Edits `.github/workflows/**` | The job runs from base. The edit is a protected path and needs a human signature |

## Rejected

- **(b) CODEOWNER required review:** does not cover the Brief, which has no PR yet. A solo human whose agent uses their
  `gh` is the PR author and cannot approve it. It is also GitHub-only. Worth adding as an optional extra layer.
- **(c) Trusted-host receipt:** neither Claude Code nor Codex emits a signed consent. Their permission rules match
  text, the same flaw as the hook.
- **(d) A `stdin.isTTY` factor:** `script -qc`, Python `pty` or ConPTY each provide a TTY in one command.
- **More hook patterns, or `is-ancestor` alone:** pattern fixes were bypassed twice, and `review.sha` is agent-written.
- **A separate OS user or container for the agent:** this is the real cure for shared credentials, but it is setup,
  not code. §15 names it.

## Setup (human, once)

`ssh-keygen -t ed25519 -f ~/.ssh/adlc_approve` with a passphrase (or `-t ed25519-sk -O verify-required`); **never
`ssh-add` it**. `git config --global gpg.format ssh`; `user.signingKey ~/.ssh/adlc_approve` (the private path, so
signing bypasses ssh-agent). Append `<email> <pubkey>` to `.adlc/allowed_signers` in a human PR. `init` prints these steps and `doctor` checks them. Needs git ≥ 2.34 and OpenSSH ≥ 8.2. Git for Windows bundles both,
and Windows' built-in OpenSSH qualifies. Claude and Codex never sign: the CLI fails cleanly without a TTY. `-sk` keys
via Git for Windows are unverified, so a passphrase key is the default.

## Failure modes

No allowed_signers on base: `doctor` and CI `ci.approval` fail, printing the setup step. Signing fails: nothing is
pushed, and rerunning `approve` re-tags the same digest. `update-branch` or a merge queue changes the head tree, so a
human merge takes one more `approve`. Key rotation is a signed human PR; old tags stop verifying, by intent.

## Honest residuals (state plainly in §15)

- **An agent that can use the human's unlocked signing key can approve anything.** That covers a key in ssh-agent, a
  cached 1Password or Windows agent approval, or a readable passphrase. A same-user agent can also **swap `adlc`,
  `git` or `ssh-keygen` on the human's PATH**, so the human's own passphrase or touch signs a tree the agent chose.
  A signature proves the key holder consented to *a* signing, not that they read the tree. FIDO touch narrows this to
  a race at approval time. Only OS-user or container separation removes it.
- **With the human's admin `gh` token**, the agent can delete the ruleset or required check and merge.
- `drop`, `take --steal`, `env down --rm`, and the plan/verify risk stops (derived from the agent-writable session)
  stay courtesy-fenced. Their impact stops short of `main`.
- For agent merges, `verified()` is consistency, not provenance. N3 stands as documented.

## Line cost (src cap 5,200; now 5,199)

| Change | Lines |
|---|---|
| `git.ts`: `signTag` (tag -s, push) and `verifyTag` (base signers to a temp file, verify-tag, internal-name and tree check) | +18 |
| `stages.ts` approve-brief: sign the brief tag; `land.ts` merge approve: sign, push, label, ancestor check | +9 |
| `setup.ts`: allowed_signers present and protected; `ssh-add -L` warning | +5 |
| `land.ts` doctor ci: tag check replaces the `Adlc-By` trailer (3→2); merge rule replaces the label loop (7→4) | −4 |
| `land.ts` `verified()`: back to `is-ancestor(review.sha)` + `unchanged(review.sha→head)`. ADR 0029's parsed-history walk defended a check the signature now supersedes | −22 |
| `git.ts` `commitMessage` / `session.ts`: drop the `Adlc-By` trailer flag (status reads the tag) | −4 |
| `cli.ts` `requireHuman`: fold the per-command `<name>.human` ids into one | −2 |
| `host.json` (data, outside the src budget): delete the `ADLC_AGENT` env-modification rows | 0 |
| **Net** | **0, total ≈ 5,199 (estimate ±5)** |

The `git.ts` and `setup.ts` module caps change, so the ADR records them. If the `verified()` rollback is refused, the
net is +20 and an ADR must raise the total to 5,220. I recommend the rollback.

## Tests

Packed CLI, local bare origin, fixture SSH keys (human key in base allowed_signers, agent key not in it).
- `approval.n1-computed-env-cannot-sign`: all 12 N1 rows under `ADLC_AGENT=1`, with the human key passphrased and no
  TTY. No brief tag is created; `doctor --ci` gives `ci.approval`; agent `land` is refused.
- `approval.agent-key-rejected`: the agent signs with its own key, including after adding it to the branch's
  allowed_signers. CI is red.
- `approval.n2-rewrite-after-sign`: the human signs T1, then the agent runs filter-branch, deletes the branch and
  re-pushes. Approve gives `land.head-moved`, CI is red, there are 0 gh merges and `main` is unchanged.
- `approval.n2-rewrite-before-sign` (orphaned `review.sha` → `land.head-moved`); `approval.n3-plumbing` (no tag for
  the forged tree → CI red); `approval.replay-and-retarget` (old merge tag, t-2's brief tag, ref to another tag
  object → red); `approval.protected-path-needs-signature` (label alone red, signed tag green).
- `approval.happy`: brief and merge signed, CI green, merged tree equals the signed `T`. Also the agent-merge path
  with only a brief tag. Both run on the Windows leg.
- Revert checks: dropping the internal-name check, the tree check, or the base-file read turns a test red.

Docs: ADR 0030; DESIGN §1 (approval tag), §7 (env is a courtesy), §9 steps 4–5, §11 caps, §15 residuals above.
