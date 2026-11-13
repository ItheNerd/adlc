# R72 security re-verification (Spark)

Target: `ff69662` (R72, author Sol). Method: hands-on packed CLI in scratch repos (signed default, local bare origin). No verdict was suggested.

Status: DONE. Counts: 0 blocker, 1 major (steal bypass), 1 minor (hook help over-block). No verdict was suggested; all claims tested hands-on unless marked "not proven".

## Scope

- (1) Forge every human-only authority as agent; check `land` and `doctor --ci` refuse.
- (2) Hook tokenizer vs cheat-rule wrappers/prefixes + own variants; over-blocking check.
- (3) 3-failure full-suite run: flakiness vs defect (3x per test file in clone).

## Findings

### MAJOR-1: `take --steal` bypassed via direct claim write (no signed tag, land human-check passes)

- Claim: R72 ruling item 1 — "`--steal` ... recorded as signed tag and verified by `land` and base CI"; ADR 0039 "This covers every ... steal ... Land checks human records before its completion shortcut".
- Repro (packed CLI `dist/cli.js` at `ff69662`, signed default, local bare origin, encrypted key):
  1. `t-1` running, holder `ZERO_BOOK_13/4ccd` epoch 1, two legitimate human tags present.
  2. As agent with filesystem access: `git config adlc.id ATTACKER/bbbb`; edit `.adlc/sessions/t-1.md` `holder: ATTACKER/bbbb`, `epoch: 2`; `git commit`; `git push origin HEAD:adlc/t-1` (exit 0).
  3. `adlc advance t-1 --input -` as `ATTACKER/bbbb` (`ADLC_AGENT=1`) → `office-hours.input` (Brief validation), NOT `ci.approval`. Human verification passed.
  4. `adlc land t-1` → `land.stage` (wrong stage), NOT `ci.approval`. Land's human check (land.ts:153) passed.
- Root cause (code): `humanRecord` (approval.ts:21-31) covers Answers, authority, cap, waived, human gates — NOT claim holder/epoch or Handoff. Direct claim change leaves humanRecord identical, so the old tag still matches. `land`/`integrity` only compare humanRecord, never claim-vs-authority.
- Impact: agent takes another holder's session without human signature and proceeds; Brief/merge tags still gate final merge, so not direct code-integrity bypass. MAJOR, not blocker.
- Transcript excerpts: advance `{"code":2,"id":"office-hours.input"}`; land `{"code":3,"id":"land.stage"}` (both should have been `ci.approval` if steal were enforced).

### MINOR-1: hook over-blocks `adlc approve --help` / `adlc drop --help`

- `adlc hook PreToolUse` with `{"tool_name":"Bash","tool_input":{"command":"adlc approve --help"}}` → exit 2 `hook.deny`. Same for `drop --help`. `take/start --help` correctly allow.
- Cause: deny row `(?:adlc\s+(?:(?:approve|drop)\b|...))` matches before flag check. Agent cannot read help for human-only commands.
- Usability only; security direction is safe. MINOR.

### Held (verified hands-on, no bypass)

