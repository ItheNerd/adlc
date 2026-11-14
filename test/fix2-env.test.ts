import { existsSync } from 'node:fs';
import { link, mkdir, readFile, rename, rm, rmdir, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { world } from './helpers/machine.js';
import { occupy } from './helpers/net.js';

async function session(options: Parameters<typeof world>[0] = {}) {
  const w = await world(options),
    a = w.machines[0]!;
  await writeFile(join(a.cwd, '.gitignore'), '.adlc.env\nnode_modules/\n');
  await a.commit('ignore');
  await a.run([
    'ticket',
    'new',
    'work',
    '--size',
    'xs',
    '--body',
    '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- `src/app.ts` works',
  ]);
  const at = (await a.run(['start', 't-1'])).json.data.worktree as string;
  return { w, a, at };
}
test.concurrent('env.removal-top-level-swap-never-enters-link', async () => {
  const { w, a, at } = await session({ wrap: ['git'] });
  await mkdir(join(at, 'node_modules/sub'), { recursive: true });
  await writeFile(join(at, 'node_modules/sub/data.sqlite'), 'disposable');
  const outside = join(w.dir, 'retained');
  await mkdir(outside);
  await writeFile(join(outside, 'data.sqlite'), 'IMPORTANT');
  await w.stubs.script('git', {
    rules: [{ match: ['merge-base', '--is-ancestor'], pause: 'checked', builtin: true }],
  });
  const pending = a.run(['env', 'down', 't-1', '--rm']);
  try {
    for (let i = 0; !w.stubs.hung('checked'); i++) {
      if (i > 600) throw new Error('removal barrier not reached');
      await new Promise((done) => setTimeout(done, 50));
    }
    await rename(join(at, 'node_modules/sub'), join(w.dir, 'old-sub'));
    await symlink(outside, join(at, 'node_modules/sub'), 'junction');
  } finally {
    await w.stubs.release('checked');
  }
  const result = await pending;
  expect(result.code, result.stdout).toBe(0);
  expect(await readFile(join(outside, 'data.sqlite'), 'utf8')).toBe('IMPORTANT');
  expect(existsSync(at)).toBe(false);
});
test.concurrent('env.hardlink-write-atomic-and-stale-temp', async () => {
  const { w, a, at } = await session();
  const outside = join(w.dir, 'retained');
  await writeFile(outside, 'ORIGINAL');
  await link(outside, join(at, '.adlc.env'));
  await writeFile(join(at, '.adlc.env.012345abcdef.tmp'), 'partial');
  const r = await a.run(['env', 'up', 't-1']);
  expect(r.code, r.stdout).toBe(0);
  expect(r.json.data.key).toBe('t-1');
  expect(await readFile(outside, 'utf8')).toBe('ORIGINAL');
  expect(existsSync(join(at, '.adlc.env.012345abcdef.tmp'))).toBe(false);
  const human = await a.run(['env', 'up', 't-1'], { json: false });
  expect(human.stdout.split(/\r?\n/)[0]).toContain('t-1');
});
test.concurrent('env.unpublished-up-and-down-next-status', async () => {
  const { a } = await session();
  for (const verb of ['up', 'down']) {
    const r = await a.run(['env', verb, 't-999']);
    expect(r.json.problems[0].id).toBe('env.no-worktree');
    expect(r.json.next.cmd).toBe('adlc status');
    expect((await a.run(['status'])).code).toBe(0);
  }
});
test.concurrent('env.offline-up-refuses-before-hook', async () => {
  const { w, a, at } = await session({
    machines: ['a', 'b'],
    wrap: ['git'],
    config(c) {
      c.env.hooks.create = [process.execPath, '-e', 'require("fs").writeFileSync("ran", "yes")'];
    },
  });
  const b = w.machines[1]!;
  expect((await b.run(['take', 't-1', '--steal'])).code).toBe(0);
  await w.stubs.script('git', { rules: [{ match: ['fetch'], code: 1 }] });
  const r = await a.run(['env', 'up', 't-1']);
  expect([r.code, r.json.problems[0].id]).toEqual([7, 'publish.offline']);
  expect(existsSync(join(at, 'ran'))).toBe(false);
  expect((await a.run(['env', 'down', 't-1'])).code).toBe(0);
  await w.stubs.script('git', { rules: [] });
  expect((await b.run(['env', 'up', 't-1'])).code).toBe(0);
});
test.skipIf(process.platform !== 'win32')('env.native-removal-experiment', async () => {
  const { w } = await session();
  for (const type of ['junction', 'dir'] as const) {
    const target = join(w.dir, `target-${type}`),
      entry = join(w.dir, `link-${type}`);
    await mkdir(target);
    await writeFile(join(target, 'keep'), 'KEEP');
    try {
      await symlink(target, entry, type);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'EPERM' && type === 'dir') continue;
      throw e;
    }
    await rm(entry, { recursive: true });
    expect(await readFile(join(target, 'keep'), 'utf8')).toBe('KEEP');
    await symlink(target, entry, type);
    await rmdir(entry);
    expect(await readFile(join(target, 'keep'), 'utf8')).toBe('KEEP');
  }
});

