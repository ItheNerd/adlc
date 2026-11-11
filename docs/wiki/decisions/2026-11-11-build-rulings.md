# Director rulings made during the build

Dated record of rulings made on 2026-11-11 while milestones M0–M2 were built. Earlier rulings (R1–R49) are
in [2026-11-11-director-rulings.md](2026-11-11-director-rulings.md). Process: [build-loop](../process/build-loop.md).

| # | Date | Ruling | Why | Source |
|---|---|---|---|---|
| R50 | 2026-11-11 | Per-module line numbers in DESIGN §11 are estimates used as tripwires, not hard caps. A module may exceed its number only after a deletion pass, with the new cap and reason in an ADR that a reviewer from another model challenges. | Sol stopped M2 half-built at `adlc@0f7575e` because five modules exceeded their estimates. | [ADR 0004](../../adr/0004-m2-module-budgets.md) |
| R51 | 2026-11-11 | The total runtime source cap rises from 4,000 to 4,600 lines. Supersedes the number in R24. | At `adlc@2adf5e8` the source was 2,783 lines; Spark's leanness review found about 5 lines recoverable and judged the growth essential protocol; M3–M6 are estimated at about 1,300 more. | [m2-spark.md](../../reviews/m2-spark.md), ADR 0006 |
| R52 | 2026-11-11 | Every milestone is reviewed by models other than its author on three lenses before the next starts: correctness (hand-driven), design and leanness, and mutation testing. | M1 passed all 76 of its tests yet Opus reproduced a forged human answer and three gate bypasses; mutation testing scored 39.7% at `adlc@c6e1248`. M2 passed 41 acceptance tests yet Opus reproduced six major protocol faults. | [m1-opus.md](../../reviews/m1-opus.md), [m1-fable-mutation.md](../../reviews/m1-fable-mutation.md), [m2-opus.md](../../reviews/m2-opus.md) |
| R53 | 2026-11-11 | Mechanical review rules become deterministic checks (guardrail tests, lint rules, CI steps); `CODING_STANDARDS.md` keeps only judgement calls. | Retro pattern: a rule a linter can check should not depend on a reviewer. | [ADR 0005](../../adr/0005-fast-suite-and-guardrails.md) |
| R54 | 2026-11-11 | M3, M4 and M5 are built in parallel worktrees only after the command and stage tables are restructured so each module owns its own entries. | Spark named `cli.ts` dispatch and the `stages.ts` approve chain as merge-conflict hot spots. | [m2-spark.md](../../reviews/m2-spark.md) |
| R55 | 2026-11-11 | The 14 features deferred in round 4 are ranked by the council after M6, against the measured line count. | They were each proposed by one member only; M1 came in about 30% under estimate, so room was unknown. | [round4-dispositions.md](../../council/round4-dispositions.md) |

## Environment facts learned

- On 2026-11-11 the owner's global git config had `core.fsmonitor=true`; each temporary test repo left a
  `git fsmonitor--daemon` process (1,451 were found running). Tests turn it off through `GIT_CONFIG_*`
  environment variables in `vite.config.ts` as of `adlc@2d495a9`. The global config was not changed.
- On 2026-11-11 this machine had no git author identity. The director commits with `-c user.name` and
  `-c user.email` per command; subagents that commit do the same.
- The npm name `adlc` was taken on 2026-11-11; the package is named `adlc-loop` and the bin is `adlc`
  ([ADR 0001](../../adr/0001-toolchain.md)).
- The full suite took 796 s at `adlc@0f7575e` and 253–289 s after the fast harness at `adlc@46f5d5a` (211 tests).
