import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { world } from './helpers/machine.js';
import { brief } from '../src/contracts.js';
import { parse } from 'yaml';

const body =
  '## Problem\nOld greeting\n## Outcome\nHello\n## Out of scope\nNetwork\n## Verification\n- `src/app.ts` prints `hello`';
const briefText =
  'Problem: Old greeting\nOutcome: Hello\nNon-goals: Network\nAC1: [ui] [V1] Given app When opened Then hello\nSize: xs\nDisposition: proceed';

test.concurrent('ticket.labels-stay-literal-and-review-next-preserves-them', async () => {
  const w = await world(),
    a = w.machines[0]!;
  const created = await a.run(
    [
      'ticket',
      'new',
      'labels',
      '--size',
      'xs',
      '--label',
      'needs-review',
      '--label',
      'release,ready',
      '--label',
      'api',
      '--body',
      '-',
    ],
    { input: body },
  );
  expect(created.code).toBe(0);
  const raw = await a.git(['show', 'origin/adlc/tickets:tickets/t-1.md']);
  expect(parse(raw.split('---')[1]!).labels).toEqual(['needs-review', 'release,ready', 'api']);
  const refused = await a.run(['start', 't-1']);
  expect(refused.json.problems[0].id).toBe('start.needs-review');
  // X5: `--label=` form, quoted only where a shell would split the value.
  expect(refused.json.next.cmd).toBe('adlc ticket edit t-1 --label="release,ready" --label=api');
  expect(
    (await a.run(['ticket', 'edit', 't-1', '--label', 'release,ready', '--label', 'api'])).code,
  ).toBe(0);
  expect((await a.run(['start', 't-1'])).code).toBe(0);
});

test.concurrent.each([
  [
    'config.unknown-major-refused',
    (c: Record<string, unknown>) => {
      c.version = 2;
    },
    2,
  ],
  [
    'config.x-keys-ignored',
    (c: Record<string, unknown>) => {
      c['x-host'] = { custom: true };
    },
    0,
  ],
])('%s', async (_id, config, code) => {
  const w = await world({ config }),
    a = w.machines[0]!;
  const r = await a.run(['status']);
  expect(r.code).toBe(code);
  if (code) expect(r.json.problems[0].id).toBe('input.invalid');
  else expect(r.json.ok).toBe(true);
});

