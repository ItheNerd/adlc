import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { world, type Machine } from './helpers/machine.js';
import { repo, toStage, started, briefText } from './helpers/repo.js';
import { readSession, serialize } from '../src/session.js';
import { launcher } from './helpers/stubs.js';

async function ticket(a: Machine, files = 'src/**') {
  const r = await a.run(
    ['ticket', 'new', 'work', '--size', 'xs', '--files', files, '--body', '-'],
    {
      input:
        '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- `src/app.ts` works',
    },
  );
  expect(r.code, r.stdout).toBe(0);
  return r.json.data.key as string;
}
async function start(a: Machine, key = 't-1') {
  const r = await a.run(['start', key]);
  expect(r.code, r.stdout).toBe(0);
  return r.json.data.worktree as string;
}

test.concurrent('sync.incoming-product-preserves-worktree-and-index', async () => {
  const {
    machines: [a, b],
  } = await world({ machines: ['a', 'b'] });
  await ticket(a!);
  const at = await start(a!);
  await a!.run(['handoff', 't-1', '-m', 'work elsewhere']);
  const remote = await b!.run(['take', 't-1']);
  expect(remote.code, remote.stdout).toBe(0);
  await writeFile(join(remote.json.data.worktree, 'src/remote.ts'), 'export const remote = 1;\n');
  await b!.commit('remote product', remote.json.data.worktree);
  await b!.run(['handoff', 't-1', '-m', 'return']);
  expect((await a!.run(['take', 't-1'])).code).toBe(0);
  expect(await a!.git(['status', '--porcelain'], at)).toBe('');
  expect(await readFile(join(at, 'src/remote.ts'), 'utf8')).toContain('remote = 1');
  expect((await a!.run(['take', 't-1'])).code).toBe(0);
});

test.concurrent('sync.dirty-worktree-refuses-before-moving-ref', async () => {
  const {
    machines: [a, b],
  } = await world({ machines: ['a', 'b'] });
  await ticket(a!);
  const at = await start(a!);
  await a!.run(['handoff', 't-1', '-m', 'release']);
  const before = await a!.git(['rev-parse', 'adlc/t-1']);
  await b!.run(['take', 't-1']);
  await writeFile(join(at, 'src/app.ts'), 'uncommitted work\n');
  const r = await a!.run(['advance', 't-1'], { at });
  expect(r.code).toBe(3);
  expect(r.json.problems[0].id).toBe('sync.dirty');
  expect(await a!.git(['rev-parse', 'adlc/t-1'])).toBe(before);
  expect(await readFile(join(at, 'src/app.ts'), 'utf8')).toBe('uncommitted work\n');
});

test.concurrent('take.parked-clone-recovers-without-steal', async () => {
  const {
    machines: [a, b],
  } = await world({ machines: ['a', 'b'] });
  await ticket(a!);
  const at = await start(a!);
  await writeFile(join(at, 'src/app.ts'), 'unpublished work\n');
  await a!.git(['add', '.'], at);
  await a!.git(['commit', '-m', 'local work'], at);
  const saved = await a!.git(['rev-parse', 'HEAD'], at);
  await b!.run(['take', 't-1', '--steal']);
  await b!.run(['handoff', 't-1', '-m', 'release']);
  const lost = await a!.run(['advance', 't-1'], { at });
  expect(lost.json.problems[0].id).toBe('claim.lost');
  expect(lost.json.next.cmd).toBe('adlc status t-1');
  expect((await a!.run(['status', 't-1'])).code).toBe(0);
  const recovered = await a!.run(['take', 't-1']);
  expect(recovered.code, recovered.stdout).toBe(0);
  expect(await a!.git(['rev-parse', 'refs/adlc-stale/t-1/1'])).toBe(saved);
  expect(await a!.git(['status', '--porcelain'], at)).toBe('');
  expect((await a!.run(['next', 't-1'])).code).toBe(0);
});

test.concurrent('take.parked-owner-recovers-after-human-defer-without-steal', async () => {
  const {
    machines: [a, b],
  } = await world({ machines: ['a', 'b'] });
  await ticket(a!);
  const at = await start(a!);
  await writeFile(join(at, 'src/app.ts'), 'unpublished work\n');
  await a!.git(['add', '.'], at);
  await a!.git(['commit', '-m', 'unpublished work'], at);
  const saved = await a!.git(['rev-parse', 'HEAD'], at);
  expect((await b!.run(['drop', 't-1', '--defer', '--reason', 'pause'])).json.data.state).toBe(
    'blocked',
  );
  expect((await a!.run(['advance', 't-1'], { at })).json.problems[0].id).toBe('claim.lost');
  const recovered = await a!.run(['take', 't-1']);
  expect(recovered.code, recovered.stdout).toBe(0);
  expect(recovered.json.data.claim).toMatchObject({ holder: a!.id, epoch: 1 });
  expect(await a!.git(['rev-parse', 'refs/adlc-stale/t-1/1'])).toBe(saved);
  expect((await b!.run(['approve', 't-1'])).code).toBe(0);
  await a!.run(['take', 't-1']);
  expect((await a!.run(['next', 't-1'])).code).toBe(0);
});

