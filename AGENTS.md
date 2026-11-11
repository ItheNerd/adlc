# ADLC

TypeScript CLI (`adlc`) that runs a gated agent development lifecycle.

## Where things live

- Spec: [docs/design/DESIGN.md](docs/design/DESIGN.md). §11 = modules, budgets, import layers; §12 = milestones and
  their acceptance test ids; §1 = glossary.
- Decisions: [docs/adr/](docs/adr/) (spec deviations, tool choices); rulings in [docs/wiki/](docs/wiki/index.md).
- Prior review findings: [docs/reviews/](docs/reviews/). Review rules: [CODING_STANDARDS.md](CODING_STANDARDS.md).
- Setup, commands, budgets and the review step: [CONTRIBUTING.md](CONTRIBUTING.md).

## Non-negotiables

1. `npm test` stays green, including `test/budget.test.ts` (line caps) and `test/layers.test.ts` (imports go down
   DESIGN §11 layers). Raise a cap or add a layer only through an ADR.
2. Work on a branch; never commit to `main`.
3. A spec change lands as an ADR in `docs/adr/` (what changes, why) in the same change as the DESIGN.md edit.
