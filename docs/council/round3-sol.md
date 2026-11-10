# Round 3 — Sol: protocol breaker

Read the brief, binding director rulings, and all of DESIGN.md. Scope: Git/storage, ownership, recovery, integration, environments, Windows. R6/R7/R9/R16/R20 remain binding; the fixes below refine their implementations rather than replace them.

## Findings table

| ID | Severity | Failure | Reproduction |
|---|---|---|---|
| P1 | blocker | Clean worktree removal deletes ignored retained data | Real Git, Windows |
| P2 | blocker | Concurrent commit lets a passing proof certify untested code | Real Git + delayed check |
| P3 | major | State-only commits publish unrelated staged files | Real Git |
| P4 | major | PR receipts and approval waits move the exact head being checked | Git head sequence; no GitHub CLI implementation exists |
| P5 | major | Universal ownership guard forbids take and approval from another clone | Spec execution trace |
| P6 | major | Failed handoff leaves a released local claim; resume can publish it then report ownership | Spec execution trace |
| P7 | major | Ticket retries never repair divergence; shared worktree writers consume one another's index | Two clones + shared-index interleaving |
| P8 | major | Split spans refs/services without an idempotent recovery rule | Crash injection on paper |
| P9 | major | Land changes the candidate after its final proof/review | Real clean merge + freshness predicate |
| P10 | major | Squash plus source-branch deletion loses the permanent attempt log | Bare remote + transport clone |
| P11 | major | Compose project names collide across independent repositories | Deterministic name derivation; Docker not run |
| P12 | major | A ten-minute timeout revokes a live local writer's lock | Spec execution trace |
| P13 | minor | Common directory is relative in one entry point, absolute in another | Real Git, Windows linked worktree |
| P14 | minor | Writable external roots still fail Git's Windows path limit | Real Git, Windows |

**Total: 2 blocker, 10 major, 2 minor.** No ADLC implementation was present to execute: “reproduced” means the underlying Git/OS behavior or specified predicate, not an end-to-end CLI result.

## Details

### P1 — Ignored databases are clean, not disposable
- **Spec:** §8, lines 479–480: “remove the worktree only if it is clean **and** the local branch equals the remote branch”; “Volumes and databases are never deleted by adlc.”
- **Sequence:** Commit `.gitignore` containing `local-data/`; create and push a session worktree; write `local-data/db.sqlite`. `git status --porcelain` is empty and local/remote tips match. `git worktree remove <path>` returns 0 and deletes the database. `.worktreeinclude` copies and other ignored retained files share this fate. The configured stop hook need not delete anything.
- **Reproduced:** Yes, Windows; both advertised removal predicates true, database absent afterward. This is actual loss, not merely a missing safety message.
- **Smallest fix:** Make `env down` stop compute and retain the directory by default. Removal requires an explicit disposable-file allowlist; any other ignored/untracked content refuses removal. Do not use `--force` or a recursive-delete fallback. Keep the receipt until successful removal. This preserves R20 without inventing data classification.

### P2 — Proof samples the wrong HEAD after a concurrent build
- **Spec:** §3 line 189: “`proof` holds it only while writing its row”; §9 lines 500–504: “`sha: HEAD`” and “a row is fresh iff `git diff --name-only <row.sha> HEAD` ⊆ {session file}”.
- **Interleaving:** A starts a check against clean commit C and reads `product.txt=good`. B changes it to `bad`, commits D, and leaves the tree clean. A's check exits 0; A records current HEAD D, then commits the proof. D→HEAD changes only the session file, so the exact specified freshness test passes for code that was never checked.
- **Reproduced:** Yes. Delayed subprocess exited 0 after reading C; stored SHA was D; freshness diff was only `.adlc/sessions/t-3.md`; final product was `bad`.
- **Smallest fix:** Capture the tested SHA and clean state before spawning. At recording, under the write lock, require the same product tree and a clean index/worktree, then record the captured SHA. If either changed, classify the run as diagnostic. For a check that requires protection against transient edits too, run against an immutable scratch checkout; do not claim that before/after comparisons detect arbitrary transient filesystem changes.

### P3 — `git add` is selective; ordinary `git commit` is not
- **Spec:** §3 lines 138–140: “`git add` the session file only (plus paths the command owns); `git commit`”; §3 checkpoint alone specifies scope/secret scanning.
- **Sequence:** Builder stages `outside-scope.secret`; `wait` adds its session file and runs ordinary `git commit`. Both paths enter the state commit; `wait` publishes it. No checkpoint scope or secret scan ran. This is an ordinary pre-existing index, not a malicious hook bypass.
- **Reproduced:** Yes: the wait-style commit contained both the session file and `outside-scope.secret`.
- **Smallest fix:** Before every state-only commit, reject staged paths outside that command's owned set, without changing the user's index. Explicitly prohibit automatic publication of mixed product/state commits that have not passed checkpoint policy. Keep checkpoint as the product-commit path.

