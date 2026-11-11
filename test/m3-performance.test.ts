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
