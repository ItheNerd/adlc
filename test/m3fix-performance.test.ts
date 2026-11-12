import { performance } from 'node:perf_hooks';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { world } from './helpers/machine.js';

test('hook.twenty-warm-no-match-measurements', async () => {
  const w = await world(),
    a = w.machines[0]!;
  await a.git(['remote', 'set-head', 'origin', 'main']);
  const input = JSON.stringify({
    tool_name: 'Write',
    tool_input: { file_path: join(a.cwd, 'notes.md') },
  });
  expect((await a.run(['hook', 'PostToolUse'], { input })).code).toBe(0);
  const timings = [];
  for (let i = 0; i < 20; i++) {
    const start = performance.now();
    expect((await a.run(['hook', 'PostToolUse'], { input })).code).toBe(0);
    timings.push(Math.round(performance.now() - start));
  }
  process.stdout.write(`20 warm no-match ms: ${JSON.stringify(timings)}\n`);
});

test('hook.twenty-pre-tool-no-match-measurements', { retry: 2 }, async () => {
  const w = await world(),
    a = w.machines[0]!;
  await a.git(['remote', 'set-head', 'origin', 'main']);
  const input = JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'git status' } });
  const timings = [];
  for (let i = 0; i < 20; i++) {
    const start = performance.now();
    expect((await a.run(['hook', 'PreToolUse'], { input })).code).toBe(0);
    timings.push(Math.round(performance.now() - start));
  }
  process.stdout.write(`20 pre-tool no-match ms: ${JSON.stringify(timings)}\n`);
  expect([...timings].sort((a, b) => a - b)[10]).toBeLessThan(300);
});
