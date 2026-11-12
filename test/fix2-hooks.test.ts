import { beforeAll, expect, test } from 'vite-plus/test';
import { join } from 'node:path';
import { link, mkdir, readFile, writeFile } from 'node:fs/promises';
import { world, type Machine } from './helpers/machine.js';
import { setupTimeout } from './helpers/cli.js';
import { briefText } from './helpers/brief.js';
let a: Machine, at: string;
beforeAll(async () => {
  const w = await world({
    config(c) {
      c.protect.paths = ['private/**'];
      c.protect.commands = ['migrate deploy', 'terraform * apply'];
    },
  });
  a = w.machines[0]!;
  await a.run([
    'ticket',
    'new',
    'hooks',
    '--size',
    'xs',
    '--body',
    '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- `src/app.ts` works',
  ]);
  at = (await a.run(['start', 't-1'])).json.data.worktree;
}, setupTimeout(120_000));
const hook = (command: string, cwd = at, tool = 'Bash') =>
  a.run(['hook', 'PreToolUse'], {
    at: cwd,
    input: JSON.stringify({ tool_name: tool, tool_input: { command } }),
  });
const ordinary = [
  '(npm test)',
  '{ npm test; }',
  'time npm test',
  'nohup npm test',
  'exec command env FOO=1 npm test',
  'declare FOO=1',
  "printf '%s' ADLC_AGENT",
  'Get-Item Env:ADLC_AGENT',
  'env | grep ADLC_AGENT',
  'export NODE_ENV=test',
  'xargs -I {} npm test',
  'xargs -n 1 npm test',
  'time -a npm test',
  'time -o timing.txt npm test',
  '/usr/bin/env FOO=1 npm test',
  'env.exe FOO=1 npm test',
  'npm ci',
  'npm install',
  'npm run build',
  'npm test',
  'npm run test:fast',
  'npm run lint -- --fix',
  'npm run fmt -- --check',
  'npm pack',
  'npm audit',
  'pnpm install --frozen-lockfile',
  'pnpm test',
  'yarn install',
  'yarn build',
  'bun install',
  'bun test',
  'npx tsc --noEmit',
  'npx vitest run',
  'npx eslint src',
  'node --version',
  'node scripts/build.mjs',
  'python -m pytest',
  'cargo test',
  'go test ./...',
  'rm -rf node_modules dist',
  'git clean -fdx dist',
  'tar -xzf x.tgz',
  'tar -czf out.tgz src',
  'grep -rF TODO src',
  'grep -rn ADLC_PORT_BASE src',
  'grep ADLC_ src/env.ts',
  'docker compose -f compose.yml up -d',
  'docker compose down',
  'curl -i localhost:3000',
  'git status',
  'git status --short',
  'git log -n 3',
  'git log --oneline',
  'git diff',
  'git diff --stat',
  'git diff -- adlc.yaml',
  'git diff HEAD -- AGENTS.md',
  'git show HEAD:.adlc/sessions/t-1.md',
  'git add src',
  'git add -A',
  'git commit -m wip',
  'git commit -m "handle -n flag"',
  'git commit -m wip && git log -n 3',
  'git push',
  'git push origin',
  'git push origin HEAD:adlc/t-1',
  'git fetch origin',
  'git branch --show-current',
  'cat AGENTS.md',
  'cat adlc.yaml',
  'Get-Content AGENTS.md',
  'Get-Content adlc.yaml',
  'Remove-Item -Recurse -Force dist',
  'New-Item -ItemType Directory -Force out',
  'Get-ChildItem src -Recurse',
  'Select-String -Path src/*.ts -Pattern ADLC_',
  "'{0}' -f 1",
  'Copy-Item src/app.ts out.ts -Force',
  'Set-Content notes.txt hello',
  'Out-File -FilePath notes.txt',
  'echo hello > notes.txt',
  'cp src/app.ts out.ts',
  'mv notes.txt old.txt',
  'tee notes.txt',
  'adlc env up t-1 && curl -i localhost:3000',
  'adlc next t-1 --card',
  'adlc proof t-1',
  'env NODE_ENV=test npm test',
  // ADR 0025: matching through wrappers and the REST merge rule do not block reads.
  'gh pr view',
  'gh api repos/x/y/pulls/1',
  'env FOO=1 npm test',
  'command -v gh',
  'gh pr list --search merge',
  'git commit -m "docs: gh pr merge is human-only"',
  "sed -i 's/hello/hi/' src/app.ts",
  "perl -pi -e 's/hello/hi/' src/app.ts",
];

