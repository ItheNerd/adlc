# ADR 0033: R62 hardening and the permanent baseline check

Status: implemented; validation recorded below. R62 and R65 govern this change.

## Contract

- R62-A: `pull_request_target` includes `edited`. Both workflow bootstrap and
  `doctor --ci` read the current base; the latter fetches base/approval refs and refuses
  offline verification. The hosted doctor receives a transient read-only fetch header,
  because checkout does not persist credentials. No PR code is executed.
- Signed protection requires a workflow rule for this repository id, explicit
  `refs/heads/<base>`, and `.github/workflows/adlc.yml`. Doctor also verifies that
  this protected base workflow runs `doctor --ci` on retarget, while project checks
  remain discoverable in their separate pull-request workflow. A name or GitHub
  Actions app id alone cannot distinguish an agent-created workflow. Missing binding
  is a gap; an unreadable binding is a precise doctor warning and refuses agent merge.
  The administrator still owns no-bypass rulesets, workflow protection, strict checks
  and retarget/merge race enforcement. Real GitHub conformance remains unverified.
  Numeric repository identity comes from REST (not an unsupported `gh repo view` field).
  API shape: [GitHub branch rules](https://docs.github.com/en/rest/repos/rules#get-rules-for-a-branch).
- R62-B/S2: local doctor refuses missing, malformed or unencrypted configured private
  keys. NEXT creates a missing key or adds a passphrase to the configured file.
  The empty-passphrase probe reads the private file, never signs. `init` generates no
  key. README requires an interactive nonempty passphrase; key and passphrase must
  remain outside agent access. Agent-only machines use `doctor --ci`.
- R62-S1: CI verification is deliberately excluded from the cached-read promise.
  Fetch prunes private approval refs and replaces poisoned local tracking refs.
- R62-S3: missing approval tags produce plain detail and `adlc status` when no
  session key exists. Empty diffs and deleted sessions still require merge approval.
- R62-C/D: the confirmation shows Answers, which the merge signature covers.
  Socket removal is hygiene; Windows OpenSSH agent-service behavior is not assumed.
- The duplicate non-hosted GitHub warning is removed by composing the two local
  hosted checks. The case-insensitive `GH pr merge 1` courtesy-deny row is restored.

## Baseline, budget and isolation

Merge `test/baseline-trace` at d8e2382 without weakening its checker; add it to
`test:fast`. TRACE retains all dispositions and original evidence and adds real
signed-approval, usage-provider, wave-driver, browser-verifier and batched-submission
evidence where those capabilities support an existing baseline requirement.
Runnable examples do not upgrade judgement instructions into observed agent behavior.

Policy text, signing options and fixed appended-file entries move to shipped JSON.
Shell quoting lives in the pure contracts layer. Local doctor checks share their hosted
probe; optional env-file reads retain empty-file precedence and non-ENOENT failures.
The total runtime ceiling remains 5,350. Measured module ceilings change only setup
540 → 530 and tracker/github 240 → 250; other ceilings remain unchanged.

All key, signing and git-config commands use a new scratch HOME, USERPROFILE and GIT_CONFIG_GLOBAL. Test global
setup creates another isolated home before workers start, retaining core.autocrlf=false
so the Windows system default cannot turn fixture checkouts into CRLF. Fresh-home
fixtures use the existing gitEnv helper for the same defaults. Both key-generating paths
(the keypair helper and README harness) additionally select temporary homes; no key
or global git configuration is written in the real user profile. The README harness
uses a test-only passphrase and pipes it to the test terminal driver.

## Verification

Observed red before green: retarget trigger, same-name/wrong-repository/wrong-ref/
wrong-path binding, key passphrase/existence, poisoned tracking refs, empty-diff NEXT,
Answers prompt and unreadable-binding warning. The protected witness test also checks
that explicitly named project CI remains discoverable in a separate workflow.

- Runtime source: **5,348 / 5,350** nonblank lines (starting 5,344).
- Fast lane: **385 passed in 8.25 seconds**, including the unchanged 49-case baseline checker.
- Full suite (one run, Node 26.13.1 / Windows): **1,031 passed, 12 failed, 1 live-GitHub
  skip; 2,078.00 seconds**. The original full run remains reported as failed.
- All **12** failed cases then passed in **419.98 seconds**, with one file at a time
  (`--maxWorkers=1 --maxConcurrency=1`) and the original timeout limits. Five were
  load timeouts (three full flows, UI citation, and the 22-variant N1 check). Four
  exposed lost LF defaults in isolated test homes (formatting, identity, YAML reordering,
  ticket frontmatter). The other three were the obsolete classic-protection NEXT,
  an indexed second doctor check, and a CI fixture without a fetchable origin.
  Fixtures now retain LF defaults, exercise the composed check with real protection
  metadata, and publish CI metadata changes to a local bare origin. Assertions remain.
- Thus every non-skipped case has a passing observation: **1,043 unique tests**, one
  unchanged hosted-GitHub skip. No second full run was made (R65).
- Final `check`, `lint`, `typecheck`, `fmt -- --check`, `build`, `pack` and
  `smoke:packed-bin` all passed. The installed bin smoke completed init, ticket, start
  and next; it correctly reported the signed-key setup gap instead of generating a key.

The historical R65 120-mutant rerun is outside this fix pass; this change prunes no
test cases. Hosted GitHub, real interactive key setup and Linux/macOS are unverified.
