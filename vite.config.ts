import { defineConfig } from 'vite-plus';

const ignorePatterns = ['dist/**', '.agents/**', '.claude/**', 'assets/**', 'docs/**'];

export default defineConfig({
  lint: {
    ignorePatterns,
    options: { typeAware: true, typeCheck: true },
  },
  fmt: { ignorePatterns, singleQuote: true },
  test: {
    include: ['test/**/*.test.ts'],
    // A global core.fsmonitor=true would leave one daemon per temp repo.
    env: {
      GIT_CONFIG_COUNT: '1',
      GIT_CONFIG_KEY_0: 'core.fsmonitor',
      GIT_CONFIG_VALUE_0: 'false',
    },
    // Packed fixtures share dist; concurrent builds also saturate Windows git spawning.
    fileParallelism: false,
    maxConcurrency: process.platform === 'win32' ? 2 : 5,
    testTimeout: 120_000,
    hookTimeout: 120_000,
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
