import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { readSession } from '../src/session.js';
import { world, type Machine } from './helpers/machine.js';
import { repo, toStage } from './helpers/repo.js';
import { toLand } from './helpers/lifecycle.js';

const body =
  '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- `src/app.ts` prints `hello`';
async function ticket(a: Machine, files = 'src/a/**', extra: string[] = []) {
  const r = await a.run(
    [
      'ticket',
      'new',
      'work',
      '--size',
      'xs',
      '--body',
      '-',
      ...(files ? ['--files', files] : []),
      ...extra,
    ],
    { input: body },
  );
  expect(r.code, r.stdout).toBe(0);
  return r.json.data.key as string;
}
async function start(a: Machine, key: string, extra: string[] = []) {
  const r = await a.run(['start', key, ...extra]);
  expect(r.code, r.stdout).toBe(0);
  return r.json.data.worktree as string;
}
async function refused(a: Machine, key: string, id: string, extra: string[] = [], code = 3) {
  const r = await a.run(['start', key, ...extra]);
  expect(r.code, r.stdout).toBe(code);
  expect(r.json.problems[0].id).toBe(id);
  expect(await a.git(['ls-remote', '--heads', 'origin', `adlc/${key}`])).toBe('');
  expect(await a.git(['branch', '--list', `adlc/${key}`])).toBe('');
  return r;
}

test.concurrent('cap.max-live-sessions', async () => {
  const w = await world({
      config: (c) => {
        c.concurrency.max_live_sessions = 1;
      },
    }),
    a = w.machines[0]!;
  await start(a, await ticket(a));
  const key = await ticket(a, 'test/**');
  await refused(a, key, 'start.cap');
  expect((await a.run(['status', '--ready'])).json.data.rows).toEqual([]);
  expect((await a.run(['status', key])).json.data.rows[0].warnings).toContain(
    'live session cap reached', // n5: the row names its key once
  );
  // The override bypasses admission, never capacity.
  await refused(a, key, 'start.cap', ['--allow-overlap']);
  expect((await a.run(['handoff', 't-1', '-m', 'released'])).code).toBe(0);
  const released = (await a.run(['next'])).json.data.rows;
  expect(released.find((row: { key: string }) => row.key === 't-1').next.cmd).toBe('adlc take t-1');
  await start(a, key);
});

test.concurrent('live.merged-session-not-counted', async () => {
  const w = await world({
      config: (c) => {
        c.concurrency.max_live_sessions = 1;
      },
    }),
    a = w.machines[0]!;
  const at = await start(a, await ticket(a, 'src/**'));
  await toLand(a, 't-1', at);
  await a.git(['merge', '--no-edit', 'adlc/t-1']);
  await a.git(['push', 'origin', 'main']);
  const key = await ticket(a);
  await start(a, key);
  const rows = (await a.run(['status'])).json.data.rows;
  expect(rows.find((r: { key: string }) => r.key === 't-1').state).toBe('done');
  expect(rows.find((r: { key: string }) => r.key === key).holder).toBe(a.id);
});

test.concurrent('drop.terminal-preserves-claim-and-cannot-resume', async () => {
  const w = await world({
      config: (c) => {
        c.concurrency.max_live_sessions = 1;
      },
    }),
    a = w.machines[0]!;
  await start(a, await ticket(a));
  const key = await ticket(a, 'test/**');
  await refused(a, key, 'start.cap');
  const dropped = await a.run(['drop', 't-1', '--reason', 'abandoned']);
  expect(dropped.code).toBe(0);
  expect(dropped.json.data.claim.holder).toBe(a.id);
  expect(dropped.json.data.claim.epoch).toBe(1);
  expect(dropped.json.next.cmd).toBe('adlc status --ready');
  expect((await a.run(['status', 't-1'])).json.data.rows[0].next.cmd).toBe('adlc status --ready');
  expect((await a.run(['next'])).json.data.rows.map((r: { key: string }) => r.key)).toEqual([key]);
  for (const flags of [[], ['--steal']]) {
    const r = await a.run(['take', 't-1', ...flags]);
    expect(r.code).toBe(3);
    expect(r.json.problems[0].id).toBe('take.terminal');
  }
  expect((await a.run(['next'])).json.data.rows.map((r: { key: string }) => r.key)).toEqual([key]);
  await start(a, key);
});

test.concurrent.each([
  ['admission.files-overlap-refused', 'src/a/**', 'src/a/deep/**', [], []],
  ['admission.risk-tag-shared-refused', 'schema/a/**', 'schema/b/**', [], []],
  ['admission.solo-alone: incoming', 'src/a/**', 'src/b/**', [], ['--label', 'solo']],
  ['admission.solo-alone: live', 'src/a/**', 'src/b/**', ['--label', 'solo'], []],
  ['admission.no-files-while-live-refused', 'src/a/**', '', [], []],
])('%s', async (_id, first, second, firstExtra, secondExtra) => {
  const w = await world({
      config: (c) => {
        c.risk = { schema: { paths: ['schema/**'], human: ['verify'] } };
      },
    }),
    a = w.machines[0]!;
  await start(a, await ticket(a, first, firstExtra));
  const key = await ticket(a, second, secondExtra);
  const r = await refused(a, key, 'start.admission');
  expect(r.json.problems[0].msg).toContain('t-1');
  expect((await a.run(['handoff', 't-1', '-m', 'released'])).code).toBe(0);
  await start(a, key);
});

