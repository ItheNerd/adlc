# R62 adversarial review: signed approvals (Spark)

Reviewer: Spark (adversarial; lenses Opus did not cover). Target: 976231b (R62, by Sol), diff
ef41264..976231b. Clone: scratchpad r62-spark/r62 at 976231b, `npm ci --ignore-scripts`, build OK.
Probes: `test/zz-spark-probe.test.ts` in the scratch clone only (not shipped, not in this checkout),
plus hand runs against local bare repos with the built CLI. No real remote touched. No subagents
(per brief; single-model — the doubt skill's cross-model CLI step is skipped on the same ground).
Opus covered N1–N3 + CI retargeting ([r62-opus.md](r62-opus.md)); not repeated here.

## Verdict

**Sign off with minors.** The authority model held against every vector I tried except a local-only
false green (R62-S1). Test removal is R65-compliant with one process gap. Real-team setup works
literally, with two usability holes to close (R62-S2, R62-S3).

## Part 1 — test removal (R65 compliance): COMPLIANT

Method: full `git diff ef41264 976231b -- test` hunk-by-hunk; static case recount; every
mutation2.md "Killed by" checked against removed titles; every TRACE.yaml test id grepped at
976231b; fast lane re-run by me: **330/330 green** (budget/layers/guardrails/spec-sync).

Count: no test file deleted; 39 modified, `signed-approvals.test.ts` +7. Case delta: m3-hooks −34,
fix2-hooks precise-denies 65→7 (−58), mutation2-hooks deny 59→7 (−52) + shell-guard 21→5 (−16) +
5 whole tests → 1 (−4), other whole-test removals −5, +7 R62 = **−162 + 1 live-GitHub skip**,
reconciling ~1,122 → 961.

Never-prune categories intact: guardrail/budget/layer/spec-sync files untouched except
ADR-0030-authorized cap remeasurement (total still 5,200) and `approval: 3`; **all 47 TRACE.yaml
test ids present verbatim** (incl. `flow.ticket-to-landed`, `admission.risk-tag-shared-refused`);
`human-only.test.ts` untouched (CLI exit-8 enforcement kept); data-safety (env rm/link, writeAtomic,
claim fences) untouched; final-sol.md's 15 MET checks present (its 2 proposed signoff.* regressions
were never added at any commit — not an R62 removal).

Sole-killer check: no removed test kills a still-applicable mutant. All mutants killed only by
removed tests mutate code R62 deleted by explicit ruling (deny/normalisation/wrapper engine,
attest, trailer/label authority, history-walk, `local`/`commands` doctor checks). Surviving-behavior
mutants keep killers, verified by reading the kept tests: C21 via guides-unit:432, H48 via
fix2-hooks:194-196, L62 via m4-ci:40, L06/L07 property via land.verified-binds, L36 via
mutation2-land each-rows, R06/R07/R11/R12/R15-R17 rows unchanged; brief/trailer authority replaced
by R62.brief-N1 + tree binding; repointed SHAs by R62.N2-N3 + F9.

Accepted cuts (no restore): multiline/quoted/pathed/wrapped denies, push-target guards,
sed-perl/Copy-Item writes, `.git/` shell-write guard, protect.commands doctor-shape warnings,
local-settings row, commit --no-verify/update-ref/worktree/ADLC_* denies incl. M2-D1/D2 mechanics.
`hook.is-an-accident-guard` pins the demotion (exit 0 now).

## Part 2 — forgery / terminal-yes / unsigned-mode / Windows usability

### Forging authority with a non-base key — HELD, except local doctor --ci (R62-S1)

- `git -c` beats `GIT_CONFIG_*` env (one-liner) and local git config (probe), so env/config cannot
  override the pinned signers file, program, format or trust level. Probe
  `spark.evil-config-cannot-promote-an-untrusted-key` passes all five sub-cases (evil env both
  directions, local config, worktree-only signers).
- `loadConfig` reads `origin/<branch>` ONLY: a committed+pushed unsigned flip with emptied gates on
  `adlc/t-1` is a complete no-op (probe passes; no `Unsigned approvals` anywhere, CI gaps, land
  refuses, zero merges). Downgrade requires changing base itself.
- R62-S1 (minor, reproduced): local `doctor --ci` never fetches (bootstrap path skips loadConfig),
  so fully-poisoned local refs (evil origin/main + agent brief+merge tags, nothing pushed) yield a
  LOCAL exit-0. Real CI is safe (fresh checkout + explicit base/approval fetch in the template) and
  `land`/`approve` refetch through cli main (probe: land refuses the same poison). The hook no
  longer denies update-ref and worktrees share the common dir, so an agent can plant the poison;
  converting it to a merge still needs an admin bypass of the red witness.

### Terminal-yes without a human — forgeable; passphrase is a SECRET, not presence

- `winpty` exists but refuses headless (`stdin is not a tty`); `script`/`expect`/ConPTY modules
  absent. The practical vector is in-process preload (Opus demo + shipped `terminal.mjs`, 10 lines).
