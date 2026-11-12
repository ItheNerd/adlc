import { existsSync } from 'node:fs';
import { appendFile, mkdir, readFile, rename, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { expect, test } from 'vite-plus/test';
import type { Config } from '../src/config.js';
import { commands as envCommands } from '../src/env.js';
import { git as gitRun, refusal, sessionRepo } from './helpers/local.js';
import { run, session } from './helpers/memory.js';

// Second mutation campaign (docs/reviews/mutation2.md): `adlc env up|down` on its owner, against
// a real repository with a committed session and no CLI process. Trailing ids name the mutants.
process.env.ADLC_AGENT = '0';
type Repo = Awaited<ReturnType<typeof sessionRepo>>;
const repo = (edit: (c: Config) => void = () => {}) => sessionRepo(session(), '', edit);
async function env(r: Repo, arg: 'up' | 'down', values: Record<string, boolean> = {}) {
  const git = await r.open(r.root);
  git.stale = false;
  return run(envCommands, 'env', { git, config: r.config, arg, key: 't-1', values });
}
const dotenv = async (r: Repo) => readFile(join(r.worktree, '.adlc.env'), 'utf8');
/** As after a push: origin has the session branch at its local tip. */
const published = (r: Repo) =>
  gitRun(r.root, 'update-ref', 'refs/remotes/origin/adlc/t-1', 'refs/heads/adlc/t-1');

test.concurrent('env.up: a saved port base is kept only when it is a free block in range', async () => {
  const r = await repo();
  const first = (await env(r, 'up')).data;
  const base = Number(first.ADLC_PORT_BASE);
  expect([base >= 20000, base < 30000, base % 10]).toEqual([true, true, 0]);
  expect(await dotenv(r)).toMatch(/^# up\n/);
  // An owned block is kept as it is.
  expect((await env(r, 'up')).data.ADLC_PORT_BASE).toBe(String(base));
  for (const [saved, id] of [
    ['19990', 'E21'],
    ['30000', 'E22'],
    ['20005', 'E23'],
    ['abc', ''],
  ]) {
    // Not marked up: a block this clone does not own. An invalid one is replaced.
    await writeFile(join(r.worktree, '.adlc.env'), `ADLC_PORT_BASE='${saved}'\n`);
    const next = Number((await env(r, 'up')).data.ADLC_PORT_BASE);
    expect([next >= 20000, next < 30000, next % 10], id).toEqual([true, true, 0]);
  }
  expect(parseEnv(await dotenv(r))).toMatchObject({
    ADLC_KEY: 't-1',
    ADLC_EPOCH: '1',
    ADLC_PORT_SPAN: '10',
  });
});

test.concurrent('env.up: a value that cannot be quoted is refused before anything is written', async () => {
  const r = await repo();
  await gitRun(r.root, 'config', 'adlc.machine', 'a\nb');
  expect(await refusal(() => env(r, 'up'))).toBe('3 env.value'); /* E10 */
  await gitRun(r.root, 'config', 'adlc.machine', "o'brien`s");
  expect(await refusal(() => env(r, 'up'))).toBe('3 env.value'); /* E11 */
  expect(existsSync(join(r.worktree, '.adlc.env'))).toBe(false);
  // A single quote alone is written with backticks, and read back whole.
  await gitRun(r.root, 'config', 'adlc.machine', "o'brien");
  expect((await env(r, 'up')).data.ADLC_MACHINE).toBe("o'brien");
  expect(parseEnv(await dotenv(r)).ADLC_MACHINE).toBe("o'brien"); /* E12 */
});

test.concurrent('env.up: included files are copied once, never over a worktree file or through a link', async () => {
  const r = await repo();
  await appendFile(join(r.root, '.gitignore'), 'cfg/\nlinked/\n');
  await writeFile(join(r.root, '.worktreeinclude'), 'cfg/\nlinked/\n');
  await r.commit('include');
  await gitRun(r.worktree, 'merge', '-q', '--no-edit', 'main');
  for (const dir of ['cfg', 'linked']) {
    await mkdir(join(r.root, dir));
    await writeFile(join(r.root, dir, 'local.json'), '{"from":"main"}\n');
  }
  await writeFile(join(r.root, 'cfg/extra.json'), '{"from":"main"}\n');
  await mkdir(join(r.worktree, 'cfg'));
  await writeFile(join(r.worktree, 'cfg/local.json'), '{"from":"worktree"}\n');
  const outside = join(r.dir, 'outside');
  await mkdir(outside);
  await symlink(outside, join(r.worktree, 'linked'), 'junction');
  expect(await refusal(() => env(r, 'up'))).toBe('3 env.linked'); /* E06 */
  expect(existsSync(join(outside, 'local.json'))).toBe(false);
  // The worktree's own copy wins; a missing file is copied.
  expect(await readFile(join(r.worktree, 'cfg/local.json'), 'utf8')).toBe(
    '{"from":"worktree"}\n',
  ); /* E20 */
  expect(await readFile(join(r.worktree, 'cfg/extra.json'), 'utf8')).toBe('{"from":"main"}\n');
});

test.concurrent('env.down --rm: an untracked file beside tracked ones is kept, even in a disposable directory', async () => {
  const r = await repo((c) => {
    c.env.disposable = ['dist/**', '.adlc.env'];
  });
  await mkdir(join(r.worktree, 'dist'));
  await writeFile(join(r.worktree, 'dist/keep.js'), 'tracked\n');
  await gitRun(r.worktree, 'add', '-f', 'dist/keep.js');
  await gitRun(r.worktree, 'commit', '-q', '-m', 'tracked build output');
  await published(r);
  await writeFile(join(r.worktree, 'dist/scratch.js'), 'untracked\n');
  expect(await refusal(() => env(r, 'down', { rm: true }))).toBe('3 env.rm-kept'); /* E31 */
  expect(await readFile(join(r.worktree, 'dist/scratch.js'), 'utf8')).toBe('untracked\n');
  expect(await readFile(join(r.worktree, 'dist/keep.js'), 'utf8')).toBe('tracked\n');
  // A file outside env.disposable is kept too, and named.
  await writeFile(join(r.worktree, 'notes.txt'), 'mine\n');
  const kept = await env(r, 'down', { rm: true }).catch((error: Error) => error.message);
  expect(kept).toContain('notes.txt'); /* E32 E40 */
  expect(existsSync(join(r.worktree, 'notes.txt'))).toBe(true);
});

test.concurrent('env.down --rm: unpushed commits, flags and a linked worktree path are refused; a clean one is removed', async () => {
  const r = await repo();
  expect(await refusal(() => env(r, 'down', { force: true }))).toBe('2 env.flags'); /* E35 */
  expect(await refusal(() => env(r, 'up', { rm: true }))).toBe('2 env.flags'); /* E65 */
  // Nothing on origin yet: removing the worktree would strand the session commit.
  expect(await refusal(() => env(r, 'down', { rm: true }))).toBe('3 env.rm-unpushed'); /* E41 */
  await published(r);
  await gitRun(r.worktree, 'commit', '-q', '--allow-empty', '-m', 'local only');
  expect(await refusal(() => env(r, 'down', { rm: true }))).toBe('3 env.rm-unpushed'); /* E41 */
  await published(r);
  // Without --rm, down only stops: the worktree stays.
  expect((await env(r, 'down')).data).toMatchObject({ removed: false }); /* E39 */
  expect(existsSync(join(r.worktree, 'src/app.ts'))).toBe(true);
  // The registered path is a link to the files: nothing is deleted through it.
  const moved = join(r.dir, 'moved');
  await rename(r.worktree, moved);
  await symlink(moved, r.worktree, 'junction');
  expect(await refusal(() => env(r, 'down', { rm: true }))).toBe('3 env.linked'); /* E08 */
  expect(existsSync(join(moved, 'src/app.ts'))).toBe(true);
});

test.concurrent('env.down --rm --force is human-only and removes a clean, published worktree', async () => {
  const r = await repo();
  await published(r);
  process.env.ADLC_AGENT = '1';
  try {
    expect(await refusal(() => env(r, 'down', { rm: true, force: true }))).toBe(
      '8 env.force-human',
    ); /* E36 */
  } finally {
    process.env.ADLC_AGENT = '0';
  }
  expect(existsSync(join(r.worktree, 'src/app.ts'))).toBe(true);
  const removed = await env(r, 'down', { rm: true });
  expect(removed.data).toMatchObject({ removed: true });
  expect(existsSync(r.worktree)).toBe(false);
  // The branch is the attempt log: it stays.
  expect(await gitRun(r.root, 'rev-parse', '--verify', 'adlc/t-1')).toMatch(/^[a-f0-9]{40}$/);
});

test.concurrent('env.down --rm: a staged rename is kept under its new name only', async () => {
  const r = await repo();
  await published(r);
  await gitRun(r.worktree, 'mv', 'src/app.ts', 'src/main.ts');
  const kept = await env(r, 'down', { rm: true }).catch((error: Error) => error.message);
  // The rename's source path is a field of its own in `status -z`, not an entry.
  expect(kept).toMatch(/env\.disposable: src\/main\.ts$/); /* E29 */
  expect(existsSync(join(r.worktree, 'src/main.ts'))).toBe(true);
});
