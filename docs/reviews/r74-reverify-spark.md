# R73/R74 adversarial re-verification (Spark)

Target: `4d09abb` ("Implement R73/R74 signed local landing and command folds", author Sol).
Rulings: R73 + R74 in `docs/wiki/decisions/2026-11-11-build-rulings.md`, spec `docs/adr/0040-r73-r74.md`.
Method: packed CLI in fresh scratch repos (signed default, local bare origin), hand repro only.
Isolation: `HOME`/`USERPROFILE`/`GIT_CONFIG_GLOBAL` under scratch `rv74/home` for every git/ssh-keygen
command; main checkout untouched except this file.

Status: the run ended on 2026-11-14 during S6/S7; every section above "Doctor / batch land / S1-S7 / leanness" was complete. The director committed it as found; the S1–S7 count and leanness check move to benchmark run 5.

## Environment

- Target `4d09abb` cloned to scratch; packed CLI built there (`npm ci --ignore-scripts`,
  `npm run build`, `npm pack`), installed offline to scratch.
- Tarball `adlc-loop-0.0.0.tgz` SHA-1 `943E6A6B8384E33A7EAEF5591AFC942730991A3D`;
  packed `dist/cli.js` SHA-256 `BD545B999E0B63C5A9E08DDE45134C2F6E3F5DE0F3BEF4C0EB47E061761C25C7`
  (matches the hash recorded in ADR 0040).
- Node v26.13.1, git 2.54.0.windows.1, Windows x64. Scratch HOME/USERPROFILE/GIT_CONFIG_GLOBAL
  under `rv74/home`; throwaway passphrase Ed25519 key; `adlc` on PATH via a scratch shim.
- Human approvals simulated as in prior runs: test `terminal.mjs` import (typed `yes`) +
  scratch `SSH_ASKPASS` (passphrase); attack probes run without either. Transcripts in scratch
  `qs-transcript.log` (+ later phase logs).

## Quickstart (README literal, fresh repo, signed default, local bare origin)

- `init --yes` exit 3 (pre-signing, expected); `doctor` pre-key exit 3.
- Keygen + publish + `doctor --fix` exit 0; plain `doctor` exit **0** with named warning row
  `codebase warning enforcement is local only`. Prior `doctor exit 7`: FIXED (was `codebase
  unknown`, non-hosted protection unreadable).

## Originals: fixed y/n

- F-J / F11b / Q5 (second `land` refuses `Unapproved base history`; batch land fails): FIXED.
  t-1 landed (boundary signs `adlc/merge/<tree>`, push NEXT, done); t-4/t-5/t-6 batch-landed
  after it with zero `Unapproved base history` on any honest path; base `doctor --ci` exit 0.
  Moved-base siblings correctly regress to verify for re-proof/re-review instead.
- F-H (S2 needs extra session push before `env down --rm`): FIXED, both flavors.
  Integration: all five landed sessions show local `adlc/t-N` == `origin/adlc/t-N` (the signed
  merge published by `env down --rm` itself, no manual session push). Evidence: t-9 UI ticket,
  real 4,478-byte Edge screenshot (PNG magic verified) committed by review, pruned at land,
  `env down --rm` exit 0 with no extra push. Explicit `sync` and trailing `status` folded.
- Q1 (writes succeed with key missing): FIXED. `start` exit 3 with setup NEXT, no worktree;
  `ticket new` exit 0 (README now scopes the key requirement); `doctor` exit 3 gap.
- Q2 (done ticket prints `land running`): FIXED. `advance` on done prints `land done`.
- Q3 (`land` on done demands base repair): FIXED. `land` on done exit 0 `land done`.
- Q4 (`take` on done resurrects worktree): FIXED. `take` exit 3 `take.terminal`, no worktree.
- Q6 (stale base bricks Brief approve; `update` refuses at stop): FIXED. Sibling landing
  then `approve` → exit 3 (was 1) `NEXT: adlc update t-8 # ... Session base is stale` (was
  self-loop); `update` at the stop → exit 0, stop preserved, NEXT `adlc approve t-8` (was exit
  4 refusal); approve after → 0, gather running.
- Q7 (proof NEXT stage-unaware): FIXED. `proof` at gather → exit 0, NEXT `adlc next t-7 --card`
  (was build `advance`); at a human stop it exits 4 pointing at the stop.
- Q8 (approve failures exit 1): FIXED. Stale-base approve → exit 3; broken published
  signer policy → `approve` exit 3 `ci.approval` pre-prompt (was 1), `doctor`/`ticket
  new`/`start` all exit 3.