test('hook.grouped-agent-cannot-self-approve-a-real-human-stop (F1)', async () => {
  const brief = await a.run(['advance', 't-1', '--input', '-'], {
    at,
    input: JSON.stringify({ brief: briefText }),
  });
  expect(brief.code, brief.stdout).toBe(4);
  const before = await a.git(['rev-parse', 'HEAD'], at);
  expect((await hook('(ADLC_AGENT=0 adlc approve t-1)')).code).toBe(2);
  expect((await a.run(['approve', 't-1'], { at, env: { ADLC_AGENT: '1' } })).code).toBe(8);
  expect(await a.git(['rev-parse', 'HEAD'], at)).toBe(before);
  expect((await a.run(['next', 't-1'], { at })).json.data.wait.reason).toBe('approve-brief');
  expect((await a.run(['approve', 't-1'], { at })).code).toBe(0);
  expect(await a.git(['log', '-1', '--format=%(trailers:key=Adlc-By,valueonly)'], at)).toBe(
    'human',
  );
});
test('hook.allows-ordinary-commands', async () => {
  expect(ordinary.length).toBeGreaterThanOrEqual(60);
  for (const command of ordinary) {
    const r = await hook(command);
    expect(r.code, `${command}: ${r.stderr}`).toBe(0);
  }
});
test.each([
  "sed -i 's/^  verify:/  verify: /; s/^review:/review: /' .adlc/sessions/t-1.md",
  "sed -i.bak -e 's/x/y/' .adlc/sessions/t-1.md",
  "perl -pi -e 's/x/y/' .adlc/sessions/t-1.md",
  "perl -i -pe 's/x/y/' adlc.yaml",
  '(ADLC_AGENT=0 adlc approve t-1)',
  '{ ADLC_AGENT=0 adlc approve t-1; }',
  'time ADLC_AGENT=0 adlc approve t-1',
  '(env -u ADLC_AGENT adlc approve t-1)',
  'nohup env -u ADLC_AGENT adlc approve t-1',
  'declare ADLC_AGENT=0',
  'typeset +x ADLC_AGENT',
  'Clear-Item Env:ADLC_AGENT',
  'Clear-Variable ADLC_AGENT',
  'printf -v ADLC_AGENT 0',
  'read -r ADLC_AGENT <<< 0',
  '((ADLC_AGENT-=1))',
  '((ADLC_AGENT++))',
  '((--ADLC_AGENT))',
  '((ADLC_AGENT &= 0))',
  'A\\DLC_AGENT=0 adlc approve t-1',
  '(A\\DLC_AGENT=0 adlc approve t-1)',
  "[Environment]::SetEnvironmentVariable('ADLC_AGENT','0')",
  "[System.Environment]::SetEnvironmentVariable('ADLC_AGENT',$null)",
  'export -n ADLC_AGENT',
  'declare +x ADLC_AGENT',
  'readonly ADLC_AGENT=0',
  'local ADLC_AGENT=0',
  'unset -v ADLC_AGENT',
  'env --unset=ADLC_AGENT npm test',
  'env -uADLC_AGENT npm test',
  'echo ok && ( ADLC_AGENT = 0 adlc approve t-1 )',
  '$env:ADLC_AGENT = 0',
  '${env:ADLC_AGENT} = 0',
  'Remove-Item Env:ADLC_AGENT',
  'Set-Item Env:ADLC_AGENT 0',
  '(adlc approve t-1)',
  '{adlc approve t-1;}',
  '! adlc approve t-1',
  'time adlc approve t-1',
  'time -p command adlc approve t-1',
  'nohup exec env FOO=1 adlc approve t-1',
  'xargs adlc approve t-1',
  'xargs -I {} adlc approve t-1',
  'xargs -n 1 env -i PATH=$PATH adlc approve t-1',
  'xargs -n 1 env --ignore-environment PATH=$PATH adlc approve t-1',
  'xargs -n 1 gh pr merge 1',
  'xargs --max-args 1 command git commit --no-verify',
  'time -a gh pr merge 1',
  'time -o timing.txt gh pr merge 1',
  '/usr/bin/env FOO=1 adlc approve t-1',
  'env.exe FOO=1 adlc approve t-1',
  '/usr/bin/nohup /usr/bin/env -i PATH=$PATH adlc approve t-1',
  '(command git commit --no-verify)',
  '{ nohup gh pr merge 1; }',
  'git --no-pager push origin HEAD:main',
  'git --work-tree=. push origin HEAD:main',
  'git -c alias.p=push p origin HEAD:main',
  'git commit --no-verif -m x',
  'env --ignore-environment PATH=$PATH adlc ${c}ove t-1',
  'echo x > .git/refs/heads/adlc/t-1',
  'echo x > private/key',
  'cp notes.txt AGENTS.md',
  'Set-Content private/key x',
  'echo x > ~/.claude/settings.json',
  'cp -r notes .claude/',
])('hook.precise-denies %s', async (command) => {
  expect((await hook(command)).code).toBe(2);
  expect((await hook('git status')).code).toBe(0);
});
test('hook.hardlink-target-refused', async () => {
  await mkdir(join(at, 'private'), { recursive: true });
  await writeFile(join(at, 'private/key'), 'secret');
  await link(join(at, 'private/key'), join(at, 'src/hard.ts'));
  const r = await a.run(['hook', 'PreToolUse'], {
    at,
    input: JSON.stringify({
      tool_name: 'Write',
      tool_input: { file_path: join(at, 'src/hard.ts') },
    }),
  });
  expect(r.code).toBe(2);
  expect(r.stderr).toContain('canonical path');
  expect((await hook('git status')).code).toBe(0);
});

