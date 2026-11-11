import { availableParallelism } from 'node:os';
import { defineConfig } from 'vite-plus';

const all = 'test/**/*.test.ts';
const timed = 'test/**/*performance.test.ts';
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
    // A global core.fsmonitor=true would leave one daemon per temp repo.
    env: {
      GIT_CONFIG_COUNT: '1',
      GIT_CONFIG_KEY_0: 'core.fsmonitor',
      GIT_CONFIG_VALUE_0: 'false',
    },
    // One scratch directory per run; the packed CLI and repo snapshots are built into it once,
    // on first use, and shared by every file and worker (test/helpers/cli.ts).
    globalSetup: ['test/helpers/global.ts'],
    // Files run in parallel; each test owns a temp repo under the run's scratch directory.
    // Process creation is the bottleneck, so more parallel tests only stretch each one.
    maxWorkers: Math.max(1, Math.min(3, Math.floor(availableParallelism() / 2))),
    maxConcurrency: 2,
    // Full-ticket flows drive over twenty CLI steps; under Windows suite load they take 200 s.
    testTimeout: 240_000,
    hookTimeout: 240_000,
    // A `perf.*` test asserts wall time (DESIGN §12: status over 100 branches in under 5 s), so
    // its files run after the parallel ones, with nothing else competing for processes.
    projects: [
      { extends: true, test: { name: 'parallel', include: [all], exclude: [timed] } },
      {
        extends: true,
        test: {
          name: 'timed',
          include: [timed],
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
    deps: { alwaysBundle: ['yaml', 'zod', 'cross-spawn'] },
  },
});
