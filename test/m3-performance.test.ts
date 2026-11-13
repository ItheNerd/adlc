import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { world } from './helpers/machine.js';
import { hookTimings } from './helpers/hook-timing.js';
// Wall-clock limit: another build on the machine can slow one run, so this test alone gets
// three attempts at the unchanged limit (ADR 0017). It runs alone in the `timed` project.
test('hook.post-edit-nomatch-fast', { retry: 2 }, async () => {
  const w = await world(),
    a = w.machines[0]!;
  await a.git(['remote', 'set-head', 'origin', 'main']);
  const ms = await hookTimings(a, 'PostToolUse', {
    tool_name: 'Write',
    tool_input: { file_path: join(a.cwd, 'notes.md') },
  });
  process.stdout.write(`post-edit no match: ${ms.toFixed(0)}ms\n`);
  expect(ms).toBeLessThan(300);
});

test('hook.pre-tool-nomatch-fast (S5)', { retry: 2 }, async () => {
  const w = await world(),
    a = w.machines[0]!;
  await a.git(['remote', 'set-head', 'origin', 'main']);
  const ms = await hookTimings(a, 'PreToolUse', {
    tool_name: 'Bash',
    tool_input: { command: 'git status' },
  });
  process.stdout.write(`pre-tool no match: ${ms.toFixed(0)}ms\n`);
  expect(ms).toBeLessThan(300);
});
