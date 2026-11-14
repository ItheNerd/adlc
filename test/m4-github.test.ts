import { attest } from './m3fix-attestation.js';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { world, type World } from './helpers/machine.js';
import { green } from './m4-ready.js';

const body =
  '## Problem\nOld greeting\n## Outcome\nHello\n## Out of scope\nNetwork\n## Verification\n- `src/app.ts` prints `hello`';
const github = () =>
  world({
    config: (c) => {
      c.tracker = { kind: 'github' };
    },
  });
type Issue = {
  number: number;
  title: string;
  body: string;
  state: string;
  labels: { name: string }[];
};
const issues = async (w: World) => (await w.stubs.read<{ issues: Issue[] }>('gh')).issues;
const labels = (issue: Issue) => issue.labels.map((label) => label.name).sort();
const keys = (result: { json: { data: { rows: { key: string }[] } } }) =>
  result.json.data.rows.map((row) => row.key);

test.concurrent('tracker.github.stubbed: issues are tickets; labels and body lines are fields', async () => {
  const w = await github(),
    a = w.machines[0]!;
  const fields = ['--size', 's', '--priority', '1', '--label', 'solo', '--files', 'src/auth/**'];
  const source = ['--source', 'https://example.test/discussions/41'];
  const created = await a.run(
    ['ticket', 'new', 'Rate limit', ...fields, ...source, '--body', '-'],
    {
      input: body,
    },
  );
  expect(created.json.data).toEqual({ key: 't-1' });
  let [first] = await issues(w);
  expect([first!.number, first!.title, labels(first!)]).toEqual([
    1,
    'Rate limit',
    ['needs-review', 'p1', 'size:s', 'solo'],
  ]);
  expect(first!.body).toBe(
    `${body.replace('- `src/app.ts` prints `hello`', '- V1: `src/app.ts` prints `hello`')}\n\nsource: https://example.test/discussions/41\nfiles: src/auth/**\n`,
  );
  // Labels exist before an issue uses them, and the body never rides in argv.
  const calls = (await w.stubs.calls('gh')).map((call) => call.argv);
  expect(calls).toContainEqual(['label', 'create', '--force', '--', 'size:s']);
  expect(calls.find((argv) => argv[1] === 'create' && argv[0] === 'issue')).toContain(
    '--body-file',
  );
  // The same source returns the existing ticket and writes nothing (R44).
  const again = await a.run(['ticket', 'new', 'Duplicate', ...source]);
  expect(again.json.data).toEqual({ key: 't-1', merged_into: 't-1' });
  expect(await issues(w)).toHaveLength(1);

  const second = ['ticket', 'new', 'Follow-up', '--size', 'xs', '--kind', 'evidence'];
  expect(
    (await a.run([...second, '--blocked-by', 't-1', '--body', '-'], { input: body })).json.data.key,
  ).toBe('t-2');
  expect((await issues(w))[1]!.body).toContain('\nblocked-by: #1\n');
  expect(labels((await issues(w))[1]!)).toEqual(['kind:evidence', 'size:xs']);
  expect(keys(await a.run(['status', '--ready']))).toEqual([]);
  expect((await a.run(['start', 't-1'])).json.problems[0].id).toBe('start.needs-review');
  expect((await a.run(['ticket', 'edit', 't-1', '--label', 'solo'])).json.ok).toBe(true);
  expect(keys(await a.run(['status', '--ready']))).toEqual(['t-1']);
  const blocked = await a.run(['start', 't-2']);
  expect(blocked.json.problems[0].id).toBe('start.blocked');
  // Removing a blocker stays human-only on this adapter too (H1).
  const agent = await a.run(['ticket', 'edit', 't-2', '--blocked-by', ''], {
    env: { ADLC_AGENT: '1' },
  });
  expect([agent.code, agent.json.problems[0].id]).toEqual([8, 'ticket.blocker-human']);

  const started = await a.run(['start', 't-1']);
  expect(started.json.ok).toBe(true);
  const at: string = started.json.data.worktree;
  // Labels and body lines are frontmatter: editing them never drifts the session (ticket.rev).
  const edit = ['ticket', 'edit', 't-1', '--size', 'm', '--priority', '0', '--add-source', 'two'];
  expect((await a.run(edit)).json.ok).toBe(true);
  [first] = await issues(w);
  expect(labels(first!)).toEqual(['p0', 'size:m', 'solo']);
  expect(first!.body).toContain('\nsource: two\n');
  expect((await a.run(['next', 't-1'], { at })).code).toBe(0);
  await a.run(['ticket', 'edit', 't-1', '--body', '-'], { input: `${body}\n- another criterion` });
  expect((await a.run(['next', 't-1'], { at })).json.problems[0].id).toBe('scope.changed');

  // One unreadable issue is a row, not a crash (T6); a closed issue is dropped.
  const broken = ['gh', 'issue', 'create', '--title', 'Broken', '--body-file', '-'] as const;
  await a.exec([...broken], { input: '## Problem\na\n## Problem\nb\nfiles: **/*\n' });
  await a.exec(['gh', 'issue', 'close', '2']);
  const rows: { key: string; state: string }[] = (await a.run(['status'])).json.data.rows;
  const state = (key: string) => rows.find((row) => row.key === key)?.state;
  expect([state('t-2'), state('t-3')]).toEqual(['dropped', 'invalid']);
  const invalid = await a.run(['start', 't-3']);
  expect([invalid.code, invalid.json.next.cmd]).toEqual([2, 'gh issue view 3']);
});

