# Council round 7 — Sol

Independent proposal against `1c15bbc`; no other round-7 proposal read. Runtime measured: 5,199 nonblank lines.
## Choice: SSH-signed approval tags, with an unavoidable base-owned witness

Choose (a), using signed annotated Git tags as detached approvals; Git supplies the cryptography.
Require one human signature for the Brief and another for the final merge tree. Never infer identity from a trailer.
The human signs **when reviewing**, in a trusted personal clone/profile outside the agent's access.
`adlc approve` consumes that approval; it must never automatically sign whatever HEAD currently names.
This matters for N2: a later approval command cannot silently bless a replacement for the tree already reviewed.
The agent may rewrite every session byte and ref; it still cannot manufacture either signature.
The trusted witness and host merge rules are mandatory: a modified local CLI can always print a false success.

## Object and trust contract

Each signed tag targets a commit C and signs this canonical JSON array as its message, with one trailing LF:
`["adlc-approval-v1",repositoryId,key,purpose,baseOid,treeOid,briefDigest,ticketRevision,answerDigest]`.
All fields are strings; purposes are `brief` or `merge`; digests use SHA-256 and existing Brief extraction.
`treeOid` must equal C's actual Git tree, including file modes, symlinks, metadata and every tracked path.
`answerDigest` hashes the canonical approval arguments, including answers/refusals/waivers, when applicable.
Repository identity and authorized public keys come only from the fetched, protected BASE snapshot B.
Two base additions: `approval_repository: "<numeric GitHub repository ID>"` and `.adlc/allowed_signers`.
The latter contains one `human@example.com namespaces="git" ssh-ed25519 AAAA...` line per authorized human.
Use `refs/tags/adlc-approval/<key>/<purpose>/<treeOid>`; fetch this namespace explicitly, without trusting local refs.
Tag names are discovery only: verify signature, signed context, target object and actual tree on every use.
The Brief transition stores its tag ref as `brief_approval`; that pointer has no authority by itself.
The merge tag is derived from the candidate tree and lives outside it; no signature/hash self-reference.
Git supports signed tags and verification with an allowed-signers file: [tag](https://git-scm.com/docs/git-tag), [trust configuration](https://git-scm.com/docs/git-config#Documentation/git-config.txt-gpgsshallowedSignersFile).

## Exact command behavior

1. **Brief approve:** fetch B and the stopped session S; recompute its tree, Brief digest and ticket revision.
   Print the unsigned request if its tag is absent; return a human stop before any published approval/state write.
   The human independently reviews S plus the proposed answers in the signing clone and signs that request.
   Retry: fetch and verify the tag against S and those exact arguments, then perform the existing transition.
   Record `brief_approval`; unsigned `Adlc-By: human` has no evidentiary value. A moved S requires review again.
   Later gates validate the signed Brief digest/ticket revision; ordinary subsequent implementation is permitted.
2. **Land preparation:** retain proofs, findings, AC checks and normal freshness checks as consistency checks.
   Finish archive, evidence removal, base integration and all session writes BEFORE requesting merge approval.
   Open/freeze the PR, presenting final C, full tree T, B and Brief digest. Human reviews this final snapshot.
   Preparation changes require this final review even if an earlier code-review record still says fresh.
3. **Merge approve / land:** fetch B and the live PR head H; require B to be an ancestor of H.
   Verify the Brief tag with B's current signers, its actual snapshot/Brief/ticket, and signed base ancestral to B/H.
   Verify the merge tag using the same list; require its repository, key, B, Brief, ticket and H's entire tree T.
   No product-path exclusions, task-box exemptions, archive exemptions or session-history writer inference here.
   Verify existing gates/proofs/ACs; require the unavoidable witness and project checks green on H.
   Merge with `--match-head-commit H`; write nothing after the final-tree signature. Agent-initiated merge is safe
   only after these external approvals exist. A new branch name, PR or forged round cannot substitute a tree.
4. **doctor --ci:** share one signature/context verifier with approve/land; judge the actual PR head as data.
   Validate both tags, the current Brief and ticket, B ancestry and exact merge tree, plus existing contract checks.
   Missing/unsigned/unknown-key/mismatched approval is a hard failure, even when all recorded SHA fields agree.
   Every PR needs merge authorization: no deleted-session or bootstrap skip; missing base policy fails closed.
   Local results are diagnostic under this threat model; the independently executed CI result is authoritative.
5. **CI template:** retain `pull_request_target`, but pin the fetched base OID/config/version/signer file together.
   Fetch approval tags; materialize B's signer file in runner-owned temporary storage, never use the PR's copy.
   Invoke trusted Git with explicit `gpg.format=ssh`, trusted `gpg.ssh.program=ssh-keygen`,
   `gpg.ssh.allowedSignersFile=<temp>` and `gpg.minTrustLevel=fully`; require `git verify-tag` exit 0.
   Use a clean runner Git database, disable replacement objects, persist no checkout credentials, execute no PR code.
   A tag push does not synchronize the PR: rerun the existing base-owned witness with `gh run rerun <run-id>`.
   Pending/failed remains blocked; publish signatures first, rerun, then retry land. No workflow-dispatch shortcut.

## Team setup and actual merge enforcement

- Human-only signing clone: `ssh-keygen -t ed25519 -f <private-path>`; keep its private key outside agent access.
  Set two Git config lines there: `git config gpg.format ssh`; `git config user.signingKey <private-path>`.
  Per approval: fetch C, independently inspect `git diff B C` and the request; check `git rev-parse C^{tree}`;
  run `git tag -s <tag> C -F <request-file>` and `git push origin refs/tags/<tag>`. Placeholders are request values.
- Merge the two base additions and trusted witness in a human-controlled bootstrap change; pin the CLI release.
  Require PRs, strict up-to-date checks, project checks and the specific witness WORKFLOW, with no bypass actors.
  Use an organization required-workflow ruleset; a check name or GitHub Actions app identity alone is insufficient.
  Keep rule administration, human keys and signing sessions inaccessible to the agent; agent labels grant no waiver.
  [Required workflows support the base trigger](https://github.blog/changelog/2023-10-26-requiring-workflows-with-rulesets-now-supports-the-pull_request_target-trigger/).
- Support merge/squash only; disable rebase and merge queue in this minimal profile. B must already be in H.
  Then the merge result has H's approved tree; host strictness closes base-movement races. Any base movement requires
  integration, fresh review/signature and CI again. [Strict checks](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets#require-status-checks-to-pass-before-merging).
- Required-workflow capability unavailable or its provenance unverifiable: refuse the secure profile, never downgrade
  to a same-named check. A protected external verifier would be another deployment, outside this lean implementation.

## Alternatives and what forgery requires
- (a), chosen: attacker needs an authorized private signing key, access to its signing oracle, or host-rule bypass.
  SSH needs the two config lines and one public-key line above; GPG adds keyring/trust/revocation handling, so defer it.
- (b), reject as sole design: excellent final-merge authentication, but Brief approval precedes today's PR creation;
  moving PR creation/freeze/review lifecycle earlier costs more. Forgery needs an authorized human host account or bypass.
  Setup is a wildcard CODEOWNER line, required owner approval, stale-review dismissal and restricted dismissals;
  Windows/Codex/Claude work through the browser. Estimate 50–80 source lines plus early-PR lifecycle changes/tests.
- (c), reject: a real host receipt needs an isolated issuer, authenticated consent and public verification; no such
  facility exists here. A file/nonce in the shared Git directory is forgeable. Estimate 80–150 lines plus a service.
  Setup needs issuer keys and a trusted UI; compatibility needs both host integrations; it exceeds the deletion budget.
- TTY, another env flag, more shell patterns, immutable-looking local refs and a session SHA are not credentials.

## Budget, compatibility and limits

Estimate **+85 runtime lines / -92 deletions = 5,192**, net -7; this is an implementation allowance, not measured code.
Pay by deleting parsed writer inference (29 lines, [land](C:/Users/Jay/.t3/projects/adlc/src/land.ts:24)), trailer authority (4),
the same-principal reviewer nonce (24, [review](C:/Users/Jay/.t3/projects/adlc/src/review.ts:29)), its hook rewrite (22,
[host](C:/Users/Jay/.t3/projects/adlc/src/host.ts:280)), and related imports/token/identity checks (13).
Replace these mechanisms; do not retain them as additional security layers. Reviewer independence becomes explicitly
advisory on both hosts; preserve substantive review checks. Put the verifier in a small layer-2 approval module;
stages/land call it down-layer. An implementation ADR must update DESIGN, module allocations and affected tests.
Templates/config/prose are additional reviewed changes; no runtime cap increase, minification or code hidden in YAML.
Git/OpenSSH signing works independently of Codex/Claude hooks; Windows needs compatible Git and ssh-keygen, tested
with paths containing spaces. A separate signer machine/profile is required if the agent can read the human's files.
An unlocked ssh-agent/GPG agent accessible to the agent invalidates the premise, even without private-key extraction.
Blind signatures, compromised humans/CI/releases, admin bypass and hash breaks remain outside the guarantee.
Tag deletion causes denial of service; current-base key removal invalidates old approvals. No time-based revocation claim.
Other local commands such as drop/steal/env-force cannot be made privileged under the same OS principal by this design.
DESIGN §15 must call `ADLC_AGENT` and PreToolUse **accident guards only**: computed names bypass both; visible commits
and consistent session history prove no human identity. Only external signatures plus unavoidable CI authorize merging.

## Required proof before implementation sign-off
- N1: execute all 22 variants, including the 12 computed-name successes; without signatures, no accepted Brief or merge.
- N2: review/sign T, delete/rewrite/re-push the branch; approve, land and trusted CI reject T'; main stays unchanged.
- N3/F2: plumbing clear/re-add, whitespace, SHA and round forgery, and forged human trailers cannot repair signatures.
- Alter Brief/ticket/answers/tree/modes; substitute signer list, repo/key/purpose/base, unsigned tag or attacker key: reject.
- Valid approvals pass; rewritten commits with identical trees may pass only with the same signed context and base ancestry.
- Race head/base after CI, bypass direct merge, duplicate check name, PR-edited witness/keys and waiver labels: host blocks.
- Tag loss/rerun recovery, removed key, trusted signer unavailable, Windows signing/verification and both host flows.
- Run full suite, layers/budgets and hosted ruleset tests; mutation-remove each signature/tree/base check and prove failure.
Design only: no implementation, attack reproduction or hosted enforcement test was executed in this task.
