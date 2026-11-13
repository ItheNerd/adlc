import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { world, scratch, type Machine } from './helpers/machine.js';
import { occupy, readEnvFile } from './helpers/net.js';

const node = process.execPath;
/** A hook that appends `<name> <argv…> <ADLC_KEY> <COMPOSE_PROJECT_NAME> <cwd>` as JSON to `<world>/hooks.log`. */
const record = (name: string, ...args: string[]) => [
  node,
  '-e',
  `const p=require('path');require('fs').appendFileSync(p.join(process.env.ADLC_WORKTREE,'..','..','hooks.log'),JSON.stringify([...process.argv.slice(1),process.env.ADLC_KEY,process.env.COMPOSE_PROJECT_NAME,process.cwd()])+'\\n')`,
  name,
  ...args,
];
const hooks = async (dir: string) =>
  existsSync(join(dir, 'hooks.log'))
    ? (await readFile(join(dir, 'hooks.log'), 'utf8'))
        .trim()
        .split('\n')
        .map((l) => JSON.parse(l))
    : [];

/** World with a committed .gitignore (init writes it, M3), ticket t-1 started on the first machine. */
async function session(
  options: Parameters<typeof world>[0] = {},
  prepare?: (m: Machine) => Promise<unknown>,
) {
  const w = await world(options),
    a = w.machines[0]!;
  await prepare?.(a);
  await writeFile(join(a.cwd, '.gitignore'), '.adlc.env\nnode_modules/\n.env.local\n');
  await a.commit('ignore');
  const body =
    '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- `src/app.ts` works';
  expect((await a.run(['ticket', 'new', 'work', '--size', 'xs', '--body', body])).code).toBe(0);
  const started = await a.run(['start', 't-1']);
  expect(started.code, started.stdout).toBe(0);
  return { w, a, at: started.json.data.worktree as string };
}
async function up(m: Machine, at?: string) {
  const r = await m.run(['env', 'up', 't-1'], { at });
  expect(r.code, r.stdout).toBe(0);
  return r;
}

test.concurrent('env.port-bind-collision-next-block', async () => {
  // Other fixtures probe a/t-1; this test must be the only writer of its port namespace.
  const { a, at } = await session({ machines: ['port-collision'] });
  const first = (await up(a)).json.data;
  const base = Number(first.ADLC_PORT_BASE);
  expect(base % 10).toBe(0);
  expect(base).toBeGreaterThanOrEqual(20000);
  expect(base).toBeLessThan(30000);
  expect((await readEnvFile(join(at, '.adlc.env'))).ADLC_PORT_SPAN).toBe('10');
  const held = await occupy(base + 7);
  try {
    // A rerun keeps its own block: its services may hold those ports.
    expect((await up(a)).json.data.ADLC_PORT_BASE).toBe(String(base));
    await rm(join(at, '.adlc.env'));
    const moved = (await up(a)).json.data.ADLC_PORT_BASE;
    expect(moved).toBe(String(20000 + (((base - 20000) / 10 + 1) % 1000) * 10));
    expect((await readEnvFile(join(at, '.adlc.env'))).ADLC_PORT_BASE).toBe(moved);
  } finally {
    await held.close();
  }
});

test.concurrent('env.down-runs-stop-only', async () => {
  const { w, a, at } = await session({
    config: (c) => {
      c.env.hooks = { create: record('create'), ready: record('ready'), stop: record('stop') };
    },
  });
  const project = (await up(a)).json.data.COMPOSE_PROJECT_NAME;
  const down = await a.run(['env', 'down', 't-1']);
  expect(down.code, down.stdout).toBe(0);
  expect(down.json.data.removed).toBe(false);
  // env up runs create then ready (the readiness receipt); down runs stop and nothing else.
  expect((await hooks(w.dir)).map((h) => [h[0], h[2]])).toEqual([
    ['create', project],
    ['ready', project],
    ['stop', project],
  ]);
  expect(existsSync(join(at, '.adlc.env'))).toBe(true);
  expect(await a.git(['rev-parse', 'adlc/t-1'])).toMatch(/^[0-9a-f]{40}$/);
});