test.concurrent('drop.releases-cap-and-overlap', async () => {
  const {
    machines: [a, b],
  } = await world({
    machines: ['a', 'b'],
    config: (c) => {
      c.concurrency.max_live_sessions = 1;
    },
  });
  await ticket(a!);
  await ticket(a!);
  await start(a!);
  await b!.run(['drop', 't-1', '--reason', 'abandoned']);
  expect(
    (await a!.run(['status', '--ready', '--sync'])).json.data.rows.map(
      (r: { key: string }) => r.key,
    ),
  ).toContain('t-2');
  expect((await a!.run(['start', 't-2'])).code).toBe(0);
});

test.each(['cap', 'admission'])('take.rechecks-%s-after-release', async (rule) => {
  const {
    machines: [a, b],
  } = await world({
    machines: ['a', 'b'],
    config: (c) => {
      c.concurrency.max_live_sessions = rule === 'cap' ? 1 : 3;
    },
  });
  await ticket(a!);
  await ticket(a!, rule === 'cap' ? 'other/**' : 'src/**');
  await start(a!);
  await a!.run(['handoff', 't-1', '-m', 'release']);
  await start(b!, 't-2');
  const r = await a!.run(['take', 't-1'], { env: { ADLC_AGENT: '1' } });
  expect(r.code).toBe(3);
  expect(r.json.problems[0].id).toBe(`start.${rule}`);
  expect(r.json.next.cmd).toBe('adlc status --ready');
});

test.concurrent('split.children-start-without-overlap-override', async () => {
  const {
    machines: [a, b],
  } = await world({ machines: ['a', 'b'] });
  await ticket(a!);
  await start(a!);
  const split = await b!.run(['split', 't-1', '--into', 'child', '--into', 'sibling']);
  expect(split.code).toBe(0);
  const r = await b!.run(['start', split.json.data.children[0]], { env: { ADLC_AGENT: '1' } });
  expect(r.code, r.stdout).toBe(0);
  const sibling = await a!.run(['start', split.json.data.children[1]], {
    env: { ADLC_AGENT: '1' },
  });
  expect(sibling.code).toBe(3);
  expect(sibling.json.problems[0].id).toBe('start.admission');
});

test.concurrent('start.crash-after-push-points-to-take', async () => {
  const w = await world({ wrap: ['git'] }),
    a = w.machines[0]!;
  await ticket(a);
  await w.stubs.script('git', {
    rules: [{ match: ['update-ref'], times: 1, hang: 'after-start-push' }],
  });
  expect((await a.runUntil('after-start-push', ['start', 't-1'])).killed).toBe(true);
  const r = await a.run(['start', 't-1']);
  expect(r.code).toBe(5);
  expect(r.json.problems[0].id).toBe('start.exists');
  expect(r.json.next.cmd).toBe('adlc take t-1');
  expect((await a.run(['next', 't-1'])).json.next.cmd).toBe('adlc take t-1');
  expect((await a.run(['take', 't-1'])).code).toBe(0);
});

test.concurrent('ticket.corrupt-record-isolated-from-status-and-start', async () => {
  const {
    machines: [a, b],
  } = await world({ machines: ['a', 'b'] });
  await ticket(a!);
  await ticket(a!, 'other/**');
  await a!.git(['switch', 'adlc/tickets']);
  await writeFile(join(a!.cwd, 'tickets/t-1.md'), 'corrupt ticket');
  await a!.commit('bad ticket');
  const r = await b!.run(['status', '--sync']);
  expect(r.code, r.stdout).toBe(0);
  expect(r.json.data.rows.find((row: { key: string }) => row.key === 't-1').state).toBe('invalid');
  expect(r.json.data.rows.find((row: { key: string }) => row.key === 't-2').state).toBe('open');
  expect((await b!.run(['start', 't-2'])).code).toBe(0);
  const invalid = await b!.run(['start', 't-1']);
  expect(invalid.code).toBe(2);
  expect(invalid.json.problems[0].id).toBe('ticket.invalid');
});

test.concurrent('spawn.missing-binary-refuses-before-publishing', async () => {
  const w = await world({
      config: (c) => {
        c.machines.a.agent = ['adlc-does-not-exist-xyz'];
      },
    }),
    a = w.machines[0]!;
  await ticket(a);
  const r = await a.run(['start', 't-1', '--spawn']);
  expect(r.code).toBe(7);
  expect(r.json.problems[0].id).toBe('start.agent-missing');
  expect(r.json.next.cmd).toBe('adlc start t-1');
  expect(await a.git(['ls-remote', '--heads', 'origin', 'adlc/t-1'])).toBe('');
  expect((await a.run(['start', 't-1'])).code).toBe(0);
});

