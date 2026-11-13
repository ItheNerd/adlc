# Test-value audit (R65) — 72449e7

Method: clone at 72449e7, `npm ci --ignore-scripts`, build; 10 foreground groups
(~8 files) with `--reporter=json` + `ADLC_TEST_TRACE`. R65 binds: remove/merge
only on evidence (no mutant killed only here, or provably vacuous); after pruning
Sol re-runs the 120-mutant `final-sol` sample, score must not drop. Probes P1–P5
ran in the clone (src restored clean, `git diff -- src` empty). Times are loaded-
machine seconds (shared box); quiet baselines: 2,408 s (ADR 0032), 2,078+420 s
(ADR 0033). Suite here: 82 files / 1,044 tests → 1,038 passed, 5 load-failed
(2 × 240 s timeouts, 3 × wall-clock perf), 1 live-GitHub skip. Group walls sum to
4,129 s (69 min) over 10 sequential runs — density, not a regression.

## 1. Cost table

Slowest 30 files (wall s / tests / CLI steps / inner git):

| File | s | t | CLI | git |
|---|---|---|---|---|
| m4-land.test.ts | 502 | 20 | 92 | 3,025 |
| m2-fixes.test.ts | 407 | 23 | 96 | 1,964 |
| m2-admission.test.ts | 377 | 17 | 103 | 1,831 |
| m4fix-land.test.ts | 339 | 12 | 42 | 1,344 |
| closing.test.ts | 332 | 15 | 74 | 1,312 |
| m4-ci.test.ts | 332 | 9 | 58 | 1,293 |
| m3-review.test.ts | 325 | 11 | 89 | 2,217 |
| closing-readme.test.ts | 317 | 2 | 12 | 311 |
| m1.test.ts | 301 | 37 | 90 | 1,628 |
| m3-proof.test.ts | 285 | 6 | 53 | 1,367 |
| m1-review.test.ts | 276 | 19 | 65 | 865 |
| m5fix-env.test.ts | 275 | 13 | 70 | 1,187 |
| flow.test.ts | 240 | 3 | 72 | 1,410 |
| m4-github.test.ts | 240 | 3 | 44 | 763 |
| signed-approvals.test.ts | 236 | 6 | 36 | 1,181 |
| fix2-env.test.ts | 232 | 10 | 42 | 703 |
| m5fix-remote.test.ts | 231 | 7 | 29 | 939 |
| m2-protocol.test.ts | 224 | 16 | 59 | 1,115 |
| integration-fix.test.ts | 217 | 7 | 27 | 505 |
| parity.test.ts | 214 | 6 | 21 | 678 |
| dogfood.test.ts | 202 | 7 | 52 | 1,217 |
| m1-minor.test.ts | 199 | 19 | 44 | 690 |
| guides-load.test.ts | 191 | 9 | 75 | 1,259 |
| mutation2-land.test.ts | 188 | 14 | 36 | 1,055 |
| m6-onboarding.test.ts | 173 | 8 | 44 | 882 |
| fix2-remote.test.ts | 173 | 6 | 26 | 847 |
| simplification.test.ts | 171 | 5 | 36 | 419 |
| m5-remote.test.ts | 169 | 3 | 21 | 600 |
| final-fix.test.ts | 167 | 10 | 45 | 614 |
| final-signoff.test.ts | 164 | 11 | 37 | 617 |

Slowest 50 tests (s, KEEP = protected, see §3):

