import { basename } from 'node:path';
import { expect } from 'vite-plus/test';
import { main } from './in-process.js';
import { exec } from './stubs.js';
import { terminalArgs } from './terminal.js';
import { traced } from './trace.js';

const converted = new Set([
  'm1.test.ts',
  'm1-review.test.ts',
  'm2-fixes.test.ts',
  'm2-admission.test.ts',
  'm3-review.test.ts',
]);
type Options = { cwd: string; env?: NodeJS.ProcessEnv; input?: string; timeoutMs?: number };

/** Keep process contracts on the binary, including preloads, interactive approval and kill points. */
export function cliRun(bin: string, args: string[], options: Options) {
  const mode = process.env.ADLC_TEST_IN_PROCESS;
  const selected = mode === '1' && converted.has(basename(expect.getState().testPath ?? ''));
  if (
    selected &&
    !['hook', 'approve', 'init'].includes(args[0] ?? '') &&
    !args.includes('--spawn') &&
    !options.env?.NODE_OPTIONS
  ) {
    return traced('cli', args, options.env, (env) =>
      main(args, env ?? {}, options.cwd, bin, options.input),
    );
  }
  return exec([process.execPath, ...terminalArgs(args, options.env), bin, ...args], options);
}
