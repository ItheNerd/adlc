import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { world } from './helpers/machine.js';
import { hookTimings } from './helpers/hook-timing.js';

test('hook.twenty-warm-no-match-measurements', async () => {
  const w = await world(),
    a = w.machines[0]!;
  await a.git(['remote', 'set-head', 'origin', 'main']);
  const input = {
    tool_name: 'Write',
    tool_input: { file_path: join(a.cwd, 'notes.md') },
  };
  expect(await hookTimings(a, 'PostToolUse', input)).toBeGreaterThan(0);
});

test('hook.twenty-pre-tool-no-match-measurements', { retry: 2 }, async () => {
  const w = await world(),
    a = w.machines[0]!;
  await a.git(['remote', 'set-head', 'origin', 'main']);
  const input = { tool_name: 'Bash', tool_input: { command: 'git status' } };
  expect(await hookTimings(a, 'PreToolUse', input)).toBeLessThan(300);
});
