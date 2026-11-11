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

Runtime source has a hard cap of 4,000 non-blank lines; shipped agent prose has
a cap of 900. Budget tests run in `npm test`. Raising a cap requires an ADR naming
the feature it buys. Imports go down the layers in DESIGN.md §11; the explicit
config → git and setup → host edges are allowed within a layer. `contracts` stays
pure. New modules need a layer assignment in `test/layers.test.ts`.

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
