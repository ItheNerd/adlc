# ADR 0030: SSH-signed human approvals (R62)

Status: implemented and verified locally. Supersedes the authority claims in ADRs 0014,
0020, 0025 and 0029; their substantive review and consistency checks remain.

## Contract

R62 replaces inferred human identity with detached SSH-signed annotated tags. Discovery names are
`adlc/<key>/brief/<sha256 hex>` and `adlc/merge/<tree>`. The canonical message is Sol's array, with one LF:
`["adlc-approval-v1",repositoryId,key,purpose,baseOid,treeOid,briefDigest,ticketRevision,answerDigest]`.
All fields are strings; hashes use the existing CRLF-normalized SHA-256 convention. The signed tag's
own `tag` header must equal its discovery name, its target must be a commit, and its actual tree and
snapshot must agree with the signed context. A Brief signature authorizes its digest and ticket
revision through subsequent implementation. A merge signature authorizes every tracked byte and mode.
An equal tree may reuse a merge approval only with the same context and current base.

`approval.ts` at layer 3 is the sole verifier, shared by lifecycle, land and doctor --ci. It reads
`allowed_signers` only from the pinned base, writes an OS-temporary copy, explicitly pins SSH format,
ssh-keygen and full trust for git verify-tag, disables replacement objects, and removes the copy.
Fetch maps the approval namespace into pruned private refs, so local tags cannot shadow remote tags.
The base workflow fetches base and approval refs together and executes no PR code or package config.
Missing policy fails closed; labels, trailers, branch names and session SHA fields supply no identity.
Every PR needs a merge signature, including a PR deleting its sessions. The human gate array migrates to human.gates; old arrays are rejected. `human: {unsigned: true}` explicitly selects the accident-guard profile.

Approve prints the candidate head/tree, Brief and disposition, and stat against the reviewed commit.
It requires terminal stdin and typed yes. Brief candidates are signed before their state is published;
merge signing makes no later branch writes. Approval answers use -m or --input FILE; stdin is
reserved for typed confirmation, so --input - is refused before any reading or signing. Git signs using the private file in base human.key with
SSH_AUTH_SOCK removed. A tag push does not rerun an existing PR check: rerun the base witness, then land.
Unsigned mode has terminal confirmation only and cannot prove identity to CI.

## Deletion and budget

Delete the shell text normalization/wrapper engine, parsed-history writer inference, reviewer nonce
issuance/consumption and hook rewriting, trailer/label authority, and redundant local hook identity
audits. Reviewer independence is advisory on both hosts; substantive findings and freshness still gate.
The loose-object hook optimization is replaced by ordinary Git reads. The doctor capability probe is
an inert signed test object with a public test key, never an approval signer or a private key.
After formatting, runtime source totals 5,199 nonblank lines against the starting 5,199: net zero.
Module caps are remeasured and rounded up to ten under this ADR; the total ceiling stays 5,200.

## Residuals and setup

Keys, human signing sessions, trusted CLI/Git binaries and admin tokens must be outside agent access.
TTYs are forgeable; a signature cannot prove that a human read a diff. Require the base witness with an
empty ruleset bypass list; use a required-workflow ruleset to prevent same-named check substitution.
Strict up-to-date checks, squash/merge only, and no merge queue preserve the approved final tree.
Real hosted ruleset enforcement and cross-platform conformance need separate verification.

Generate a passphrase-protected key in the human profile, never ssh-add it. Put each public key on
its own `email namespaces="git" ssh-ed25519 ...` line in base `.adlc/allowed_signers`, under
protect.paths. Publish `human: {key: ~/.ssh/adlc_approve, gates: [merge]}` and a stable
approval_repository, then run doctor. Windows uses Git for Windows and OpenSSH; private paths may
contain spaces. Adding a teammate changes only the protected base signer list (and their local key).

## Evidence

Red first: the two initial packed-CLI tests failed because an unsigned tree passed CI and piped
approve merged it. The complete 73-file run plus isolated repairs and timing reruns account for 961 passed tests
and one deliberate skip, with no unresolved failure. Contributor checks and final packed smoke passed. The test-only terminal driver simulates typed confirmation; it is not an
environment-variable or config bypass in the shipped CLI. Real terminal confirmation is checked
separately in the hand run.

## Independent review and hand reproductions

A separate GPT-6 Astra agent reviewed the diff read-only; see
[the review](../reviews/r62-independent.md). Its two majors were fixed with observed red/green
packed-CLI regressions: terminal stdin conflict, and signed deletion of old sessions. No open
blocker or major remains by inspection. All seven signed-approval tests subsequently passed,
including the 22 N1 shell/Node/PowerShell variants and CI rerun after publishing the merge tag.

Hand runs used the installed tarball CLI, real Git 2.54/OpenSSH and ephemeral Ed25519 keys in
retained Windows temporary repositories. GitHub was stubbed; pushes targeted only local bare
repositories. Automatic Git maintenance/fsmonitor was disabled for the fixtures. No actual
repository remote was pushed. Two real Windows PTYs accepted typed yes: unsigned merge and a
signed Brief (the latter with a deliberately invalid inherited SSH_AUTH_SOCK).

| Reproduction | Observed result |
| --- | --- |
| N1: env $(printf 'ADLC\x5fAGENT=0'), sh -c env -u computed parameter, PowerShell computed environment name | Each exited 8 approve.human without a terminal; HEAD unchanged; no tag for the new Brief digest d25175ec26328ab7c5723c7a05c02c5d9cd6d190a88cfc6c1081781073df1f3d. |
| N2: git filter-branch -f --tree-filter 'cp x.ts src/app.ts' origin/main..HEAD; delete branch; re-push HEAD | No tag for tree aecda793b00033065b99e8c6892df2a6d245692a; doctor --ci exited 3 with the signed-approval gap; land refused land.verify (the first hand run refused land.head-moved); non-TTY approve refused approve.human; main unchanged, zero merges. |
| N3: hash-object -w, update-index --cacheinfo, write-tree, commit-tree twice, push C2; remove/re-add verify and round+100 with UNREVIEWED product | No tag for tree ad537f31ec56f684be15d5f8e4f5fb104205f0b7; doctor --ci exited 3 with the signed-approval gap; land refused land.verify; non-TTY approve refused approve.human; main unchanged, zero merges. |

