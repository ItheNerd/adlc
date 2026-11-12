import { readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { homedir } from 'node:os';
import { expect, test } from 'vite-plus/test';
import { world } from './helpers/machine.js';
import { pathKey, pathWithout, posixShell } from './helpers/stubs.js';
const sh = (s: string) => `'${s.replaceAll("'", "'\\''")}'`;
const shellPath = (s: string) =>
  s.replaceAll('\\', '/').replace(/^([a-z]):/i, (_, d: string) => `/${d.toLowerCase()}`);

async function setup(options: Parameters<typeof world>[0] = {}) {
  const w = await world({ machines: ['a', 'b'], fresh: true, ...options });
  const [a, b] = w.machines;
  await writeFile(join(a!.cwd, '.gitignore'), '.adlc.env\n');
  await a!.commit('ignore');
  await a!.run([
    'ticket',
    'new',
    'work',
    '--size',
    'xs',
    '--body',
    '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- `src/app.ts` works',
  ]);
  const at = (await a!.run(['start', 't-1'])).json.data.worktree as string;
  return { w, a: a!, b: b!, at };
}
test.concurrent.each([false, true])(
  'handoff.lost-ack-next-runs-on-holder stdout-lost=%s',
  async (lost) => {
    const { w, a, b } = await setup();
    await w.stubs.script('ssh', {
      ...(await w.stubs.read('ssh')),
      rules: [
        { match: ['b'], code: 255, ...(lost ? { pause: 'lost-stdout' } : { builtin: true }) },
      ],
    });
    const pending = a.run(['handoff', 't-1', '-m', 'go', '--to', 'b']);
    if (lost) {
      try {
        for (let i = 0; !w.stubs.hung('lost-stdout'); i++) {
          if (i > 600) throw new Error('SSH barrier not reached');
          await new Promise((done) => setTimeout(done, 50));
        }
        expect((await b.run(['take', 't-1'])).code).toBe(0);
        expect((await b.run(['env', 'up', 't-1'])).code).toBe(0);
      } finally {
        await w.stubs.release('lost-stdout');
      }
    }
    const r = await pending;
    expect([r.code, r.json.problems[0]?.id, r.json.data.claim.holder]).toEqual([
      7,
      'handoff.remote',
      b.id,
    ]);
    expect(r.json.next.cmd).toContain('ssh -- b');
    await w.stubs.script('ssh', { ...(await w.stubs.read('ssh')), rules: [] });
    const next = await a.exec([
      await posixShell(),
      '-c',
      `PATH=${sh(shellPath(w.stubs.bin))}:"$PATH"; ${r.json.next.cmd}`,
    ]);
    expect(next.code, next.stderr).toBe(0);
  },
);
test.concurrent('handoff.missing-agent-refused-before-ack', async () => {
  const { a, b } = await setup({
    config(c) {
      c.machines.b.agent = ['missing-fix2-agent'];
    },
  });
  const r = await a.run(['handoff', 't-1', '-m', 'go', '--to', 'b']);
  expect([r.code, r.json.problems[0]?.id, r.json.data.claim.holder]).toEqual([
    7,
    'handoff.spawn',
    b.id,
  ]);
  expect(r.json.next.cmd).toContain('command -v');
});
test.concurrent('handoff.next-preserves-apostrophes-and-hostile-alias', async () => {
  const alias = 'b;echo${IFS}INJECTED';
  const { w, a, b } = await setup({
    config(c) {
      c.env.root = "../work trees O'Brien/{repo}/{key}";
      c.machines.b.ssh = alias;
    },
  });
  const ssh = await w.stubs.read<{ hosts: Record<string, unknown> }>('ssh');
  await w.stubs.script('ssh', { ...ssh, hosts: { ...ssh.hosts, [alias]: ssh.hosts.b } });
  expect((await a.run(['handoff', 't-1', '-m', 'to b'])).code).toBe(0);
  const at = (await b.run(['take', 't-1'])).json.data.worktree;
  await b.run(['handoff', 't-1', '-m', 'back']);
  await a.run(['take', 't-1']);
  await writeFile(join(at, 'notes.txt'), 'draft');
  const r = await a.run(['handoff', 't-1', '-m', "O'Brien's work", '--to', 'b']);
  expect([r.code, r.json.problems[0].id]).toEqual([3, 'handoff.remote']);
  const next = await a.exec([
    await posixShell(),
    '-c',
    `PATH=${sh(shellPath(w.stubs.bin))}:"$PATH"; ${r.json.next.cmd}`,
  ]);
  expect(next.code, next.stderr).toBe(0);
  expect(next.stdout).not.toContain('INJECTED');
  expect(await readFile(join(at, 'notes.txt'), 'utf8')).toBe('draft');
});
test.concurrent('handoff.ssh-and-tilde-path', async () => {
  const { w, a, b } = await setup({
    config(c) {
      c.machines.b.path = `~/${relative(homedir(), c.machines.b.path).replaceAll('\\', '/')}`;
    },
  });
  expect((await a.run(['handoff', 't-1', '-m', 'tilde', '--to', 'b'])).code).toBe(0);
  expect((await w.stubs.calls('ssh'))[0]!.argv[4]).toContain("cd ~/'");
  expect((await b.run(['status', 't-1'])).json.data.rows[0].holder).toBe(b.id);
});

test.concurrent('handoff.ssh-missing-preserves-holder', async () => {
  const { w, a } = await setup();
  const r = await a.run(['handoff', 't-1', '-m', 'go', '--to', 'b'], {
    env: { [pathKey]: await pathWithout(w.dir, ['ssh']) },
  });
  expect([r.code, r.json.problems[0].id]).toEqual([7, 'handoff.ssh']);
  expect((await a.run(['status', 't-1'])).json.data.rows[0].holder).toBe(a.id);
});
