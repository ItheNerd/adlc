import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { world } from './helpers/machine.js';
import { green } from './m4-ready.js';
import { posixShell } from './helpers/stubs.js';

test('F1 F3 M1 init.fresh-empty-repo-follows-every-next-to-green-doctor', async () => {
  const w = await world(),
    a = w.machines[0]!,
    cwd = join(w.dir, 'fresh');
  await w.stubs.script('gh', { ...(await w.stubs.read('gh')), ...green });
  await mkdir(cwd);
  for (const args of [
    ['init', '--bare', '--initial-branch=main', join(w.dir, 'fresh.git')],
    ['init', '--initial-branch=main', cwd],
  ])
    expect((await a.exec(['git', ...args])).code).toBe(0);
  for (const args of [
    ['remote', 'add', 'origin', join(w.dir, 'fresh.git')],
    ['config', 'user.name', 'Init test'],
    ['config', 'user.email', 'init@example.invalid'],
  ])
    await a.git(args, cwd);
  await writeFile(
    join(cwd, 'package.json'),
    JSON.stringify({ scripts: { test: 'node -e "process.exit(0)"' } }),
  );
  const shell = await posixShell();
  let result = await a.run(['init', '--yes'], { at: cwd });
  expect(result.json?.problems, result.stdout + result.stderr).toEqual([]);
  expect([0, 3]).toContain(result.code);
  for (let step = 0; result.code !== 0 && step < 6; step++) {
    const next = result.json.next.cmd;
    expect(next).not.toContain('no-verify');
    const ran = await a.exec([shell, '-c', next], { at: cwd });
    expect(ran.code, next + '\n' + ran.stdout + ran.stderr).toBe(0);
    result = await a.run(['doctor'], { at: cwd });
  }
  expect(result.code, result.stdout + result.stderr).toBe(0);
  expect(await a.git(['show', 'origin/main:adlc.yaml'], cwd)).toContain('.env');
  expect(await a.git(['rev-parse', 'origin/adlc/tickets'], cwd)).toMatch(/^[a-f0-9]{40}$/);
});

test('F19 doctor.malformed-hook-groups-refuse-before-writing', async () => {
  const w = await world(),
    a = w.machines[0]!;
  await mkdir(join(a.cwd, '.claude'));
  const file = join(a.cwd, '.claude/settings.json'),
    raw = '{"hooks":{"PreToolUse":[{"matcher":"Edit"}]}}';
  await writeFile(file, raw);
  const result = await a.run(['doctor', '--fix']);
  expect(result.code).toBe(2);
  expect(result.json.problems[0].id).toBe('hooks.settings');
  expect(await readFile(file, 'utf8')).toBe(raw);
});

test('F6 doctor.local-settings-override-is-a-gap', async () => {
  const w = await world(),
    a = w.machines[0]!;
  await w.stubs.script('gh', { ...(await w.stubs.read('gh')), ...green });
  await mkdir(join(a.cwd, '.claude'));
  await writeFile(
    join(a.cwd, '.claude/settings.local.json'),
    '{"disableAllHooks":true,"env":{"ADLC_AGENT":"0"}}',
  );
  const result = await a.run(['doctor', '--fix']);
  expect(result.code).toBe(3);
  expect(result.json.data.rows).toContainEqual(
    expect.objectContaining({
      area: 'hooks',
      state: 'gap',
      detail: expect.stringContaining('settings.local.json'),
    }),
  );
});
