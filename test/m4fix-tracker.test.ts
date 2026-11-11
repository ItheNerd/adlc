import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { expect, test } from 'vite-plus/test';
import { world, type World } from './helpers/machine.js';
import { repo } from './helpers/repo.js';

// Regression tests for docs/reviews/m4-sol.md (S*) and m4-opus.md (F*) on the tracker seam.
const body =
  '## Problem\nOld greeting\n## Outcome\nHello\n## Out of scope\nNetwork\n## Verification\n- `src/app.ts` prints `hello`';
const github = (wrap?: string[]) =>
  world({
    wrap,
    config: (c) => {
      c.tracker = { kind: 'github' };
    },
  });
type Issue = { number: number; title: string; body: string; labels: { name: string }[] };
const issues = async (w: World) => (await w.stubs.read<{ issues?: Issue[] }>('gh')).issues ?? [];
const create = (w: World, title: string, text = body) =>
  w.machines[0]!.exec(['gh', 'issue', 'create', '--title', title, '--body-file', '-'], {
    input: text,
  });

test.concurrent('split.github-titles-are-data (S01): a child titled like a key keeps its title', async () => {
  const w = await github(),
    a = w.machines[0]!;
  await a.run(['ticket', 'new', 'Parent', '--size', 's', '--body', '-'], { input: body });
  expect((await a.run(['start', 't-1'])).json.ok).toBe(true);
  // GitHub numbers issues and PRs together: the next number is 7, not 2.
  await w.stubs.script('gh', { ...(await w.stubs.read('gh')), next: 7 });
  const split = await a.run(['split', 't-1', '--into', 'Child A', '--into', 't-2']);
  expect(split.json.data).toEqual({ key: 't-1', children: ['t-7', 't-8'] });
  const all = await issues(w);
  expect(all.map((issue) => [issue.number, issue.title])).toEqual([
    [1, 'Parent'],
    [7, 'Child A'],
    [8, 't-2'],
  ]);
  expect(all[0]!.body).toContain('\nblocked-by: #7, #8\n');
  expect(all[2]!.body).toContain('\nparent: #1\n');
});

test.concurrent('tracker.github-body-grammar (F13): only `#n` tokens are blockers; prose is not a field', async () => {
  const w = await github(),
    a = w.machines[0]!;
  await create(w, 'First');
  await create(w, 'Loose', `${body}\nblocked-by: #1 see 2024 PR 4512\n`);
  await create(w, 'Prose', `${body}\nSource: our customer said so\nblocked-by: #1, #2\n`);
  const rows: { key: string; state: string; blocked_by?: string[] }[] = (await a.run(['status']))
    .json.data.rows;
  const row = (key: string) => rows.find((r) => r.key === key)!;
  // A line outside the grammar is refused, not read as blockers t-1, t-2024 and t-4512.
  expect(row('t-2').state).toBe('invalid');
  expect(row('t-3').blocked_by).toEqual(['t-1', 't-2']);
  const prose = await a.run(['next', 't-3']);
  expect(prose.json.data.sources).toEqual([]);
  expect(prose.json.data.body).toContain('Source: our customer said so');
});

test.concurrent('tracker.github-label-argv (F12): a label is never parsed as a gh flag', async () => {
  const w = await github(),
    a = w.machines[0]!;
  const flag = await a.run([
    'ticket',
    'new',
    'Labels',
    '--size',
    'xs',
    '--label=--repo=evil/other',
  ]);
  expect(flag.code).toBe(2);
  expect(await issues(w)).toEqual([]);
  const two = ['ticket', 'new', 'Labels', '--size', 'xs', '--label', 'auth', '--body', '-'];
  expect((await a.run(two, { input: body })).json.ok).toBe(true);
  const calls = (await w.stubs.calls('gh')).map((call) => call.argv);
  expect(calls).toContainEqual(['label', 'create', '--force', '--', 'auth']);
  // S08: one mutation creates a label once, however many issues carry it.
  expect((await a.run(['start', 't-1'])).json.ok).toBe(true);
  expect((await a.run(['split', 't-1', '--into', 'A', '--into', 'B'])).json.ok).toBe(true);
  const made = (await w.stubs.calls('gh')).map((call) => call.argv.join(' '));
  expect(made.filter((argv) => argv === 'label create --force -- size:xs')).toHaveLength(2);
});

