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
  [
    'F2 hook.deny.quoted-attestation',
    'Bash',
    'cat f.yaml | adlc "review" t-1 --stage code --input - --"attest" adlc-reviewer',
  ],
  ['F2 hook.deny.cli-review', 'Bash', 'node dist/cli.js review t-1 --stage code --input -'],
  ['F7 hook.deny.git-options', 'Bash', 'git -c x.y=1 push origin HEAD:main'],
  ['F7 hook.deny.quoted-push', 'Bash', 'git "push" origin HEAD:main'],
  ['F7 hook.deny.force-cluster', 'Bash', 'git push -fu origin adlc/t-1'],
  ['F7 hook.deny.force-separator', 'Bash', 'git push origin adlc/t-1 -f;'],
  ['F7 hook.deny.quoted-plus-ref', 'Bash', "git push origin '+HEAD:refs/heads/adlc/t-1'"],
  ['F7 hook.deny.exe-default', 'PowerShell', 'git.exe push origin HEAD:main'],
  [
    'F7 hook.deny.start-process',
    'PowerShell',
    "Start-Process git -ArgumentList 'push','origin','HEAD:main'",
  ],
  ['F7 hook.deny.branch-case', 'PowerShell', 'git push origin HEAD:MAIN'],
  ['F8 hook.deny.empty-environment', 'Bash', 'env -i PATH="$PATH" adlc "approve" t-1 -m ok'],
  ['F8 hook.deny.environment-glob', 'PowerShell', 'Remove-Item Env:ADLC_AGEN*'],
  ['F9 hook.deny.ticket-push', 'Bash', 'git push origin HEAD:adlc/tickets'],
  ['F9 hook.deny.ticket-update-ref', 'Bash', 'git update-ref refs/heads/adlc/tickets HEAD'],
  ['F10 hook.deny.commit-n', 'Bash', 'git commit -n -m x'],
  ['F10 hook.deny.hookspath', 'Bash', 'git -c core.hooksPath=/dev/null commit -m x'],
  ['F7 hook.deny.second-push', 'Bash', 'git push origin adlc/t-1; git push origin HEAD:main'],
  ['F2 hook.deny.escaped-review', 'Bash', 'adlc re\\view t-1 --stage code --input -'],
  ['F2 hook.deny.escaped-attest', 'Bash', 'echo --att\\est adlc-reviewer'],
  ['F6 hook.deny.local-settings-shell', 'Bash', 'echo disabled > .claude/settings.local.json'],
  [
    'F6 hook.deny.dotdot-settings-shell',
    'PowerShell',
    'Set-Content .\\src\\..\\.claude\\SETTINGS.LOCAL.JSON disabled',
  ],
])('%s', async (_, tool, command) => {
  const bad = await hook(tool, { command });
  expect(bad.code).toBe(2);
  expect(bad.stderr).toMatch(/NEXT: adlc next/);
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
  'adlc review t-1 --stage code --input -\nadlc review t-1 --stage code --input -',
  'echo dangerous; cat f | adlc review t-1 --stage code --input -',
  'git status && adlc review t-1 --stage code --input -',
  'printf "%s" "$(git status)" | adlc review t-1 --stage code --input -',
])('F4 hook.review-command-does-not-approve-prefix %s', async (command) => {
  const r = await hook('Bash', { command }, at, 'PreToolUse', { agent_type: 'adlc-reviewer' });
  expect(r.code).toBe(2);
  expect(r.stderr).toContain('review');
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
      permissionDecision: 'ask',
      updatedInput: {
        command: expect.stringMatching(
          /^adlc review t-1 --stage code --input - --attest adlc-reviewer\.[a-f0-9]{48}$/,
        ),
      },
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
  expect(r.json.hookSpecificOutput.updatedInput.command).toMatch(
    /^cat findings\.yaml \| adlc review t-1 --stage code --input - --attest adlc-reviewer\.[a-f0-9]{48}$/,
  );
});
test('F17 hook.attest-literal-printf-from-read-only-reviewer', async () => {
  const command = "printf '%s\\n' 'findings: []' | adlc review t-1 --stage code --input -";
  const r = await hook('Bash', { command }, at, 'PreToolUse', { agent_type: 'adlc-reviewer' });
  expect(r.code, r.stderr).toBe(0);
  expect(r.json.hookSpecificOutput.permissionDecision).toBe('ask');
  expect(r.json.hookSpecificOutput.updatedInput.command).toContain(
    command + ' --attest adlc-reviewer.',
  );
});