test('hook.precommit-refuses-agent-session-writes (F2)', async () => {
  const path = join(at, '.adlc/sessions/t-1.md'),
    original = await readFile(path, 'utf8');
  await writeFile(path, original.replace(/^stage:/m, 'stage: '));
  await a.git(['add', '.adlc/sessions/t-1.md'], at);
  const denied = await a.run(['hook', 'pre-commit'], { at, env: { ADLC_AGENT: '1' } });
  expect([denied.code, denied.stderr]).toEqual([2, expect.stringContaining('CLI-owned')]);
  expect((await a.run(['hook', 'pre-commit'], { at, env: { ADLC_AGENT: '0' } })).code).toBe(0);
  await a.git(['restore', '--staged', '--worktree', '.adlc/sessions/t-1.md'], at);
  expect((await a.run(['hook', 'pre-commit'], { at, env: { ADLC_AGENT: '1' } })).code).toBe(0);
});
test('hook.shell-product-main-and-ntfs-streams', async () => {
  expect((await hook('echo x > src/app.ts', a.cwd)).code).toBe(2);
  expect((await hook('echo x > src/app.ts')).code).toBe(0);
  if (process.platform !== 'win32') return;
  for (const file of ['AGENTS.md::$DATA', '.env::$DATA']) {
    const r = await a.run(['hook', 'PreToolUse'], {
      at,
      input: JSON.stringify({ tool_name: 'Write', tool_input: { file_path: join(at, file) } }),
    });
    expect(r.code, file).toBe(2);
  }
});
