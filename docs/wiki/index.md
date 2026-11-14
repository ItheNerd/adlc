# ADLC wiki

Historical record of the effort to build the ADLC software factory. Every claim is dated.

## Goal

- [Goal prompt](GOAL.md): the consolidated goal, non-negotiables, working method and remaining plan, written 2026-11-11 for resuming the director or briefing a subagent.
- [Brief](brief.md): the owner's goal and 18 requirements (guides followed the original 17), recorded 2026-11-11 (17th, the software-factory baseline, added the same day).
- [Software-factory baseline](../research/software-factory-baseline.md), 2026-11-11: requirements B1–B37 from the Agent-Architects breakdown, gap analysis against DESIGN, conflicts C1–C5.

## Decisions

- [Director rulings, 2026-11-11](decisions/2026-11-11-director-rulings.md): 24 rulings after council rounds 1–2, R25–R36 after round-3 grilling, and what was cut.
- [Round-3 dispositions, 2026-11-11](../council/round3-dispositions.md): the outcome of each of the 60 round-3 grilling findings and the DESIGN section changed.
- [Round-4 rulings, 2026-11-11](decisions/2026-11-11-director-rulings.md#rulings-after-the-baseline-reference-round-4): R37–R49 after the baseline became the base requirement; cut-list changes.
- [Build rulings, 2026-11-11–14](decisions/2026-11-11-build-rulings.md): R50–R58 recorded budgets, reviews, round-5 features and round-6 guides dispositions; R59 ruled on the closing traceability ledger; R60–R79 (2026-11-12–14) ruled dogfood fixes, the objective benchmark, signed approvals, parity, test value, structural enforcement, the signed default, the run-4/5/6 reconciliations, baseline proof and the v1 feature packages.
- [Round-4 dispositions, 2026-11-11](../council/round4-dispositions.md): each baseline gap and conflict, the three votes, the decision, line cost; section-3 features adopted and deferred; final module budgets.

## Design

- [DESIGN.md](../design/DESIGN.md): the buildable v1 specification, written 2026-11-11 from the rulings and council, revised the same day after round-3 grilling. As of 2026-11-12 milestones M0–M6 had been built; ADR 0024 reconciled the closing pass. Live conformance and real self-dogfood remained unverified.
- [Wayfinder map](../wayfinder/map.md): synthetic decision trail, 2026-11-11, with 42 closed tickets (council stood in for the human; 31–42 from round 4).

## Process

- [Build loop](process/build-loop.md), 2026-11-11: director and three-provider council, M0–M1 with two cross-model reviews, and the build → independent review (correctness, design, mutation) → fix → commit loop adopted for M2–M6.
- [Dogfood plan](../dogfood/PLAN.md), 2026-11-12: the next real-ticket exercise, planned rather than completed evidence.

## Sources (not wiki pages; cited, never edited)

- [docs/research/](../research/): reviews of super-board, symphony-forge, sdlc-loop, the tooling landscape, and Sol's comparative report.
- [docs/council/](../council/): three round-1 proposals, three round-2 cross-critiques, three round-3 grilling reports, rounds 1–6 including round-5 feature votes and round-6 guides dispositions.

## Direct record inventory (reconciled 2026-11-12)

These historical records are bounded by their dates and reviewed revisions.

Extended 2026-11-13 at `adlc@bc3df8c` with the reviews, ADRs, benchmark, research, dogfood, release and baseline records below; the 2026-11-12 reconciliation above is unchanged.

### Wiki pages

- [Brief: the ADLC software factory](brief.md)
- [Director rulings made during the build](decisions/2026-11-11-build-rulings.md)
- [Director rulings after council rounds 1–2](decisions/2026-11-11-director-rulings.md)
- [ADLC goal prompt](GOAL.md)
- [How this repo is built](process/build-loop.md)

### Reviews

- [Whole-repo audit: design, leanness, performance (Spark)](../reviews/audit-spark.md)
- [Final sign-off review, hand-driven correctness (Opus)](../reviews/final-opus.md): ship after fixes; 2 major gate-integrity bypasses F1/F2 at `196b7b1`.
- [Final sign-off, mutation sample (Sol)](../reviews/final-sol.md): 120-mutant sample at `196b7b1`, 118/120 killed (98.3%), two real survivors.
- [Final sign-off, design and experience (Spark)](../reviews/final-spark.md): no blocker or major at `196b7b1`, 5 minors.
- [Guardrail violations](../reviews/guardrail-violations.md)
- [M1 test-veracity review by mutation (Fable)](../reviews/m1-fable-mutation.md)
- [M1 review: correctness and spec conformance (Opus)](../reviews/m1-opus.md)
- [M1 review: program design, leanness, agent/human surface](../reviews/m1-spark.md)
- [M2 review: protocol correctness, data safety, gate integrity (Opus)](../reviews/m2-opus.md)
- [M2 review: program design, leanness, performance, agent/human surface](../reviews/m2-spark.md)
- [M3 review (Opus): gate integrity and hook security](../reviews/m3-opus.md)
- [M3 design + leanness review (Spark, independent lane)](../reviews/m3-spark.md)
- [M4 review: merge correctness, gate integrity, trust boundaries (Opus)](../reviews/m4-opus.md)
- [M4 independent design and leanness review](../reviews/m4-sol.md)
- [M5 independent correctness review — Sol](../reviews/m5-sol.md)
- [M5 "Environments and remote" — design and leanness review (Spark)](../reviews/m5-spark.md)
- [M6 review (Opus): correctness, trust boundaries, first-run reality](../reviews/m6-opus.md)
- [M6 experience review: agent + human surface (Spark)](../reviews/m6-spark.md)
- [Defects found while hardening the suite against mutants](../reviews/mutation-defects.md)
- [Second mutation campaign](../reviews/mutation2.md): 595 first-order mutants over the review, hook, land, env and guides code; two real defects fixed.
- [Parity pass review (Spark)](../reviews/parity-spark.md): 1 blocker (`ticket new --start`), 2 majors against ADR 0031/0032.
- [Package A "Ship safely" review](../reviews/pkgA-review.md): at `d638382`, 0 blockers, 3 major, 6 minor; `src/` unchanged.
- [Fresh-repo quickstart (Spark)](../reviews/quickstart-spark.md): at `bc3df8c`, doctor exit 7, 0 blocker, 3 major (Q1/Q5/Q6), 7 minor.
- [R62 independent review (Astra)](../reviews/r62-independent.md): no remaining blocker or major after two major fixes; no signature bypass established.
- [R62 adversarial re-verification (Opus)](../reviews/r62-opus.md): N1–N3 closed structurally at `976231b`; GitHub fence and key hygiene remain.
- [R62 adversarial review (Spark)](../reviews/r62-spark.md): sign off with minors; test removal R65-compliant.
- [R67 adversarial review (Spark)](../reviews/r67-spark.md): F-E fix held at `5113ce0`; text-matching bypasses generalized into R69.
- [R72 security re-verification (Spark)](../reviews/r72-reverify-spark.md): at `ff69662`, 0 blocker, 1 major (steal bypass via direct claim write), 1 minor (hook help over-block).
- [R72 usability re-count (Spark)](../reviews/r72-reverify-ux-spark.md): independent S1–S7 recount at `ff69662`, 80 vs Sol's 83; no gate hiding; no blocker, major or minor.
- [R73/R74 adversarial re-verification (Spark)](../reviews/r74-reverify-spark.md): at `4d09abb`, all 12 earlier defects fixed by hand; 1 minor M1 (same-tree merge-tag replay).
- [Re-verification of the final sign-off fixes (Opus)](../reviews/reverify-final.md): not ready at `6d67cbe`; both majors reachable via new variants.
- [Re-verification of the M3 and M4 fix passes (Opus)](../reviews/reverify-m3-m4.md)
- [M5 independent re-verification — e8cb55d](../reviews/reverify-m5.md)
- [Test-value audit (Spark)](../reviews/test-value.md): 82 files / 1,044 tests at `72449e7`; no no-ops; suite time is process creation (R68).
- [Traceability audit — de16f19 (2026-11-12)](../reviews/traceability.md)
- [Traceability re-audit — cc0bd7f (2026-11-12)](../reviews/traceability-2.md): baseline B1–B48 all met; 827 passed, 1 skipped.
- [Traceability audit 3 — 26cd8c4 (2026-11-14, Opus)](../reviews/traceability-3.md): B1–B48 36 met / 7 partial; brief 15 met / 3 partial; 19 of 21 mutations killed; 2 majors (baseline check proves names only, brief #9 ledger not re-audited).

### Council rounds and dispositions

- [Council round 1: Opus proposal](../council/round1-opus.md)
- [Sol — round 1: a small gatekeeper around existing agents](../council/round1-sol.md)
- [Council Round 1 — Spark's proposal: `adlc`, a CLI with a skill attached](../council/round1-spark.md)
- [Council round 2: Opus cross-critique](../council/round2-opus.md)
- [Sol — council round 2: adversarial cross-critique](../council/round2-sol.md)
- [Council Round 2 — Spark: adversarial cross-critique](../council/round2-spark.md)
- [Round 3 dispositions](../council/round3-dispositions.md)
- [Council round 3: Opus lean audit of DESIGN.md](../council/round3-opus.md)
- [Round 3 — Sol: protocol breaker](../council/round3-sol.md)
- [Round 3 (Spark): gate-cheater grilling of DESIGN.md](../council/round3-spark.md)
- [Round 4 dispositions](../council/round4-dispositions.md)
- [Council round 4: Opus (baseline B1–B37 as the floor)](../council/round4-opus.md)
- [Round 4 — Sol: meet the factory contract](../council/round4-sol.md)
- [Round 4 — Spark: baseline requirement votes](../council/round4-spark.md)
- [Council round 5: Opus](../council/round5-opus.md)
- [Council round 5 — Sol](../council/round5-sol.md)
- [Round 5 — Spark (review sub-agent)](../council/round5-spark.md)
- [Round 6 dispositions: ADR 0013](../council/round6-dispositions.md)
- [Round 6 — Sol: adversarial review of ADR 0013](../council/round6-sol.md)
- [Round 6 grilling: ADR 0013 guides + R56 (Spark)](../council/round6-spark.md)
- [Usability folds vs symphony-forge (Spark)](../council/usability-folds-spark.md): six folds bring ADLC to at or below symphony-forge on every scenario; usability LOSS to TIE.
- [ADLC v1 feature proposal (Spark)](../council/features-v1-spark.md): eight v1 additions ranked by gain per line (~36 core lines) in packages A/B/C; stacking, daemon and plugins stay cut.

### Architecture decisions

- [ADR 0001: M0 toolchain spike](../adr/0001-toolchain.md)
- [ADR 0002: M1 input and milestone boundaries](../adr/0002-m1-contract-boundaries.md)
- [ADR 0003: Preserve mandatory M1 gates during scope changes](../adr/0003-m1-review-fixes.md)
- [ADR 0004: M2 module tripwires](../adr/0004-m2-module-budgets.md)
- [ADR 0005: One build and shared snapshots per test run; every module capped](../adr/0005-fast-suite-and-guardrails.md)
- [ADR 0006: 4,600 runtime lines and independent module ownership](../adr/0006-total-budget-4600.md)
- [ADR 0007: Simplification pass; module caps follow the measured size](../adr/0007-simplification-pass.md)
- [ADR 0008: Safe sync, recovery and admission](../adr/0008-m2-protocol-recovery.md)
- [ADR 0009: M3 review records, hook latency and measured module ceilings](../adr/0009-m3-agents-review.md)
- [ADR 0010: M4 as built: land, the GitHub tracker and their caps](../adr/0010-m4-land-and-github.md)
- [ADR 0011: M5 environments and remote handoff](../adr/0011-m5-environments-and-remote.md)
- [ADR 0012: M3–M5 integration and TEMPORARY source ceiling](../adr/0012-integration-m3-m5.md)
- [ADR 0013: guides and the round-5 features](../adr/0013-guides-and-round5-features.md)
- [ADR 0014: M3 fix pass, host receipts and bootstrap commits](../adr/0014-m3-fix-pass.md)
- [ADR 0015: M4 fix pass: merge integrity, the CI witness, one-file tracker adapters](../adr/0015-m4-fix-pass.md)
- [ADR 0016: M5 fix pass — data safety, remote handoff failures, hidden consoles](../adr/0016-m5-fix-pass.md)
- [ADR 0017: Suite back under eight minutes; fast lane; console windows traced to `spawnDetached`](../adr/0017-suite-speed-2.md)
- [ADR 0018: Integrate the M3, M4 and M5 fix passes](../adr/0018-integration-fix-passes.md)
- [ADR 0019: Simplification pass 2; the problem catalogue; caps follow the measured size](../adr/0019-simplification-pass-2.md)
- [ADR 0020: Whole-entry removal, precise hook rules and history-bound review](../adr/0020-fix-round-2.md)
- [ADR 0021: guides, the round-5 items and M6 as built](../adr/0021-guides-m6-build.md)
- [ADR 0022: Integrating M6 and completing the readiness audit](../adr/0022-integration-m6-and-audit.md)
- [ADR 0023: Final fix-and-trim pass](../adr/0023-final-fix-and-trim.md)
- [ADR 0024: Traceability closing pass](../adr/0024-closing-pass.md)
- [ADR 0025: Hook continuation joining and program matching](../adr/0025-hook-normalisation.md): fixes the two real mutation-2 defects.
- [ADR 0026: Shared review freshness and verification docs](../adr/0026-review-freshness-and-doc-drift.md): `proof.unchanged` everywhere; fixes traceability-2 F1–F3.
- [ADR 0027: Dogfood fixes](../adr/0027-dogfood-fixes.md): R60 pass at cap 5,300; prefers data, templates and better NEXTs.
- [ADR 0028: Simplification pass 3](../adr/0028-simplification-pass-3.md): 5,258 → 5,198 lines; restores the 5,200 ceiling.
- [ADR 0029: Final sign-off fixes](../adr/0029-final-sign-off-fixes.md): implements the final-opus and final-spark findings.
- [ADR 0030: SSH-signed human approvals (R62)](../adr/0030-signed-approvals.md): authority from signed tags over the Brief digest / exact tree.
- [ADR 0031: R64 parity-pass build specification](../adr/0031-parity-pass.md): G1–G10 plus usability; core ≤ 5,350.
- [ADR 0032: Parity pass as built (R64–R66)](../adr/0032-parity-pass-build.md): no new dependency, command, problem id, layer or stage.
- [ADR 0033: R62 hardening and the permanent baseline check](../adr/0033-r62-hardening.md): R62-A/B fixes; TRACE.yaml becomes a permanent suite check.
- [ADR 0034: Spark parity review fixes](../adr/0034-parity-fixes.md): the parity-spark blocker and majors, each with a failing-first regression.
- [ADR 0035: Last benchmark losses (R67)](../adr/0035-last-losses.md): F-E, safety rows, scoped repair; cap 5,420.
- [ADR 0037: Structural enforcement (R69)](../adr/0037-structural-enforcement.md): authority lives in git history and the host.
- [ADR 0038: Signed approvals by default (R70.1)](../adr/0038-signed-default.md): the unsigned mode becomes an explicit, warned opt-in.
- [ADR 0039: R72 human authority, shell accident guard and command counts](../adr/0039-r72.md): signed human records, the tokenizer hook parser and the S3/S4/S7 folds.
- [ADR 0040: R73/R74 local landing and usable command boundaries](../adr/0040-r73-r74.md): signed non-hosted landing, quickstart fixes; stacking CUT for v1.
- [ADR 0041: Signed steals and reliable suite verification](../adr/0041-steal-and-suite.md): the 11-path human-record audit; the 13 intermittent failures closed.
- [ADR 0042: R76 admission, complete review and anchored signing](../adr/0042-r76.md): run-5 fixes; cap 5,600.
- [ADR 0043: R77 release, admission and non-hosted landing](../adr/0043-r77.md): run-6 fixes; cap 5,640.
- [ADR 0044: Ship safely (R79 package A)](../adr/0044-ship-safely.md): adopter release/checks templates, backlog import, maintenance intake; zero `src/` lines.
- [ADR 0045: R78 baseline evidence and scratch ownership](../adr/0045-r78.md): same-run pass proof for TRACE cites; scratch-only temp dirs with a guard test.

ADR 0036 (R68 spike) exists only on the unmerged `spike/test-speed` branch at `334c58a`; R71 ruled on 2026-11-13 not to adopt it.

- [Architecture decision records](../adr/README.md)

### Benchmark (R61, R66–R73)

- [Benchmark protocol](../benchmark/PROTOCOL.md): objective head-to-head vs super-board, symphony-forge and sdlc-loop; "objectively better" means zero GAPs and zero LOSS.
- [Run 1 results](../benchmark/RESULTS.md): at `6d67cbe`, NOT objectively better; 12 GAP rows, usability LOSS vs super-board/symphony-forge.
- [Run 2 results](../benchmark/RESULTS-2.md): at `7fac0d6`, 12 GAPs closed, 1 new GAP; usability/safety LOSS vs symphony-forge.
- [Run 3 results](../benchmark/RESULTS-3.md): at `5113ce0`, "objectively better by protocol" — overturned by the audit.
- [Honesty audit of run 3 (Opus)](../benchmark/AUDIT.md): verdict does not stand; C2 self-approval and uneven counting led to R70.
- [Run 4 independent count (Sol)](../benchmark/COUNT-4-sol.md): signed Brief held; wait-answers forgeable; the S3/S4/S7 command gap led to R72.
- [Run 4 results (Spark)](../benchmark/RESULTS-4.md): at `162e63a`, 10 WIN / 3 TIE / 2 LOSS; F-J, F-H and the stacking CUT led to R73.
- [Run 5 results (Opus)](../benchmark/RESULTS-5-opus.md): at `2092219`, NOT objectively better; 0 GAP, 10 WIN / 4 TIE / 1 LOSS (safety vs symphony-forge); F-O/F-P/F-Q/F-R.
- [Run 5 results (Spark)](../benchmark/RESULTS-5-spark.md): at `2092219`, objectively better by its own count; 0 GAP, 14 WIN / 1 TIE / 0 LOSS.
- [Run 5 reconciliation](../benchmark/RECONCILE-5.md): scored usability TIE and safety LOSS vs symphony-forge; NOT objectively better; R76 fixes every item.
- [Run 6 results (Opus)](../benchmark/RESULTS-6-opus.md): at `d3b0128`, objectively better; 0 GAP, 12 WIN / 3 TIE / 0 LOSS; new defects F-S, F-R2, hook leaks.
- [Run 6 results (Spark)](../benchmark/RESULTS-6-spark.md): at `d3b0128`, objectively better; 0 GAP, 13 WIN / 2 TIE / 0 LOSS; every run-5 defect fixed live.
- [Run 6 reconciliation](../benchmark/RECONCILE-6.md): scored 0 GAP, 12 WIN / 3 TIE / 0 LOSS; objectively better at `d3b0128`; R77 fixes the open items.

### Research essence

- [sdlc-loop essence vs ADLC](../research/sdlc-loop-essence.md), 2026-11-13: 19 elements, 10 preserved / 8 weakened / 1 deliberately dropped; R66 restores 2–5.

### Dogfood

- [Dogfood run: ticket t-2 through ADLC itself](../dogfood/RUN.md), 2026-11-12: done through every stage; 8 major usability faults; landed patch in `change.patch`.

### Release

- [0.1.0 release notes](../release/0.1.0.md): draft; the `<<SHA>>`/`<<TESTS>>`/`<<LINES>>` placeholders were still open at `adlc@bc3df8c`.
- [Owner-only items before v0.1.0](../release/owner-items.md): 8 items needing the owner — stray key, approval key, push/PR, hosted CI, live sessions, GitHub landing, SSH handoff, npm publish.

### Baseline check

- [Software-factory capability ledger](../baseline/TRACE.yaml): B1–B48 with per-item evidence; enforced by a permanent suite test since `d8e2382`.
