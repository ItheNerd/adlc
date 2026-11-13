# Fresh-repo quickstart (Spark) — adversarial first-run check

## Verdicts

- SHA tested: `bc3df8c04df5f49ca33c0cbf1994729277f1c6a7` (packed CLI in `S\bin`).
- Doctor: NOT green — exit 7, `codebase unknown` (non-hosted origin: branch protection
  unreadable). Same in all four probe repos.
- First ticket: LANDED twice (`S\app` t-1 prior run; `S\adv1` t-1 this run).
- Second ticket: `land` REFUSES (F-J confirmed); manual push lands it (done, ci red).
- Counts: blocker 0, major 3, minor 7.

## Environment

- `S` = `C:\Users\Jay\AppData\Local\Temp\claude\a36aa472041430e5\bcb3ccc5-b74e-41c5-9091-612d5be5ff7e\scratchpad\quickstart`
- Repos: `S\app` (prior run) + `S\adv1`, `S\adv space`, `S\adv2` (this run, fresh origins).
- Scratch HOME `S\home` for all git/ssh-keygen; main checkout untouched except this file.
- node v26.13.1, git 2.54.0.windows.1, `adlc --version` 0.0.0, ed25519 approval key w/ passphrase.
- Log: `S\transcript.log`, cleaned `S\transcript.utf8.log`. STEPS 01–21 prior run
  (`S\qs`), STEPS 22–42 this run (`S\qs2` + PTY approves). PTY prompts answered `yes` +
  scratch passphrase from step04 script (throwaway key; passphrase not repeated here).

## Happy path

README followed literally in `S\app` (prior) and replicated in `S\adv1` (STEP22/26/27):
`init --yes` exit 3, keygen, publish, doctor exit 7, ticket→start→brief→approve(TTY)→
gather→grill→plan→build→proof→verify→review→land exit 3 (manual-push NEXT)→push→done→
env down. Every happy-path NEXT followed literally leads to the right command (H1–H6, J1–J4).

## Major findings

### Q1 (major) Session writes succeed with the signing key file missing

README (`README.md:53`): "Without a configured key and base signer policy, doctor fails and
write commands refuse with the setup NEXT." Doctor fails correctly (exit 3, `codebase gap ...
Configured human.key is missing`), but with the key file hidden, `ticket new`, `start`, and
`advance` (brief) all succeed — transcript A6/B2/STEP21 and fresh confirm T3 (STEP29):
`t-3 office-hours running` / `START_NOKEY_EXIT=0` while `DOCTOR_NOKEY_EXIT=3`.
Either the CLI must refuse or README must narrow the claim to doctor/approve/land; intent not proven.

### Q5 (major) F-J CONFIRMED: second `land` refuses; only unadvertised manual push lands it

Clean base (`S\app`, t-1 landed, no probe commits): t-3 passes every gate incl. Brief approve
exit 0 (STEP36), then `adlc land t-3` refuses (STEP37 J5, `LAND_EXIT=3`):
`NEXT: git log --first-parent -p origin/master  # A valid signed approval is required:
Unapproved base history at 4f7f793ee0...; last verified point 84dfb9cf33...`
NEXT is a read-only dead end (no merge-tag issuance; origin holds brief tags only);
`adlc next t-3` then loops back to `adlc land t-3` (futile next↔land loop); `doctor --ci`
exit 3 red. Refinement over run-4: the t-1-style manual push still works physically
(STEP38: `PUSH_EXIT=0`, `t-3 land done`, greeting `hello!` on master) — but it is
unadvertised, ci stays red, and `land` keeps refusing afterwards (K4).

### Q6 (major) Any post-branch base move bricks Brief approve (exit 1, self-loop NEXT)

4 approve data points: 0 post-branch commits → exit 0 (STEP26, STEP36); innocent note commit
(adv2, STEP39–40) or break/restore commits (adv1, STEP32) → after `yes`+passphrase the ticket
stays awaiting-human with `NEXT: adlc approve t-1  # A valid signed approval is required:
adlc/t-1/brief/<hash>` and exit 1 (contract: 1 is a bug). The locally-signed tag verifies
manually (`Good "git" signature`, FJ4), so the message misdiagnoses a stale base as a missing
approval. Sanctioned recovery `adlc update` refuses at the stop (`Session is not running`,
exit 4 — catch-22); raw `git merge origin/master` recovers approve to exit 0 in both rooms
(STEP41/42). On non-hosted repos every landing IS a manual push, so each landing bricks
sibling approves until a manual merge the NEXT never mentions.

## Minor findings

### Q2 (minor) Done tickets misreport stage as `land running` on some commands

`next`/`status` print `land done`, but `advance` (A3), `land` (A4/K4), `take` (T1) print
`land running` for the same landed ticket. Same root, three commands.

### Q3 (minor) `land` on a done ticket demands base repair instead of reporting done

A4: `adlc land t-1` after landing → exit 3 `Unapproved base history at 4f7f793...` (the F-J
signature, now explained by FJ2) rather than already-landed.

### Q4 (minor) `take` on a done ticket exits 0 and resurrects the worktree

T1/R1: `adlc take t-1` → exit 0, recreates `app.wt/t-1`, prints stale `land running`. Taking a
landed session should refuse or say done, not rebuild a zombie worktree.

### Q7 (minor) `proof` NEXT is stage-unaware

At office-hours (no build exists), `adlc proof t-1 test` exits 0 with
`NEXT: adlc advance t-1  # Evaluate build gate` (G1); following it → exit 2 brief-expected
(T4). Same text is correct at build stage (H4) — the NEXT is static.

