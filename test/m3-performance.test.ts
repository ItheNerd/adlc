import { join } from 'node:path';
import { beforeAll, expect, test } from 'vite-plus/test';
import { world, type Machine } from './helpers/machine.js';
import { hookTimings } from './helpers/hook-timing.js';
import { setupTimeout } from './helpers/cli.js';
// Wall-clock limit: another build on the machine can slow one run, so this test alone gets
// three attempts at the unchanged limit (ADR 0017). It runs alone in the `timed` project.
let a: Machine;
beforeAll(async () => {
  const w = await world(),
    machine = w.machines[0]!;
  a = machine;
  await a.git(['remote', 'set-head', 'origin', 'main']);
  expect((await a.run(['status'])).code).toBe(0);
}, setupTimeout(120_000));

test(
  'hook.post-edit-nomatch-fast / hook.twenty-warm-no-match-measurements',
  { retry: 2 },
  async () => {
    const ms = await hookTimings(a, 'PostToolUse', {
      tool_name: 'Write',
      tool_input: { file_path: join(a.cwd, 'notes.md') },
    });
    process.stdout.write(`post-edit no match: ${ms.toFixed(0)}ms\n`);
    expect(ms).toBeLessThan(300);
  },
);

test(
  'hook.pre-tool-nomatch-fast (S5) / hook.twenty-pre-tool-no-match-measurements',
  { retry: 2 },
  async () => {
    const ms = await hookTimings(a, 'PreToolUse', {
      tool_name: 'Bash',
      tool_input: { command: 'git status' },
    });
    process.stdout.write(`pre-tool no match: ${ms.toFixed(0)}ms\n`);
    expect(ms).toBeLessThan(300);
  },
);
