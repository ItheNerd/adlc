# Contributing

Use Node 24.11+ or 26 and npm. Install the pinned tools with `npm ci --ignore-scripts`;
the scripts use the local Vite+ binary, so a global `vp` is optional.

```sh
npm run check
npm run lint
npm run fmt -- --check
npm run typecheck
npm test
npm run build
npm run pack
npm run smoke:packed-bin
```

`npm run fmt` writes formatting. `build` runs `vp pack`; `pack` creates an npm
tarball and builds first. The smoke test installs that tarball offline and runs
the installed `adlc` bin. It retains its temporary directory for inspection;
set `ADLC_TEST_TMPDIR` to choose the parent directory.

## Tests

`npm test` packs and installs the CLI once per run (`test/helpers/cli.ts`), then runs
the files in parallel against it; see [test/README.md](test/README.md).

```sh
npm run test:fast                               # unit files, no packed CLI, about 5 s (ADR 0017)
npm run test:changed                            # files importing what you changed
npx vp test run test/m1.test.ts                 # one file
npx vp test run -t "proof.freshness"            # tests whose name matches
ADLC_TEST_KEEP=1 npx vp test run test/m1.test.ts  # keep the temp repos (path: ADLC_TEST_TMPDIR)
ADLC_GUARDRAILS_ALL=1 npx vp test run test/guardrails.test.ts  # show future-milestone diagnostics
```

Before adding a test, check existing coverage; extend fast unit tests first (R65).
A test has 240 s: a full-ticket flow drives over twenty CLI steps and takes about
200 s under Windows suite load. Reuse snapshots for smaller cases. Do not commit `.only`.

## Guardrails

Mechanical review rules enforce the standards. The historical violations are in
[docs/reviews/guardrail-violations.md](docs/reviews/guardrail-violations.md); M0 manual
spikes have explicit ADR 0001 rationales in the spec-sync allowlist.

| Rule                                                                                                                                                                  | Check                                        |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Imports go down the DESIGN §11 layers; `contracts` is pure                                                                                                            | `test/layers.test.ts`                        |
| `child_process` and `cross-spawn` only in `src/proc.ts`                                                                                                               | `test/layers.test.ts`                        |
| No `console` outside `src/cli.ts`                                                                                                                                     | oxlint `no-console` (`npm run check`)        |
| No `.only`                                                                                                                                                            | `allowOnly: false` in `vite.config.ts`       |
| No `shell: true`, no `Object.assign(new Error`, zod objects and plain `Error` only in their modules                                                                   | `test/guardrails.test.ts`                    |
| Every git `diff` argv has `--no-renames`; no two-dot range                                                                                                            | `test/guardrails.test.ts`                    |
| Next command is not `adlc --help`, has no `<placeholder>`; problem ids are `area.name`, each catalogued once and used                                                 | `test/guardrails.test.ts`, `test/m1.test.ts` |
| No unused export in `src/`                                                                                                                                            | `test/guardrails.test.ts`                    |
| Every DESIGN §12 acceptance id of a built milestone names a test                                                                                                      | `test/guardrails.test.ts` (`built` list)     |
| Human-only commands, flags and fields exit 8 under `ADLC_AGENT=1`                                                                                                     | `test/human-only.test.ts`                    |
| Every `src/` file has a line cap (DESIGN §11; ADR 0028 measured ceilings); 5,540 source (R73/R74, ADR 0040) and 900 prose lines; `AGENTS.md` 25, `CONTRIBUTING.md` 80 | `test/budget.test.ts`                        |
| `DESIGN.md` changes only with an ADR                                                                                                                                  | `spec` job in `.github/workflows/ci.yml`     |

Budgets count non-blank lines. Raising a cap is an ADR naming the feature it
buys, with its number in the override table in `test/budget.test.ts`. The explicit config → git, setup → host and
claim → env/approval, review → proof/approval, env → approval and proof → env edges are allowed within a layer. New modules need a layer assignment in
`test/layers.test.ts` and a row in DESIGN §11.

Implement one milestone from `docs/design/DESIGN.md` §12 at a time, on a branch.
Record tool choices, observed commands, limitations and spec deviations in `docs/adr/`.
M0 implements only `adlc --version` and `adlc --help`.

Review: the implementation agent builds and runs the checks above; an agent on a
different model then reviews the diff against [CODING_STANDARDS.md](CODING_STANDARDS.md)
and the spec, writing findings with IDs and severities to `docs/reviews/`. Blocker
and major findings are fixed, each with a regression test, before the commit.
How this repo runs that loop: [build loop](docs/wiki/process/build-loop.md).

From M3, use the last released CLI pinned by `requires` for this repo's own
ticket → session → proof → review → human merge loop. A candidate never runs
its own guards. A factory-repair share above 25% over a release triggers a
simplification ticket.

CI checks Node 24 and 26 on Linux, Windows and macOS. Release tags `v*` must
match `package.json` and point to a commit on main. Configure npm trusted
publishing for `.github/workflows/release.yml` before
releasing; the workflow publishes with provenance. Breaking releases need an
`adlc.yaml` migration note.