312.8 quickstart-literal-windows (sole literal README run, KEEP) · 240.0
two-machines-handoff-then-land [timeout] · 240.0 tracker.stubbed-land [timeout] ·
216.1 ticket-to-landed (TRACE B17, KEEP) · 202.5 ci.ui-cite-resolves (security,
KEEP) · 195.7 evidence-ticket-done · 191.3 base-merge-reenters-verify (killer
L42, KEEP) · 181.9 orphaned-pr-redone · 181.0 criteria-rechecked · 181.0
fresh-worktree-next-env-up · 170.6 remote-take-stale · 168.8 implement-A-final-B
· 165.1 plain-next-and-hook · 157.4 escalate.red-twice (killer, KEEP) · 145.9
hooks-default-and-start · 144.6 verify.machine-labels (killer, KEEP) · 144.5
rename-checks-both-sides · 142.0 platform-label-mismatch · 140.2
ui.ac-needs-screenshot (id + TRACE, KEEP) · 133.2 ssh-fails-after-release ·
131.1 tracker.stubbed-issues · 130.9 archive-idempotent · 128.2 drift-refused ·
128.1 selected-profile-required (killer, KEEP) · 127.8 signed-normal-ticket
(security, KEEP) · 126.9 N2-N3 (security, KEEP) · 124.6 R62.authority (security,
KEEP) · 123.5 skipped-required-check (R59 ledger, KEEP) · 122.0
formatter-stable · 120.5 openspec-semantic-edit-stales · 120.1
ui.evidence-not-staling · 118.7 reads.cached-no-fetch (id + killer, KEEP) ·
117.9 drop.terminal · 117.9 labels-have-no-authority (security, KEEP) · 117.4
sync.incoming · 115.7 refuses-without-required-checks · 113.4 omitted-criterion
(TRACE B16, KEEP) · 110.1 F11 distinct-screenshot (killer, KEEP) · 109.9
no-writes-after-pr (M4 id + killer S61, KEEP) · 109.5 take.parked-clone ·
109.5 cap.max-live-sessions · 108.2 evidence-removed-before-pr · 107.7
brief-N1 (security, KEEP) · 106.6 plan-cold-read-and-cap · 105.2
next-preserves-apostrophes · 104.1 machine.one-resolver · 103.3
agent-merge-needs-witness (killer, KEEP) · 101.5 rm-accepts-clone · 101.4
ui-required-for-ui-signal · 101.2 guide-skill-missing-warns · 100.5
each-check-has-fix · 98.9 ready-receipt-required-by-check

## 2. Candidates

DUPLICATE (delete/fold; prover in clone, confidence HIGH unless noted):
- D1 DELETE `verify.reviewer-independence-is-advisory` (mutation-gates, 14.7 s):
  twin of m3-review `review.independence-is-advisory` (40.9 s, M3 id). Same
  preamble (repo + toStage verify snapshot), same no-attest path, same asserts.
  P4: attested-mutant fails BOTH, survivor-alone still fails. KEEP the m3 copy.
  Saves ~15 s loaded.
- D2 DELETE `guide.project-map-proposal` (guides-unit, 0.0 s): same file entry,
  summary, stages as closing-unit `guide.project-map-template` (0.0 s, stronger
  toEqual). Neither killer/id/TRACE. Hygiene, ~0 s.
- D3 FOLD `help.explains-command-purpose` (m1-review, 0.4 s) into final-fix
  `help.per-command` (4.2 s): same `--help` stdout already fetched; add 2
  asserts. Neither killer/id/TRACE. Saves ~0.5 s.

CONSOLIDATE (same CLI path, one scenario; re-run validates):
- C5 MERGE `ui.evidence-not-staling-proof` (120.1 s) into `ui.ac-needs-screenshot`
  (140.2 s): one `ui()` fixture (~12 steps); sequence bad-cite → no-confirm →
  fake-image → real-image, then proof-unchanged/sha/clean asserts. Failed reviews
  write nothing. Keeps the DESIGN/TRACE title. MEDIUM-HIGH. Saves ~90 s loaded.
- C7 SEQUENTIALIZE `land.archive-refused` pair (88.9 + 87.0 s, one each-table):
  second config re-applied in-session instead of a second build-replay. MEDIUM.
  Saves ~50–70 s loaded.
- E1 MOVE-TO-IN-PROCESS `hook.allows-ordinary-commands` (62.0 s, ~100 CLI
  spawns × ~0.6 s): same-handler `hook()` in helpers/local.ts (mutation2-hooks
  proves the pattern at ~1.7 s/test); keep 5 CLI smokes + precise-denies. Not a
  killer/id/TRACE. HIGH. Saves ~55–60 s loaded.
- C3 MERGE guides-load load tests 1–4 (21.2 + 41.7 + 11.7 + 13.8 s) into one
  union-config world (+during-human-wait 50.3 s optional 5th phase): all asserts
  preserved; fix-list assert becomes the union list; title keeps both M6/TRACE
  names. MEDIUM. Saves ~45–60 s loaded.
- C1 MERGE `land.no-session-write…` (33.5 s, LW killers) into `land.no-writes-
  after-pr` (109.9 s, M4 id, S61 killer): identical ready→green→land→4
  preamble; union 6-writer loop + next.cmd + land-again + regress-close. Keeps
  M4 title; kills S61∪LW. HIGH. Saves ~30 s loaded.