test.concurrent('env.locked-removal-retry-keeps-stop-variables', async (ctx) => {
  if (process.platform !== 'win32') return ctx.skip('Windows exclusive file sharing');
  const { w, a, at } = await session({
    config(c) {
      c.env.hooks.stop = [
        process.execPath,
        '-e',
        'process.exit(process.env.ADLC_KEY === "t-1" && process.env.ADLC_PORT_BASE ? 0 : 1)',
      ];
    },
  });
  expect((await a.run(['env', 'up', 't-1'])).code).toBe(0);
  await mkdir(join(at, 'node_modules'));
  const locked = join(at, 'node_modules/locked'),
    ready = join(w.dir, 'locked'),
    release = join(w.dir, 'release');
  await writeFile(locked, 'owned');
  const q = (s: string) => `'${s.replaceAll("'", "''")}'`;
  const held = a.exec([
    'powershell.exe',
    '-NoProfile',
    '-Command',
    `$f=[IO.File]::Open(${q(locked)},'Open','ReadWrite','None'); [IO.File]::WriteAllText(${q(ready)},'ready'); try { while (!(Test-Path -LiteralPath ${q(release)})) { Start-Sleep -Milliseconds 50 } } finally { $f.Dispose() }`,
  ]);
  try {
    for (let i = 0; !existsSync(ready); i++) {
      if (i > 600) throw new Error('lock not acquired');
      await new Promise((done) => setTimeout(done, 50));
    }
    const r = await a.run(['env', 'down', 't-1', '--rm']);
    expect([r.code, r.json.problems[0].id]).toEqual([7, 'env.rm-failed']);
    expect(existsSync(join(at, '.adlc.env'))).toBe(false);
  } finally {
    await writeFile(release, 'release');
    await held;
  }
  const retry = await a.run(['env', 'down', 't-1', '--rm']);
  expect(retry.code, retry.stdout).toBe(0);
  expect(existsSync(at)).toBe(false);
});

test.concurrent('env.stop-failed-recovers-with-descriptor-intact', async () => {
  const { w, a, at } = await session({
    config(c) {
      c.env.hooks.stop = [
        process.execPath,
        '-e',
        'process.exit(require("fs").existsSync("../fail-stop") ? 1 : 0)',
      ];
    },
  });
  await a.run(['env', 'up', 't-1']);
  await writeFile(join(at, '../fail-stop'), 'fail');
  const stopped = await a.run(['env', 'down', 't-1']);
  expect([stopped.code, stopped.json.problems[0].id]).toEqual([3, 'env.stop-failed']);
  expect(stopped.json.next.cmd).toBe('adlc env down t-1');
  expect(existsSync(join(at, '.adlc.env'))).toBe(true);
  await rm(join(at, '../fail-stop'));
  expect((await a.run(['env', 'down', 't-1'])).code).toBe(0);
  expect(existsSync(w.dir)).toBe(true);
});

test.concurrent('env.ports-exhaustion-recovers', async () => {
  const { a, at } = await session({ machines: ['fix2-ports'] });
  const base = Number((await a.run(['env', 'up', 't-1'])).json.data.ADLC_PORT_BASE);
  await rm(join(at, '.adlc.env'));
  // Force an initial skip, then free it: the observed base need not be the first candidate.
  const skipped = await occupy(base);
  let r;
  try {
    r = await a.run(['env', 'up', 't-1']);
    expect(Number(r.json.data.ADLC_PORT_BASE)).not.toBe(base);
  } finally {
    await skipped.close();
  }
  const held: Awaited<ReturnType<typeof occupy>>[] = [];
  try {
    for (let i = 0; i < 20 && r.code === 0; i++) {
      held.push(await occupy(Number(r.json.data.ADLC_PORT_BASE)));
      await rm(join(at, '.adlc.env'));
      r = await a.run(['env', 'up', 't-1']);
    }
    expect([r.code, r.json.problems[0]?.id], r.stdout + r.stderr).toEqual([7, 'env.ports']);
    expect(r.json.next.cmd).toBe('adlc env up t-1');
  } finally {
    await Promise.all(held.map((s) => s.close()));
  }
  expect((await a.run(['env', 'up', 't-1'])).code).toBe(0);
});

test.concurrent('env.long-disposable-path-removes-empty-directories', async () => {
  const { a, at } = await session();
  await a.git(['config', 'core.longpaths', 'false']);
  let nested = join(at, 'node_modules');
  while (nested.length < 310) nested = join(nested, 'long-directory');
  await mkdir(nested, { recursive: true });
  await writeFile(join(nested, 'owned'), 'disposable');
  const r = await a.run(['env', 'down', 't-1', '--rm']);
  expect(r.code, r.stdout).toBe(0);
  expect(existsSync(at)).toBe(false);
});

test.concurrent('env.unregistered-removal-finishes-despite-git-error', async () => {
  const { w, a, at } = await session({ wrap: ['git'] });
  await w.stubs.script('git', {
    rules: [
      {
        match: ['worktree', 'remove'],
        builtin: true,
        code: 1,
        stderr: 'removed registration before failure',
      },
    ],
  });
  const r = await a.run(['env', 'down', 't-1', '--rm']);
  expect(r.code, r.stdout + r.stderr).toBe(0);
  expect(r.json.data.removed).toBe(true);
  expect(existsSync(at)).toBe(false);
  expect(await a.git(['worktree', 'list'])).not.toContain('adlc/t-1');
});
