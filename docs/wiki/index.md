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
- [Build rulings, 2026-11-11–12](decisions/2026-11-11-build-rulings.md): R50–R58 recorded budgets, reviews, round-5 features and round-6 guides dispositions; R59 ruled on the closing traceability ledger.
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

### Wiki pages

- [Brief: the ADLC software factory](brief.md)
- [Director rulings made during the build](decisions/2026-11-11-build-rulings.md)
- [Director rulings after council rounds 1–2](decisions/2026-11-11-director-rulings.md)
- [ADLC goal prompt](GOAL.md)
- [How this repo is built](process/build-loop.md)

### Reviews

- [Whole-repo audit: design, leanness, performance (Spark)](../reviews/audit-spark.md)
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
- [Re-verification of the M3 and M4 fix passes (Opus)](../reviews/reverify-m3-m4.md)
- [M5 independent re-verification — e8cb55d](../reviews/reverify-m5.md)
- [Traceability audit — de16f19 (2026-11-12)](../reviews/traceability.md)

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
- [Architecture decision records](../adr/README.md)
