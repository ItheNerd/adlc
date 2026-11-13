import { expect, test } from 'vite-plus/test';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { repository } from '../src/git.js';
import { localRepo } from './helpers/local.js';

test('infra.git-cache: immutable reads reuse results while HEAD and written refs stay fresh', async () => {
  const r = await localRepo(),
    git = await repository(r.root);
  const first = (await git.tip('HEAD'))!;
  const calls: string[][] = [],
    run = git.run.bind(git);
  git.run = (args, options) => {
    calls.push(args);
    return run(args, options);
  };
  expect(await git.tip(first)).toBe(first);
  expect(await git.tip(first)).toBe(first);
  expect(calls.filter((a) => a[0] === 'rev-parse')).toHaveLength(1);
  expect(await git.show(first, 'src/app.ts')).toContain('old');
  expect(await git.show(first, 'src/app.ts')).toContain('old');
  expect(await git.show(first, 'missing')).toBeNull();
  expect(await git.show(first, 'missing')).toBeNull();
  expect(calls.filter((a) => a[0] === 'show')).toHaveLength(3);
  await git.update('memo', first);
  expect(await git.show('memo', 'src/app.ts')).toContain('old');
  expect(await git.show('HEAD', 'src/app.ts')).toContain('old');
  await writeFile(join(r.root, 'src/app.ts'), 'export const greeting = "new";\n');
  const second = await r.commit('new content');
  await git.update('memo', second, first);
  expect(await git.tip('HEAD')).toBe(second);
  expect(await git.show('HEAD', 'src/app.ts')).toContain('new');
  expect(await git.show('memo', 'src/app.ts')).toContain('new');
  expect(await git.show(first, 'src/app.ts')).toContain('old');
  await git.fetch();
  const before = calls.length;
  expect(await git.show(first, 'src/app.ts')).toContain('old');
  expect(calls.length).toBe(before + 1);
  expect(await (await repository(r.root)).show(second, 'src/app.ts')).toContain('new');
});
