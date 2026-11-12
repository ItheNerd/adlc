// M5 fix pass (ADR 0016, review m5-sol S7/S11/S13): a remote handoff that fails part-way never
// strands the claim. Someone holds it afterwards, and NEXT is the command that recovers.
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { world, type Machine } from './helpers/machine.js';

async function handoffWorld(options: Parameters<typeof world>[0] = {}) {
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
  /** Answer box's ssh calls with these rules, keeping the stub's host table. */
  const ssh = async (...rules: ({ match: string[] } & Record<string, unknown>)[]) =>
    w.stubs.script('ssh', { ...(await w.stubs.read('ssh')), rules });
  return { w, laptop, box, ssh, at: started.json.data.worktree as string };
}
const handoff = (m: Machine, note = 'final test on box') =>
  m.run(['handoff', 't-1', '-m', note, '--to', 'box']);
const holder = async (m: Machine) => (await m.run(['status', 't-1'])).json.data.rows[0].holder;
const envelope = (code: number, id: string, msg: string, cmd: string) =>
  JSON.stringify({ ok: false, code, data: null, next: { cmd, why: msg }, problems: [{ id, msg }] });

test.concurrent('handoff.ssh-fails-after-release-claim-returns', async () => {
  const { laptop, ssh } = await handoffWorld();
  await ssh({ match: ['box'], code: 255, stderr: 'ssh: connect to host box: refused\n' });
  const r = await handoff(laptop);
  expect([r.code, r.json.problems[0].id]).toEqual([7, 'handoff.remote']);
  expect(r.json.problems[0].msg).toContain('connect to host box');
  // The envelope reports the claim as it now is: back on the laptop, not stranded.
  expect(r.json.data.claim.holder).toBe(laptop.id);
  expect(r.json.next.cmd).toBe("adlc handoff t-1 -m 'final test on box' --to 'box'");
  // NEXT recovers once ssh works again.
  await ssh();
  const again = await handoff(laptop);
  expect(again.code, again.stdout).toBe(0);
  expect(again.json.data.remote.machine).toBe('box');
});

test.concurrent('handoff.remote-take-refused-stale-dirty-worktree', async () => {
  const { laptop, box } = await handoffWorld();
  // box once held t-1 and kept its worktree; an uncommitted file is left there.
  expect((await laptop.run(['handoff', 't-1', '-m', 'to box'])).code).toBe(0);
  const old = (await box.run(['take', 't-1'])).json.data.worktree as string;
  expect((await box.run(['handoff', 't-1', '-m', 'back'])).code).toBe(0);
  expect((await laptop.run(['take', 't-1'])).code).toBe(0);
  await writeFile(join(old, 'notes.txt'), 'box draft\n');
  const r = await handoff(laptop);
  expect([r.code, r.json.problems[0].id]).toEqual([3, 'handoff.remote']);
  expect(r.json.problems[0].msg).toContain('take.dirty');
  expect(r.json.data.claim.holder).toBe(laptop.id);
  // NEXT runs the remote's own fix on box.
  expect(r.json.next.cmd).toMatch(/^ssh -- box 'cd .+ && git -C ".+" diff HEAD'$/);
  expect(await holder(laptop)).toBe(laptop.id);
});

test.concurrent('handoff.remote-version-mismatch-keeps-install-next', async () => {
  const { laptop, ssh } = await handoffWorld();
  const install = 'npm i -g adlc-loop@9.0.0';
  await ssh({
    match: ['box'],
    code: 7,
    stdout: envelope(7, 'version.mismatch', 'Requires adlc 9.0.0', install) + '\n',
  });
  const r = await handoff(laptop);
  expect(r.code).toBe(7);
  expect(r.json.problems[0].msg).toContain('version.mismatch: Requires adlc 9.0.0');
  expect(r.json.next.cmd).toContain(install);
  expect(r.json.next.cmd).toMatch(/^ssh -- box 'cd /);
  expect(r.json.data.claim.holder).toBe(laptop.id);
});

test.concurrent('handoff.remote-banner-is-not-protocol', async () => {
  const { laptop, ssh } = await handoffWorld();
  const ok = (data: unknown) =>
    JSON.stringify({ ok: true, code: 0, data, next: null, problems: [] });
  await ssh({
    match: ['box'],
    stdout: `{"banner":true}\n${ok({ worktree: '/srv/box/t-1' })}\n${ok({ ADLC_KEY: 't-1' })}\n`,
  });
  const r = await handoff(laptop);
  expect(r.code, r.stdout).toBe(0);
  expect(r.json.data.remote).toEqual({ machine: 'box', worktree: '/srv/box/t-1', spawned: false });
});

test.concurrent('handoff.env-up-fails-on-box-box-holds-next-retries-there', async () => {
  const { laptop, box, ssh } = await handoffWorld({
    config: (c) => {
      c.env.hooks.create = [
        process.execPath,
        '-e',
        'process.exit(process.env.ADLC_MACHINE === "box" ? 4 : 0)',
      ];
    },
  });
  await ssh();
  const r = await handoff(laptop);
  expect([r.code, r.json.problems[0].id]).toEqual([3, 'handoff.remote']);
  expect(r.json.problems[0].msg).toContain('env up: env.create-failed');
  expect(r.json.data.claim.holder).toBe(box.id);
  expect(r.json.next.cmd).toMatch(/^ssh -- box 'cd .+ && adlc env up t-1'$/);
});

test.concurrent('handoff.spawn-failure-reported-box-holds (S11)', async () => {
  const { laptop, box, ssh } = await handoffWorld({
    config: (c) => {
      c.machines.box.agent = ['claude', '-p', 'adlc next {key}'];
    },
  });
  await ssh(
    { match: ['box'], times: 1, builtin: true },
    { match: ['box'], code: 255, stderr: 'ssh: spawn transport failed\n' },
  );
  const r = await handoff(laptop);
  expect([r.code, r.json.problems[0].id]).toEqual([7, 'handoff.spawn']);
  expect(r.json.problems[0].msg).toContain('spawn transport failed');
  expect(r.json.data.claim.holder).toBe(box.id);
  expect(r.json.next.cmd).toMatch(/^ssh -- box 'cd .+command -v .+nohup .+kill -0 .+wait .+'$/);
});

test.concurrent('handoff.machine-alias-and-path-validated-before-release (S13, N1)', async () => {
  const { laptop } = await handoffWorld({
    config: (c) => {
      c.machines.box.ssh = '-V';
      c.machines.flat = { labels: [], ssh: 'flat', path: 'a\u0001b' };
    },
  });
  for (const to of ['box', 'flat']) {
    const r = await laptop.run(['handoff', 't-1', '-m', 'x', '--to', to]);
    expect([r.code, r.json.problems[0].id]).toEqual([3, 'handoff.machine']);
    expect(r.json.problems[0].msg).toContain('have: laptop, box, flat');
  }
  expect(await holder(laptop)).toBe(laptop.id);
});