### P4 — Recording and waiting change the head that CI just witnessed
- **Spec:** §3 line 126: “every state change ends with a **commit**”; publish includes `land`/`approve`/`wait`. §9 steps 4–7: “Record `pr: {number, head}`”, check “that exact head”, then “`awaiting-human(merge)`”, then merge with “`--match-head-commit <pr.head>`”.
- **Sequence:** Publish candidate C; record `{number, head:C}` in commit R. If R is unpublished, the next sync publishes it; if published immediately, PR HEAD is already R. Write the human wait in W. CI success for C is not success for R/W, and stored `pr.head:C` no longer matches the PR. Updating the embedded head with another commit repeats the problem. Approval is another mandatory commit. A second `land --wait` also unconditionally reruns archive, whose idempotence is not specified.
- **Reproduced:** Git model: candidate C, receipt R and wait W are three distinct SHAs; stored receipt head differs from current HEAD. No claim about actual `gh` exit codes was tested.
- **Smallest fix:** Remove persisted `pr.head`; compute the merge pin from the live remote PR head after publishing all pending state. Publish merge-wait/approval state before the final CI check, then check and pin that same head without another pre-merge session mutation. Make land re-entry skip a completed archive (or require an idempotent archive). No merge lock is needed.

### P5 — The common commit guard rejects legitimate ownership transitions
- **Spec:** §3 lines 138–140: “re-read the file; refuse unless `claim.holder` is this clone”; take step 3: “Holder null → commit on the remote tip”; M2 explicitly requires “`approve.from-other-clone-fast-forwards-holder`”.
- **Sequence:** A handoffs, publishing holder null. B takes: the shared commit primitive rereads holder null and refuses. With an active A-owned session awaiting approval, a human in B also fails the same guard; generic sync-in classifies another holder as claim lost. Changing the YAML in memory first does not satisfy a guard that rereads the existing file.
- **Reproduced:** No CLI exists; direct contradiction between the universal precondition and these command paths.
- **Smallest fix:** State explicit exceptions: take validates the expected remote tip/old claim and commits its ownership transition; human approval may preserve another holder and epoch. Ordinary writes retain the strict holder guard. Define no ordinary sync-in/claim-lost shortcut for these two paths. This implements R7, not a replacement fencing mechanism.

### P6 — Handoff recovery can resume a clone that just released itself
- **Spec:** §3 handoff: “`claim.holder: null` ... commit → publish (must succeed; offline = exit 7 and nothing is released)”; take step 2: “Holder is this clone → sync-in, attach worktree, print `next`”. Sync-in publishes local-ahead commits first.
- **Interleaving:** A commits release L; push fails before acceptance. Remote still names A, local L names null. A runs `take`: step 2 chooses the “mine” path from the remote file, then sync-in publishes L. It attaches and prints continuation even though the authoritative claim is now null. If the original push was accepted but its acknowledgement lost, “nothing is released” was already false. Ordinary offline proof also encounters a local null-holder guard after a failed release.
- **Reproduced:** Spec trace only; the Git commit-before-push state is real, but no ADLC recovery command exists yet.
- **Smallest fix:** After sync/publish, reread and reclassify ownership before returning from take. Treat release push failure as pending/unknown release, not “nothing released”; print `take` or handoff retry as appropriate. Refuse a known-offline handoff before writing its release commit. Never roll back an ambiguously accepted remote release.

### P7 — Ticket retry needs replay and a tracker-wide lock
- **Spec:** §2 line 39: “Every ticket write, non-force; on rejection fetch, renumber, retry ×3”; §3 local locks are `<common>/adlc/lock/<key>`. All tickets use one managed worktree/index.
- **Sequence A:** Clones A/B create t-2 from common parent O. A pushes. B's push rejects. B fetches, renames t-2→t-3 and commits, but its history still descends through losing B2, not winning A2. All three retries remain non-fast-forward. Merging first produces an add/add conflict at t-2.
- **Sequence B:** Same clone: writer A stages t-2; writer B stages t-3 and commits. B commits both tickets; A's commit then has nothing to commit. Per-ticket/session locks do not serialize their common index. A rejection during `edit t-12` must also never renumber an existing identity.
- **Reproduced:** Both. Renumber retry exited 1 non-fast-forward; shared-index B commit contained t-2 and t-3, A commit exited 1.
- **Smallest fix:** One clone-local tickets lock around fetch→apply→commit→push. On cross-clone rejection, preserve the pending request, rebuild it on the fetched tip, and retry; renumber only new tickets. Existing-ticket edits retain the key and refuse conflicting revisions. Reconcile lost acknowledgements before replay. R9's branch/worktree stays intact.