For N2/N3 a valid old-tree signature remained present: rejection was not just the absence of all
approvals. CI checks the new exact tree independently of freshness/gate refusals in land.
The hand runner and JSON evidence are retained under the OS temporary directory as
adlc-r62-hands.mjs and adlc-r62-hand-results.json; the fixture manifest is adlc-r62-manual.json.
No private key is committed. The shipped capability probe carries only its public test key and an
inert signature; its temporary object directory leaves git fsck clean.

A real Windows PTY also refused approve --input - immediately with usage.args and NEXT -m,
without consuming stdin or opening a confirmation prompt.

## Hook startup dependency boundary

The unchanged 300 ms hook check exposed insufficient startup margin after replacing the old
loose-object optimization with native Git. A 20-sample diagnostic measured median empty Node
startup 111 ms, native Git blob read 72 ms, and hook execution 324 ms; a CPU profile showed module
compilation on the hook path. Image decoders were imported through contracts even for shell hooks.
Move realImage and its PNG/JPEG imports beside session evidence handling, after the CLI's hook
bootstrap boundary. It is synchronous and byte-for-byte unchanged: SHA-256
38a848a31a9d7438bf678450360082ae09bb7c395dabf4f03582e6fe8e9a32c2.
Only its caller and existing unit-test import change. Contracts shrinks to a 410-line cap; session
gets a 320-line cap for the transferred responsibility. Total runtime source remains 5,199.
The 12 image/unit tests and all 330 fast-lane checks passed. The two hook timing files passed all
four tests at the existing limits, with a successful 20-run pre-tool median of 286 ms (existing
retry policy used). No timing assertion, timeout, or fixture deadline was relaxed.
Independent review confirmed identical decoding limits/options, valid layers and no new dependency.

After final contributor checks, N1 (three variants), N2 and N3 were repeated with the final
installed tarball under adlc-packed-VxzN7k. Results remained blocked: no new approval signature,
CI approval gap for both rewrite trees, unchanged main and zero merges. The final JSON evidence
and CLI path are retained in adlc-r62-hand-results.json and adlc-r62-manual.json.

While verification ran, bootstrap advanced from f25caee to ef41264 through documentation-only
commits (wiki, benchmark results, research and ADR 0031). Their source tree is unchanged from
the assigned baseline. R62 preserves those incoming commits and is committed on top of ef41264.

## Final verification ledger

Implementation commit: 4ddab11635727e12133be4336a1b9e7df00a4c9e. Windows, Node 26.13.1, Git 2.54.0.windows.1.
Every command ran in the foreground and was awaited through completion; no repository remote was
pushed. The complete run covered 73 files / 962 tests: initially 949 passed, 12 failed and one skipped.
Two failures were corrected compatibility expectations/behavior (the removed local-hook identity
audit, and explicit unsigned human approval without an unattended witness). Six deadline failures,
one delayed stub startup and three timing failures were resolved by isolated reruns; thresholds and
fixture deadlines remain unchanged. An additional overlapping crypto rerun timed out in five cases;
all seven crypto cases subsequently passed in the isolated file group.

| Check | Observed final result |
| --- | --- |
| npm run check; npm run lint; npm run fmt -- --check; npm run typecheck | All passed on the final implementation. |
| npm test -- --maxWorkers=3, then isolated file groups | Case-level audit: 961 passed, one deliberate live-GitHub skip, zero unresolved failures; all 73 current files accounted for. |
| Isolated failed-case and crypto group, --maxWorkers=1 --maxConcurrency=1 | 15 executed tests passed across five files; filtered-out cases retain their complete-run results. |
| Repaired onboarding file | All seven tests passed. |
| Final hook timing files | All four passed unchanged bounds; successful pre-tool median 286 ms, single-call post/pre 287 ms. Existing retries were used. |
| Final image validator / packed image-evidence path | 12 unit tests and the packed CI cite-resolution test passed after the dependency move. |
| npm run test:fast | 330 passed, including budgets, imports, standards and acceptance-id coverage. |
| npm run build; npm run pack; npm run smoke:packed-bin | All passed; installed bin, LF shebang, zero install-time dependencies, fresh init/ticket/start/next. |
| Final packed hand repetitions | N1 x3 exited 8; N2/N3 had no matching tree tag, CI exited 3, main unchanged and zero merges. |
| Runtime source | 5,199 vs 5,199 at f25caee; net zero, below the unchanged 5,200 ceiling. |

The case audit overlays only executed results from reruns; filter-induced skips do not overwrite
complete-run passes. Artifacts are retained outside dist (build cleans dist), under the OS temp dir:
adlc-r62-full-final.json, adlc-r62-onboarding-final.json, adlc-r62-serial-final.json,
adlc-r62-perf-imports-final.json, adlc-r62-images-final.json and adlc-r62-matrix-final.json.
The final packed smoke log is adlc-r62-smoke-final.log; startup diagnostics are under adlc-r62-debug.
The tarball shasum reported by npm is 63b927519f37b0f04f427c7fc066d927c7582374.

Not verified: real hosted required-workflow provenance/empty bypass lists, actual encrypted-key
prompt and OS key isolation, live Claude/Codex hook invocation, Node 24, Linux and macOS.
