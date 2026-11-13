import { randomUUID } from 'node:crypto';
import { appendFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { expect } from 'vite-plus/test';

/**
 * `ADLC_TEST_TRACE=<file>` appends one JSON line per process a helper starts: the test file, the
 * argv head, the wall time and, for a CLI step, how many git processes it started (git's own
 * trace2 log). `node scripts/test-times.mjs --trace <file>` ranks the files by it. Off by
 * default: tracing sets `GIT_TRACE2_EVENT` for the child, which a test may assert on.
 */
const file = process.env.ADLC_TEST_TRACE;

export async function traced<T>(
  kind: 'cli' | 'git' | 'exec',
  argv: string[],
  env: NodeJS.ProcessEnv | undefined,
  run: (env: NodeJS.ProcessEnv | undefined) => Promise<T>,
): Promise<T> {
  if (!file) return run(env);
  const state = expect.getState();
  const trace2 = join(file + '.git', randomUUID());
  if (kind === 'cli') mkdirSync(file + '.git', { recursive: true });
  const began = performance.now();
  try {
    return await run(kind === 'cli' ? { GIT_TRACE2_EVENT: trace2, ...env } : env);
  } finally {
    let git: number | undefined;
    let events: unknown[] = [];
    if (kind === 'cli') {
      try {
        events = readFileSync(trace2, 'utf8')
          .trim()
          .split('\n')
          .map((line) => JSON.parse(line));
        git = events.filter((e) => (e as { event: string }).event === 'start').length;
      } catch {
        git = 0;
      }
      rmSync(trace2, { force: true });
    }
    const row = {
      file: state.testPath?.replace(/.*[\\/]/, ''),
      // Right for a serial test; under `test.concurrent` it is the test that started last.
      test: state.currentTestName,
      kind,
      argv: argv.slice(0, 3),
      ms: Math.round(performance.now() - began),
      git,
      events: process.env.ADLC_SPIKE_DETAILS === '1' ? events : undefined,
      trace: process.env.ADLC_SPIKE_DETAILS === '1' ? trace2 : undefined,
    };
    appendFileSync(file, JSON.stringify(row) + '\n');
  }
}