test.concurrent('spawn.executable-template-resolves-before-preflight', async () => {
  const w = await world({
      config: (c) => {
        c.machines.a.agent = [
          c.machines.a.path.replace(/\/a$/, '/{repo}') + '/worker',
          '-p',
          'work',
        ];
      },
    }),
    a = w.machines[0]!;
  await launcher(a.cwd, 'worker', ['claude']);
  await ticket(a);
  const r = await a.run(['start', 't-1', '--spawn']);
  expect(r.code, r.stdout).toBe(0);
  const call = await w.stubs.waitForCall((c) => c.tool === 'claude');
  expect(call.argv).toEqual(['-p', 'work']);
  expect(call.env.ADLC_AGENT).toBe('1');
});

test.concurrent('session.dropped-holder-cannot-publish-proof', async () => {
  const {
    machines: [a, b],
  } = await world({ machines: ['a', 'b'] });
  await ticket(a!);
  const at = await start(a!);
  await b!.run(['drop', 't-1', '--reason', 'stop']);
  const before = await b!.git(['rev-parse', 'origin/adlc/t-1']);
  const r = await a!.run(['proof', 't-1', 'unit'], { at, env: { ADLC_AGENT: '1' } });
  expect(r.code).toBe(3);
  expect(r.json.problems[0].id).toBe('session.terminal');
  expect(await a!.git(['rev-parse', 'origin/adlc/t-1'])).toBe(before);
});

test.concurrent('handoff.without-worktree-and-defer-return-progress', async () => {
  const {
    machines: [a, b],
  } = await world({ machines: ['a', 'b'] });
  await ticket(a!);
  const at = await start(a!);
  const held = await b!.run(['take', 't-1'], { env: { ADLC_AGENT: '1' } });
  expect(held.code).toBe(5);
  expect(held.json.next.cmd).toBe('adlc status t-1');
  await a!.git(['worktree', 'remove', at]);
  const r = await a!.run(['handoff', 't-1', '--input', '-'], { input: 'work elsewhere' });
  expect(r.code, r.stdout).toBe(0);
  expect(r.json.next.cmd).toBe('adlc status t-1');
  expect((await b!.run(['split', 't-1', '--into', 'child'])).code).toBe(0);
  const deferred = await b!.run(['drop', 't-1', '--defer', '--reason', 'later']);
  expect(deferred.code).toBe(0);
  expect(deferred.json.next.cmd).toBe('adlc approve t-1');
});

test.concurrent('push-first.accepted-write-parks-concurrent-local-commit-and-warns', async ({
  task,
}) => {
  const deadline = Date.now() + task.timeout;
  const w = await world({ wrap: ['git'] }),
    a = w.machines[0]!;
  await ticket(a);
  const at = await start(a);
  await a.run(['wait', 't-1', '--reason', 'reserved', '-q', 'Intent?']);
  await w.stubs.script('git', {
    rules: [{ match: ['push'], times: 1, builtin: true, pause: 'approve-push' }],
  });
  const pending = a.run(['approve', 't-1', '--input', '-'], {
    input: 'approved',
    timeoutMs: task.timeout,
  });
  let saved = '';
  try {
    await expect
      .poll(() => w.stubs.hung('approve-push'), {
        timeout: Math.max(1, deadline - Date.now() - 1000),
      })
      .toBe(true);
    await writeFile(join(at, 'src/local.ts'), 'export const local = 1;\n');
    await a.git(['add', '.'], at);
    await a.git(['commit', '-m', 'concurrent product'], at);
    saved = await a.git(['rev-parse', 'HEAD'], at);
  } finally {
    await w.stubs.release('approve-push');
  }
  const r = await pending;
  expect(r.code, r.stdout).toBe(0);
  expect(r.json.data.warnings[0]).toContain('refs/adlc-stale');
  expect(await a.git(['rev-parse', 'refs/adlc-stale/t-1/1'])).toBe(saved);
  expect(await a.git(['show', 'origin/adlc/t-1:.adlc/sessions/t-1.md'])).toContain('H1: approved');
  expect((await a.run(['next', 't-1'])).json.data.wait).toBeNull();
});

