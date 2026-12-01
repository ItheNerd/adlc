import { availableParallelism } from 'node:os';
import { defineConfig } from 'vite-plus';

const all = 'test/**/*.test.ts';
const timed = ['test/**/*performance.test.ts', 'test/closing-readme.test.ts'];
const ignorePatterns = ['dist/**', '.agents/**', '.claude/**', 'assets/**', 'docs/**'];

export default defineConfig({
  lint: {
    ignorePatterns,
    options: { typeAware: true, typeCheck: true },
    // Output goes through the envelope in src/cli.ts; a stray print corrupts --json.
    rules: { 'no-console': 'error' },
    overrides: [{ files: ['src/cli.ts', 'scripts/**'], rules: { 'no-console': 'off' } }],
  },
  fmt: { ignorePatterns, singleQuote: true },
  test: {
    // A committed `.only` fails the run instead of silently skipping the rest of the suite.
    allowOnly: false,
    expect: { requireAssertions: true },
    // A global core.fsmonitor=true would leave one daemon per temp repo. Housekeeping is off
    // too: every fetch and every push otherwise starts a detached `git maintenance run --auto`
    // that finds nothing to do in a repo of ten commits (two of a step's ~25 processes).
    env: {
      GIT_CONFIG_COUNT: '4',
      GIT_CONFIG_KEY_0: 'core.fsmonitor',
      GIT_CONFIG_VALUE_0: 'false',
      GIT_CONFIG_KEY_1: 'maintenance.auto',
      GIT_CONFIG_VALUE_1: 'false',
      GIT_CONFIG_KEY_2: 'receive.autogc',
      GIT_CONFIG_VALUE_2: 'false',
      GIT_CONFIG_KEY_3: 'gc.auto',
      GIT_CONFIG_VALUE_3: '0',
    },
    // One scratch directory per run; the packed CLI and repo snapshots are built into it once,
    // on first use, and shared by every file and worker (test/helpers/cli.ts).
    globalSetup: ['test/helpers/global.ts'],
    // Files run in parallel; each test owns a temp repo under the run's scratch directory.
    // R77: bound competing Windows process trees; retain explicit races and per-file concurrency.
    // Two files keep signed flows within their unchanged limits under concurrent verification (ADR 0043).
    maxWorkers: Math.max(1, Math.min(2, Math.floor(availableParallelism() / 2))),
    maxConcurrency: 3,
    // Full-ticket flows drive over twenty CLI steps; under Windows suite load they take 200 s.
    testTimeout: 240_000,
    hookTimeout: 240_000,
    // Timing tests and the literal README's fixed child deadline need an uncontended process budget.
    // A `perf.*` test asserts wall time (DESIGN §12: status over 100 branches in under 5 s), so
    // its files run after the parallel ones, one test at a time, with nothing else of this run
    // competing for processes. Another build on the machine still can, so the two tests with a
    // wall-clock limit carry `retry: 2` themselves; no other test is retried.
    projects: [
      { extends: true, test: { name: 'parallel', include: [all], exclude: timed } },
      {
        extends: true,
        test: {
          name: 'timed',
          include: timed,
          fileParallelism: false,
          sequence: { groupOrder: 1 },
        },
      },
    ],
  },
  pack: {
    entry: ['src/cli.ts'],
    format: 'esm',
    platform: 'node',
    target: 'node24',
    dts: false,
    outExtensions: () => ({ js: '.js' }),
    shims: true,
    deps: { alwaysBundle: ['yaml', 'zod', 'cross-spawn', 'pngjs', 'jpeg-js'] },
  },
});