test.concurrent('admission.files-overlap-refused: disjoint and segment boundaries', async () => {
  const w = await world(),
    a = w.machines[0]!;
  await start(a, await ticket(a, 'src/app/**'));
  await start(a, await ticket(a, 'src/apple/**'));
  await start(a, await ticket(a, 'test/**'));
});

test.concurrent('admission.files-overlap-refused: planned scope replaces ticket files', async () => {
  // Ticket t-1 at `plan` (Brief approved, evidence, decisions) is the run's snapshot, reached
  // through the same CLI steps; its files and its planned scope are this test's own.
  const r = await repo(),
    at = await toStage(r, 'plan');
  expect((await r.run(['ticket', 'edit', 't-1', '--files', 'src/**'])).code).toBe(0);
  const dir = join(at, 'openspec/changes/t-1');
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'tasks.md'), '- [ ] T1 Implement [AC1] (check: unit)\n');
  await r.commit(at, 'plan');
  expect((await r.submit('t-1', { scope: ['src/planned/**'] }, at)).code).toBe(0);
  const add = async (files: string) => {
    const made = await r.run([
      'ticket',
      'new',
      'work',
      '--size',
      'xs',
      '--files',
      files,
      '--body',
      body,
    ]);
    expect(made.code, JSON.stringify(made)).toBe(0);
    return made.data.key as string;
  };
  const begin = async (key: string) => {
    const result = await r.run(['start', key]);
    expect(result.code, JSON.stringify(result)).toBe(0);
  };
  const key = await add('src/planned/deep/**');
  const denied = await r.run(['start', key]);
  expect(denied.code, JSON.stringify(denied)).toBe(3);
  expect(denied.problems[0].id).toBe('start.admission');
  expect(await r.git(['ls-remote', '--heads', 'origin', `adlc/${key}`])).toBe('');
  expect(await r.git(['branch', '--list', `adlc/${key}`])).toBe('');
  expect((await r.run(['status', key])).data.rows[0].warnings).toContain(
    'admission conflicts with t-1',
  );
  expect((await r.run(['status', '--ready'])).data.rows).toEqual([]);
  await begin(await add('src/a/**'));
  expect((await r.run(['handoff', 't-1', '-m', 'released'])).code).toBe(0);
  await begin(key);
  expect((await r.run(['handoff', 't-3', '-m', 'release unrelated work'])).code).toBe(0);
  const resumed = await r.run(['take', 't-1']);
  expect(resumed.code).toBe(3);
  expect(resumed.problems[0].id).toBe('start.admission');
});

test.concurrent('admission.allow-overlap-human-only', async () => {
  const w = await world(),
    a = w.machines[0]!;
  await start(a, await ticket(a));
  const key = await ticket(a);
  const denied = await a.run(['start', key, '--allow-overlap'], { env: { ADLC_AGENT: '1' } });
  expect(denied.code).toBe(8);
  expect(denied.json.problems[0].id).toBe('start.overlap-human');
  await refused(a, key, 'start.admission');
  await start(a, key, ['--allow-overlap']);
});

test.concurrent('gate.nonzero-exit-7-nothing-stored', async () => {
  const w = await world({
      config: (c) => {
        c.concurrency.gate = ['claude', 'usage-ok'];
      },
    }),
    a = w.machines[0]!;
  const key = await ticket(a);
  const refs = await a.git(['show-ref']);
  await w.stubs.clear();
  await w.stubs.script('claude', {
    rules: [
      { match: ['usage-ok'], times: 1, code: 1, stderr: 'quota exhausted' },
      { match: ['usage-ok'], code: 0, stdout: '' },
    ],
  });
  const r = await refused(a, key, 'start.queued', [], 7);
  expect(r.json.next.cmd).toBe(`adlc start ${key}`);
  expect(r.json.problems[0].msg).toContain('quota exhausted');
  expect(await a.git(['show-ref'])).toBe(refs);
  expect(await readdir(join(a.cwd, '.git/adlc/lock'))).toEqual([]);
  expect(await stat(join(w.dir, 'a.wt', key)).catch(() => null)).toBeNull();
  expect(await readdir(join(a.cwd, '.git/adlc'))).toEqual(['lock']);
  expect(await w.stubs.calls('claude')).toHaveLength(1);
  const at = await start(a, key);
  expect(await w.stubs.calls('claude')).toHaveLength(2);
  const doc = readSession(await readFile(join(at, `.adlc/sessions/${key}.md`), 'utf8'));
  expect(Object.keys(doc.meta).join(' ')).not.toMatch(/usage|quota/);
  expect(await a.git(['ls-tree', '-r', '--name-only', `adlc/${key}`])).not.toMatch(/usage|quota/);
});

