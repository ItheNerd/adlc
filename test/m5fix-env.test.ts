// M5 fix pass (ADR 0016, reviews m5-sol / m5-spark): ADLC never touches data outside the session
// worktree, refuses with a working next command, and keeps the environment fenced to the holder.
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, symlink, unlink, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { parseEnv } from 'node:util';
import { expect, test } from 'vite-plus/test';
import { world, type Machine } from './helpers/machine.js';
import { occupy } from './helpers/net.js';

/** World with a committed .gitignore, ticket t-1 started on the first machine. */
async function session(
  options: Parameters<typeof world>[0] = {},
  ignore = '.adlc.env\nnode_modules/\n.env.local\n',
) {
  const w = await world(options),
    a = w.machines[0]!;
  await writeFile(join(a.cwd, '.gitignore'), ignore);
  await a.commit('ignore');
  const body =
    '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- `src/app.ts` works';
  expect((await a.run(['ticket', 'new', 'work', '--size', 'xs', '--body', body])).code).toBe(0);
  const started = await a.run(['start', 't-1']);
  expect(started.code, started.stdout).toBe(0);
  return { w, a, at: started.json.data.worktree as string };
}
const ok = async (m: Machine, args: string[], at?: string) => {
  const r = await m.run(args, { at });
  expect(r.code, r.stdout).toBe(0);
  return r.json;
};
const refused = async (m: Machine, args: string[], code: number, id: string, at?: string) => {
  const r = await m.run(args, { at });
  expect([r.code, r.json?.problems[0].id], r.stdout).toEqual([code, id]);
  return r.json;
};
/** A real link; Windows file symlinks need Developer Mode, junctions never do. */
async function link(target: string, path: string, type: 'junction' | 'file') {
  try {
    await symlink(target, path, type);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EPERM') return false;
    throw error;
  }
}

test.concurrent('env.rm-never-follows-junction (S1)', async () => {
  const { w, a, at } = await session();
  await ok(a, ['env', 'up', 't-1']);
  const database = join(w.dir, 'retained-database'),
    other = join(w.dir, 'other-data');
  await mkdir(database);
  await mkdir(other);
  await writeFile(join(database, 'data.sqlite'), 'IMPORTANT');
  await writeFile(join(other, 'keep.db'), 'KEEP');
  // A junction is a directory to git: it lists the outside files as if they were in the tree.
  await symlink(database, join(at, 'node_modules'), 'junction');
  await symlink(other, join(at, 'db'), 'junction');
  // An unlisted link is kept data: refused, even for a human with --force.
  for (const force of [[], ['--force']]) {
    const r = await refused(a, ['env', 'down', 't-1', '--rm', ...force], 3, 'env.rm-kept');
    expect(r.problems[0].msg).toContain('db');
  }
  expect(await readFile(join(other, 'keep.db'), 'utf8')).toBe('KEEP');
  await unlink(join(at, 'db'));
  // A listed link (node_modules/**) is unlinked as an entry; its target is never entered.
  expect((await ok(a, ['env', 'down', 't-1', '--rm'])).data.removed).toBe(true);
  expect(await readFile(join(database, 'data.sqlite'), 'utf8')).toBe('IMPORTANT');
  expect(await readFile(join(other, 'keep.db'), 'utf8')).toBe('KEEP');
  expect(existsSync(at)).toBe(false);
});

test.concurrent('env.rm-refuses-tracked-files-behind-a-link (S1, final git removal)', async () => {
  const { w, a, at } = await session();
  // `src` replaced by a junction to an identical copy outside: git sees a clean tree.
  const outside = join(w.dir, 'outside-src');
  await mkdir(outside);
  await writeFile(join(outside, 'app.ts'), await readFile(join(at, 'src/app.ts')));
  await unlink(join(at, 'src/app.ts'));
  await import('node:fs/promises').then((fs) => fs.rmdir(join(at, 'src')));
  await symlink(outside, join(at, 'src'), 'junction');
  for (const force of [[], ['--force']]) {
    const r = await refused(a, ['env', 'down', 't-1', '--rm', ...force], 3, 'env.rm-kept');
    expect(r.problems[0].msg).toContain('src');
  }
  expect(existsSync(join(outside, 'app.ts'))).toBe(true);
});

test.concurrent('env.write-never-follows-linked-dotenv (S2)', async (ctx) => {
  const { w, a, at } = await session();
  const outside = join(w.dir, 'outside.txt');
  await writeFile(outside, 'ORIGINAL DATA');
  if (!(await link(outside, join(at, '.adlc.env'), 'file')))
    return ctx.skip('Windows file symlinks need Developer Mode or admin rights');
  const r = await refused(a, ['env', 'up', 't-1'], 3, 'env.linked');
  expect(r.next.cmd).toBe(`rm "${join(at, '.adlc.env')}"`);
  expect(await readFile(outside, 'utf8')).toBe('ORIGINAL DATA');
  // down (stop and its marker rewrite) refuses the same link.
  await refused(a, ['env', 'down', 't-1'], 3, 'env.linked');
  expect(await readFile(outside, 'utf8')).toBe('ORIGINAL DATA');
  await unlink(join(at, '.adlc.env'));
  await ok(a, ['env', 'up', 't-1']);
  // Written through a fresh sibling temp file renamed into place: none is left behind.
  expect((await readdir(at)).filter((f) => f.endsWith('.tmp'))).toEqual([]);
  expect(await readFile(outside, 'utf8')).toBe('ORIGINAL DATA');
});