### Q8 (minor) `approve` failures exit 1, contradicting the exit contract

`approve --help`: "1 is a bug". Observed exit 1 for broken signer policy (STEP30, refused
pre-prompt, fail-closed) and stale base (STEP32/40). Refusal correct, code wrong.

### Q9 (minor) Triage tickets with no session cannot be dropped

W7: `adlc drop t-2 --reason` on a never-started ticket → `session.missing` exit 3.
`ticket` offers list/show/new/edit only; the sole removal path is start (needs admission)
then drop. Tracker litter.

### Q10 (minor) Bare `next` ↔ `status --ready` ping-pong when nothing is claimable

W14: `adlc next` → `No matching tickets` / NEXT `status --ready`; F5: `status --ready` →
`No matching tickets` / NEXT `adlc next`. Correct state, zero-information loop.

## Verified behavior (no finding)

- Wrong-order matrix: advance/land/proof/review/env before start refuse coherently
  (`session.missing`/`env.no-worktree` → `start`/`status`, exit 3); chains from worktree
  refuse with accurate NEXTs (F3/F4); garbage advance → exit 2 with shape hint.
- `start t-99` → `ticket.missing` exit 3; piped approve → exit 8 (twice); admission conflict
  exit 3; drop without reason → exit 2.
- Card NEXT self-loop (`adlc next <key> --card`) re-verified live (G3) — known design.
- Spaces path (`S\adv space`): init/doctor/ticket/start/brief/proof-at-stop/card/status all
  correct; start NEXT quotes the `cd` path. Full lifecycle under spaces not run.
- `take` on a running session exits 0 with accurate NEXT (F1).
- Published signer break: doctor gap exit 3 (T5), approve refuses pre-prompt (STEP30);
  uncommitted break invisible (exit 7) — matches documented "gates use origin/master" design.
- `doctor --ci` exact exit 3 on base gap (FJ2/FJ5).

## Harness errors (prove nothing)

- Prior run: A6 exit is `tail`'s, not doctor's (B1 gives exact 3); C3 `cd` failed (redone
  STEP21); t-1 Brief approval unlogged between STEP09–10.
- This run: STEP22 first wrapper attempt failed silently without side effects (reran directly,
  post-hoc record); STEP34 `EXIT=0` and D2 `VERIFY_EXIT=0` are `head`'s exits (corrected by
  FJ5/FJ1/FJ4 with exact exits and configured verify).

## Counts

Blocker 0, major 3 (Q1, Q5, Q6), minor 7 (Q2, Q3, Q4, Q7, Q8, Q9, Q10).
