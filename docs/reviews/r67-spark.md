# R67 adversarial review (Spark) — commit 5113ce0

Adversarial review of Sol's R67 fixes: F-E push-then-sync gate bypass, base-branch push deny
plus independent land check, one-use CLI-opened repair grants for `--no-verify`, SB-n7 secret
guards, `advance --commit --prove`, and the timing-test fix.

## What this change does

Completion (`tracker.done`) now requires a land-stage record with review and all six preceding
gates instead of mere file presence on base; `land` rechecks verify/review freshness on its
completion shortcut and refuses non-hosted agent merges before any write. The hook gains
base-push denies, a one-use repair grant for the malformed-config `--no-verify` flow, and
secret-file/env-dump/key-literal guards; `advance` folds commit+prove; timing tests use a
20-sample median over direct child-close measurements.

## Method

- Scratch clone at `...\scratchpad\r67-review\adlc`, `git checkout 5113ce0`,
  `npm ci --ignore-scripts`, build, `npm pack`. Local bare origins and PATH stubs only; no real
  remotes. `HOME`/`USERPROFILE`/`GIT_CONFIG_GLOBAL` redirected to scratch before git commands.
- Live hook probes against the packed CLI (`hooklive*.js`, `re*.js`): exit codes quoted are
  observed `adlc hook PreToolUse` results.
- Live protocol probes as a scratch-only vitest file (`test/r67attack.test.ts`, 7 tests, in the
  scratch clone only): second-clone push, main rewrite, forged complete record, take-after-push,
  marker forgery, commit scoping, commit-during-wait.
- End-to-end forgery demo (`forge.js`) with a real installed pre-commit hook.
- Revert check: old presence-based `done()` restored → `test/r67.test.ts` re-run → restored.
- Timing: `test/m3-performance.test.ts` run once; relative +350 ms mutation (delta) test; restore verified.
- Fast lane (`npm run test:fast`) green: 386/386, incl. budgets and layers.
- Read: ADR 0035, RESULTS-2, R62/R65/R67, DESIGN §7/§9/§15, full diff 3543c94..5113ce0.

## Findings

### Major

1. **Base-push deny misses nearby literal variants** (major)
   Repro (all exit 0 live, packed CLI, checkout on `main`):
   `git push origin HEAD:main; true`, `git push origin HEAD:main&&true`,
   `(git push origin HEAD:main)` (refspec lookahead `(?=[\s\x27"]|$)` rejects `;&|)`);
   `FOO=1 git push origin HEAD:main`, `sudo git push origin HEAD:main`,
   `command git push origin HEAD:main`, `env FOO=1 git push origin HEAD:main`
   (anchor `(?:^|[;&|()])\s*git` cannot see past `VAR=x`/wrapper prefixes);
   `git --git-dir=x push origin HEAD:main`, `git -C x -c y=z push origin HEAD:main`
   (only one `-C dir` tolerated before `push`); on base,
   `git push --quiet origin`, `git push -o ci.skip origin` (implicit-push allows only
   `-u`/`-v` flags). Plain forms ARE denied (exit 2): `HEAD:main`, `refs/heads/main`,
   branch name, `master`, `--all`, `--mirror`, URL remote, second remote name.
   Impact: stray commits land on base. No gate bypass follows: completion + land hold
   (see Held 1–2), so this is base-hygiene damage, not F-E reopened.
   Fix: widen the refspec lookahead to `(?=[\s\x27";&|)]|$)`; skip `(?:\S+=\S+\s+)*`
   (and `sudo`/`command`) between anchor and `git`/`gh`/`adlc`; accept repeated git
   globals `(?:(?:-C\s+\S+|-c\s+\S+|--\S+)(?:\s+|$))*` before `push`; generalize
   implicit-push flag tolerance. Keep `hook.allows-ordinary-commands` green
   (`env FOO=1 npm test`, `command -v gh` must stay allowed — they will, neither runs git).

