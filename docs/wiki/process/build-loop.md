# How this repo is built

History of the process used to build ADLC itself, recorded 2026-11-11. Every claim is dated; later entries win.
Until M3, when the repo starts running its own `adlc` loop (DESIGN §13), this loop is run by hand.

## People and models (as of 2026-11-11)

- **Owner**: sets the goal and requirements ([brief](../brief.md)); declared the software-factory baseline the
  base requirement on 2026-11-11.
- **Director**: Fable (Claude Fable 5.2). Writes the specs, rules on every open question, decides. Its rulings
  R1–R49 are in [director rulings](../decisions/2026-11-11-director-rulings.md).
- **Council**, three providers: Sol (`gpt-6.1-sol`, high effort), Opus 5.5 (medium), Spark (`muse-spark-1.3`, max)
  ([brief](../brief.md#council)). Each round, each member wrote independently; the director ruled.

## Design phase (2026-11-11, commit `bd8ccaa`)

1. Research reports on prior art in [docs/research/](../../research/).
2. Council round 1 (three proposals), round 2 (cross-critiques), round 3 (grilling: Sol protocol, Spark gate
   cheating, Opus leanness), all in [docs/council/](../../council/). The director's rulings followed each round;
   round-3 outcomes are in [round3-dispositions.md](../../council/round3-dispositions.md).
3. Result: [DESIGN.md](../../design/DESIGN.md) and the [wayfinder map](../../wayfinder/map.md).

## Milestones M0 and M1 (2026-11-11)

- M0 toolchain spike, commit `898f3de`, decision in [ADR 0001](../../adr/0001-toolchain.md).
- M1 local loop, commit `c6e1248` (76 tests), boundaries in [ADR 0002](../../adr/0002-m1-contract-boundaries.md).
- M1 was then reviewed independently by two council models, each on its own axis (commit `c43765b`):
  - Opus 5.5 for correctness and spec conformance ([m1-opus.md](../../reviews/m1-opus.md)): 18 findings, C1–C4 gate
    bypasses; verdict "not ready".
  - Spark for design, leanness and the agent/human surface ([m1-spark.md](../../reviews/m1-spark.md)): 22 findings
    plus 8 nits; verdict "approve with follow-ups".
- Council round 4 (2026-11-11, commit `c43765b`) voted on the baseline; DESIGN.md became the round-4 revision and the
  version M1 was built from was kept as [DESIGN.m1.md](../../design/DESIGN.m1.md).

## The loop for M2–M6 (adopted 2026-11-11)

Several implementers on different models build milestones in parallel, one milestone per branch. Each change goes:

1. **Build.** An implementation agent builds against DESIGN §12, keeps `npm test` (budgets, layers) green, records
   deviations in `docs/adr/`.
2. **Independent review.** Agents from a provider other than the implementer's review the diff, each on one axis:
   - *correctness*: spec conformance, reproductions run by hand, as the M1 Opus review did;
   - *design*: [CODING_STANDARDS.md](../../../CODING_STANDARDS.md), leanness, agent/human surface, as the M1 Spark
     review did;
   - *mutation*: break gate predicates and check that a test goes red (planned; first used in M2).
   Findings carry IDs and severities and are written to [docs/reviews/](../../reviews/).
3. **Fix.** Blocker and major findings are fixed, each with the review's reproduction as a regression test.
4. **Commit** on the milestone branch; `main` receives work only through a PR the owner merges.

The coding standards were first written on 2026-11-11 from the M1 findings above; standards a check could enforce
were proposed as tests and lint rules instead.

## Where the artifacts live

| Artifact | Location |
|---|---|
| Specification | [docs/design/DESIGN.md](../../design/DESIGN.md) |
| Spec deviations, tool choices | [docs/adr/](../../adr/) |
| Rulings and dispositions | [decisions/](../decisions/), [docs/council/](../../council/) |
| Reviews | [docs/reviews/](../../reviews/) |
| Review rules | [CODING_STANDARDS.md](../../../CODING_STANDARDS.md) |
| Agent entry point | [AGENTS.md](../../../AGENTS.md) (`CLAUDE.md` imports it) |
