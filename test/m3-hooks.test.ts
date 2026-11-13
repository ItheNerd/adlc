import { beforeAll, expect, test } from 'vite-plus/test';
import { join } from 'node:path';
import { world, type Machine } from './helpers/machine.js';
import { setupTimeout } from './helpers/cli.js';
let a: Machine, at: string;
beforeAll(async () => {
  const w = await world({
    config(c) {
      c.protect.paths = ['private/**'];
      c.verify.on_edit = [
        {
          paths: ['src/**'],
          run: [process.execPath, '-e', 'console.error("feedback-tail");process.exit(1)'],
        },
      ];
    },
  });
  a = w.machines[0]!;
  expect(
    (
      await a.run([
        'ticket',
        'new',
        'Hook work',
        '--size',
        'xs',
        '--files',
        'src/**',
        '--body',
        '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- `src/app.ts` works',
      ])
    ).code,
  ).toBe(0);
  const result = await a.run(['start', 't-1']);
  expect(result.code).toBe(0);
  at = result.json.data.worktree;
}, setupTimeout(120_000));
const hook = (
  tool_name: string,
  tool_input: object,
  atPath = at,
  event = 'PreToolUse',
  extra = {},
) =>
  a.run(['hook', event], {
    at: atPath,
    input: JSON.stringify({ tool_name, tool_input, ...extra }),
  });