test.concurrent('ticket.source-dedupe-returns-existing', async () => {
  const w = await world(),
    a = w.machines[0]!;
  expect(
    (await a.run(['ticket', 'new', 'first', '--source', 'https://source/1'])).json.data.key,
  ).toBe('t-1');
  const before = await a.git(['rev-parse', 'adlc/tickets']);
  const duplicate = await a.run(['ticket', 'new', 'duplicate', '--source', 'https://source/1']);
  expect(duplicate.json.data).toEqual({ key: 't-1', merged_into: 't-1' });
  expect(await a.git(['rev-parse', 'adlc/tickets'])).toBe(before);
});
test.concurrent('ticket.add-source-merges', async () => {
  const w = await world(),
    a = w.machines[0]!;
  await a.run(['ticket', 'new', 'first', '--source', 'one']);
  expect(
    (await a.run(['ticket', 'edit', 't-1', '--add-source', 'two', '--add-source', 'one'])).code,
  ).toBe(0);
  const text = await a.git(['show', 'adlc/tickets:tickets/t-1.md']);
  expect(text).toContain('  - one\n  - two');
  expect(
    (await a.run(['ticket', 'new', 'duplicate', '--source', 'two'])).json.data.merged_into,
  ).toBe('t-1');
});
test.concurrent('ticket.skeleton-on-new', async () => {
  const w = await world(),
    a = w.machines[0]!;
  await a.run(['ticket', 'new', 'empty']);
  const text = await a.git(['show', 'adlc/tickets:tickets/t-1.md']);
  for (const h of ['Problem', 'Outcome', 'Out of scope', 'Verification'])
    expect(text).toMatch(new RegExp(`## ${h}(?:\\n|$)`));
});
test.concurrent('ticket.files-root-glob-refused', async () => {
  const w = await world(),
    a = w.machines[0]!;
  const r = await a.run(['ticket', 'new', 'bad', '--files', '**/*']);
  expect(r.code).toBe(2);
  expect(r.json.problems[0].msg).toContain('literal segment');
  expect((await a.run(['ticket', 'new', 'good', '--files', 'src/**'])).code).toBe(0);
});
test.concurrent('ticket.agent-cannot-clear-needs-review', async () => {
  const w = await world(),
    a = w.machines[0]!;
  await a.run(['ticket', 'new', 'review', '--label', 'needs-review']);
  const r = await a.run(['ticket', 'edit', 't-1', '--label', ''], { env: { ADLC_AGENT: '1' } });
  expect(r.code).toBe(8);
  expect(r.json.problems[0].id).toBe('ticket.needs-review-human');
  expect((await a.run(['ticket', 'edit', 't-1', '--label', ''])).code).toBe(0);
});
test.concurrent('ticket-rev.frontmatter-edit-no-drift', async () => {
  const w = await world(),
    a = w.machines[0]!;
  await a.run(['ticket', 'new', 'first', '--size', 'xs', '--body', '-'], { input: body });
  const at = (await a.run(['start', 't-1'])).json.data.worktree;
  await a.run([
    'ticket',
    'edit',
    't-1',
    '--priority',
    '0',
    '--files',
    'src/**',
    '--add-source',
    'one',
  ]);
  expect((await a.run(['next', 't-1'], { at })).code).toBe(0);
  await a.run(['ticket', 'edit', 't-1', '--body', '-'], { input: body + '\n- another criterion' });
  expect((await a.run(['next', 't-1'], { at })).json.problems[0].id).toBe('scope.changed');
});
test.concurrent('start.no-verification-refused', async () => {
  const w = await world(),
    a = w.machines[0]!;
  await a.run(['ticket', 'new', 'empty', '--size', 'xs']);
  const r = await a.run(['start', 't-1']);
  expect(r.code).toBe(3);
  expect(r.json.problems[0].id).toBe('start.no-verification');
  expect(r.json.next.cmd).toBe('adlc ticket edit t-1 --body -');
  await a.run(['ticket', 'edit', 't-1', '--body', '-'], { input: body });
  expect((await a.run(['start', 't-1'])).code).toBe(0);
});
test.concurrent('status.ready-excludes-needs-review', async () => {
  const w = await world(),
    a = w.machines[0]!;
  await a.run(
    ['ticket', 'new', 'review', '--size', 'xs', '--label', 'needs-review', '--body', '-'],
    { input: body },
  );
  expect((await a.run(['status', '--ready'])).json.data.rows).toEqual([]);
  await a.run(['ticket', 'edit', 't-1', '--label', '']);
  expect(
    (await a.run(['status', '--ready'])).json.data.rows.map((r: { key: string }) => r.key),
  ).toEqual(['t-1']);
});
test.concurrent('rank.p0-first', async () => {
  const w = await world(),
    a = w.machines[0]!;
  for (const p of ['2', '0', '1'])
    await a.run(
      ['ticket', 'new', `priority ${p}`, '--priority', p, '--size', 'xs', '--body', '-'],
      { input: body },
    );
  await a.run(['ticket', 'edit', 't-3', '--blocked-by', 't-1']);
  const r = await a.run(['status', '--ready']);
  expect(r.json.data.rows.map((r: { key: string }) => r.key)).toEqual(['t-2', 't-1']);
});
test('brief.measure-optional', () => {
  expect(brief(briefText).measure).toBeUndefined();
  expect(brief(briefText).ui).toEqual(['AC1']);
  expect(brief(briefText + '\nMeasure: latency / 50ms / 10ms / 2026-12-01').measure).toContain(
    'latency',
  );
  expect(() => brief(briefText + '\nMeasure: broken')).toThrow('Measure needs');
});
test.concurrent('gate.skill-stamp', async () => {
  const w = await world(),
    a = w.machines[0]!;
  await a.run(['ticket', 'new', 'first', '--size', 'xs', '--body', '-'], { input: body });
  const at = (await a.run(['start', 't-1'])).json.data.worktree;
  expect(
    (
      await a.run(['advance', 't-1', '--input', '-'], {
        at,
        input: JSON.stringify({ brief: briefText }),
      })
    ).code,
  ).toBe(4);
  const approved = await a.run(['approve', 't-1']);
  expect(approved.json.data.gates['office-hours'].skill).toMatch(/^builtin@[a-f0-9]{8}$/);
  const passed = await a.run(['advance', 't-1', '--input', '-'], {
    at,
    input: JSON.stringify({ evidence: 'E1 | app | src/app.ts:1 | verified' }),
  });
  expect(passed.json.data.gates.gather.skill).toMatch(/^builtin@[a-f0-9]{8}$/);
});
test.concurrent('card.outside-session-roles', async () => {
  const w = await world(),
    a = w.machines[0]!;
  for (const [role, goal] of [
    ['orchestrator', 'Dispatch ready work'],
    ['intake', 'Turn actionable'],
    ['triage', 'Clarify and size'],
  ]) {
    const r = await a.run(['next', '--card', '--role', role!]);
    expect(r.code).toBe(0);
    expect(r.json.data).toContain(goal);
  }
  expect((await a.run(['next', '--card', '--role', 'bad'])).json.problems[0].id).toBe(
    'role.unknown',
  );
});
test('budget.prose at 10 cards', async () => {
  const names = [
    'office-hours',
    'gather',
    'grill',
    'plan',
    'build',
    'verify',
    'land',
    'triage',
    'intake',
    'orchestrate',
  ];
  for (const n of names)
    expect(
      (await readFile(join('cards', `${n}.md`), 'utf8')).split(/\r?\n/).filter((s) => s.trim())
        .length,
    ).toBeLessThanOrEqual(40);
});