- C6 FOLD `brief.merged-criteria-need-both-ids` (59.3 s) into closing
  `brief.omitted-ticket-criterion-refused` (113.4 s, TRACE B16): 3 refusal
  submits up front (refusals are state-neutral); omitted flow unchanged. Neither
  killer/id. HIGH. Saves ~20 s loaded.
- C2 FOLD `ci-pending-exit-3: no check reported yet` (20.9 s, L19/G09) into
  `…: NEXT is gh pr checks --watch` (40.6 s, G11/G12), same file: one more
  github state. HIGH. Saves ~15–20 s loaded.

NO-OP / CANNOT-FAIL: none. Three zero-expect flags checked — all helper-
asserted (`start`/`refused` throw; quickstart has 5 asserts). No vacuous test.

BUG-BLIND (mutant applied in clone, test still green):
- B1 CT02 bare `#` heading: P1 317 unit tests green. Catch: final-sol's
  `signoff.bare-heading-is-rejected` (`putSection('', 'Plan', '#')` throws).
- B2 SE04 cite with trailing text: P2 230 unit + m1 cite e2e green. Catch:
  final-sol's `signoff.web-cite-rejects-trailing-text` (3 gather.cite / 0 grill).
- B3 m2 PF08 class now KILLED: P3 `timedOut ? 0` fails
  `proof.none-red-timeout…` (exit 1 pinned). Closed, no action.
- P5 directionality: `overlaps→true` fails disjoint (57.8 s) + planned-scope;
  `→false` fails 4 refusal tests, disjoint passes. Disjoint is the sole e2e
  accept-direction guard on the files path (segment dimension unit-covered by
  guides-unit glob-segments). KEEP (also TRACE B6).

## 3. Protected list

Never pruned per R65: guardrails/budget/layers/baseline files
(guardrails/budget/layers/baseline.test.ts, all ~0–9 s); human-only tests
(human-only.test.ts 80 s + `policy.human-only` rows — final-sol killers
CT01/CL07/CL08/MD01/MD02); security + data-safety (signed-approvals 236 s,
r62-hardening 34 s, m3fix-security 39 s, deny/edit-path/rm/down rows, hook
deadline/payload rows); TRACE.yaml 64 names (67 titles match, incl. B6
admission.files-overlap, B15 pr-body, B16 omitted-criterion, B17 ticket-to-
landed, B30 prove, B31 new-start/batch/S1); DESIGN §12 acceptance ids
(15 + 26 + 29 + 20 + 11 + 64 + 28 Parity rows; titles matched by substring,
each-table first cells count); sole/recorded killers — 103 final-sol + ~390
older refs (campaigns used `--bail=1`, so every named killer is kept: m4-land
L-rows, m3-review R05, proof none-red-timeout, reads.cached, F11, solo/scope
rows, usage/errors rows); R59 ledger closings (closing.* files, R62/S1/S3
rows). Everything not in §2 is KEEP by default.

## 4. Estimate and order (biggest safe win first)

C5 (~90) → C7 (~60) → E1 (~59) → C3 (~52) → C1 (~30) → C6 (~20) → C2 (~18) →
D1 (~15) → D3/D2 (~0, hygiene). Total ≈ 345 loaded-s ≈ 200 quiet-s (~8%):
suite ≈ 4,129 s loaded (69 min) → ≈ 3,780 s; quiet ≈ 2,400–2,600 s (40–43 min)
→ ≈ 2,200–2,400 s (37–40 min). Sol prunes, then the 120-mutant re-run must hold
98.3%. Load flakes (2 timeouts, 3 perf) are a machine-capacity problem, not
prunable coverage. Fast lane stays ~8 s (385 tests, untouched).

## 5. Standing rules

CONTRIBUTING: before adding a CLI test, extend the cheapest existing carrier
(unit file, scenario row, each-table) and cite it; a new CLI scenario must say
which existing tests do not cover it. Merges/deletions name the preserved kill
(campaign + mutant id) and keep acceptance-id/TRACE substrings in the title.
CODING_STANDARDS: flag a test whose assertions already pass through a cheaper
carrier on the same CLI path as duplicate; folds keep the id title and every
assertion. A one-direction guard (accept-only/refuse-only) names its direction
and the test covering the other.
