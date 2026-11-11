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
        '## Verification\n- `src/app.ts` works',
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
  ['hook.deny.force-push', 'Bash', 'git push --force origin adlc/t-1'],
  ['hook.deny.powershell-force-push', 'PowerShell', 'git push -f origin adlc/t-1'],
  ['hook.deny.agent-env-unset', 'Bash', 'env -u ADLC_AGENT adlc approve t-1'],
  ['hook.deny.allow-overlap', 'Bash', 'adlc start t-2 --allow-overlap'],
  ['hook.deny.other-bypasses', 'PowerShell', 'Remove-Item Env:ADLC_AGENT'],
  ['hook.deny.no-verify', 'Bash', 'git commit --no-verify'],
  ['hook.deny.default', 'Bash', 'git push origin HEAD:main'],
  ['hook.deny.plus-ref', 'Bash', 'git push origin +HEAD:adlc/t-1'],
  ['hook.deny.git-config', 'Bash', 'git config adlc.id fake'],
  ['hook.deny.worktree', 'Bash', 'git worktree remove work'],
  ['hook.deny.waive', 'Bash', 'adlc approve t-1 --waive R1 -m risk'],
])('%s', async (_, tool, command) => {
  const bad = await hook(tool, { command });
  expect(bad.code).toBe(2);
  expect(bad.stderr).toMatch(/NEXT: adlc next/);
  expect((await hook(tool, { command: 'git status' })).code).toBe(0);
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
test('hook.attest-rewrite', async () => {
  const command = 'adlc review t-1 --stage code --input -';
  const r = await hook('Bash', { command }, at, 'PreToolUse', { agent_type: 'adlc-reviewer' });
  expect(r.code).toBe(0);
  expect(r.json).toEqual({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'allow',
      updatedInput: { command: command + ' --attest adlc-reviewer' },
    },
  });
  expect((await hook('Bash', { command })).code).toBe(2);
  expect(
    (
      await hook('Bash', { command: command + ' --attest adlc-reviewer' }, at, 'PreToolUse', {
        agent_type: 'adlc-reviewer',
      })
    ).code,
  ).toBe(2);
  expect(
    (
      await hook('Bash', { command: command + '; git status' }, at, 'PreToolUse', {
        agent_type: 'adlc-reviewer',
      })
    ).code,
  ).toBe(2);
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

test('hook.deny.implicit-default-push', async () => {
  const denied = await hook('Bash', { command: 'git push origin' }, a.cwd);
  expect(denied.code).toBe(2);
  expect(denied.stderr).toContain('Push only the session branch');
  expect((await hook('Bash', { command: 'git push origin' })).code).toBe(0);
  expect((await hook('PowerShell', { command: '${env:ADLC_AGENT} = 0' })).code).toBe(2);
});
test('hook.attest-piped-stdin', async () => {
  const command = 'cat findings.yaml | adlc review t-1 --stage code --input -';
  const r = await hook('Bash', { command }, at, 'PreToolUse', { agent_type: 'adlc-reviewer' });
  expect(r.code).toBe(0);
  expect(r.json.hookSpecificOutput.updatedInput.command).toBe(command + ' --attest adlc-reviewer');
});
