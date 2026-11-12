import { mkdir, writeFile, symlink } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { world } from './helpers/machine.js';

test('F14 F15 hook.ignores-poisoned-cache-and-refuses-file-symlink', async () => {
  const w = await world({
      config(c) {
        c.protect.paths = ['private/**'];
        c.protect.main_checkout = false;
      },
    }),
    a = w.machines[0]!;
  await a.git(['remote', 'set-head', 'origin', 'main']);
  const hook = (file: string) =>
    a.run(['hook', 'PreToolUse'], {
      input: JSON.stringify({ tool_name: 'Write', tool_input: { file_path: join(a.cwd, file) } }),
    });
  expect((await hook('src/app.ts')).code).toBe(0);
  const tip = await a.git(['rev-parse', 'origin/main']),
    cache = join(a.cwd, '.git/adlc/host');
  await mkdir(cache, { recursive: true });
  await writeFile(join(cache, `${tip}.yaml`), 'protect: {paths: [], main_checkout: false}\n');
  expect((await hook('private/key')).stderr).toContain('protected: ask a human');
  await mkdir(join(a.cwd, 'private'));
  await writeFile(join(a.cwd, 'private/key'), 'secret');
  await symlink(join(a.cwd, 'private/key'), join(a.cwd, 'src/link.ts'));
  const linked = await hook('src/link.ts');
  expect(linked.code).toBe(2);
  expect(linked.stderr).toContain('canonical path');
  await a.git(['pack-refs', '--all']);
  expect((await hook('private/key')).code).toBe(2);
  expect((await hook('src/app.ts')).code).toBe(0);
});

test('F16 hook.session-start-keeps-human-stop-context', async () => {
  const w = await world(),
    a = w.machines[0]!;
  expect(
    (
      await a.run([
        'ticket',
        'new',
        'Stopped work',
        '--size',
        'xs',
        '--body',
        '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- Check greeting',
      ])
    ).code,
  ).toBe(0);
  const started = await a.run(['start', 't-1']),
    at = started.json.data.worktree;
  expect(
    (await a.run(['wait', 't-1', '--reason', 'reserved', '-q', 'Which greeting?'], { at })).code,
  ).toBe(4);
  const context = await a.run(['hook', 'SessionStart'], { at });
  expect(context.code).toBe(0);
  expect(context.stdout).toContain('adlc approve t-1');
});

test('F22 hook.feedback-prefixes-option-like-file-names', async () => {
  const w = await world({
      config(c) {
        c.verify.on_edit = [
          {
            paths: ['--fix.ts'],
            run: [
              process.execPath,
              '-e',
              'if(process.argv[1]!=="./--fix.ts")process.exit(1)',
              '{file}',
            ],
          },
        ];
      },
    }),
    a = w.machines[0]!;
  const run = (file: string) =>
    a.run(['hook', 'PostToolUse'], {
      input: JSON.stringify({ tool_name: 'Write', tool_input: { file_path: join(a.cwd, file) } }),
    });
  expect((await run('--fix.ts')).code).toBe(0);
  expect((await run('notes.md')).code).toBe(0);
});

test.each([
  '[]',
  'null',
  '{}',
  '{"tool_name":"Write","tool_input":[]}',
  '{"tool_name":"Read","tool_input":{}}',
  '{"tool_name":"Write","tool_input":{"file_path":17}}',
  '{"tool_name":"Write","tool_input":{"file_path":""}}',
])('hook.malformed-input-fails-closed %s', async (input) => {
  const w = await world(),
    a = w.machines[0]!;
  const bad = await a.run(['hook', 'PreToolUse'], { input });
  expect(bad.code).toBe(2);
  expect(bad.stderr).toContain('NEXT:');
  expect(
    (
      await a.run(['hook', 'PreToolUse'], {
        input: JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'git status' } }),
      })
    ).code,
  ).toBe(0);
});
