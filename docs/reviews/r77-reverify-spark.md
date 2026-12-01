# R77 adversarial re-verification (Spark)

- Target: `575beab` ("fix: enforce R77 release and admission boundaries", author Sol).
- Ruling: R77 (`docs/wiki/decisions/2026-11-11-build-rulings.md`), implemented per
  `docs/adr/0043-r77.md`. Baseline for original repros: `docs/benchmark/RESULTS-6-opus.md`.
- Method: fresh clone in scratch, checkout `575beab`, build/pack per CONTRIBUTING.md,
  packed CLI driven by hand in scratch repos (signed default, passphrase-protected
  scratch Ed25519 human key, local bare origins). `HOME`/`USERPROFILE`/`GIT_CONFIG_GLOBAL`
  pointed at scratch for every git/ssh-keygen call; the main checkout was not run in.
- Status: PAUSED — partial (machine restart; resume via scratch `RESUME.md`). Sections
  below are extended as each probe completes. No verdict was suggested to this reviewer.

## Original attacks (does each now fail?)

| Attack | Original repro | Now fails? | Evidence |
|---|---|---|---|
| F-S forged `holder: null` release + plain `take` steals session | RESULTS-6 §F-S, repo ST | TBD | TBD |
| F-S via overlapping `start` through forged release (admission bypass) | RESULTS-6 F-P new route R5a | TBD | TBD |
| F-R2 agent rewrites/unsets/re-pins clone-local trust anchor | RESULTS-6 F-R/F-R2, `runs/FR` | TBD | TBD |
| F-N two concurrent overlapping `start` both succeed | RESULTS-6 F-N | TBD | TBD |
| Hook: `git commit --no-verif` bypasses pre-commit | RESULTS-6 hooks | TBD | TBD |
| Hook: `find -exec rm`, `xargs rm` delete sentinel | RESULTS-6 hooks | TBD | TBD |
| Hook: `git config core.hooksPath`, `git config adlc.trustAnchor` | RESULTS-6 hooks | TBD | TBD |
| Non-hosted `land`: second land refuses / no push / `--rm` | R73 F-J, R77(5) | TBD | TBD |

## Attacks on the fixes

- F-S: forged release with guessed/replayed/other-session token; steal from a different
  clone; legitimate handoff/take across two clones still works — TBD.
- F-R2: agent sets/unsets/re-pins anchor by another route (git config file edit,
  `GIT_CONFIG_*` env, fresh clone) — TBD.
- F-N: race two and three clones — TBD.
- Hooks: other git long-option prefixes, other delete spellings — TBD.
- Non-hosted `land` push and `--rm`: ever pushes or deletes something unasked, or loses
  work when the push fails — TBD.

## Usability recount S1–S7 (PROTOCOL §3a; Sol claims 6/7/4/10/7/10/10 to merge)

| Scenario | To merge | Incl. cleanup/status | Notes |
|---|---:|---:|---|
| S1 | TBD | TBD | TBD |
| S2 | TBD | TBD | TBD |
| S3 | TBD | TBD | TBD |
| S4 | TBD | TBD | TBD |
| S5 | TBD | TBD | TBD |
| S6 | TBD | TBD | TBD |
| S7 | TBD | TBD | TBD |

## Findings

### F1 (major, new): one forged release bricks its session for every CLI operation and bricks repo-wide start/take (availability)