- Decisive: `'pass' | git tag -s` with NO tty and SSH_AUTH_SOCK removed SUCCEEDS and verifies
  (`Good "git" signature`), with both Win32-OpenSSH and Git's ssh-keygen. An agent that KNOWS the
  passphrase signs fully headless (preload + piped stdin). Empty stdin fails with
  `Enter passphrase for ...` on stderr (128): the prompt DOES appear with the socket removed, and
  an agent without the passphrase is stopped cold.
- R62-D pushed further than Opus: with the encrypted test key LOADED in the running Windows
  ssh-agent and SSH_AUTH_SOCK removed, `tag -s -f <file>` STILL prompted and failed (128).
  `ssh-keygen -Y sign -f` never consults the agent (Win32-OpenSSH 9.5p2), so pipe fallback cannot
  silently sign file-key approvals; socket removal is inert hardening, "never ssh-add it" is
  hygiene. (Test key removed from the agent after; user's own 2 keys untouched.) Residual stands,
  sharpened: key+passphrase secrecy = everything.

### Windows usability — works literally, two holes (R62-S2, R62-S3)

Followed README §2 literally (Git Bash + PowerShell paths, sandbox HOME): init → keygen → signer
line → publish → `doctor --fix` reaches honest gaps (no package.json checks; adlc off PATH).
Git-signed tags verify under Win32 ssh-keygen and vice versa.

- R62-S2 (minor, reproduced): the literal `ssh-keygen -t ed25519 -f ...` (no `-N`) run headless
  with Git's ssh-keygen silently mints an UNENCRYPTED key (verified: `-y` prints with no/wrong
  passphrase); Win32's instead hangs on its prompt (loud, not silent). Nothing detects it:
  `checkSigning` checks neither encryption (Opus R62-B) nor existence (proven: nonexistent
  `human.key` on base still rows green). Live impact: the `~/.ssh/adlc_approve` already on this
  machine (earlier setup) is unencrypted (read-only check; untouched).
- R62-S3 (minor, reproduced): fresh-repo `doctor --ci` gap reads
  `A valid signed approval is required: A git command failed: git rev-parse: fatal: Needed a
  single revision | adlc approve  (hours)` — git plumbing leaked, and pasting the fix
  (`adlc approve` + empty key) bounces to `key.invalid`. Other chains paste cleanly
  (`approve t-9` → `start t-9` → `status`; `land t-9` likewise). Nit: `GitHub checks skipped`
  warning prints twice.

## Findings

| ID | Sev | Reproduction | Smallest fix |
|---|---|---|---|
| R65-P1 | minor/process | No 120-mutant re-run from final-sol.md and no `test-value.md` exist for the 162-case cut (checked ADR 0030, reviews/). | Run the re-run; record in `test-value.md`. Restore 1 row: add `'GH pr merge 1'` to `hook.courtesy-deny` to pin the regex `i` flag. Nothing else restores. |
| R62-S1 | minor | Probe `spark.local-doctor-ci-trusts-poisoned-tracking-refs` (scratch clone): evil origin/main + agent brief+merge tags as local-only refs → local `doctor --ci` exits 0; `land` refuses. Root: `doctor` uses `bootstrap`, which never fetches (setup.ts:165-172). | Fetch (or fail unknown when offline) at the top of doctor's ci bootstrap. Note tension: `reads.cached-no-fetch-no-write` may assert no-fetch for reads — may need ADR/test update. Alternative: compare tip against `ls-remote` and gap on mismatch. |
| R62-S2 | minor | Literal headless `ssh-keygen` (Git build) → unencrypted key, silent; `doctor` green with missing `human.key` (scratch repro above); live unencrypted `~/.ssh/adlc_approve` on this machine. | Implement Opus R62-B as warnings (missing file → warning "expected on agent-only machines"; `ssh-keygen -y -P ""` exit 0 → warning "no passphrase"), since agent machines must NOT carry the key; README: verify line + "treat the passphrase like the key". Fixture cost: many fixtures lack `human.key` and would gain a warning row. |
| R62-S3 | minor | Fresh repo `doctor --ci` (no sessions): detail leaks `git rev-parse: fatal`, fix `adlc approve ` (empty key) pastes to `key.invalid`. | Map missing-tag to plain detail ("no approval tag for this tree"); generic fix (e.g. `adlc status`) when key is empty. Keep requiring the tag (R62-R2 deleted-session case stays). |

## What held

Part 1: fast lane 330/330; all 47 TRACE ids; human-only CLI + data-safety tests; C21/H48/L62/L06-L07/L36 killers. Part 2: `-c`/env/config precedence; branch/worktree signers; unsigned flip no-op; land/approve refetch; passphrase stops unknown-passphrase agents; prompt appears sockless; agent never consulted for `-f` signing; cross-binary interop; README flow to honest gaps; refusal chains paste cleanly. R62-D relieved for signing (reword still nice).

## Overall verdict

Sign off with minors. No bug found that forges authority against base signers, merges without a
human signature, or removes a guardrail test without a stronger replacement. Close R62-S1/S2/S3 +
R65-P1 (re-run + 1 row) and this review's lenses are done. Not verified: real-GitHub rulesets
(Opus R62-A stands), other OpenSSH versions' agent behavior, sk/hardware keys, real-terminal
paste of terminal-bound NEXTs (headless here).