test.concurrent('env.rm-force-keeps-retained-data (S6)', async () => {
  const { a, at } = await session();
  await ok(a, ['env', 'up', 't-1']);
  await writeFile(join(at, '.env.local'), 'RETAINED');
  await writeFile(join(at, 'src/app.ts'), 'export const dirty = 1;\n');
  const r = await refused(a, ['env', 'down', 't-1', '--rm', '--force'], 3, 'env.rm-kept');
  expect(r.problems[0].msg).toContain('.env.local');
  expect(await readFile(join(at, '.env.local'), 'utf8')).toBe('RETAINED');
  // Without --force tracked dirt is refused too; with it, a human may discard tracked edits.
  await unlink(join(at, '.env.local'));
  expect(
    (await refused(a, ['env', 'down', 't-1', '--rm'], 3, 'env.rm-kept')).problems[0].msg,
  ).toContain('src/app.ts');
  expect((await ok(a, ['env', 'down', 't-1', '--rm', '--force'])).data.removed).toBe(true);
  expect(existsSync(at)).toBe(false);
});

test.concurrent('env.rm-inside-worktree-refused-before-deleting (S3, D1)', async () => {
  const { a, at } = await session();
  await ok(a, ['env', 'up', 't-1']);
  await mkdir(join(at, 'node_modules'));
  await writeFile(join(at, 'node_modules/x.js'), '1');
  const r = await refused(a, ['env', 'down', 't-1', '--rm'], 3, 'env.rm-inside', at);
  expect(r.next.cmd).toMatch(/^cd ".+" && adlc env down t-1 --rm$/);
  expect(existsSync(join(at, 'node_modules/x.js'))).toBe(true);
  expect(existsSync(join(at, '.adlc.env'))).toBe(true);
  expect(await a.git(['worktree', 'list'])).toContain('t-1');
  const main = r.next.cmd.match(/^cd "(.+)" &&/)![1]!;
  expect(resolve(main).toLowerCase()).toBe(resolve(a.cwd).toLowerCase());
  expect((await ok(a, ['env', 'down', 't-1', '--rm'], main)).data.removed).toBe(true);
});

test.concurrent("env.dotenv-quotes-reach-hooks (S5: O'Brien root)", async () => {
  const hook = `require('fs').appendFileSync(require('path').join(process.cwd(),'..','hook.txt'),process.env.ADLC_WORKTREE+'\\n')`;
  const { a, at } = await session({
    config: (c) => {
      c.env.root = "../work trees O'Brien/{repo}/{key}";
      c.env.hooks.create = [process.execPath, '-e', hook];
      c.env.hooks.stop = [process.execPath, '-e', hook];
    },
  });
  expect(at).toContain("O'Brien");
  await ok(a, ['env', 'up', 't-1']);
  expect(parseEnv(await readFile(join(at, '.adlc.env'), 'utf8')).ADLC_WORKTREE).toBe(at);
  await ok(a, ['env', 'down', 't-1']); // stop reads the file back through parseEnv
  expect((await readFile(join(dirname(at), 'hook.txt'), 'utf8')).trim().split(/\r?\n/)).toEqual([
    at,
    at,
  ]);
});

test.concurrent('env.port-block-reallocates-unless-owned (S8)', async () => {
  const fail = `process.exit(require('fs').existsSync(require('path').join(process.cwd(),'..','fail'))?1:0)`;
  const { a, at } = await session({
    machines: ['port-race'], // its own port namespace (see env.port-bind-collision-next-block)
    config: (c) => {
      c.env.hooks.create = [process.execPath, '-e', fail];
    },
  });
  const base = async () =>
    Number(parseEnv(await readFile(join(at, '.adlc.env'), 'utf8')).ADLC_PORT_BASE);
  // A stale or hand-edited value is not trusted.
  await writeFile(join(at, '.adlc.env'), "ADLC_PORT_BASE='not-a-port'\n");
  expect(Number((await ok(a, ['env', 'up', 't-1'])).data.ADLC_PORT_BASE) % 10).toBe(0);
  // A create that failed owns nothing: a competitor on its block moves the rerun.
  await writeFile(join(dirname(at), 'fail'), '');
  await refused(a, ['env', 'up', 't-1'], 3, 'env.create-failed');
  const failed = await base();
  const competitor = await occupy(failed + 3);
  try {
    await unlink(join(dirname(at), 'fail'));
    await ok(a, ['env', 'up', 't-1']);
    const owned = await base();
    expect(owned).not.toBe(failed);
    // A block that came up stays put although its own services hold it ...
    const services = await occupy(owned + 1);
    try {
      await ok(a, ['env', 'up', 't-1']);
      expect(await base()).toBe(owned);
      // ... until env down stops them: then it is only kept while free.
      await ok(a, ['env', 'down', 't-1']);
      await ok(a, ['env', 'up', 't-1']);
      expect(await base()).not.toBe(owned);
    } finally {
      await services.close();
    }
  } finally {
    await competitor.close();
  }
});