test.each([
  ['hook.deny.rm-rf-outside', 'Bash', 'rm -rf /tmp/x'],
  ['hook.deny.rm-split-flags', 'Bash', 'rm -r -f /tmp/x'],
  ['hook.deny.rm-reversed-split-flags', 'Bash', 'rm -f -r /tmp/x'],
  ['hook.deny.rm-long-flags', 'Bash', 'rm --recursive --force /tmp/x'],
  ['hook.deny.rm-path-first', 'Bash', 'rm /tmp/x -r -f'],
  ['hook.deny.rm-mid-path-parent', 'Bash', 'rm -rf foo/../../outside'],
  ['hook.deny.sudo-rm', 'Bash', 'sudo rm -rf /tmp/x'],
  ['hook.deny.del-native', 'PowerShell', 'del /s /q C:\\Temp\\x'],
  ['hook.deny.del-native-targetless', 'PowerShell', 'del /s /q'],
  ['hook.deny.rd-native', 'PowerShell', 'rd /s /q C:\\Temp\\x'],
  ['hook.deny.rd-native-targetless', 'PowerShell', 'rd /s /q'],
  ['hook.deny.rmdir-native', 'PowerShell', 'rmdir /q /s C:\\Temp\\x'],
  ['hook.deny.del-alias', 'PowerShell', 'del C:\\Temp\\x -Recurse -Force'],
  ['hook.deny.del-alias-targetless', 'PowerShell', 'del -Recurse -Force'],
  ['hook.deny.rd-alias', 'PowerShell', 'rd C:\\Temp\\x -Recurse -Force'],
  ['hook.deny.ri-alias', 'PowerShell', 'ri C:\\Temp\\x -Recurse -Force'],
  ['hook.deny.rm-alias', 'PowerShell', 'rm C:\\Temp\\x -Recurse -Force'],
  ['hook.deny.remove-item-recurse', 'PowerShell', 'Remove-Item C:\\Temp\\x -Recurse'],
  ['hook.deny.remove-item-targetless', 'PowerShell', 'Remove-Item -Recurse'],
  ['hook.deny.git-reset-hard', 'Bash', 'git reset --hard HEAD'],
  ['hook.deny.git-C-reset-hard', 'Bash', 'git -C sub reset --hard HEAD'],
  ['hook.deny.git-clean-force', 'Bash', 'git clean -fdx dist'],
  ['hook.deny.remove-item-recurse-force', 'PowerShell', 'Remove-Item C:\\Temp\\x -Recurse -Force'],
  ['hook.deny.terraform-destroy', 'Bash', 'terraform destroy -auto-approve'],
  ['hook.deny.kubectl-delete', 'Bash', 'kubectl delete namespace prod'],
  ['hook.deny.force-push', 'Bash', 'git push --force origin adlc/t-1'],
  ['hook.deny.powershell-force-push', 'PowerShell', 'git push -f origin adlc/t-1'],
  ['hook.deny.waive', 'Bash', 'adlc approve t-1 --waive R1 -m risk'],
  ['hook.deny.protected-shell', 'Bash', 'echo x > private/key'],
])('%s', async (_, tool, command) => {
  const denied = await hook(tool, { command });
  expect(denied.code, denied.stdout + denied.stderr).toBe(2);
  expect((await hook(tool, { command: 'git status' })).code).toBe(0);
});
test.each([
  'ADLC.yaml',
  'agents.md',
  'Claude.md',
  '.claude/SETTINGS.JSON',
  '.claude/settings.local.json',
  '.claude/settings.override.json',
  'PRIVATE/key',
])('F5 F6 hook.deny.case-and-local %s', async (file) => {
  const r = await hook('Write', { file_path: join(at, file) });
  const guarded =
    ['win32', 'darwin'].includes(process.platform) || file.startsWith('.claude/settings.');
  expect(r.code, r.stderr).toBe(guarded ? 2 : 0);
  if (guarded) expect(r.stderr).toMatch(/CLI-owned|protected/);
  expect((await hook('Write', { file_path: join(at, 'src/app.ts') })).code).toBe(0);
});
test.each([
  'adlc review t-1 --stage code --input -',
  'git status && adlc review t-1 --stage code --input -',
])('R62.hook-review-has-no-receipt %s', async (command) => {
  const r = await hook('Bash', { command });
  expect(r.code).toBe(0);
  expect(r.stdout).toBe('');
});
test('hook.deny.session-edit', async () => {
  const r = await hook('Write', { file_path: join(at, '.adlc/sessions/t-1.md'), content: 'fake' });
  expect(r.code).toBe(2);
  expect(r.stderr).toContain('CLI-owned');
  expect((await hook('Write', { file_path: join(at, 'src/app.ts') })).code).toBe(0);
});
test('hook.deny.protected-path', async () => {
  const r = await hook('Edit', { file_path: join(at, 'private/key') });
  expect(r.code).toBe(2);
  expect(r.stderr).toContain('protected: ask a human');
  expect((await hook('Edit', { file_path: join(at, 'src/app.ts') })).code).toBe(0);
});
test('hook.deny.main-checkout-edit', async () => {
  const r = await hook('Edit', { file_path: join(a.cwd, 'src/app.ts') }, a.cwd);
  expect(r.code).toBe(2);
  expect(r.stderr).toContain('edit in a session worktree');
  expect((await hook('Edit', { file_path: join(at, 'src/app.ts') })).code).toBe(0);
});
test('hook.post-edit-feedback', async () => {
  const r = await hook(
    'MultiEdit',
    { file_path: join(at, 'src/app.ts'), edits: [] },
    at,
    'PostToolUse',
  );
  expect(r.code).toBe(2);
  expect(r.stderr).toContain('feedback-tail');
  expect((await hook('Write', { file_path: join(at, 'notes.md') }, at, 'PostToolUse')).code).toBe(
    0,
  );
  expect(await a.git(['log', '-1', '--format=%s'], at)).toBe('adlc: t-1');
});
test('hook.fail-closed.bad-json', async () => {
  for (const input of ['{bad', 'null', '{}', '{"tool_name":"Bash","tool_input":{"command":3}}']) {
    const r = await a.run(['hook', 'PreToolUse'], { at, input });
    expect(r.code).toBe(2);
    expect(r.stderr).toContain('NEXT:');
  }
  expect((await hook('Bash', { command: 'git status' })).code).toBe(0);
});

test('hook.base-config-cache-invalidates', async () => {
  const w = await world({
      config(c) {
        c.protect.main_checkout = false;
      },
    }),
    a = w.machines[0]!;
  await a.git(['remote', 'set-head', 'origin', 'main']);
  const input = JSON.stringify({
    tool_name: 'Edit',
    tool_input: { file_path: join(a.cwd, 'src/app.ts') },
  });
  expect((await a.run(['hook', 'PreToolUse'], { input })).code).toBe(0);
  const { parse, stringify } = await import('yaml');
  const { readFile, writeFile } = await import('node:fs/promises');
  const config = parse(await readFile(join(a.cwd, 'adlc.yaml'), 'utf8'));
  config.protect.paths = ['src/**'];
  await writeFile(join(a.cwd, 'adlc.yaml'), stringify(config));
  await a.commit('Protect source');
  const denied = await a.run(['hook', 'PreToolUse'], { input });
  expect(denied.code).toBe(2);
  expect(denied.stderr).toContain('protected: ask a human');
});