test.concurrent('tracker.github-status-batched (S02): git spawns do not grow with the issue count', async () => {
  const w = await github(['git']),
    a = w.machines[0]!;
  const spawns = async (count: number) => {
    for (let i = (await issues(w)).length; i < count; i++) await create(w, `Issue ${i + 1}`);
    await w.stubs.clear();
    const status = await a.run(['status']);
    expect(status.json?.data?.rows, status.stdout + status.stderr).toHaveLength(count);
    return (await w.stubs.calls('git')).length;
  };
  const few = await spawns(2);
  expect(await spawns(12)).toBe(few);
});

test.concurrent('ticket.x-keys-preserved: x-* frontmatter is kept and ignored (markdown)', async () => {
  const r = await repo();
  expect((await r.run(['ticket', 'new', 'Greeting', '--size', 'xs', '--body', body])).ok).toBe(
    true,
  );
  // A tool writes its own keys with plain git, as with `x-*` keys in adlc.yaml.
  const edit = async (change: (meta: Record<string, unknown>) => void) => {
    await r.git(['fetch', '-q', 'origin']);
    await r.git(['checkout', '-q', '-B', 'tickets', 'origin/adlc/tickets']);
    const path = join(r.cwd, 'tickets/t-1.md'),
      [, header, rest] = (await readFile(path, 'utf8')).split(/^---\n/m),
      meta = parse(header!);
    change(meta);
    await writeFile(path, `---\n${stringify(meta)}---\n${rest}`);
    await r.git(['commit', '-qam', 'tool metadata']);
    await r.git(['push', '-q', 'origin', 'tickets:adlc/tickets']);
    await r.git(['checkout', '-q', 'main']);
  };
  await edit((meta) => Object.assign(meta, { 'x-cost': { usd: 3 }, 'x-after': 't-9' }));
  const started = await r.run(['start', 't-1']);
  expect(started.ok, JSON.stringify(started)).toBe(true);
  // Ignored: no session drift. Kept: a CLI edit writes them back.
  expect((await r.run(['next', 't-1'], started.data.worktree)).code).toBe(0);
  expect((await r.run(['ticket', 'edit', 't-1', '--priority', '1'])).ok).toBe(true);
  const text = await r.git(['show', 'refs/heads/adlc/tickets:tickets/t-1.md'], r.bare);
  expect(parse(text.split(/^---\n/m)[1]!)).toMatchObject({
    priority: 1,
    'x-cost': { usd: 3 },
    'x-after': 't-9',
  });
  // Any other unknown key is still refused: the ticket is an invalid row, not silently read.
  await edit((meta) => Object.assign(meta, { after: 't-9' }));
  expect((await r.run(['status', 't-1'])).data.rows[0].state).toBe('invalid');
});

test.concurrent('ticket.x-keys-preserved: x-* body lines are kept and ignored (github)', async () => {
  const w = await github(),
    a = w.machines[0]!;
  await create(w, 'Greeting', `${body}\n\nx-cost: 3 usd\nfiles: src/**\n`);
  expect((await a.run(['ticket', 'edit', 't-1', '--size', 'xs'])).json.ok).toBe(true);
  const started = await a.run(['start', 't-1']);
  expect(started.json.ok, JSON.stringify(started.json)).toBe(true);
  const [issue] = await issues(w);
  expect(issue!.body).toBe(`${body}\n\nfiles: src/**\nx-cost: 3 usd\n`);
  // The line is a field, not body: changing it never drifts the session.
  await a.exec(['gh', 'issue', 'edit', '1', '--body-file', '-'], {
    input: issue!.body.replace('3 usd', '4 usd'),
  });
  expect((await a.run(['next', 't-1'], { at: started.json.data.worktree })).code).toBe(0);
});

test.concurrent('tracker.adapter-registry: an unregistered kind is a usage refusal naming the registered ones', async () => {
  const w = await world({
      config: (c) => {
        c.tracker = { kind: 'linear' };
      },
    }),
    a = w.machines[0]!;
  const refused = await a.run(['status']);
  expect([refused.code, refused.json.problems[0].id]).toEqual([2, 'tracker.unsupported']);
  expect(refused.json.problems[0].msg).toContain('markdown, github');
  const r = await repo();
  await r.git(['rm', '-q', 'adlc.yaml']);
  const init = await r.run(['init', '--tracker', 'linear', '--yes']);
  expect([init.code, init.problems[0].id]).toEqual([2, 'init.tracker']);
  expect(init.problems[0].msg).toContain('markdown, github');
});