test.concurrent('env.up-requires-holder; down stays local (S4)', async () => {
  const { w, a, at } = await session({ machines: ['a', 'b'] });
  const b = w.machines[1]!;
  await ok(a, ['handoff', 't-1', '-m', 'to b']);
  await ok(b, ['take', 't-1']);
  const r = await refused(a, ['env', 'up', 't-1'], 5, 'claim.held');
  expect(r.next.cmd).toBe('adlc status t-1');
  expect(existsSync(join(at, '.adlc.env'))).toBe(false);
  // Stopping this clone's own compute writes no session: any clone may do it.
  expect((await ok(a, ['env', 'down', 't-1'])).data.removed).toBe(false);
});

test.concurrent('env.no-worktree-next-takes-a-published-session (D7)', async () => {
  const { w } = await session({ machines: ['a', 'b'] });
  const b = w.machines[1]!;
  const r = await refused(b, ['env', 'down', 't-1'], 3, 'env.no-worktree');
  expect(r.next.cmd).toBe('adlc take t-1');
});

test.concurrent('env.unignored-refusal-next-recovers (T1, S10)', async () => {
  const { a } = await session({}, 'node_modules/\n');
  const r = await refused(a, ['env', 'up', 't-1'], 3, 'env.unignored');
  const script = r.next.cmd.match(/^node -e "(.+)"$/)![1]!;
  expect((await a.exec([process.execPath, '-e', script])).code).toBe(0);
  await ok(a, ['env', 'up', 't-1']);
});

test.concurrent('env.rm-accepts-a-clone-behind-origin (T1)', async () => {
  const { w, a, at } = await session({ machines: ['a', 'b'] });
  const b = w.machines[1]!;
  await ok(a, ['handoff', 't-1', '-m', 'to b']);
  const there = (await ok(b, ['take', 't-1'])).data.worktree as string;
  await writeFile(join(there, 'src/app.ts'), 'export const b = 1;\n');
  await b.commit('work on b', there);
  // a's adlc/t-1 is now an ancestor of origin's: nothing is unpushed, so removal proceeds.
  expect((await ok(a, ['env', 'down', 't-1', '--rm'])).data.removed).toBe(true);
  expect(existsSync(at)).toBe(false);
});

test.concurrent('env.flags-and-human-output (D4, D5, T2)', async () => {
  const { a } = await session({
    config: (c) => {
      c.env.hooks.stop = ['adlc-no-such-stop-tool'];
    },
  });
  const missing = await refused(a, ['env', 'down', 't-1'], 7, 'env.hook-missing');
  expect(missing.next.cmd).toBe('adlc env down t-1');
  await refused(a, ['env', 'sideways', 't-1'], 2, 'env.command');
  await refused(a, ['env', 'up', 't-1', '--rm'], 2, 'env.flags');
  await refused(a, ['env', 'down', 't-1', '--force'], 2, 'env.flags');
  const human = await a.run(['env', 'up', 't-1'], { json: false });
  expect(human.code).toBe(0);
  expect(human.stdout).toContain('t-1');
  expect(human.stdout).toContain('adlc next t-1 --card');
});

test.concurrent('env.hooks-default-and-start-routes-to-env-up (C1, D5/D6)', async () => {
  const plain = await world({
    config: (c) => {
      delete c.env.hooks;
    },
  });
  const p = plain.machines[0]!;
  await writeFile(join(p.cwd, '.gitignore'), '.adlc.env\n');
  await p.commit('ignore');
  const body =
    '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- `src/app.ts` works';
  await ok(p, ['ticket', 'new', 'work', '--size', 'xs', '--body', body]);
  expect((await ok(p, ['start', 't-1'])).next.cmd).toMatch(/&& adlc next t-1 --card$/);
  await ok(p, ['env', 'up', 't-1']);
  // With hooks or `env: ready` checks, start sends the agent to env up first.
  const { a } = await session({
    config: (c) => {
      c.env.hooks.ready = [process.execPath, '-e', '0'];
    },
  });
  await ok(a, ['handoff', 't-1', '-m', 'back']);
  expect((await ok(a, ['take', 't-1'])).next.cmd).toMatch(/&& adlc env up t-1$/);
});