test('usage.pause-carries-retry-after / usage.status-ready-shows-pause', async () => {
  const w = await world({
    config(c) {
      c.concurrency.gate = ['claude', 'usage-ok'];
    },
  });
  const a = w.machines[0]!,
    key = await ticket(a);
  await w.stubs.script('claude', {
    rules: [{ match: ['usage-ok'], stdout: '{"state":"pause","resets_at":1794528000}' }],
  });
  const paused = await refused(a, key, 'start.queued', [], 7);
  expect(paused.json.next.cmd).toBe(`adlc start ${key}  # retry after 2026-11-13T00:00:00.000Z`);
  const ready = await a.run(['status', '--ready']);
  expect(ready.json.data.usage).toBe('pause until 2026-11-13T00:00:00.000Z');
  const prose = await a.run(['status', '--ready'], { json: false });
  expect(prose.stdout).toContain('usage: pause until 2026-11-13T00:00:00.000Z');
  await w.stubs.script('claude', { rules: [{ match: ['usage-ok'], stdout: 'broken' }] });
  expect((await a.run(['start', key])).json.problems[0].id).toBe('start.queued');
});

test.concurrent('p0.at-cap-next-handoff', async () => {
  const w = await world({
      config: (c) => {
        c.concurrency.max_live_sessions = 2;
      },
    }),
    a = w.machines[0]!;
  await start(a, await ticket(a, 'src/a/**', ['--priority', '1']));
  await start(a, await ticket(a, 'src/b/**', ['--priority', '3']));
  const key = await ticket(a, 'src/c/**', ['--priority', '0']);
  const r = await refused(a, key, 'start.cap');
  expect(r.json.next.cmd).toBe('adlc handoff t-2 -m "yield to P0"');
  await ticket(a, 'other/**', ['--blocked-by', 't-2']);
  const ranked = await refused(a, key, 'start.cap');
  expect(ranked.json.next.cmd).toBe('adlc handoff t-1 -m "yield to P0"');
  expect((await a.run(['handoff', 't-1', '-m', 'yield to P0'])).code).toBe(0);
  expect((await a.run(['next', 't-1'])).json.next.cmd).toBe('adlc take t-1');
  const stopped = await a.run(['advance', 't-1']);
  expect(stopped.code).toBe(5);
  expect(stopped.json.problems[0].id).toBe('claim.held');
  await start(a, key);
});

test.concurrent('spawn.start-detached-in-worktree', async () => {
  const w = await world({
      config: (c) => {
        c.machines.a.agent = ['claude', '-p', 'adlc next {key}'];
      },
    }),
    a = w.machines[0]!;
  const key = await ticket(a);
  await w.stubs.script('claude', { rules: [{ match: ['-p'], pause: 'agent-alive' }] });
  const launched = a.run(['start', key, '--spawn']);
  let timer: NodeJS.Timeout | undefined;
  try {
    const call = await w.stubs.waitForCall(
      (c) => c.tool === 'claude' && w.stubs.hung('agent-alive'),
    );
    const result = await Promise.race([
      launched,
      new Promise<null>((done) => {
        timer = setTimeout(() => done(null), 5_000);
      }),
    ]);
    expect(result?.code, result?.stdout).toBe(0);
    const at = result!.json.data.worktree as string;
    expect(resolve(call.cwd)).toBe(resolve(at));
    expect(call.argv).toEqual(['-p', `adlc next ${key}`]);
    expect(call.env.ADLC_AGENT).toBe('1');
    expect(await a.git(['status', '--porcelain'], at)).toBe('');
    expect(await stat(join(a.cwd, '.git/adlc/logs', key, 'agent.log'))).toBeTruthy();
  } finally {
    clearTimeout(timer);
    await launched;
    await w.stubs.waitForCall((c) => c.tool === 'claude' && w.stubs.hung('agent-alive'));
    await w.stubs.release('agent-alive');
  }
});

test.concurrent('status.sessions-ranked-by-wait-and-stage-age', async () => {
  const w = await world(),
    a = w.machines[0]!;
  await start(a, await ticket(a, 'src/a/**', ['--priority', '3']));
  await start(a, await ticket(a, 'src/b/**', ['--priority', '0']));
  const keys = async () =>
    (await a.run(['status'])).json.data.rows.map((r: { key: string }) => r.key);
  expect(await keys()).toEqual(['t-1', 't-2']);
  for (const key of ['t-2', 't-1'])
    expect((await a.run(['wait', key, '--reason', 'reserved', '-q', 'Intent?'])).code).toBe(4);
  expect(await keys()).toEqual(['t-2', 't-1']);
  expect((await a.run(['approve', 't-2', '-m', 'yes'])).code).toBe(0);
  expect(await keys()).toEqual(['t-1', 't-2']);
});

test.concurrent('spawn.missing-agent-refused-before-write', async () => {
  const w = await world(),
    a = w.machines[0]!,
    key = await ticket(a);
  await refused(a, key, 'start.agent', ['--spawn']);
  await start(a, key);
});