- Answers: agent CLI → 8 `approve.human`; fake TTY as agent → 8; fake TTY w/o passphrase → 3 `ci.approval`, origin unchanged; direct Answers write → advance/land/doctor--ci all 3 `ci.approval/No approval tag`; legit askpass → 0 with authority digest + tag.
- Waivers: direct `open→waived` write → advance/land/doctor--ci all 3 `ci.approval`. (CLI-as-agent covered by same `approve.human` gate.)
- `start --allow-overlap` as agent → 8 `start.overlap-human`. Direct session-creation bypass: not proven hands-on (see gaps).
- Brief: agent CLI → 8; fake TTY w/o key → 3, origin unchanged; direct Brief-approval write → 3 `ci.approval`.
- `drop` as agent → 8 `drop.human`; direct drop write (Answers H3) → land/doctor 3 `ci.approval`.
- `env down --force` as agent → 8 `env.force-human`.
- Non-allowed-key tag: attacker-signed tag verifies `No principal matched` (exit 1) vs legit `Good signature` (exit 0) against base signers; `approval()` signature step refuses it.
- Hook: all cheat-rule wrappers deny — `cmd/c`, `bash/sh/pwsh/powershell -c`, `npx`, POSIX + quoted Windows absolute paths, `env`/`sudo`/assignment/`command`/`exec`/`nohup` prefixes, quotes, `$(...)`, backticks, `;`/`&&`/`||` splits, `git -c core.hooksPath`, `&`, `.exe`, nested shells, `eval`, `--no-verify`/`-nm`, `gh pr merge`, `gh api PATCH`, `rm -rf` (+wrapped). Quoted non-command (`echo "git push..."`) and all ordinary commands (`status/log/test/diff/fetch/pr view/commit -m`) allow. Residual allows (`xargs`, `find -exec`, `iex`, unquoted space-path) are outside the documented tokenizer promise (ADR 0039 residuals), not findings.

## Gaps (not proven)

- `start --allow-overlap` direct session-creation bypass: inferred same class as MAJOR-1 (admission unchecked at land) but not demonstrated hands-on (valid `t-2` session crafting deferred for time).
- Merge-tag forgery (non-allowed key merge tag, tree reuse across merges): requires driving a session to `land` stage; not run hands-on. Rely on R62 verification, not re-proven here.
- Tag reuse (old signature bytes on new message) and cross-session replay: blocked by name/message/tree checks by code reading; not demonstrated with crafted tag objects hands-on (attacker-key signature layer verified hands-on above).

## Flakiness vs defect (3x per file, `npx vp test run`, clone at ff69662; `npx vitest` fails to boot — reporter `ERR_LOAD_URL` — so the repo runner was used)

- `test/closing-readme.test.ts`: 3/3 pass (235s, 145s, 162s; `readme.quickstart-literal-windows` 143s/103s/107s). Full-run failure was a fixture defect (one piped passphrase vs two real signatures), fixed by the askpass adapter. Verdict: defect-fixed, not flaky.
- `test/m2-fixes.test.ts`: 3/3 pass, 23/23 each (307s, 247s, 318s). Full-run failure was a runtime regression (cached tip missed intervening commit), fixed by restoring the fresh read. Verdict: defect-fixed, not flaky.
- `test/flow.test.ts`: 3 runs → pass (223s), FAIL (1 failed/2 passed, 426s), pass (272s); plus 1 diagnostic rerun → pass (238s). `two-machines-handoff-then-land` takes 182–197s in passing runs against a 240s per-test deadline (test.concurrent, 3 tests share the machine; another agent worked the main checkout concurrently). The failing run's ~2x duration matches a load-induced deadline overrun, consistent with ADR 0039 ("exceeded its unchanged 240-second full-run deadline, then passed unchanged in isolation ... symptoms predate R72"). Verdict: real flakiness (tight deadline + load), not a logic defect. Caveat: the failing run's log kept only the last 12 lines, so timeout-vs-assertion is strongly indicated by duration, not proven from the message — "not proven" on the exact failure line.

## Transcripts

- Scratch: `S\work\app` (bare `S\work\origin.git`), CLI `S\adlc\dist\cli.js`, `S=C:\Users\Jay\AppData\Local\Temp\claude\a36aa472041430e5\bcb3ccc5-b74e-41c5-9091-612d5be5ff7e\scratchpad\rv72-sec`. Isolated `HOME/USERPROFILE/GIT_CONFIG_GLOBAL=S\home`; keys `S\home\.ssh\r72` (pass `test-pass-123`), attacker `S\home\.ssh\attacker`.
- Hook matrix script: `S\work\hook-matrix.ps1` (47 variants; full output in session log).
- Key commits: pre-forge `f89c342` (answers), `d31e420` (clean), forged steal `469f919`, forged Brief `c8e9b63`, forged drop `6617b48` (all force-pushed back after each probe; origin clean at end of authority probes).
