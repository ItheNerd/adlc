import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { stringify } from 'yaml';
import { expect, test } from 'vite-plus/test';
import { world, type Machine } from './helpers/machine.js';
import { readEnvFile } from './helpers/net.js';
import { briefText } from './helpers/repo.js';

/** World laptop + box with a committed .gitignore and t-1 started on the laptop. */
async function handoffWorld(options: Parameters<typeof world>[0]) {
  // `fresh`: `handoff --to` reads the committed machine paths, which only a world built here owns.
  const w = await world({ machines: ['laptop', 'box'], fresh: true, ...options }),
    [laptop, box] = w.machines as [Machine, Machine];
  await writeFile(join(laptop.cwd, '.gitignore'), '.adlc.env\n');
  await laptop.commit('ignore');
  const body =
    '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- `src/app.ts` exports `hello`';
  expect((await laptop.run(['ticket', 'new', 'work', '--size', 'xs', '--body', body])).code).toBe(
    0,
  );
  const started = await laptop.run(['start', 't-1']);
  expect(started.code, started.stdout).toBe(0);
  return { w, laptop, box, at: started.json.data.worktree as string };
}
async function until<T>(read: () => Promise<T | undefined>, ms = 30_000) {
  for (const end = Date.now() + ms; Date.now() < end;) {
    const value = await read();
    if (value) return value;
    await new Promise((done) => setTimeout(done, 100));
  }
  throw new Error('timed out');
}

test.concurrent('remote.ssh-stub-take-and-spawn', async () => {
  const { w, laptop, box } = await handoffWorld({
    config: (c) => {
      c.machines.box.agent = ['claude', '-p', 'adlc next {key}'];
    },
  });
  // Precondition refusals change nothing: an unknown or ssh-less machine is refused first.
  const unknown = await laptop.run(['handoff', 't-1', '-m', 'test there', '--to', 'nowhere']);
  expect(unknown.code).toBe(3);
  expect(unknown.json.problems[0].id).toBe('handoff.machine');
  expect((await laptop.run(['next', 't-1'])).json.data.claim.holder).toBe(laptop.id);

  const r = await laptop.run(['handoff', 't-1', '-m', 'final test on box', '--to', 'box']);
  expect(r.code, r.stdout).toBe(0);
  expect(r.json.data.claim.holder).toBeNull();
  expect(r.json.data.remote).toMatchObject({ machine: 'box', spawned: true });
  const remote = r.json.data.remote.worktree as string;
  expect(resolve(remote)).toBe(resolve(w.dir, 'box.wt', 't-1'));

  const [ssh] = await w.stubs.calls('ssh');
  expect(ssh!.argv.slice(0, 4)).toEqual(['-o', 'BatchMode=yes', '--', 'box']);
  expect(ssh!.argv[4]).toMatch(
    /^cd '.+box' && git fetch origin && adlc take t-1 --json && adlc env up t-1 --json$/,
  );
  const next = await box.run(['next', 't-1'], { at: remote });
  expect(next.json.data.claim).toMatchObject({ holder: box.id, epoch: 2 });
  expect((await readEnvFile(join(remote, '.adlc.env'))).ADLC_MACHINE).toBe('box');

  const agent = await w.stubs.waitForCall((c) => c.tool === 'claude');
  expect(resolve(agent.cwd)).toBe(resolve(remote));
  expect(agent.argv).toEqual(['-p', 'adlc next t-1']);
  expect(agent.env.ADLC_AGENT).toBe('1');
});