### P8 — Split has no recoverable transaction boundary
- **Spec:** §4 lines 231–234: “creates child tickets ... adds them to the parent's `blocked_by`, sets parent `state: blocked`”. §3 publishes split; tracker and session live on separate branches, or GitHub plus Git.
- **Interleaving:** Create and publish child C1; kill before C2 or parent/session update. Parent remains running and can advance; rerunning split creates another C1. Alternatively publish all tracker edits, lose session push: children exist but `next` lacks the promised session-side children wait. Normal sync-in repairs only the session ref, not missing tracker operations.
- **Reproduced:** No; crash schedule on the specified independent durable writes.
- **Smallest fix:** Make split one idempotent operation per parent: retries discover and return existing children. For markdown, write children and parent blockers in one tickets-branch commit. Derive/reconcile the parent session's children wait from those durable blockers on next/split retry. GitHub needs an equivalent durable parent/operation marker and reconciliation after each issue creation; do not pretend Git can transact its API calls.

### P9 — Integrating a moving base invalidates verification without reopening it
- **Spec:** §4 verify requires “review at current candidate”; §9 freshness says “Any product change invalidates every row”. Land first checks “Verify gate passed”, then archives and merges the base, then goes straight to publish/CI.
- **Sequence:** Feature C is reviewed and proved. Main changes a policy module; merging it into C is conflict-free, producing M with a different product tree. C→M includes that policy path, so every local row is stale and the review is not at M. Land never reevaluates either invariant. A green required CI subset cannot manufacture the missing remote-host check or renewed review; strict up-to-date protection only ensures integration happened.
- **Reproduced:** Real disjoint routes/policy changes merged cleanly with exit 0; reviewed SHA and merged SHA differed. The supplied freshness predicate rejects the old rows. This proves stale evidence, not that every clean merge is buggy.
- **Smallest fix:** Archive/integrate before final verification. A product-changing base merge must reenter verify for the resulting candidate; retain the explicit archive-only review exception if desired, but define its proof freshness treatment. Then publish/check/pin the final candidate as P4 requires. Keep R16's host merge protection and non-force fallback.

### P10 — Squash can preserve the file while losing its history
- **Spec:** §2: “git history is the attempt log”; default-branch file is “the permanent record”. §6 defaults `land.method: squash`; only evidence tickets explicitly say “The branch is kept as the record.”
- **Sequence:** Commit human approval A and later attempts on `adlc/t-6`; squash into main; host automatically deletes the merged branch. A transport clone gets the final session file but cannot resolve A or earlier failed proof/review commits. Earlier rows have already been overwritten in the final file. Approval/attempt auditability cannot be recovered from that permanent file alone.
- **Reproduced:** Yes, bare remote and `git clone --no-local`: session file present, `git cat-file -e <approval-sha>` failed. A first ordinary local clone copied unreachable objects too; the transport clone removed that false reassurance.
- **Smallest fix:** Explicitly retain every session branch, including change tickets, and require auto-delete to be disabled or deletion protection for these refs. Never clean the source branch during environment cleanup. No new ledger/store is needed. If branch retention cannot be guaranteed, the claim that the default-branch file preserves the attempt log must be withdrawn.

### P11 — Port isolation does not isolate a Docker Compose project
- **Spec:** §8 lines 472–475: hash `repo + key`, bind-check ports, and set “`COMPOSE_PROJECT_NAME=<repo>-<key>`”. R20 deliberately cuts a machine-wide registry.
- **Sequence:** Independent repositories `client-a/app` and `client-b/app`, with different origins, both have t-1 on one Docker daemon. Both get `app-t-1`. Port scanning may move the second block, but `docker compose up` still targets the first project's named services/networks/volumes; `down` can stop the other session. A port bind check cannot detect namespace ownership.
- **Reproduced:** Deterministic equal-name construction; Docker was not started. This is not the acknowledged bind check TOCTOU race.
- **Smallest fix:** Append a short hash of the canonical local Git common directory to the sanitized Compose project name, keeping it stable for that clone/key. Put that exact name in the receipt and use it for stop. Hashing local identity needs no registry and preserves R20.