test.concurrent('split.github-retry-idempotent: a rerun reuses the children', async () => {
  const w = await github(),
    a = w.machines[0]!;
  await a.run(['ticket', 'new', 'Parent', '--size', 's', '--body', '-'], { input: body });
  expect((await a.run(['start', 't-1'])).json.ok).toBe(true);
  // The children are created, then the parent's edit (its blocked-by line, written last) fails.
  const outage = { match: ['issue', 'edit'], times: 1, code: 1, stderr: 'HTTP 502\n' };
  await w.stubs.script('gh', { ...(await w.stubs.read('gh')), rules: [outage] });
  const split = ['split', 't-1', '--into', 'Child A', '--into', 'Child B'];
  expect((await a.run(split)).code).toBe(7);
  expect((await issues(w)).map((issue) => issue.title)).toEqual(['Parent', 'Child A', 'Child B']);
  expect((await issues(w))[0]!.body).not.toContain('blocked-by');
  const retry = await a.run(split);
  expect(retry.json.data).toEqual({ key: 't-1', children: ['t-2', 't-3'] });
  const all = await issues(w);
  expect(all).toHaveLength(3);
  expect(all[0]!.body).toContain('\nblocked-by: #2, #3\n');
  expect(all.slice(1).map((issue) => issue.body.includes('\nparent: #1\n'))).toEqual([true, true]);
  expect((await a.run(split)).json.data.children).toEqual(['t-2', 't-3']);
  expect(await issues(w)).toHaveLength(3);
  const parent = (await a.run(['status', 't-1', '--sync'])).json.data.rows[0];
  expect(parent.blocked_by).toEqual(['t-2', 't-3']);
});

test.concurrent('tracker.github.stubbed: a session lands on the GitHub tracker and its PR closes the issue', async () => {
  const w = await github(),
    a = w.machines[0]!;
  const ok = (r: { json: { ok: boolean } }) =>
    expect(r.json, JSON.stringify(r.json)).toMatchObject({ ok: true });
  const brief =
    'Problem: Old greeting\nOutcome: Hello\nNon-goals: Network\nAC1: [V1] `src/app.ts` exports `hello`\nSize: xs\nDisposition: proceed\nMeasure: greetings / 0 / 10 / 2026-12-01';
  ok(
    await a.run(['ticket', 'new', 'New greeting', '--size', 'xs', '--body', '-'], { input: body }),
  );
  const at: string = (await a.run(['start', 't-1'])).json.data.worktree;
  const submit = (value: unknown) =>
    a.run(['advance', 't-1', '--input', '-'], { at, input: JSON.stringify(value) });
  expect((await submit({ brief })).code).toBe(4);
  ok(await a.run(['approve', 't-1']));
  ok(await submit({ evidence: 'E1 | Greeting source | src/app.ts:1 | verified' }));
  ok(await submit({ decisions: 'D1 (fact) Q: Entry? A: app. by: agent cite: E1' }));
  const tasks = join(at, 'openspec/changes/t-1/tasks.md');
  await mkdir(join(tasks, '..'), { recursive: true });
  await writeFile(tasks, '- [ ] T1 Change greeting [AC1] (check: unit)\n');
  await a.commit('tasks', at);
  ok(await submit({ scope: ['src/**'] }));
  await writeFile(tasks, '- [x] T1 Change greeting [AC1] (check: unit)\n');
  await writeFile(join(at, 'src/app.ts'), 'export const greeting = "hello";\n');
  await a.commit('greeting', at);
  ok(await a.run(['proof', 't-1', 'unit'], { at }));
  ok(await a.run(['advance', 't-1'], { at }));
  ok(
    await a.run(
      ['review', 't-1', '--stage', 'code', '--attest', await attest(at), '--input', '-'],
      {
        at,
        input: 'findings: []\nac_confirmed: [{ ac: AC1, cite: "src/app.ts:1" }]',
      },
    ),
  );
  await w.stubs.script('gh', { ...(await w.stubs.read('gh')), ...green });
  const stop = await a.run(['land', 't-1'], { at });
  expect(stop.json.problems[0].id).toBe('land.merge');
  const { prs } = await w.stubs.read<{ prs: { number: number; body: string; title: string }[] }>(
    'gh',
  );
  expect(prs[0]!.title).toBe('New greeting (t-1)');
  expect(prs[0]!.body).toMatch(/\nCloses #1$/);
  // The measure follow-up is an issue: evidence, blocked by this ticket, deduped by its source.
  const followUp = (await issues(w))[1]!;
  expect([followUp.title, labels(followUp)]).toEqual([
    'check: greetings',
    ['kind:evidence', 'needs-review'],
  ]);
  expect(followUp.body).toContain('source: adlc:t-1#measure\nblocked-by: #1\n');
  ok(await a.run(['approve', 't-1']));
  expect((await a.run(['status', 't-1', '--sync'])).json.data.rows[0].state).toBe('done');
  // Thirteen CLI steps: a world has no stage snapshots.
}, 240_000);