test.concurrent('race.stale-holder-push-parked-after-proof-push-rejection', async ({ task }) => {
  const deadline = Date.now() + task.timeout;
  const w = await world({ machines: ['a', 'b'], wrap: ['git'] }),
    [a, b] = w.machines;
  await ticket(a!);
  const at = await start(a!);
  await w.stubs.script('git', {
    rules: [{ match: ['push'], times: 1, builtin: true, pause: 'proof-push' }],
  });
  const pending = a!.run(['proof', 't-1', 'unit'], { at, timeoutMs: task.timeout });
  try {
    await expect
      .poll(() => w.stubs.hung('proof-push'), {
        timeout: Math.max(1, deadline - Date.now() - 1000),
      })
      .toBe(true);
    expect((await b!.run(['take', 't-1', '--steal'])).code).toBe(0);
  } finally {
    await w.stubs.release('proof-push');
  }
  const r = await pending;
  expect(r.code, r.stdout).toBe(5);
  expect(r.json.problems[0].id).toBe('claim.lost');
  expect(await a!.git(['show', 'refs/adlc-stale/t-1/1:.adlc/sessions/t-1.md'])).toContain('unit:');
});

test.concurrent('start.lost-ack-adopts-published-claim', async () => {
  const w = await world({ wrap: ['git'] }),
    a = w.machines[0]!;
  await ticket(a);
  await w.stubs.script('git', { rules: [{ match: ['push'], times: 1, builtin: true, code: 1 }] });
  const r = await a.run(['start', 't-1']);
  expect(r.code, r.stdout).toBe(0);
  expect(await a.git(['status', '--porcelain'], r.json.data.worktree)).toBe('');
});

test.concurrent('ticket.duplicate-heading-refused-before-write', async () => {
  const {
    machines: [a],
  } = await world();
  const r = await a!.run(['ticket', 'new', 'bad', '--body', '-'], {
    input:
      '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- one\n## Verification\n- two',
  });
  expect(r.code).toBe(2);
  expect(r.json.problems[0].id).toBe('ticket.body');
  expect(await a!.git(['ls-remote', '--heads', 'origin', 'adlc/tickets'])).toBe('');
  await ticket(a!);
});

test.concurrent('key.invalid-prints-actionable-next', async () => {
  const {
    machines: [a],
  } = await world();
  const r = await a!.run(['next', 'foo']);
  expect(r.code).toBe(2);
  expect(r.json.problems[0].id).toBe('key.invalid');
  expect(r.json.next.cmd).toBe('adlc status');
  expect((await a!.run(['status'])).code).toBe(0);
});

test.concurrent('commands.owner-args-distinguish-human-types-and-refuse-foreign-flags', async () => {
  const {
    machines: [a],
  } = await world();
  await ticket(a!);
  const r = await a!.run(['start', 't-1', '--human', 'plan']);
  expect(r.code, r.stdout).toBe(0);
  expect(r.json.data.human).toContain('plan');
  await a!.run(['wait', 't-1', '--reason', 'reserved', '-q', 'Intent?']);
  const human = await a!.run(['status', '--human']);
  expect(human.code).toBe(0);
  expect(human.json.data.rows.map((row: { key: string }) => row.key)).toEqual(['t-1']);
  const foreign = await a!.run(['next', 't-1', '--label', 'ignored']);
  expect(foreign.code).toBe(2);
  expect(foreign.json.problems[0].id).toBe('input.invalid');
});

test.concurrent('brief.defer-approval-points-to-drop', async () => {
  const r = await repo(),
    at = await started(r);
  expect(
    (
      await r.submit(
        't-1',
        { brief: briefText.replace('Disposition: proceed', 'Disposition: defer') },
        at,
      )
    ).code,
  ).toBe(4);
  const refused = await r.run(['approve', 't-1'], at);
  expect(refused.code).toBe(3);
  expect(refused.problems[0].id).toBe('brief.disposition');
  expect(refused.next.cmd).toBe('adlc drop t-1 --defer --reason "Brief disposition"');
  expect((await r.run(['drop', 't-1', '--defer', '--reason', 'Brief disposition'], at)).code).toBe(
    0,
  );
});

test.concurrent('build.input-refused-before-opening-file', async () => {
  const r = await repo(),
    at = await toStage(r, 'build');
  const refused = await r.run(['advance', 't-1', '--input', join(at, 'missing.yaml')], at);
  expect(refused.code).toBe(2);
  expect(refused.problems[0].id).toBe('build.input');
  expect(refused.problems[0].msg).toContain('Build accepts no --input');
  expect((await r.run(['next', 't-1', '--card'], at)).code).toBe(0);
});

test.concurrent('session.waived-finding-roundtrip', async () => {
  const r = await repo(),
    at = await started(r),
    doc = await r.session(at);
  doc.meta.findings.push({
    id: 'R1',
    sev: 'minor',
    axis: 'spec',
    title: 'Accepted risk',
    cite: 'H1',
    sha: doc.meta.base.sha,
    status: 'waived',
    round: 1,
  });
  expect(readSession(serialize(doc.meta, doc.body)).meta.findings[0]!.status).toBe('waived');
});
