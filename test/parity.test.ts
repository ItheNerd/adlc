import { mkdir, writeFile, stat, rm, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { briefText, repo, toStage, started } from './helpers/repo.js';
import { ready, green } from './m4-ready.js';
import { world } from './helpers/machine.js';

const batch = {
  brief: briefText,
  evidence: 'E1 | Source | src/app.ts:1 | verified',
  decisions: 'D1 (fact) Q: Entry? A: app. by: agent cite: E1',
  scope: ['src/**'],
};
test('advance.batch-brief-evidence-decisions / advance.batch-resume-after-approve', async () => {
  const r = await repo(),
    at = await started(r);
  const before = await r.run(['advance', 't-1', '--prove'], at);
  expect.soft(before.problems[0].id).toBe('office-hours.input');
  expect((await r.submit('t-1', batch, at)).problems[0].id).toBe('brief.approval');
  expect((await r.run(['approve', 't-1'])).code).toBe(0);
  const gathering = await r.run(['advance', 't-1', '--prove'], at);
  expect.soft(gathering.problems[0].id).toBe('gather.input');
  // No tasks yet: both preceding gates persist, then the plan prerequisite stops the batch.
  const missing = await r.submit('t-1', batch, at);
  expect(missing.problems[0].id).toBe('plan.tasks');
  expect((await r.session(at)).meta.stage).toBe('plan');
  await mkdir(join(at, 'openspec/changes/t-1'), { recursive: true });
  await writeFile(
    join(at, 'openspec/changes/t-1/tasks.md'),
    '- [ ] T1 Greeting [AC1] (check: unit)\n',
  );
  await r.commit(at);
  const resumed = await r.submit('t-1', { ...batch, brief: 1 }, at);
  expect(resumed.code).toBe(0);
  expect(resumed.data.stage).toBe('build');
  const page = await r.run(['status', 't-1', '--html'], r.cwd, {}, false);
  expect(page.stdout).toMatch(/^<!doctype html>/);
  expect(page.stdout).not.toContain('NEXT:');
  const envelope = await r.run(['status', 't-1', '--html']);
  expect(envelope.data).toContain('AC1:');
  expect(envelope.data).toContain('office-hours');
});
test('advance.batch-stops-at-first-failure', async () => {
  const r = await repo(),
    at = await toStage(r, 'gather');
  const bad = await r.submit('t-1', { ...batch, decisions: 'open decision' }, at);
  expect(bad.problems[0].id).toBe('grill.input');
  expect(bad.problems[0].fix).toContain('brief:');
  expect(bad.problems[0].fix).toContain('scope:');
  const doc = await r.session(at);
  expect(doc.meta.stage).toBe('grill');
  expect(doc.meta.gates.gather).toBeDefined();
  expect(doc.meta.gates.grill).toBeUndefined();
  const unknown = await r.submit('t-1', { ...batch, typo: 1 }, at);
  expect(unknown.problems[0].id).toBe('input.invalid');
  expect(unknown.problems[0].fix).toContain('brief:');
  expect(unknown.problems[0].fix).toContain('scope:');
});
test('advance.prove-runs-selection-then-gate', async () => {
  const r = await repo({
      unit: {
        run: [
          process.execPath,
          '-e',
          "import('./src/app.ts').then(m => process.exit(m.greeting === 'hello' ? 0 : 1))",
        ],
      },
    }),
    at = await toStage(r, 'build');
  const head = await r.git(['rev-parse', 'HEAD'], at);
  await writeFile(join(at, 'notes.md'), 'unrelated\n');
  const outside = await r.run(['advance', 't-1', '--commit', '--prove'], at);
  expect(outside.problems[0].id).toBe('build.scope');
  expect(await r.git(['rev-parse', 'HEAD'], at)).toBe(head);
  expect(await r.git(['diff', '--cached', '--no-renames', '--name-only'], at)).toBe('');
  expect(await readFile(join(at, 'notes.md'), 'utf8')).toBe('unrelated\n');
  await rm(join(at, 'notes.md'));
  await writeFile(join(at, 'src/app.ts'), 'export const greeting = "wrong";\n');
  const tasks = join(at, 'openspec/changes/t-1/tasks.md');
  await writeFile(tasks, '- [x] T1 Change greeting [AC1] (check: unit)\n');
  const failed = await r.run(['advance', 't-1', '--commit', '--prove'], at);
  expect(failed.code).toBe(3);
  expect((await r.session(at)).meta.stage).toBe('build');
  expect((await r.session(at)).meta.proof.unit?.exit).toBe(1);
  await writeFile(join(at, 'src/app.ts'), 'export const greeting = "hello";\n');
  const result = await r.run(['advance', 't-1', '--commit', '--prove'], at);
  expect(result.code, JSON.stringify(result)).toBe(0);
  expect(result.data.stage).toBe('verify');
  expect(result.data.proof.unit.exit).toBe(0);
});
test('ticket.new-start-folds-start', async () => {
  const r = await repo();
  for (const n of [1, 2, 3]) {
    const result = await r.run([
      'ticket',
      'new',
      'Greeting',
      '--size',
      'xs',
      '--files',
      `src/ticket-${n}/**`,
      '--body',
      '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- It works',
      '--start',
    ]);
    expect.soft(result.code, JSON.stringify(result)).toBe(0);
    expect.soft(result.data?.key).toBe(`t-${n}`);
    expect.soft(result.data?.stage).toBe('office-hours');
    if (result.code === 0) expect(await stat(join(result.data.worktree, '.git'))).toBeDefined();
  }
});
test('land.rm-removes-clean-worktree / land.no-double-run-after-push', async () => {
  const fixture = await ready();
  const { r, at } = fixture;
  await fixture.github(green);
  // Exercise the post-push path: local metadata commit, absent from the cached remote ref.
  await r.git(['commit', '--allow-empty', '-m', 'checkpoint'], at);
  const first = await fixture.run(['land', 't-1']);
  expect(first.problems[0].id).toBe('land.merge');
  expect((await fixture.run(['approve', 't-1'])).code).toBe(0);
  const inside = join(at, 'src');
  const refused = await fixture.run(['land', 't-1', '--rm'], { at: inside });
  expect(refused.problems[0].id).toBe('env.rm-inside');
  expect(await stat(at)).toBeDefined();
  // --rm is invoked from outside the worktree, just like env down --rm.
  const done = await fixture.run(['land', 't-1', '--rm'], { at: r.cwd, env: { ADLC_AGENT: '1' } });
  expect(done.code, JSON.stringify(done)).toBe(0);
  expect(await stat(at).catch(() => null)).toBeNull();
});

test.each(['default', 'custom-tasks'] as const)(
  'usability.s1-at-most-18-commands / R67.s1-at-most-11-commands %s',
  async (planner) => {
    const custom = planner === 'custom-tasks',
      packet = custom ? { ...batch, scope: ['src/**', 'plans/**'] } : batch;
    const w = await world({
        config(c) {
          if (custom) c.plan.tasks = 'plans/{key}.md';
        },
      }),
      a = w.machines[0]!,
      transcript: string[] = [];
    let at = a.cwd;
    const cli = async (args: string[], input?: unknown, code = 0) => {
      transcript.push(`adlc ${args.join(' ')}`);
      const r = await a.run(args, { at, input: input ? JSON.stringify(input) : undefined });
      expect(r.code, r.stdout + r.stderr).toBe(code);
      return r.json;
    };
    at = (
      await cli([
        'ticket',
        'new',
        'Greeting',
        '--size',
        'xs',
        '--body',
        '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- `src/app.ts` is checked',
        '--start',
      ])
    ).data.worktree;
    await cli(['advance', 't-1', '--input', '-'], packet, 4);
    await cli(['approve', 't-1']);
    const tasks = join(at, custom ? 'plans/t-1.md' : 'openspec/changes/t-1/tasks.md');
    await mkdir(join(tasks, '..'), { recursive: true });
    await writeFile(tasks, '- [ ] T1 Greeting [AC1] (check: unit)\n');
    await cli(['advance', 't-1', '--commit', '--input', '-'], packet);
    await writeFile(tasks, '- [x] T1 Greeting [AC1] (check: unit)\n');
    await writeFile(join(at, 'src/app.ts'), 'export const greeting = "hello";\n');
    await cli(['advance', 't-1', '--commit', '--prove']);
    await cli(['review', 't-1', '--stage', 'code', '--input', '-'], {
      findings: [],
      ac_confirmed: [{ ac: 'AC1', cite: 'src/app.ts:1' }],
    });
    await cli(['advance', 't-1']);
    await w.stubs.script('gh', { ...(await w.stubs.read('gh')), ...green });
    await cli(['land', 't-1'], undefined, 4);
    await cli(['approve', 't-1']);
    const worktree = at;
    at = a.cwd;
    await cli(['land', 't-1', '--rm']);
    expect(await stat(worktree).catch(() => null)).toBeNull();
    const done = await cli(['status', 't-1', '--sync']);
    expect(done.data.rows[0].state).toBe('done');
    expect(transcript).toHaveLength(11);
    expect(transcript.length).toBeLessThanOrEqual(11);
    process.stdout.write(
      `S1 commands: ${transcript.length}; git add/commit/push count separately; fixture setup and editor writes excluded\n`,
    );
  },
);
