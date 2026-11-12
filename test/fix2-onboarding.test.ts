import { unsigned } from './helpers/fresh.js';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { world } from './helpers/machine.js';
import { green } from './m4-ready.js';
import { posixShell } from './helpers/stubs.js';

test('init.history-before-config-commit-runs-real-hook', async () => {
  const w = await world(),
    a = w.machines[0]!,
    cwd = join(w.dir, 'fresh');
  await w.stubs.script('gh', { ...(await w.stubs.read('gh')), ...green });
  await mkdir(cwd);
  await a.exec(['git', 'init', '--bare', '--initial-branch=main', join(w.dir, 'fresh.git')]);
  await a.exec(['git', 'init', '--initial-branch=main', cwd]);
  for (const args of [
    ['remote', 'add', 'origin', join(w.dir, 'fresh.git')],
    ['config', 'user.name', 'Init test'],
    ['config', 'user.email', 'test@example.invalid'],
  ])
    await a.git(args, cwd);
  await writeFile(
    join(cwd, 'package.json'),
    JSON.stringify({ scripts: { test: 'node -e "process.exit(0)"' } }),
  );
  await a.commit('history without config', cwd);
  const init = await a.run(['init', '--yes'], { at: cwd });
  expect(init.code, init.stdout).toBe(3);
  await unsigned(cwd);
  // Follow the actual installed hook through git commit; origin/main exists but has no config.
  await a.git(['add', '-A'], cwd);
  const commit = await a.exec(['git', 'commit', '-m', 'Configure ADLC'], { at: cwd });
  expect(commit.code, commit.stderr).toBe(0);
  expect(commit.stderr).toContain('ADLC feedback unavailable');
  await a.git(['push', '-u', 'origin', 'HEAD'], cwd);
  const rerun = await a.run(['init', '--yes'], { at: cwd });
  if (rerun.code !== 0) {
    const result = await a.exec([await posixShell(), '-c', rerun.json.next.cmd], { at: cwd });
    expect(result.code, result.stderr).toBe(0);
  }
  expect((await a.run(['doctor'], { at: cwd })).code).toBe(0);
});
