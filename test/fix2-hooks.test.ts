import { beforeAll, expect, test } from 'vite-plus/test';
import { join } from 'node:path';
import { link, mkdir, writeFile } from 'node:fs/promises';
import { world, type Machine } from './helpers/machine.js';
import { setupTimeout } from './helpers/cli.js';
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
];
test('hook.allows-ordinary-commands', async () => {
  expect(ordinary.length).toBeGreaterThanOrEqual(60);
  for (const command of ordinary) {
    const r = await hook(command);
    expect(r.code, `${command}: ${r.stderr}`).toBe(0);
  }
});
test.each([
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