test.concurrent('env.hooks-argv-no-shell', async () => {
  const tricky = ['a b;echo pwned', '$HOME', '&&', '|', '"q"', '%PATH%', '{key}'];
  const { w, a, at } = await session({
    config: (c) => {
      c.env.hooks.create = record('create', ...tricky);
    },
  });
  await up(a);
  const [call] = await hooks(w.dir);
  expect(call.slice(0, 8)).toEqual(['create', ...tricky.slice(0, -1), 't-1']);
  expect(call[8]).toBe('t-1'); // ADLC_* env reaches the hook
  expect(call[9]).toMatch(/^a-t-1-[0-9a-f]{6}$/);
  expect(resolve(call[10])).toBe(resolve(at));
  // A failing create hook refuses and keeps the worktree and .adlc.env for diagnosis.
  await writeFile(join(w.dir, 'fail.js'), 'process.stderr.write("boom\\n"); process.exit(4)');
  const failing = await session({
    config: (c) => {
      c.env.hooks.create = [node, join(w.dir, 'fail.js')];
    },
  });
  const r = await failing.a.run(['env', 'up', 't-1']);
  expect(r.code).toBe(3);
  expect(r.json.problems[0].id).toBe('env.create-failed');
  expect(r.json.problems[0].msg).toContain('boom');
  expect(r.json.next.cmd).toBe('adlc env up t-1');
  expect(existsSync(join(failing.at, '.adlc.env'))).toBe(true);
});

test.concurrent('env.rm-refuses-unlisted-ignored-file', async () => {
  const { a, at } = await session();
  await up(a);
  await mkdir(join(at, 'node_modules/pkg'), { recursive: true });
  await writeFile(join(at, 'node_modules/pkg/index.js'), 'module.exports = 1;\n');
  await writeFile(join(at, '.env.local'), 'SECRET=keep\n');
  const refused = await a.run(['env', 'down', 't-1', '--rm']);
  expect(refused.code).toBe(3);
  expect(refused.json.problems[0].id).toBe('env.rm-kept');
  expect(refused.json.problems[0].msg).toContain('.env.local');
  expect(refused.json.problems[0].msg).not.toContain('node_modules');
  expect(await readFile(join(at, '.env.local'), 'utf8')).toBe('SECRET=keep\n');
  expect(existsSync(join(at, 'node_modules/pkg/index.js'))).toBe(true);
  // An untracked, unignored file is refused the same way.
  await rm(join(at, '.env.local'));
  await writeFile(join(at, 'notes.txt'), 'draft\n');
  expect((await a.run(['env', 'down', 't-1', '--rm'])).json.problems[0].msg).toContain('notes.txt');
  // Positive control: only disposable files left → they are deleted and the worktree removed.
  await rm(join(at, 'notes.txt'));
  const removed = await a.run(['env', 'down', 't-1', '--rm']);
  expect(removed.code, removed.stdout).toBe(0);
  expect(existsSync(at)).toBe(false);
  expect(await a.git(['rev-parse', 'adlc/t-1'])).toMatch(/^[0-9a-f]{40}$/); // branch kept
  expect(await a.git(['worktree', 'list'])).not.toContain('t-1');
});

test.concurrent('env.rm-refuses-unpushed', async () => {
  const { a, at } = await session();
  await writeFile(join(at, 'src/app.ts'), 'export const greeting = "hello";\n');
  await a.git(['commit', '-am', 'local only'], at);
  const refused = await a.run(['env', 'down', 't-1', '--rm']);
  expect(refused.code).toBe(3);
  expect(refused.json.problems[0].id).toBe('env.rm-unpushed');
  expect(refused.json.next.cmd).toBe(`git -C "${at}" push origin adlc/t-1`);
  expect(existsSync(join(at, 'src/app.ts'))).toBe(true);
  // An agent cannot force it; a human can push and then remove.
  const forced = await a.run(['env', 'down', 't-1', '--rm', '--force'], {
    env: { ADLC_AGENT: '1' },
  });
  expect(forced.code).toBe(8);
  expect(forced.json.problems[0].id).toBe('env.force-human');
  expect(existsSync(at)).toBe(true);
  await a.git(['push', 'origin', 'adlc/t-1'], at);
  const removed = await a.run(['env', 'down', 't-1', '--rm']);
  expect(removed.code, removed.stdout).toBe(0);
  expect(existsSync(at)).toBe(false);
});

