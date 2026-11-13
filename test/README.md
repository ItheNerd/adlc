# Test infrastructure

E2E tests spawn the built CLI against temp repos with a local bare `origin`. External tools are
PATH stubs that record every call and answer from a per-test scenario. No network.

| File                                 | Gives you                                                               |
| ------------------------------------ | ----------------------------------------------------------------------- |
| `helpers/machine.ts`                 | `world()`: one bare origin, N clones ("machines"), stubs on PATH, `run` |
| `helpers/stubs.ts`                   | `installStubs`, `exec`, `pathWithout`, `launcher`, types `Rule`, `Call` |
| `helpers/net.ts`                     | `occupy` / `isFree` (ports), `readEnvFile`, `clock` (fake time)         |
| `stubs/{gh,openspec,ssh,claude}.mjs` | the stub implementations; `core.mjs` is the shared engine               |
| `stubs/wrap.mjs`, `stubs/clock.mjs`  | pass-through wrapper for a real tool (git); `Date` preload              |
| `helpers/memory.ts`                  | `memoryGit` (no git process), fixtures, `run` (an owner's command)      |
| `helpers/trace.ts`                   | `ADLC_TEST_TRACE`: one line per process a helper starts (see below)     |
| `infra.*.test.ts`                    | self-tests for all of the above; read them for more examples            |

`helpers/repo.ts` is the single-clone helper used by the M1 tests; `helpers/cli.ts` builds what
a run shares; `helpers/global.ts` owns the run's scratch directory.

## What a run shares

- One scratch directory per run (`ADLC_TEST_TMPDIR`, removed at the end; `ADLC_TEST_KEEP=1`
  keeps it). Every temp repo, world and stub directory lives in it, so files run in parallel.
- One CLI: built, packed and installed from the tarball on first use (`packedCli()`), then
  reused by every file and worker. `ADLC_TEST_CLI` names a prebuilt `cli.js` instead.
- Snapshots (`repo.ts`): the default `repo()` and ticket t-1 at each stage (`started`, `gather`,
  `grill`, `plan`, `build`, `verify`, `land`) are produced once, by the real CLI, then copied
  per test. `ready()` in `m4-ready.ts` starts from `land` when it is given nothing to change
  and from `verify` when only the review differs.
  `started(r)` and `toStage(r, stage)` copy a snapshot when `r` is an untouched default repo;
  after any `r.run`/`r.git`/`r.commit`, or with custom `checks`, they run every CLI step. A
  snapshot repo has `origin/HEAD` set, as after `git clone`; a custom-`checks` repo and every
  `world()` do not, so both ways of finding the default branch stay covered.
- Worlds (`machine.ts`): a `world()` whose committed `adlc.yaml` does not depend on where the
  world lives (no `wrap`, no config derived from a machine path) is a copy of one built once
  per run for that config, with `origin/HEAD` set. Its leading `ticket new …` and `start …`
  steps (no `--spawn`, no options but `input`) are run by the real CLI the first time a test
  asks for that exact sequence and copied afterwards. The chain ends at the first other helper
  call (`git`, `commit`, `exec`, `runUntil`, `stubs.script`, any other CLI step), at a failed
  step, at a step that called a stub, when two calls are issued together (a race stays a
  race), or when any file under the world changed (size and mtime of every file are compared).
  The committed `machines.<name>.path` of a copy names a directory that no longer exists, so
  `handoff --to` throws in a copied world: pass `fresh: true`, which builds everything in place
  and leaves `origin/HEAD` unset, as `wrap` worlds are.
- `once(name, build)` in `cli.ts` is the primitive: one build per run across workers.
- Git for this run: `mingw64/bin/git.exe` goes first on PATH on Windows, because the
  `Git/cmd/git.exe` on a normal PATH is a launcher that starts it (two processes per call;
  `ADLC_TEST_GIT_LAUNCHER=1` keeps the launcher). `maintenance.auto`, `receive.autogc` and
  `gc.auto` are off (`test.env` in `vite.config.ts`): no detached housekeeping per fetch and push.
- Shared setup keeps its normal deadlines but honors a larger CLI `--hookTimeout`;
  reproduction barriers use their test's effective timeout, including `--testTimeout`.
- A test that asserts wall time, or a stress test, goes in a `*performance.test.ts` file: those
  run one at a time, after the parallel files (`timed` project in `vite.config.ts`). Only a test
  with a wall-clock limit sets `{ retry: 2 }` (three attempts at the unchanged limit), since
  another build on the machine can still slow one run; nothing else is retried.
- The run fails at teardown if any temp repo started a `git fsmonitor--daemon`: spawn git with
  the inherited env (`test.env` in `vite.config.ts` turns fsmonitor off), never a stripped one.

## Fast lane and timings

```sh
npm run test:fast      # budget, contracts, guardrails, layers, mutation-unit, proc: no CLI, 5 s
npm run test:changed   # files that import what you changed (uncommitted); add a ref for a branch
npx vp test run --reporter=default --reporter=json --outputFile=run.json
npm run test:times -- run.json [before.json]   # files by wall time; --tests 30 for tests
ADLC_TEST_TRACE=$PWD/trace.jsonl npx vp test run test/m2-fixes.test.ts
npm run test:times -- --trace trace.jsonl      # CLI steps and git processes per file
```

`--changed` follows imports. An e2e file reaches `src/` only through the packed CLI, so after a
`src/` change it selects the unit files that import the module; run the milestone's e2e file by
name as well. CI runs everything.

## R68 experimental runner

The default remains the packed executable. `ADLC_TEST_IN_PROCESS=1` selects an integration
pilot in `m1`, `m1-review`, `m2-fixes`, `m2-admission` and `m3-review` only. `helpers/cli-run.ts`
chooses the runner; `helpers/in-process.ts` loads the installed package into a fresh VM module
graph for every call, with private argv, environment, streams and exit code. Only immutable
bundle text is shared. The worker enables Node's experimental VM modules; no dependency or
runtime CLI API is added. See [ADR 0036](../docs/adr/0036-test-speed-spike.md) for measurements
and the adoption decision.

Set `ADLC_TEST_CONCURRENCY=1` for a loaded machine or serial measurements. The default is
three cases per worker. In this Vitest version `--maxConcurrency` does not override inherited
project settings; the environment setting reaches both projects without changing deadlines.

Hooks, interactive approval, init, `--spawn`, explicit Node preloads and every `runUntil`
remain real processes. Signing (`signed-approvals`, `r62-hardening`), hooks (`m3-hooks`,
`m3-performance`), Windows command shims (`proc`, `infra.stubs`) and `smoke:packed-bin` retain
their process checks. Other e2e files also remain on the binary during this pilot.

`ADLC_SPIKE_DETAILS=1` adds raw Git trace2 events to `ADLC_TEST_TRACE`. The optional Node
preload `test/stubs/spike-trace.mjs` writes process accounting only when
`ADLC_SPIKE_SPAWNS=<file>` is set. Keep these files outside `dist/`, which builds clean.
`node scripts/test-speed-report.mjs <prefix>` reads `<prefix>.json`, `<prefix>-trace.jsonl`
and `<prefix>-spawns.jsonl`. Its startup fraction describes the packed calls only.

`scripts/test-speed-mutations.mjs` runs the `final-sol` catalogue serially, retaining reports
and restoration hashes under `.spike/mutations-<phase>`. Set `ADLC_SPIKE_HOME` to an isolated
scratch parent: every tool invocation receives a fresh HOME, USERPROFILE and global Git
config path there. `before` limits selections to the five pilot files; `after` uses the
recorded covering selections. Original edits and eight mechanically updated anchors are
retained in `docs/reviews/r68-mutants.json`. Each invocation builds its own fixture snapshots;
snapshots from a different fingerprint implementation must never be reused for a mutant.

## A world

```ts
import { world } from './helpers/machine.js';

test.concurrent('race.two-takers', async () => {
  const w = await world({ machines: ['a', 'b'] });
  const [a, b] = w.machines;
  const r = await a!.run(['take', 't-1']); // { code, stdout, stderr, json, killed }
  expect(r.json.ok).toBe(true);
});
```

- Each machine is `<w.dir>/<name>`, a clone of `w.bare` with `user.*`, `adlc.machine=<name>` and
  `adlc.id=<name>/000N`. `adlc.yaml` on `main` is this repo's, with `verify` built from `checks`
  and `machines.<name> = { labels: [name], ssh: name, path }`; the `config` callback edits it
  before the first commit. Worktrees land in `<w.dir>/<name>.wt/<key>` (the default `env.root`).
- `m.run(args, { at, env, json, input })` runs the CLI with `ADLC_AGENT=0`, the stub bin first on
  PATH, and `--json` appended unless `json: false`. `json` is the parsed envelope or `null`.
  `input` feeds stdin (hook payloads). `m.git`, `m.commit`, `m.exec(argv)` run on the same env.
- Every git process in a world reads `<w.dir>/gitconfig` instead of your global config
  (`GIT_CONFIG_GLOBAL`): no fsmonitor daemons, no CRLF conversion, no personal hooks or signing.
- `w.stubs` is shared by all machines: one GitHub, one ssh network, one call log.
- The CLI is the run's one packed build (above); `ADLC_TEST_TMPDIR` names the parent of the
  run's scratch directory.

## Scenarios

`w.stubs.script(tool, scenario)` writes `<stubs>/<tool>.json`. `rules` come first: the first rule
whose `match` is a prefix of argv (`*` = any one argument) and that still has hits left answers.
With no rule, the tool's built-in answers; with neither, the stub exits 97 and says so.

```ts
type Rule = {
  match: string[];
  times?: number; // retire after N hits
  stdout?: string;
  stderr?: string;
  code?: number;
  builtin?: boolean; // built-in answers too; `code` still overrides
  set?: Record<string, unknown>; // after answering: dotted paths into the tool's state
  hang?: string; // kill point, see below
};
```

`w.stubs.calls(tool?)` returns `{ tool, argv, cwd, env, stdin, pid, at }[]`, oldest first; `env`
holds the `ADLC_*`, `GH_*`, `GIT_*`, `COMPOSE_*` and `CLAUDE_*` variables. `waitForCall(fn)` polls
for a call from a detached process. `read(tool)` returns the tool's current state.

### gh

State lives in `gh.json`: `repo`, `defaultBranch`, `origin` (the bare repo; `world` sets it),
`protection`, `checks`, `prs`, `issues`, `api`. Built-ins: `pr create|view|list|checks|merge|close`,
`issue create|list|view|edit|close|reopen`, `label create`, `api <path>` (GET), `repo view`
(`deleteBranchOnMerge` from the state), `auth status`.

```ts
await w.stubs.script('gh', {
  origin: w.bare.replaceAll('\\', '/'),
  protection: { required_status_checks: { strict: true, contexts: ['ci'] } },
  checks: [{ name: 'ci', bucket: 'pending' }], // pending | pass | fail; required: false to exclude
  // First `pr checks` reads "pending" (exit 8), then CI turns green.
  rules: [{ match: ['pr', 'checks'], times: 1, builtin: true, set: { 'checks.0.bucket': 'pass' } }],
});
expect((await a!.run(['land', 't-1'])).code).toBe(3); // land.ci-pending-exit-3
expect((await w.stubs.calls('gh')).map((c) => c.argv.slice(0, 2))).toContainEqual(['pr', 'create']);
// The human merges: run the stub yourself. It squashes into origin's main for real.
await a!.exec(['gh', 'pr', 'merge', '1', '--squash', '--match-head-commit', head]);
```

- An open PR's `headRefOid` is read live from `origin`, so a later push moves it and
  `--match-head-commit <old sha>` is refused (exit 1, "Head branch was modified").
- `pr checks --required` exits 0 / 1 (failed) / 8 (pending) like gh; with `--json` it exits 0.
- `gh api repos/{owner}/{repo}/branches/<b>[/protection[/required_status_checks]]` derives from
  `protection` (unset: `protected: false`, `/protection` is a 404 with exit 1). Any other path is
  served from `api: { '<path>': <json> }`. For "unreadable", script a rule with `code: 1`.
- `issue list` defaults to open, newest first, 30 rows, as gh does. `--search` is a substring match.
- `--jq` is refused on purpose: parse the JSON. Writes through `gh api -X …` need a rule.

### openspec

`validate <change> [--strict] [--json]` and `archive <change> --yes` act on `openspec/changes/` in
cwd, with the JSON shape recorded in ADR 0001.

```ts
config: (c) => {
  c.plan.validate = ['openspec', 'validate', '{key}', '--strict', '--json'];
};
await w.stubs.script('openspec', { invalid: { 't-1': 'must include at least one scenario' } });
```

### ssh

`ssh [opts] <host> [--] <command>` runs the command with a POSIX `sh` inside that host's clone.
`world` registers every machine as a host under its name, with that machine's env; the caller's
`ADLC_*` variables are not forwarded. Rules match `[host, command]`.

```ts
const w = await world({
  machines: ['laptop', 'box'],
  config: (c) => {
    c.machines.box.agent = ['claude', '-p', 'adlc next'];
  },
});
await laptop!.run(['handoff', 't-1', '-m', 'final test on box', '--to', 'box']);
const agent = await w.stubs.waitForCall((c) => c.tool === 'claude'); // detached: poll for it
expect(agent.cwd).toContain('box.wt');
```

`adlc` itself is on the stub PATH, so the remote `adlc take` runs the same build.

### claude

Records the launch and exits 0 (`--version` prints one). Use rules for anything else:
`{ match: ['-p'], code: 1, stderr: 'usage limit reached\n' }`.

## Kill points

A rule with `hang: '<name>'` makes the stub signal and block; `runUntil` then kills the whole
process tree with SIGKILL. On Windows it ends the CLI first and the blocked stub's tree after
it (`taskkill /T /F`): one `taskkill /T` on the CLI ends the tree in no fixed order, and a CLI
that outlives its stub by a moment reports the failed git step instead of dying mid-step.

```ts
const w = await world({ wrap: ['git'] }); // route the CLI's git through stubs/wrap.mjs
await w.stubs.script('git', { rules: [{ match: ['push'], times: 1, hang: 'before-push' }] });
const r = await a!.runUntil('before-push', ['advance', 't-1']); // crash.commit-then-kill-before-push
expect(r.killed).toBe(true);
```

`{ match: ['push'], times: 1, builtin: true, code: 1 }` runs the real push and then reports
failure (lost acknowledgement). Kill points exist only where the CLI spawns something on PATH.
A crash between two in-process steps needs a seam in `src/` that does not exist yet.

For an interleaving without killing the CLI, `{ pause: 'name', builtin: true }` signals
`stubs.hung('name')` and waits before running the real command. `stubs.release('name')`
continues it. Always release in `finally`; without `builtin: true` the rule answers
instead of running the tool, so it cannot prove a rejected or accepted real push.

## Missing tools, ports, time

```ts
const env = { [pathKey]: await pathWithout(w.dir, ['gh']) }; // gh absent, git/node/sh kept
expect((await a!.run(['land', 't-1'], { env })).code).toBe(7); // land.requires-gh

const first = await readEnvFile(join(worktree, '.adlc.env'));
const held = await occupy(Number(first.ADLC_PORT_BASE)); // env.port-bind-collision-next-block
await held.close();

await a!.run(['next', 't-1'], { env: clock('2026-01-01T00:00:00Z') }); // CLI and its node children
```

## Limits

- On Windows the stubs are `.cmd` shims: an argument containing a newline is cut at the newline.
  Pass multi-line text through a file or stdin (`--body-file`), which the gh stub reads.
- The ssh stub needs a POSIX `sh` (Git for Windows ships one). Real ssh options are parsed, not
  honoured.
- `gh pr merge` does not enforce branch protection or checks; the CLI reads those itself.
  `--rebase` is recorded as one commit on the base.
- Stubs read stdin to the end, so spawn them with stdin closed or ignored, as `proc` does.

Place new milestone behaviour in `m1`-`m6` tests; reproductions of review findings in
`m3fix`-`m5fix`, `fix2`, or `integration` tests. Pure parser mutations belong in
`mutation-unit`; protocol mutations in `mutation-*`; mechanical rules in `guardrails`.
`m3fix-attestation.ts` and `m4-ready.ts` are shared scenario helpers, not test files.
Wall-clock thresholds live only in `*performance.test.ts`.