### P12 — Age is not evidence that the local writer died
- **Spec:** §3 lines 138–139: local O_EXCL lock is “stale if the pid is dead or the file is >10 min old”.
- **Interleaving:** A obtains the lock and blocks in an existing chained pre-commit hook, or Windows suspends it, for eleven minutes. A is still alive. B deletes the “stale” lock and enters. A resumes: two writers now operate on the same state/index. When A releases by pathname it can also remove B's replacement lock.
- **Reproduced:** Spec trace only; no eleven-minute wait or ADLC lock implementation was run. Existing-hook chaining is explicitly required by §7.
- **Smallest fix:** Remove age-based eviction. Reclaim only when PID plus recorded process start identity proves the owner dead; if liveness cannot be established, refuse with a recovery command. Release only a lock bearing the releasing owner's token. This is local mutual exclusion, not a new TTL claim scheme.

### P13 — Normalize the Git common directory before changing cwd
- **Spec:** §1 line 32: “`<common>` = `git rev-parse --git-common-dir`”; §2 uses it for identity, locks, hooks and managed tickets worktree.
- **Sequence:** In the primary root, Git returns `.git`. In its external linked worktree it returns the absolute primary `.git` path. Cache the first raw string, then spawn a filesystem operation with worktree cwd: `.git/adlc/...` now treats the worktree's `.git` *file* as a directory. Path-based lock/identity keys can also differ for the same common directory.
- **Reproduced:** Yes, Windows Git 2.54: primary `.git`, linked absolute `C:/.../a/.git`.
- **Smallest fix:** Define `<common>` as `git rev-parse --path-format=absolute --git-common-dir`, canonicalized once before cwd changes. Resolve relative `env.root` from the canonical repository root, not the command's current subdirectory. Use argv paths without shell interpolation.

### P14 — Outside and writable does not mean Git can address it on Windows
- **Spec:** §10 doctor #16 checks only “`env.root` resolves outside the repo and is writable”; M5 tests “`env.windows-path-with-spaces`”.
- **Sequence:** A long external root plus nested source paths is writable through Node/Python, but ordinary Git for Windows with `core.longpaths=false` cannot add those paths. The same generated ticket/worktree nesting consumes additional path budget. Failure can occur after worktree/receipt creation rather than at environment admission.
- **Reproduced:** Yes: a 322-character source path could be created; `git -c core.longpaths=false add -- <relative-path>` exited 128 with “Filename too long”.
- **Smallest fix:** Add a Windows doctor diagnostic for long-path support and the chosen root; recommend a short root and `core.longpaths` where needed. Add a packed-CLI fixture with a long root as well as spaces. Preserve the receipt/worktree on failed setup. Do not claim all child tools support long paths merely because Git does.

## Experiment evidence

Scripts and disposable repos were created only under the authorized scratchpad. Main harness: `experiments.py`; supplemental Windows/merge checks: `supplement.py`. Main results: `protocol-geoobyxa/results.json` under:

`C:\Users\Jay\AppData\Local\Temp\claude\a36aa472041430e5\bcb3ccc5-b74e-41c5-9091-612d5be5ff7e\scratchpad\grill-sol\`

Git 2.54.0.windows.1; Python 3.14.7; Node 26.13.0. All “remotes” were fresh local bare repositories. No network service, existing database, existing worktree, or repo source was changed. The squash transport-clone correction is recorded in `results.json`; the supplemental script prints its results. Experiments remain available for inspection.

## Sections that survived attack

- **§3 / R7:** Expected-absent branch creation rejected the competing clone (winner exit 0, loser 1). A higher-epoch sibling push succeeded; the stale holder's ordinary push rejected. Branch-per-session CAS is a sound primitive when the ownership checks precede writes; no TTL lease or custom server is required.
- **§3 lost acknowledgement classification:** Remote-tip equality is sufficient to recognize an already accepted immutable commit. Keeping unpushed commits and parking divergent histories preserves committed work; dirty/ignored filesystem contents still need P1's separate treatment.
- **§3 / R7:** Explicit human steal rather than age-based ownership transfer avoids cross-machine clock assumptions. P12 concerns the separate local mutex timeout.
- **§9 / R16:** Matching the final head plus host merge queue/up-to-date enforcement addresses moving-base admission; the no-gh non-force push rejects a genuinely diverged base. P4/P9 fix preparation of the candidate, not those primitives.
- **§8 / R20:** External worktrees, argv hooks, local receipts, and bind checks are adequate building blocks. I do not demand a port registry, cloud provisioning, a Windows remote shell, or stronger guarantees than the acknowledged port check-then-use limit.
- **Windows / R3:** Keeping cross-spawn and the packed-bin/`.cmd` spike is the correct explicit compatibility boundary. No evidence justifies replacing them. CRLF-sensitive brief normalization and Windows file-lock failure handling still require implementation tests; they are not promoted to findings without a concrete specified failure.

**Verdict: build after fixes.** The chosen Git primitives survive; cleanup, evidence attribution, mutation ordering, and retry semantics need correction before implementation freezes them.
