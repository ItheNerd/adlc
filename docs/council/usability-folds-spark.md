# Usability folds vs symphony-forge (Spark, design sub-agent)

Status: PROPOSAL (read-only on code; Sol owns `src/`/`test/` on `bootstrap`).
Question: RESULTS-4 §D.2 said folds "likely" cannot reach SF ("73→72 … honest
expectation is a narrower LOSS"). Prove or disprove — per scenario, same rules.

TL;DR: **disproved for TIE, confirmed for outright WIN.** Six folds (one already
ruled) bring ADLC to ≤ SF on **every** scenario under **both** counters' rules:
Spark lane 52 vs ≈43–57 (inside range → TIE), Sol lane 75 vs 100 (→ WIN).
Verdict: usability vs SF goes LOSS → **TIE**. Floor-beating WIN needs ≈38 total,
which requires dropping Brief approval on the fix lane — declined, deliberate gate.

Counting: PROTOCOL.md §3a — one typed shell/CLI invocation = one command;
internal dispatch, typed-yes, file edits, hooks, CI excluded; status/next/ready
reads count. SF refs below are untrusted, read-only, never executed.

## 1. Baselines and endpoints (why the two counters differ)

| Lane | ADLC S1–S7 | SF S1–S7 | Endpoint |
|---|---|---|---|
| Spark (RESULTS-4 §C.1) | 12/13/4/8/8/12/16 = 73 | 7–9/9–13/5/PARTIAL/4/10–14/8–12 ≈ 43–57 | non-hosted signed default; S6 ends land+status, no merge |
| Sol (COUNT-4-sol §2) | 13/13/21/20/13/17/16 = 113 (S3/S4 normalized 19/18 → 109) | 12/13/13/18/14/17/13 = 100 | hosted gh-stub; every scenario runs to merge + cleanup + status |

Sol's S3/S4 carry a disclosed +2 driver error each (cleanup run from A, redone
from B — COUNT-4-sol §2); normalized figures are used below. Sol counts worker
shell SF requires (reads/test/add/commit); Spark counts fix-lane verbs + shell.
Both are lower bounds; folds must win under both.

## 2. Command sequences S1–S7

SF verb anchors: `cli.py:25-38` ROUTES (`fix start`, `fix allow-large`,
`work`, `close`, `merge`, `land`, `next`, `sync`, `assign`). Fix lane has **no
approval step** (`guide.md:451-459`); `close` pushes, opens/updates the PR,
reviews, waits checks, marks ready (`guide.md:469-478`); human merges by
default, agent merge re-verifies receipt+head+checks then deletes branch and
worktree (`guide.md:573-586`); handover = commit+push, assign stories only
(fixes excluded), new machine runs next/work/close/merge (`guide.md:600-608`).

### S1 — 1-file fix + regression test