2. **Glued `-n` skips hooks with no grant** (major)
   Repro: `git commit -nm "x"`, `git commit -nmfoo`, `git commit --amend -nm "x"` →
   hook exit 0 live. Root: the `-n` alternative needs `\s-n\b`; git getopt reads `-nm`
   as `-n -m`, so pre-commit (session-file, protected-path, `on_edit` checks) is skipped
   for arbitrary staged files with no repair grant open. Spaced `-n` is denied (exit 2).
   Fix: `\s-n\b` → `\s-n[a-z]*\b` in the `--no-verify` row. Quoted `-n`
   (`-m "handle -n flag"`) stays allowed — the quoted-string eater runs first.

3. **Repair grant is forgeable: marker write equals a grant** (major)
   Repro (`forge.js`, real pre-commit installed, base config VALID, no repair ever opened):
   normal agent `git commit` of protected `adlc.yaml` → blocked (exit 1, "protected: ask
   a human"); hook on `git commit --no-verify` with no grant → 2; after writing
   `<common>/adlc/repair` with `root + rev-parse(HEAD,origin/HEAD) + write-tree` →
   hook 0, real `git commit --no-verify` → 0, protected `adlc.yaml` committed; second
   hook call → 2 (one-use holds even forged). This breaks ADR 0035's "Only a pre-commit
   failure on malformed base YAML/schema can open a grant".
   Blast radius is branch-level: gates/hooks read the base config, so a forged config
   commit proposes but cannot enact until a human merges the PR. Still, it defeats the
   "agents cannot touch protected config" proposal barrier and skips `on_edit`.
   Fix (deletes the surface): drop the marker and `--no-verify` entirely — let pre-commit
   itself PERMIT the narrowly defined repair (base malformed + staged exactly a
   schema-valid `adlc.yaml`), and deny `--no-verify` unconditionally in PreToolUse.
   Alternative: downgrade the claim to match the "courtesy state, not authority" disclaimer.

4. **`gh api` ref/PR writes are not denied** (major)
   Repro: `gh api repos/o/r/git/refs/heads/main -X PATCH -f sha=abc` → hook 0 live;
   only `gh pr merge` is covered. An agent can move base or merge via the API with no
   hook layer. Same consequence class as finding 1 (stray base writes; land backstop holds).
   Fix: deny `gh api` with `-X|--method (PATCH|PUT|POST|DELETE)` (reads stay allowed;
   `gh api repos/x/y/pulls/1` is on the allow-list and has no method flag).

### Minor

5. **Forged complete record shows `done` in status** (minor)
   Repro (live): session file with `stage: land`, six truthy gates, review block and no
   findings pushed to `main` → `status t-1 --sync` shows `done`. `land` still refuses:
   agent → 8 `land.agent-merge`, human → 3 `land.verify` (local doc unfinished). So the
   display lies but nothing lands. Code-confirmed further consumer: `integrity()` trusts
   `tracker.done(blocker)` for `ticket.blocked`, so a forged blocker-done would unblock
   dependents (live demo not run — stated, not proven).
   Fix: document as a known unsigned-mode limit (raw git can already write the bare
   remote; §15 says so). Optional hardening: resolve each recorded gate `sha`
   (`git.tip`) inside `done()`, or require the signed merge tag in signed mode.

6. **Secret over-block: single-var prints denied** (minor)
   Repro: `printenv HOME` → 2, `env | grep PATH` → 2, `printenv ADLC_AGENT` → 2 (live).
   `cat README.md` → 0, Read of `README.md`/`.env.example` → 0, and the full
   `hook.allows-ordinary-commands` list (60+ commands) passes. No ADLC flow needs these,
   and `echo $VAR` (allowed) is a workaround — but the deny pushes agents toward MORE
   opaque forms (`node -p process.env`, allowed, finding 7).
   Fix: narrow the `printenv` row to the bare dump (`printenv` with no NAME argument);
   keep env-pipe denial but document the tradeoff, or allow `| grep <single NAME>`.

7. **Secret under-block: non-`.env*` dotenv names and script dumps allowed** (minor,
   honestly an accident guard)
   Repro: `cat prod.env`, `cat .env2` → 0; `node -p process.env`,
   `node -e "console.log(process.env.PATH)"` → 0 (live). Held instead: `cat`/`type`/
   `Get-Content`/`base64`/`cp` of `.env`, `.env.local`, `.env.production`, `.npmrc`,
   `credentials.json`, `id_ed25519`, `*.pem`, `service-account-*.json` → 2 across
   shell/Read/Grep; key literals → 2 with NO value echo (verified with a shaped fake
   `ghp_` token); `.env.example`/`.env.sample` readable.
   Fix: extend `secretFiles` with an optional `[\w-]*` stem before `\.env` (keeps the
   example/sample/template carve-out; re-run the suite for over-block). Script-form
   dumps stay out of scope per §15 — the current framing is honest there.

8. **Timing pass claim is load-dependent; wall-clock flake remains** (minor, environmental)
   Repro: `test/m3-performance.test.ts` just failed 2/2 on all retries here, medians
   579–1112 ms with a 351 ms minimum across 120 samples. Cause is proven environmental,
   not the product: 43 node + 155 git processes (the other benchmark instance) were
   active, and bare `git status` alone took 143–2524 ms — one sample exceeds the whole
   300 ms hook budget with no ADLC code running.
   The measurement fix itself is SOUND and detection is NOT loosened: warm-up on the
   same event, 20-sample median, direct child-close (no 15 ms runner tail), threshold
   unchanged at 300 ms, all samples printed; my relative +350 ms mutation shifted the
   observed median 1490 → 1819 ms (≈ +330 ms), so added latency is still caught.
   Fix: process, already ruled — enforce R65's "one full-suite run on this machine at a
   time"; quite-machine re-run owns the absolute 280 ms number (not proven here).

### Nits

9. **Inconsistent self-check carve-out** (nit): `env | grep ADLC_AGENT` is allowed but
   `printenv ADLC_AGENT` is denied. Pick one rule.
10. **Allow-list gap** (nit): lock the intended behavior either way by adding
    `printenv HOME` / `env | grep PATH` cases to `hook.allows-ordinary-commands`
    (allowed or denied-with-reason), so finding 6 cannot drift silently.

## What held (adversarial probes, all live)

1. **F-E exact repro + variants**: push-then-`status --sync` from the worktree (existing
   `R67.F-E.*`), from a second clone (`origin/adlc/t-1:main`), and after a main rewrite
   (reset/amend/force-push from primary) → status stays `running`/unfinished, `land`
   → 3 `land.stage`. `take` after push recovers normally (exit 0, real stage).
2. **Land backstop**: non-hosted agent land → 8 `land.agent-merge` before archive/merge
   writes with no raw-push NEXT (existing test); with a forged complete record on base,
   agent land → 8 and human land → 3 `land.verify`. Reverting `done()` to
   presence-based makes the F-E tests fail (`done` shown; land 8 not 3) — the
   regressions are real, and land's check catches even what completion misses.
3. **Repair one-use + scope**: reuse refused (exit 2) for real and forged grants;
   consume requires staged-exactly-`adlc.yaml` + schema-valid + root/HEAD/tree stamp
   (cross-worktree replay fails by stamp mismatch — code-confirmed).
4. **`advance --commit --prove`**: out-of-scope file → 3 `build.scope` with an empty
   index (refused before staging); human wait → 4 `human.wait` with HEAD unchanged and
   nothing staged (`integrity`/`requireRunning` precede `checkpoint`, stages.ts:396–397
   vs :425); proof failure returns before any gate write (code + suite). No gate skip,
   no stale proof (commit precedes proof on a clean tree), no approval/human-stop bypass.
5. **Secret-guard core**: finding 7's held list; no secret echo on deny.
6. **Standards/Spec axes**: fast lane 386/386 green (budgets incl. the ADR-0035 5,420
   cap, layers, guardrails); new logic is declarative data (`host.json`,
   `approval.json`) per repo direction; all six R67 items implemented, no scope creep
   spotted. Wall-clock timing is the only load-sensitive area left.

## Not proven / flakes

- One `land` exit 5 (claim family) on the second-clone steps in run 1 of 3; the
...[truncated 590 chars]