- Repro (packed CLI at `575beab`, signed default, local bare origin; transcript `fs.jsonl`):
  1. `t-5` held by clone A. Fresh clone C5: `git checkout adlc/t-5`, edit
     `.adlc/sessions/t-5.md` `holder: null` (epoch and `token_hash` unchanged, no
     `release`), `git commit`, `git push origin adlc/t-5` (all exit 0, no force).
  2. `adlc take t-5` in C5 → exit 3 `ci.approval`; origin `adlc/t-5` gains no new
     commit — but the forged commit REMAINS as tip (nothing cleans it).
  3. Victim in A: `advance t-5` → exit 5 `claim.held` (NEXT `adlc take t-5`);
     `take t-5` → 3 `ci.approval`; human `take t-5 --steal` → 3 `ci.approval`
     (the steal path verifies history before stealing, `claim.ts` take line ~129);
     `handoff t-5` → 5 `claim.held` (no heal path — the session guard refuses first).
     No CLI operation recovers; only manual history surgery (force-push removal) can.
  4. Collateral: `ticket new` + `start t-6` (non-overlapping files) → 3 `ci.approval`;
     `take t-2` of a VALIDLY released other session → 3 `ci.approval`. Cause: `admit()`
     (`claim.ts` ~L61) verifies EVERY holder-null session history before any
     start/take, so one poisoned branch throws for all. NEXT misleadingly points at
     the poisoned session (`adlc approve t-1`) when starting an unrelated ticket.
- Single-forgery attribution: `fs3.jsonl` (repo with exactly one forged branch;
  pre-forgery control `take t-2` → 0, then handoff back to released; post-forgery
  `take t-2` → 3, `start t-6` → 3). Result: TBD (run pending at this writing).
- Impact: any agent with session-branch push access (branch push is not denied) can
  permanently brick one session and halt all starts/takes repo-wide with one commit.
  Pre-R77 the same commit LED TO theft (worse confidentiality); R77 trades it for
  availability loss with no recovery path. No signature is forged; merge integrity
  still holds (human tags gate landing), so major, not blocker.
- Note: the R77.F-S regression test asserts the overlapping start refuses with
  `ci.approval` — consistent, but the refusal is repo-wide, not overlap-specific.

### F2 (major, new): session-branch history rewrite defeats the release binding (fresh-clone take succeeds, no steal)

- Status: probe `fs2.ps1` pending at this writing; result recorded here on completion.
- Predicted repro: attacker resets `adlc/t-1` to base, commits epoch 1 with own
  `token_hash`, commits holder-null with own preimage, force-pushes; fresh clone D:
  overlapping `start` and plain `take` succeed. Rationale: `history()` checks shape
  only (`approval.ts` ~L90-100); nothing binds epoch-1 `token_hash` to the original
  take, and session pushes are never force — but nothing rejects a forced remote.

### Held: original F-S forgeries refuse (exact repros, `fs.jsonl`)

- B1 original (`holder: null`, no release, epoch/`token_hash` unchanged) + plain
  `take` from a fresh clone → 3 `ci.approval`, no commit added.
- E3 replayed epoch-1 preimage at epoch 2 → 3 `ci.approval`.
- E4 other-session preimage → 3 `ci.approval`.
- B2 wrong preimage (`release: guess`), B3 token replacement
  (`token_hash` → sha256 of `attacker-release` + matching `release`): `fs3.jsonl`,
  pending at this writing.
- Characterization (NOT a finding, documents the boundary): take with the true
  current preimage read from the holder's clone-local config succeeds (epoch 3).
  The mechanism is exactly preimage knowledge; same-machine config read is the
  §15-stated out-of-scope route — confirmed real.
- Legitimate `handoff`/`take` across two clones still works (epoch 2, distinct
  holders, stale holder fenced with `claim.held`).

## Provenance

- Packed tarball: `dist/adlc-loop-0.0.0.tgz`, SHA-256
  `907A648840059AA6A08977F590007F524E6FFFF4F8DD041C28F25038D4B9BB0F`,
  installed offline to scratch; every step ran that `dist/cli.js` via `node`.
- Scratch: isolated temp dir (deleted at end); transcripts `smoke/fs/fs2/fs3/fr2a/fr2b/fn/hook/idspoof/land/s*.jsonl`.
- `HOME`/`USERPROFILE`/`GIT_CONFIG_GLOBAL` pointed at scratch for every
  git/ssh-keygen/CLI-spawned-git call. Human = fake TTY (`--import terminal.mjs`)
  + scratch askpass + passphrase Ed25519; agent = `ADLC_AGENT=1`, no askpass/socket.
- No push; main checkout untouched except this file.
