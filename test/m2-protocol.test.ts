import { mkdir, readFile, writeFile, utimes } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { world, type Machine } from './helpers/machine.js';
import { readSession } from '../src/session.js';
import { toLand } from './helpers/lifecycle.js';

const body =
  '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- `src/app.ts` prints `hello`';
async function ticket(a: Machine, title = 'first') {
  const r = await a.run(
    ['ticket', 'new', title, '--size', 'xs', '--files', 'src/**', '--body', '-'],
    { input: body },
  );
  expect(r.code, r.stdout).toBe(0);
  return r.json.data.key as string;
}
async function started(a: Machine) {
  const key = await ticket(a),
    r = await a.run(['start', key]);
  expect(r.code, r.stdout).toBe(0);
  return r.json.data.worktree as string;
}
const session = async (at: string) =>
  readSession(await readFile(join(at, '.adlc/sessions/t-1.md'), 'utf8'));

test.concurrent('race.two-clones-start-same-ticket', async () => {
  const w = await world({ machines: ['a', 'b'] }),
    [a, b] = w.machines;
  await ticket(a!);
  const results = await Promise.all([a!.run(['start', 't-1']), b!.run(['start', 't-1'])]);
  expect(results.map((r) => r.code).sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual([0, 5]);
  expect(results.find((r) => r.code === 5)!.json.problems[0].id).toBe('start.exists');
  expect((await a!.git(['ls-remote', '--heads', 'origin', 'adlc/t-1'])).split('\n')).toHaveLength(
    1,
  );
});
test.concurrent('race.two-takers', async () => {
  const w = await world({ machines: ['a', 'b', 'c'] }),
    [a, b, c] = w.machines;
  await started(a!);
  expect((await a!.run(['handoff', 't-1', '-m', 'ready'])).code).toBe(0);
  const results = await Promise.all([b!.run(['take', 't-1']), c!.run(['take', 't-1'])]);
  expect(results.map((r) => r.code).sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual([0, 5]);
  expect(results.find((r) => r.code === 0)!.json.data.claim.epoch).toBe(2);
});
test.concurrent('race.stale-holder-push-parked', async () => {
  const w = await world({ machines: ['a', 'b'] }),
    [a, b] = w.machines;
  const at = await started(a!);
  await writeFile(join(at, 'src/app.ts'), 'local work\n');
  await a!.git(['add', '.'], at);
  await a!.git(['commit', '-m', 'unpublished product work'], at);
  const local = await a!.git(['rev-parse', 'HEAD'], at);
  const stolen = await b!.run(['take', 't-1', '--steal']);
  expect(stolen.code, stolen.stdout).toBe(0);
  expect(stolen.json.data.claim.epoch).toBe(2);
  const lost = await a!.run(['proof', 't-1', 'unit'], { at });
  expect(lost.code).toBe(5);
  expect(lost.json.problems[0].id).toBe('claim.lost');
  expect(await a!.git(['rev-parse', 'refs/adlc-stale/t-1/1'])).toBe(local);
  expect((await session(at)).meta.proof).toEqual({});
});
test.concurrent('crash.commit-then-kill-before-push', async () => {
  const w = await world({ wrap: ['git'] }),
    a = w.machines[0]!;
  const at = await started(a);
  const before = await a.git(['rev-parse', 'origin/adlc/t-1']);
  await w.stubs.script('git', { rules: [{ match: ['push'], times: 1, hang: 'before-push' }] });
  expect(
    (
      await a.runUntil('before-push', ['wait', 't-1', '--reason', 'reserved', '-q', 'Intent?'], {
        at,
      })
    ).killed,
  ).toBe(true);
  const pending = await a.git(['rev-parse', 'adlc/t-1']);
  expect(pending).not.toBe(before);
  expect(await a.git(['rev-parse', 'origin/adlc/t-1'])).toBe(before);
  await a.run(['take', 't-1'], { at });
  const r = await a.run(['next', 't-1'], { at });
  expect(r.code).toBe(4);
  expect(r.json.data.wait.reason).toBe('reserved');
  expect(await a.git(['rev-parse', 'origin/adlc/t-1'])).toBe(pending);
});
test.concurrent('lost-ack.push-accepted-then-error', async () => {
  const w = await world({ wrap: ['git'] }),
    a = w.machines[0]!;
  const at = await started(a);
  await w.stubs.script('git', { rules: [{ match: ['push'], times: 1, builtin: true, code: 1 }] });
  const r = await a.run(['wait', 't-1', '--reason', 'reserved', '-q', 'Intent?'], { at });
  expect(r.code, r.stdout).toBe(4);
  expect(await a.git(['rev-parse', 'adlc/t-1'])).toBe(
    await a.git(['rev-parse', 'origin/adlc/t-1']),
  );
  expect((await a.run(['next', 't-1'], { at })).code).toBe(4);
});
test.concurrent('handoff.push-failed-keeps-claim', async () => {
  const w = await world({ wrap: ['git'] }),
    a = w.machines[0]!;
  const at = await started(a),
    before = await a.git(['rev-parse', 'adlc/t-1']);
  await w.stubs.script('git', {
    rules: [{ match: ['push'], times: 1, code: 1, stderr: 'network unavailable' }],
  });
  const r = await a.run(['handoff', 't-1', '-m', 'ready']);
  expect(r.code).toBe(7);
  expect(r.json.problems[0].id).toBe('publish.failed');
  expect(await a.git(['rev-parse', 'adlc/t-1'])).toBe(before);
  expect((await session(at)).meta.claim.holder).toBe(a.id);
  await w.stubs.script('git', {
    rules: [{ match: ['fetch'], times: 1, code: 1, stderr: 'offline' }],
  });
  const offline = await a.run(['handoff', 't-1', '-m', 'ready']);
  expect(offline.code).toBe(7);
  expect(offline.json.problems[0].id).toBe('publish.offline');
  expect(await a.git(['rev-parse', 'adlc/t-1'])).toBe(before);
  expect((await a.run(['handoff', 't-1', '-m', 'ready'])).code).toBe(0);
});
test.concurrent('offline.proof-local-then-sync', async () => {
  const w = await world({ wrap: ['git'] }),
    a = w.machines[0]!;
  const at = await started(a),
    before = await a.git(['rev-parse', 'origin/adlc/t-1']);
  await w.stubs.script('git', {
    rules: [{ match: ['fetch'], times: 1, code: 1, stderr: 'offline' }],
  });
  expect((await a.run(['proof', 't-1', 'unit'], { at })).code).toBe(0);
  expect((await session(at)).meta.proof.unit!.exit).toBe(0);
  expect(await a.git(['rev-parse', 'origin/adlc/t-1'])).toBe(before);
  expect((await a.run(['next', 't-1'], { at })).code).toBe(0);
  expect(await a.git(['rev-parse', 'origin/adlc/t-1'])).toBe(before);
  await a.run(['take', 't-1'], { at });
  expect(await a.git(['rev-parse', 'origin/adlc/t-1'])).toBe(
    await a.git(['rev-parse', 'adlc/t-1']),
  );
});
test.concurrent('approve.from-clone-without-worktree', async () => {
  const w = await world({ machines: ['a', 'b'] }),
    [a, b] = w.machines;
  const at = await started(a!);
  await a!.run(['wait', 't-1', '--reason', 'reserved', '-q', 'Which?'], { at });
  const r = await b!.run(['approve', 't-1', '-m', 'yes']);
  expect(r.code, r.stdout).toBe(0);
  expect(r.json.data.claim.holder).toBe(a!.id);
  expect(await b!.git(['branch', '--list', 'adlc/t-1'])).toBe('');
  await a!.run(['take', 't-1'], { at });
  expect((await a!.run(['next', 't-1'], { at })).json.data.wait).toBeNull();
  expect((await session(at)).body).toContain('H1: yes');
});
test.concurrent('tickets.concurrent-new-renumbers', async () => {
  const w = await world({ machines: ['a', 'b'], wrap: ['git'] }),
    [a, b] = w.machines;
  const r = await Promise.all([ticket(a!, 'one'), ticket(b!, 'two')]);
  expect(r.sort()).toEqual(['t-1', 't-2']);
  expect((await a!.run(['status'])).json.data.rows).toHaveLength(2);
});
test.concurrent('tickets.edit-conflict-refused', async () => {
  const w = await world({ machines: ['a', 'b'], wrap: ['git'] }),
    [a, b] = w.machines;
  await ticket(a!);
  const results = await Promise.all([
    a!.run(['ticket', 'edit', 't-1', '--title', 'a']),
    b!.run(['ticket', 'edit', 't-1', '--title', 'b']),
  ]);
  expect(results.map((r) => r.code).sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual([0, 5]);
  expect(results.find((r) => r.code === 5)!.json.problems[0].id).toBe('ticket.conflict');
});
test.concurrent('intake.rerun-idempotent', async () => {
  const w = await world({ machines: ['a', 'b'], wrap: ['git'] }),
    [a, b] = w.machines;
  const results = await Promise.all([
    a!.run(['ticket', 'new', 'one', '--source', 'https://source/1', '--label', 'needs-review']),
    b!.run(['ticket', 'new', 'two', '--source', 'https://source/1', '--label', 'needs-review']),
  ]);
  expect(results.map((r) => r.code)).toEqual([0, 0]);
  expect(results.map((r) => r.json.data.key)).toEqual(['t-1', 't-1']);
  expect(results.filter((r) => r.json.data.merged_into === 't-1')).toHaveLength(1);
  expect((await a!.run(['status'])).json.data.rows).toHaveLength(1);
});
test.concurrent('split.retry-idempotent', async () => {
  const w = await world(),
    a = w.machines[0]!;
  await started(a);
  const args = ['split', 't-1', '--into', ' child A ', '--into', 'child B'];
  const first = await a.run(args);
  expect(first.code, first.stdout).toBe(0);
  const before = await a.git(['rev-parse', 'adlc/tickets']);
  expect((await a.run(args)).json.data).toEqual(first.json.data);
  expect(await a.git(['rev-parse', 'adlc/tickets'])).toBe(before);
  expect((await a.run(['status', 't-1'])).json.data.rows[0].blocked_by).toEqual(['t-2', 't-3']);
});
test.concurrent('split.children-unblock-parent', async () => {
  const w = await world(),
    a = w.machines[0]!;
  const at = await started(a);
  await a.run(['split', 't-1', '--into', 'child A', '--into', 'child B']);
  expect((await a.run(['next', 't-1'], { at })).json.problems[0].id).toBe('ticket.blocked');
  for (const key of ['t-2', 't-3']) {
    const child = await a.run(['start', key], { env: { ADLC_AGENT: '1' } });
    expect(child.code).toBe(0);
    await toLand(a, key, child.json.data.worktree);
    await a.git(['merge', '--no-edit', `adlc/${key}`]);
    await a.git(['push', 'origin', 'main']);
  }
  expect((await a.run(['next', 't-1'], { at })).code).toBe(0);
  expect((await a.run(['status', 't-1'])).json.data.rows[0].blocked_by).toEqual([]);
});
test.concurrent('lock.live-pid-not-evicted', async () => {
  const w = await world(),
    a = w.machines[0]!;
  const at = await started(a),
    dir = join(a.cwd, '.git/adlc/lock');
  await mkdir(dir, { recursive: true });
  const path = join(dir, 't-1'),
    contents = `${process.pid} live-token`;
  await writeFile(path, contents);
  await utimes(path, new Date(0), new Date(0));
  const r = await a.run(['wait', 't-1', '--reason', 'reserved', '-q', 'Which?'], { at });
  expect(r.code).toBe(5);
  expect(r.json.problems[0].id).toBe('lock.held');
  expect(r.json.problems[0].msg).toContain(path);
  expect(await readFile(path, 'utf8')).toBe(contents);
});
test.concurrent('next.key-from-cwd', async () => {
  const w = await world(),
    a = w.machines[0]!;
  const at = await started(a),
    r = await a.run(['next'], { at });
  expect(r.code).toBe(0);
  expect(r.json.data.key).toBe('t-1');
});
test.concurrent('drop.defer-and-human-only', async () => {
  const w = await world({ machines: ['a', 'b'] }),
    [a, b] = w.machines;
  const at = await started(a!);
  const denied = await b!.run(['drop', 't-1', '--reason', 'later'], { env: { ADLC_AGENT: '1' } });
  expect(denied.code).toBe(8);
  expect(denied.json.problems[0].id).toBe('drop.human');
  expect((await b!.run(['drop', 't-1', '--defer', '--reason', 'later'])).json.data.state).toBe(
    'blocked',
  );
  expect((await b!.run(['approve', 't-1'])).code).toBe(0);
  expect((await a!.run(['next', 't-1'], { at })).code).toBe(0);
  expect((await b!.run(['drop', 't-1', '--reason', 'cancelled'])).json.data.state).toBe('dropped');
});