- Q9 (triage ticket cannot be dropped): FIXED. `drop t-3 --reason` on never-started ticket
  exit 0, `triage dropped`.
- Q10 (bare `next` / `status --ready` ping-pong): FIXED. Both NEXT to `adlc ticket new
  "First change"` (intake).

## Batch land (README literal, three tickets)

- t-4/t-5/t-6 driven to `land`, then looped `land` (human confirm + signed merge tag) →
  printed `git push origin HEAD:master` → `env down --rm` → done. All three `land done`,
  all worktrees removed, master holds all product files, 4 merge tags, `doctor --ci` exit 0.
- Honest friction preserved: a landing that moves the base regresses siblings to verify
  (`The base moved: The base merge changed product paths`); following NEXTs (re-review,
  land) completes them. No dead-end NEXT observed.

## S2 (UI ticket, doubles as F-H evidence case)

- t-9: `ticket new --start` exit 4 with auto-Brief preserving `[ui]`
  (`AC2: [V2] ui: [ui] welcome page shows greeting on src/ui.html`); approve 0; packet 0;
  prove 0; Edge headless screenshot 4,478 bytes to `.adlc/evidence/t-9/shot.png`; review citing
  it 0; land 3 (boundary + merge tag); push 0; `env down --rm` 0 `land done`. Master merge
  holds the 3 product files, no evidence dir; blob verified PNG magic in session history.
  Count: 9 ticket-flow commands (new--start, approve, packet, prove, screenshot, review,
  land, push, env-down-rm).

## Attacks on the new code

- Agent `land` at non-hosted boundary (`ADLC_AGENT=1`): exit 8 `land.agent-merge`, HEAD
  unchanged, zero tags created. Agent `approve`: exit 8; piped-yes no-TTY: exit 8; fake-TTY
  without passphrase: exit 3 sign failure. No tag in any case. Sign-without-human: BLOCKED.
- Different tree than pushed: direct evil push after a signed merge → `doctor --ci` exit 3
  and `land` exit 3, both `Unapproved base history at <evil>; last verified point <merge>`.
  DETECTED + REFUSED.
- Same-tree replay (same parent, new message, tree == signed tree): `doctor --ci` exit **0**,
  `land` passes baseHistory. Content-identical merge-metadata rewrite is undetected — see
  finding M1. Different-tree replay is impossible without the key (A3).
- `env down --rm` with unpushed product commit: exit 3 `env.rm-unpushed` with manual-push
  NEXT; HEAD intact, nothing pushed, worktree kept. With dirty files: exit 3 `env.rm-kept`,
  content intact. Nothing done that the user did not ask for.
- Broken published signer policy: `approve` exit 3 `ci.approval` pre-prompt (Q8 FIXED, was 1);
  `doctor`, `ticket new`, `start` all exit 3. Stale-base approve also exit 3 (Q8 FIXED).
- Doctor honesty: non-hosted local `doctor` exit 0 ONLY after signed setup, always with the
  named `enforcement is local only` warning row; signed-default without keys → exit 3 both.
  `doctor --ci` strict: clean signed 0; evil tree 3; stale checkout 3; explicit-unsigned 0
  with the unsigned warning on stderr (by design). Hosted R69 behavior not re-tested live
  (no hosted origin in this environment).

## Findings

### M1 (minor): same-tree merge-tag replay verifies (pre-existing verifier property)

- Repro: on a clean signed non-hosted base (merge `7541dd4`, tree `350e60ba...`, tag
  `adlc/merge/350e60ba...` present), reset `origin/master` to the merge's first parent,
  `git commit-tree <tree> -p <parent> -m "replayed tree, new message"`, push to master,
  fetch + reset a checkout, run `doctor --ci`.
- Observed: exit 0; `land` on another session passes baseHistory (only its stage check
  refuses). The tag binds tree + base + Brief/answer hashes but not commit identity, so a
  metadata-only rewrite (message/parents) over identical content verifies.
- Impact: content-neutral — any different tree still refuses (A3). Loses merge-message and
  second-parent (session-branch) linkage on base; the session branch and tag still hold the
  original. Pre-existing R62 verifier behavior, not an R73/R74 regression. No gate bypass
  demonstrated.

## Doctor / batch land / S1-S7 / leanness

- Doctor and batch land: see the sections above. S1–S7 count and leanness: not done in this run (S2 counted 9 above); deferred to benchmark run 5.
