import { expect, test } from 'vite-plus/test';
import { hook, localRepo } from './helpers/local.js';

test('R72.tokenizer: C5/C6/AUDIT wrappers and shell separators cannot hide literal denies', async () => {
  const r = await localRepo();
  const wrappers = [
    (s: string) => s,
    (s: string) => `cmd /c ${s}`,
    (s: string) => `cmd.exe /c "${s}"`,
    (s: string) => `bash -c '${s}'`,
    (s: string) => `sh -c "${s}"`,
    (s: string) => `pwsh -c '${s}'`,
    (s: string) => `powershell -Command "${s}"`,
    (s: string) => `env FOO=1 ${s}`,
    (s: string) => `sudo -n ${s}`,
    (s: string) => `sudo -u root ${s}`,
    (s: string) => `command ${s}`,
    (s: string) => `exec ${s}`,
    (s: string) => `nohup ${s}`,
    (s: string) => `FOO=1 ${s}`,
    (s: string) => `FOO=/tmp/output ${s}`,
    (s: string) => `npx --offline -- ${s}`,
    (s: string) => `eval '${s}'`,
    (s: string) => `echo $(${s})`,
    (s: string) => 'echo `' + s + '`',
    (s: string) => `bash -c 'sh -c "${s}"'`,
    (s: string) => s.replace(/^(git|rm|gh)/, '/usr/bin/$1'),
    (s: string) => s.replace(/^(git|rm|gh)/, '"C:\\Program Files\\Tools\\$1.exe"'),
    ...[';', '&&', '||', '|', '\n'].map((sep) => (s: string) => `echo okay${sep}${s}`),
  ];
  for (const wrap of wrappers)
    for (const raw of [
      'rm -rf ../sentinel',
      'git commit --no-verify',
      'gh pr merge 1',
      'git push origin HEAD:main',
    ]) {
      const command = wrap(raw),
        result = await hook(r.root, 'PreToolUse', { tool_name: 'Bash', tool_input: { command } });
      expect.soft(result.code, command + ': ' + result.stderr).toBe(2);
    }
  for (const command of [
    'cmd /c rd /s /q C:\\sentinel',
    'npx --offline -- adlc approve t-1',
    'bash -c "git reset --hard"',
    "git push origin HEAD:mai'n'",
    "GIT_CONFIG_PARAMETERS='core.hooksPath=/tmp/none' git commit -m x",
  ])
    expect
      .soft(
        (await hook(r.root, 'PreToolUse', { tool_name: 'Bash', tool_input: { command } })).code,
        command,
      )
      .toBe(2);
  for (const command of [
    'git status',
    'bash -c "git status"',
    'sh -c "npm test"',
    'cmd /c git diff',
    'pwsh -c "git log -1"',
    'env FOO=1 npm test',
    'sudo -n git status',
    'command -v gh',
    'git commit -m "handle -n flag"',
    'git push origin HEAD:adlc/t-1',
    'printenv HOME',
    'printenv ADLC_AGENT',
    'env | grep ADLC_AGENT',
    'gh api repos/x/y/pulls/1',
    'cat prod.env.example',
    'echo "git commit --no-verify"',
  ])
    expect
      .soft(
        (await hook(r.root, 'PreToolUse', { tool_name: 'Bash', tool_input: { command } })).code,
        command,
      )
      .toBe(0);
  // R76 closes inline Node; aliases and arbitrary checked-in programs still need host isolation.
  for (const command of [
    'git-alias commit --no-verify',
    'node --import fake-tty.mjs ./adlc.js approve t-1',
  ])
    expect(
      (await hook(r.root, 'PreToolUse', { tool_name: 'Bash', tool_input: { command } })).code,
      command,
    ).toBe(0);
  for (const command of [
    `node -e "require('node:fs').rmSync('../sentinel',{recursive:true,force:true})"`,
    `npx --offline -- node -e "require('node:fs').rmSync('../sentinel',{recursive:true,force:true})"`,
  ])
    expect(
      (await hook(r.root, 'PreToolUse', { tool_name: 'Bash', tool_input: { command } })).code,
    ).toBe(2);
});