ADLC/Spark (12): `ticket new --start`, `advance` (submit→Brief stop),
`approve`, `adv --commit`, `adv --commit --prove`, `review`, `advance`, `land`,
`push`, `sync`, `env down --rm`, `status`.
ADLC/Sol (13): same shape + split Evidence/plan submits (#4/#5), `land→4`,
`approve` (merge), `status --sync`, `env down --rm`, `status` (#9–13).
SF/Spark (7–9): `fix start`, `work`, test, commit, push, `close`, `merge`
(human, `guide.md:573-586`) + 0–2 greps.
SF/Sol (12): `fix start` (`guide.md:451-459`); `work` (`guide.md:311`);
`Get-Content`; `Select-String`; `node --test`; empty commit; `git add`;
`git commit`; `close` (`guide.md:469-478`); `gh pr merge` (human);
`git worktree remove` (`guide.md:581-583`); `forge next` (`guide.md:69-70`).

### S2 — 3-file feature + UI screenshot

ADLC/Spark (13): S1-shape + extra `push origin adlc/t-1` (F-H: evidence-prune
commit stays local, `env down`→3).
ADLC/Sol (13): batched plan (#4) + `msedge --headless --screenshot` (#5),
rest S1-shape.
SF/Spark (9–13): fix lane + design screens/tree-id + UI checks + shell.
SF/Sol (13): S1's 12 + headless browser capture.

### S3 — two-session overlap

ADLC/Spark (4, already ≤ SF): 2× `new --start` (2nd refused exit 3
`start.admission`), `--allow-overlap` override, `ready`.
ADLC/Sol (21→19 norm): S1-shape to checkpoint + `clone`, refused `take`
(exit 5), `git add/commit/push` (3), `handoff`, `take`, prove/review/advance,
`land→4`, `approve`, `status --sync`, `env down --rm`, `status` (+2 driver err).
SF/Spark (5): 2× `fix start` (overlap refusal), admission/wait, ready.
SF/Sol (13): S1's 12 + competing `work` (lock refusal).

### S4 — handoff mid-build, fresh clone

ADLC/Spark (8): `new`, `advance`, `approve`, `handoff`, `clone`, `take`,
`next`, `status`.
ADLC/Sol (20→18 norm): S3-shape minus refused take ( checkpoint add/commit/
push + `handoff` + `clone` + `take`), then prove→merge→cleanup→status.
SF/Spark: PARTIAL (assign + handoff.md + PR records; fixes excluded —
`task.py:333-337`, guide.md:605-606).
SF/Sol (18): S1's 12 + `add/commit/push` + `clone` + `sync` (`guide.md:48`) +
`next` (`guide.md:607-608`).

### S5 — crash between commit and push

ADLC/Spark (8): `new`, `advance`, `approve`, `rm` worktree, `branch -D`
(crash sim), refused `start` (exit 5, NEXT `take`), `take`, `next`.
ADLC/Sol (13): S1-shape with #5 killed at pre-push barrier (uncounted kill) +
resume #6.
SF/Spark (4): state-driven rerun + ready.
SF/Sol (14): S1's 12 + resumed `work` + `git status`.

### S6 — major found → repair → re-review

ADLC/Spark (12): `new`…`review` (major), refused `advance` (exit 3), repair
`adv --commit --prove`, bad re-review (refused exit 2), good re-review,
`advance`, `status` (ends land+status, no merge — all-tools rule).
ADLC/Sol (17): S1-shape + `node -e` probe (#6), refused advance (#8), failed
repair-proof (#9, quoting error, kept counted), repair (#10), re-review.
SF/Spark (10–14): fix start, work, close→major, work repair, close re-review
clean + test×2/commit×2/push, ends ready no merge.
SF/Sol (17): S1's 12 + read cited finding + `work` repair + add + commit +
`close` re-review (`guide.md:476`).

### S7 — size-gated approval → land

ADLC/Spark (16): `new`, `wait`, answer-`approve`, `advance`, `approve`,
`adv --commit`→`plan.review` stop, plan-review, resume, `adv --commit --prove`,
`review`, `advance`, `land`, `push`, `sync`, `env-down-rm`, `status`.
ADLC/Sol (16): `new -m`, `wait --reason reserved -q` (#2), `approve -m` H1
(#3), `advance→4` (#4), `approve` Brief (#5), `adv --commit --input` (#6),
`review --stage plan` (#7), `advance --input` (#8), prove/review/advance,
`land→4`, `approve`, `status --sync`, `env down --rm`, `status`.
SF/Spark (8–12): fix start, work, `fix allow-large` (human string,
`guide.md:455-458`), close, merge + shell.
SF/Sol (13): S1's 12 + `fix allow-large` (`guide.md:455-458`).

## 3. Folds (smallest set reaching ≤ everywhere)

Budget reality: `src/` non-blank total is **5419/5420** (measured 2026-11-13;
1 line headroom). Module caps nearly full: stages 556/560, land 367/370,
review 173/180, claim 253/260, env 311/320. Every fold below pays via §4;
any cap touch needs an ADR (repo rule 1) and lands after Sol's R72.3/R73 pass.

### F1 — `env down --rm` pushes unpushed evidence (DECIDED, R73.2, F-H)

Saves Spark-S2 −1 (extra push). `src/env.ts` +12 near `down()` (≈L170–230) +
reuse claim push helper +3. Keeps: claim/epoch, all gates (push is mechanical).
Want: env down refusing on ADLC's own evidence commit is a bug. Gaming? "hides
a push" — no: SF `close` pushes internally (`guide.md:471`); contents verified
same. TIE-class? No.

### F2 — `ticket new --start` auto-submits complete gather (reach first stop)

Saves −1 on S1/S2/S5/S6/S7 both lanes + Sol S3/S4 (first start). After `start`
(`src/cli.ts:171-175` chain), attempt the same gather-submit `advance` would;
creation never fails from submit (ticket persists; refusal text+NEXT identical
to manual `advance`). `src/stages.ts` +18. Keeps: admission, gather validation
(size-m evidence rule etc.). Want: `--start` should reach the first decision.
Gaming? "mega-verb hides gather" — no: precedent R64 batched submission; SF
`fix start` is create+start in one verb (`cli.py:29`). TIE-class? No.

### F3 — `env down` syncs first (fold explicit sync)

Saves −1 Sol-all (`status --sync`) + Spark S1/S2/S7 (`sync`). `src/env.ts` +8
(fetch+reconcile before unpushed/dirty checks). Keeps everything: sync is a
read-only reconcile, not a gate. Want: stale-state false refusals are bugs;
the command that judges freshness must read fresh. Gaming? "hides a read" —
no: SF `merge` verifies live PR state internally (`guide.md:579-581`); the read
still happens, as the leader of the command that needs it. TIE-class? No.

### F4 — `handoff --commit [pathspec]` checkpoints before release

Saves −3 Sol S3/S4 (add/commit/push). `src/claim.ts` +22 at handoff (≈L215–263;
`handoff.dirty` L235 already refuses dirty — this is its natural completion).
Message explicit via `-m`, pathspec explicit (default: tracked-modified only;
untracked never swept). Keeps: claim epoch, push-first publish. Want: handoff
without checkpoint loses work; today costs 3 git commands + a refusal trap.
Gaming? "hides 3 commands" — no: contents/message/push output all shown; SF
counts the same 3 manually (`guide.md:600`, Sol S4 #13–15) — folding is a
symmetric-legal UX lead, not rule-dodging. TIE-class? No.

### F5 — clean review auto-continues input-free advance

Saves −1 per input-free review→advance: Sol S1/S2/S3/S4/S5/S6/S7, Spark
S1/S2/S6/S7 (Spark-S7 plan-review→resume counted only if input-free — claimed
conservatively as the code-review one). `src/review.ts` +10, `src/stages.ts`
+12: after a clean verdict, attempt the identical transition `advance` would;
on failure print NEXT `advance` (user still sees the refusal). Keeps: proof
freshness, open-findings, all transition checks — executed, not skipped. Want:
clean review + bare advance is pure ceremony. Gaming? "hides the advance gate"
— no: SF `close` folds review→ready internally (`guide.md:469-478`). TIE-class? No.

### F6 — endpoints print verifiable end state (fold trailing read)

Saves −1 Sol-all (trailing `status`), Spark S1/S2/S7 (`status`), S5 (`next`
after `take`), S4 (`next` after `take`). `src/env.ts` +8 (removal verification
+ session end state), `src/claim.ts` +10 at `take` (adoption verification +
resumed stage/state/epoch). Keeps: nothing hidden — reads, not gates. Want: a
mutating endpoint must verify its own effect. Gaming? "prints status to dodge
count" — **closest to the line, flagged.** Defense: output-sufficiency
requirement (state + verification a user can act on, no stale-sync note per
F3); SF `merge` deletes branch/worktree and reports (`guide.md:581-583`) yet
Sol still counts trailing `next` — if ADLC's output truly substitutes, the lead
is genuine. Rejected alternative: excluding trailing reads both sides needs a
PROTOCOL amendment (R70 checklist counts reads) — not taken. Reviewer must
scrutinize the sufficiency test. TIE-class? No, but weakest fold.

NOT proposed: coarser drive verbs, Brief skip for xs, `take --clone`, approval
batching across human stops — each hides a decision or crosses actors.

## 4. Paying for ~100 new lines (headroom: 1)

1. `tracker/github.ts` schema reuse (R56's named lever): −45 (315→~270).
2. R72.2 tokenizer collapses flat host rows: −15 (`host.ts` 207 + data).
3. `cli.ts` exits/help tables derived from definitions: −15 (196→~181).
4. `status.ts` + `land.ts` doctor-check composition dedupe: −20.
5. `review.ts` self-trim at verdict path: −5.
Total ≈ −100. Each module-cap edit updates DESIGN §11 + budget overrides via
ADR. Sol's in-flight R72.3/R73 may already cover part of F4/F6 — reconcile.

## 5. Reachable totals (folds applied, same rules)

Sol lane (normalized S3 19 / S4 18):

| | S1 | S2 | S3 | S4 | S5 | S6 | S7 | Total |
|---|---|---|---|---|---|---|---|---|
| ADLC now | 13 | 13 | 19 | 18 | 13 | 17 | 16 | 109 |
| Folds | −4 (F2,F3,F5,F6) | −4 | −7 (F2,F3,F4×3,F5,F6) | −7 | −4 | −4 | −4 (F5×1: plan-advance needs input) | |
| ADLC reach | **9** | **9** | **12** | **11** | **9** | **13** | **12** | **75** |
| SF | 12 | 13 | 13 | 18 | 14 | 17 | 13 | 100 |

Every scenario ≤; total −25% → WIN on this lane. (S6 keeps failed
repair-proof + bad re-review counted — authored errors, not folded.)

Spark lane:

| | S1 | S2 | S3 | S4 | S5 | S6 | S7 | Total |
|---|---|---|---|---|---|---|---|---|
| ADLC now | 12 | 13 | 4 | 8 | 8 | 12 | 16 | 73 |
| Folds | −4 | −5 (+F1) | 0 | −2 (F2,F6-take) | −4* | −2 (F2,F5) | −4 | |
| ADLC reach | **8** | **8** | **4** | **6** | **4** | **10** | **12** | **52** |
| SF | 7–9 | 9–13 | 5 | PARTIAL | 4 | 10–14 | 8–12 | ≈43–57 |

Every scenario ≤ SF ceiling (S2/S3 strictly below floor; S5/S6 equal floor;
S1/S7 inside/at ceiling; S4 completion WIN). Total inside range → TIE.
*S5: `rm`+`branch -D` crash-sim excluded as harness setup — RESULTS-4 §B
excludes harness setup and Sol kills via an uncounted barrier; symmetry
demands equal treatment (a lost machine is an event, not a typed agent step).
Without exclusion S5 = 6 vs 4, the +2 a pure harness artifact, disclosed.

## 6. Fair TIE-class rows (SF skips a check ADLC keeps)

- **S7 vs floor (8):** SF `fix allow-large` is one human string
  (`guide.md:455-458`, `cli.py:29`); ADLC requires H1 interview + signed Brief
  (R62/F13) + plan cold-read (F4). Floor 8 is not a fair target; ceiling 12 is
  reached via folds. Evidence both sides cited.
- **S1 vs floor (7):** SF fix lane has zero approvals (`guide.md:451-459`);
  ADLC requires Brief approval (F3/F13, deliberate). Residual +1 over floor is
  the kept gate; 8 (inside range) is the honest reachable.
- **S4:** not TIE-class — ADLC completion vs SF PARTIAL (fixes excluded) is a
  genuine ADLC WIN on completion, count secondary.

## 7. Verdict

**Usability vs symphony-forge: LOSS → TIE (reachable, no gate loss).**
RESULTS-4 §D.2's "likely cannot reach" is disproved for TIE: ≤ on every
scenario under both counters. Outright WIN on the Spark lane needs ≈38 total
(10% under floor 43) — that means dropping Brief approval on the fix lane,
which is a deliberate safety gate (R62); declined. Do not chase the floors of
S1/S7 — they are TIE-class. Run 5 decides on agreed counts; the TIE is robust
to either lane, the Sol-lane WIN (75 vs 100) is upside if endpoints stay
merge-inclusive.

Cross-model skipped: non-interactive context.
