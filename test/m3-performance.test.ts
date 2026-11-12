import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { expect, test } from 'vite-plus/test';
import { world } from './helpers/machine.js';
// Wall-clock limit: another build on the machine can slow one run, so this test alone gets
// three attempts at the unchanged limit (ADR 0017). It runs alone in the `timed` project.
test('hook.post-edit-nomatch-fast', { retry: 2 }, async () => {
  const w = await world(),
    a = w.machines[0]!;
  await a.git(['remote', 'set-head', 'origin', 'main']);
  expect((await a.run(['hook', 'SessionStart'])).code).toBe(0);
  const began = performance.now();
  const result = await a.run(['hook', 'PostToolUse'], {
    input: JSON.stringify({
      tool_name: 'Write',
      tool_input: { file_path: join(a.cwd, 'notes.md') },
    }),
  });
  const ms = performance.now() - began;
  expect(result.code, result.stderr).toBe(0);
  process.stdout.write(`post-edit no match: ${ms.toFixed(0)}ms\n`);
  expect(ms).toBeLessThan(300);
});

test('hook.pre-tool-nomatch-fast (S5)', { retry: 2 }, async () => {
  const w = await world(),
    a = w.machines[0]!;
  await a.git(['remote', 'set-head', 'origin', 'main']);
  const input = JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'git status' } });
  expect((await a.run(['hook', 'PreToolUse'], { input })).code).toBe(0);
  const began = performance.now(),
    result = await a.run(['hook', 'PreToolUse'], { input });
  const ms = performance.now() - began;
  expect(result.code, result.stderr).toBe(0);
  process.stdout.write(`pre-tool no match: ${ms.toFixed(0)}ms\n`);
  expect(ms).toBeLessThan(300);
});