test.concurrent('remote.agent-log-outside-worktree', async () => {
  const { w, laptop, box } = await handoffWorld({
    config: (c) => {
      c.machines.box.agent = ['claude', '-p', 'adlc next {key}'];
    },
  });
  await w.stubs.script('claude', { rules: [{ match: ['-p'], stdout: 'agent started\n' }] });
  const r = await laptop.run(['handoff', 't-1', '-m', 'run there', '--to', 'box']);
  expect(r.code, r.stdout).toBe(0);
  const remote = r.json.data.remote.worktree as string;
  const log = join(box.cwd, '.git', 'adlc', 'logs', 't-1', 'agent.log');
  await until(
    async () => existsSync(log) && (await readFile(log, 'utf8')).includes('agent started'),
  );
  expect(existsSync(join(remote, 'agent.log'))).toBe(false);
  expect(await box.git(['status', '--porcelain', '--ignored'], remote)).toBe('!! .adlc.env');
  // The launch ssh is awaited (its exit acknowledges the launch): no local launcher log remains.
  expect(existsSync(join(laptop.cwd, '.git', 'adlc', 'logs', 't-1', 'agent.log'))).toBe(false);
});

test.concurrent('handoff.implement-A-final-test-B (two clones, machines-labelled check passes only on B)', async () => {
  // The host platform's own label, so "linux" on Linux CI; freshness also checks the platform.
  const label = { win32: 'windows', darwin: 'macos' }[process.platform as string] ?? 'linux';
  const ok = [process.execPath, '-e', 'process.exit(process.env.ADLC_KEY === "t-1" ? 0 : 1)'];
  const { laptop, box, at } = await handoffWorld({
    checks: {
      e2e: { run: [process.execPath, '-e', 'process.exit(0)'], env: 'ready', machines: [label] },
    },
    config: (c) => {
      c.machines.box.labels = [label];
      c.env.hooks.ready = ok; // gets the .adlc.env variables
    },
  });
  const advance = (m: Machine, cwd: string, input?: unknown) =>
    m.run(['advance', 't-1', ...(input ? ['--input', '-'] : [])], {
      at: cwd,
      input: input ? stringify(input) : undefined,
    });
  // Implement on A: office hours → build.
  expect((await advance(laptop, at, { brief: briefText })).code).toBe(4);
  expect((await laptop.run(['approve', 't-1'], { at })).code).toBe(0);
  expect(
    (await advance(laptop, at, { evidence: 'E1 | Greeting source | src/app.ts:1 | verified' }))
      .code,
  ).toBe(0);
  expect(
    (await advance(laptop, at, { decisions: 'D1 (fact) Q: Entry? A: app. by: agent cite: E1' }))
      .code,
  ).toBe(0);
  await mkdir(join(at, 'openspec/changes/t-1'), { recursive: true });
  await writeFile(
    join(at, 'openspec/changes/t-1/tasks.md'),
    '- [ ] T1 Change greeting [AC1] (check: e2e)\n',
  );
  await laptop.commit('plan', at);
  expect((await advance(laptop, at, { scope: ['src/**'] })).code).toBe(0);
  await writeFile(join(at, 'src/app.ts'), 'export const hello = "hello";\n');
  await writeFile(
    join(at, 'openspec/changes/t-1/tasks.md'),
    '- [x] T1 Change greeting [AC1] (check: e2e)\n',
  );
  await laptop.commit('implement', at);
  expect((await laptop.run(['env', 'up', 't-1'])).code).toBe(0);
  // The check passes on A, but A lacks the label: the build gate refuses its row.
  expect((await laptop.run(['proof', 't-1', 'e2e'], { at })).code).toBe(0);
  const onA = await advance(laptop, at);
  expect(onA.code).toBe(3);
  expect(onA.json.problems[0].id).toBe('proof.stale');
  // Final test on B.
  const moved = await laptop.run(['handoff', 't-1', '-m', 'final test on box', '--to', 'box']);
  expect(moved.code, moved.stdout).toBe(0);
  const there = moved.json.data.remote.worktree as string;
  const proof = await box.run(['proof', 't-1', 'e2e'], { at: there });
  expect(proof.code, proof.stdout).toBe(0);
  expect(proof.json.data.rows.e2e).toMatchObject({
    exit: 0,
    machine: 'box',
    platform: process.platform,
  });
  const onB = await advance(box, there);
  expect(onB.code, onB.stdout).toBe(0);
  expect(onB.json.data.stage).toBe('verify');
});
