# Round 7 — Spark: signed approvals over the approved tree

Choice: (a) human approvals as SSH-signed commits over the exact approved
product-tree digest + Brief digest, `allowedSignersFile` read from the BASE
branch; interactive TTY confirm inside `approve` as the zero-setup default
layer. No new forge dependency; no server rule required.

## Core mechanism

1. `adlc approve` / `drop` / `take --steal` (all `humanOnly`) require a real
   TTY: refuse piped/non-TTY stdin with exit 8 (`approve.human`,
   NEXT `adlc approve <key>` "run this yourself in a terminal"). No env seam:
   tests use real ephemeral keys (signed path) and piped stdin (refusal path).
2. `approve` prints what it approves (stop reason, head short SHA, product
   files changed +/-, Brief disposition/title, review round) and needs `yes`.
3. It writes an approval record into the session frontmatter
   (`approval: {reason, tree, brief, review, sig}`) and commits. `tree` =
   digest of sorted product path+blob pairs at HEAD (excludes `.adlc/**`,
   computable pre-commit); `brief` = Brief hash; `review` = round+sha.
4. If base config sets `human.key`, the CLI signs the canonical bytes with
   `ssh-keygen -Y sign -n adlc-approve`, spawned with `SSH_AUTH_SOCK`
   removed so a passphrase key always prompts on the TTY (a cached agent
   would let a same-shell agent sign; touch-required `sk` keys are ideal).
   `Adlc-By: human` is written only for signed (or TTY-confirmed) commits.
5. Trust roots always from `origin/<base>`: `adlc.yaml` (`human.key`,
   `human.signers` path) and the signers file itself (kept under
   `protect.paths`, so tampering needs the `adlc-protected` label CI polices).

## Why both impacts die

- N1 (12 computed-name self-approvals): every variant still ends in either
  the CLI (now demands TTY/signature, not `ADLC_AGENT`) or a plumbing-forged
  commit (no valid signature; brief/tree digests don't match) → refused at
  approve time, and in strict mode rejected by CI before merge.
- N2 (delete + rewrite + re-push, no force): the rewrite changes the product
  tree, orphaning the signed approval; the agent cannot re-sign the new tree.
  `land`/`doctor --ci` compare PR-head digest vs signed digest → refuse.
  Ancestor check (`review.sha` ancestor of head) + monotonicity (no gate
  loss / round reset without a recorded `regress`) kill field forgery (N3's
  clear/re-add) even in TTY mode.
- Merge binds to the approved TREE digest, never a branch name or bare SHA.

## Rejected

- (b) GitHub CODEOWNER review as primary: merge-only (Brief/waiver/stops
  uncovered), GitHub-only, and void when the agent inherits the human's
  local `gh` token; keep as optional belt, not the mechanism.
- (c) trusted-host receipt: forgeable — same OS principal can invoke the
  same binary with a fabricated payload (§15); receipts bind heads, not humans.
- Pure TTY with no signatures: no merge-time evidence (a forged commit can
  claim TTY); keep as the default approve-time fence only.
- Per-ticket PIN / typed secret: poor-man's signature with per-approval
  transcription friction and the same no-merge-evidence hole.

## Verification (shared by land, doctor --ci, CI)

- `approve`: TTY → show summary → `yes` → (strict: sign) → commit. Refusals:
  `approve.human` (no TTY), `approve.stale` (head tree ≠ reviewed tree),
  `approve.history` (monotonicity/ancestor fail), each NEXTing the re-review.
- `land`/`finish`: verify signature against base signers (strict), recompute
  head digest, require equality + monotonicity + ancestor, then existing
  `--match-head-commit` merge. No new network calls.
- `doctor --ci` (runs base code on PR head as data): same checks over the
  range; forged/unsigned → `ci.approval` fail. CI template unchanged.
- Recommend (not require) a server ruleset on `adlc/*`: deny delete +
  non-fast-forward. Genuine flows never rewrite published history.

## Setup and friction

- Keyless team (default): zero setup; per approval, run `approve` in your
  terminal and type `yes` (~10 s). Closes all 12 N1 CLI variants + N2's
  tree/ancestor/monotonicity checks; plumbing-forged approvals detectable
  only in strict mode (disclosed).
- Strict team: one-time `ssh-keygen -t ed25519` (+passphrase or `sk`),
  pubkey into `.adlc/allowed_signers` on base, `human.key`/`human.signers`
  in base `adlc.yaml` (~15 min, standard git-signing docs). Per approval:
  +passphrase/touch. Works without GitHub.
- Windows: `ssh-keygen -Y` ships with Git for Windows; TTY check is
  `process.stdin.isTTY` (portable). Codex (no hooks): fully covered —
  unlike the hook, this mechanism is host-agnostic. Claude: unchanged.

## Failure modes and honest residuals

- Passwordless key or pre-unlocked agent + same shell: agent could sign —
  hence forced TTY prompt (agent removed) and `sk` recommendation; a
  rubber-stamping human approving post-rewrite content is inherent to all
  approval systems (mitigated: approve shows the diff stat it signs).
- TTY mode: no merge-time proof of humanness; strict mode closes it.
- Assumes CLI binary + base branch integrity (else nothing holds); local
  file-remotes share fate with the agent (real servers enforce rulesets).
- Lost/rotated keys: old approvals fail closed; rotation = base PR updating
  signers (itself human-merged).

## Line cost (cap 5,200, at 5,199 → must delete)

- ADD ~+70: `git.ts` sign/verify via `ssh-keygen -Y` + base signers
  (~+38); product-tree digest helper (~+12); `approve` TTY/summary gate
  (~+10); `land.ts` `verified()` replacement (~+10 net).
- DELETE ~−85 (net −15): `host.ts` text-matching engine (`denied()` per-word
  loop, wrapper/option tables, `normalize()` pipeline) collapses to a ~20-line
  tripwire — identity no longer rests on it (~−60); `land.ts` parsed-history
  pickaxe walk replaced by digest+ancestor+monotonicity (~−14); `Adlc-By`
  from env inference → from signature/TTY (~−6); `cli.ts requireHuman`
  simplify (~−5). `problems.json` (302/303): 3 new ids paid by shortening
  3 existing messages (ADR 0029 precedent). No cap/layer change.

## Tests

- N1: all 12 computed-name variants at a Brief stop → hook or CLI refuses,
  no `Adlc-By: human`; piped-stdin `approve` → 8; TTY human → 0; signed
  mode with ephemeral keys → 0 and verifies; wrong-key/tampered-tree sig → CI
  fail; plumbing-forged approval commit → `ci.approval` fail (strict).
- N2: delete+filter-branch+repush → `land`/`approve` refuse (tree/ancestor),
  `main` unchanged, 0 merges; plumbing clear/re-add → monotonicity refuse;
  forged `review.sha` → ancestor/tree refuse; control: normal land merges.
- Friction: `approve` summary golden text; keyless-team full lifecycle green.