test.concurrent('env.compose-name-per-clone', async () => {
  const { w, a } = await session({ machines: ['a', 'b'] });
  const b = w.machines[1]!;
  const name = async (m: Machine) => {
    const sha = createHash('sha1')
      .update(await realpath(join(m.cwd, '.git')))
      .digest('hex');
    return `${basename(m.cwd)}-t-1-${sha.slice(0, 6)}`;
  };
  const onA = (await up(a)).json.data;
  expect(onA.COMPOSE_PROJECT_NAME).toBe(await name(a));
  expect(onA.ADLC_MACHINE).toBe('a');
  expect((await a.run(['handoff', 't-1', '-m', 'to b'])).code).toBe(0);
  const taken = await b.run(['take', 't-1']);
  expect(taken.code, taken.stdout).toBe(0);
  const onB = (await up(b)).json.data;
  expect(onB.COMPOSE_PROJECT_NAME).toBe(await name(b));
  expect(onB.COMPOSE_PROJECT_NAME).not.toBe(onA.COMPOSE_PROJECT_NAME);
  expect(onB.ADLC_EPOCH).toBe('2');
  expect((await readEnvFile(join(taken.json.data.worktree, '.adlc.env'))).ADLC_MACHINE).toBe('b');
});

test.concurrent('env.windows-path-with-spaces', async () => {
  const { w, a, at } = await session({
    config: (c) => {
      c.env.root = '../work trees/{repo} copy/{key}';
      c.env.hooks.create = record('create');
    },
  });
  expect(at).toContain(join('work trees', 'a copy', 't-1'));
  // .worktreeinclude: a gitignored file named there is copied; a tracked or unlisted one is not.
  await writeFile(join(a.cwd, '.env.local'), 'TOKEN=local\n');
  await writeFile(join(a.cwd, 'notes.txt'), 'untracked, not ignored\n');
  await writeFile(join(a.cwd, '.worktreeinclude'), '.env.local\nnotes.txt\n');
  const r = await up(a, at);
  expect(r.json.next.cmd).toBe(`cd "${at}" && adlc next t-1 --card`);
  expect(await readFile(join(at, '.env.local'), 'utf8')).toBe('TOKEN=local\n');
  expect(existsSync(join(at, 'notes.txt'))).toBe(false);
  const env = await readEnvFile(join(at, '.adlc.env'));
  expect(env.ADLC_WORKTREE).toBe(at);
  const [call] = await hooks(join(w.dir, 'work trees'));
  expect(resolve(call[3])).toBe(resolve(at));
  await rm(join(at, '.env.local'));
  const removed = await a.run(['env', 'down', 't-1', '--rm']);
  expect(removed.code, removed.stdout).toBe(0);
  expect(existsSync(at)).toBe(false);
});

test.concurrent('env.windows-long-root', async () => {
  const segment = 'long-root-segment-'.repeat(5); // 90 characters
  const { a, at } = await session(
    {
      config: (c) => {
        c.env.root = `../${segment.slice(0, Math.max(1, 180 - scratch.length))}/{key}`;
      },
    },
    (m) => m.git(['config', 'core.longpaths', 'true']), // doctor #13's fix for Windows
  );
  // git itself refuses a worktree path past MAX_PATH ("'$GIT_DIR' too big"): the root stays
  // below it, while files inside the worktree go beyond it.
  expect(at.length).toBeGreaterThan(100);
  expect(at.length).toBeLessThan(240);
  await up(a, at);
  // A disposable file beyond MAX_PATH is still listed, deleted and the worktree removed.
  const deep = join(at, 'node_modules', ...Array.from({ length: 6 }, () => segment));
  await mkdir(deep, { recursive: true });
  await writeFile(join(deep, 'index.js'), '1\n');
  expect(join(deep, 'index.js').length).toBeGreaterThan(260);
  const removed = await a.run(['env', 'down', 't-1', '--rm']);
  expect(removed.code, removed.stdout).toBe(0);
  expect(existsSync(at)).toBe(false);
});
