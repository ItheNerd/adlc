import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { expect, test } from 'vite-plus/test';
import { repo, started, toStage, built, briefText } from './helpers/repo.js';

test.concurrent('loop.xs-to-build', async () => {
  const r = await repo(),
    at = await toStage(r, 'build');
  expect((await r.run(['next', '--card'], at)).data).toContain('Implement and prove');
  expect((await built(r, at)).ok).toBe(true);
  const result = await r.run(['advance', 't-1'], at);
  expect(result.ok).toBe(true);
  expect(result.data.stage).toBe('verify');
  expect((await r.run(['status', 't-1'])).data.rows[0].stage).toBe('verify');
});
test.concurrent('gate.refusal-prints-next', async () => {
  const r = await repo();
  await r.run(['ticket', 'new', 'unsized']);
  expect((await r.run(['next', 't-1', '--card'])).data).toContain('Clarify and size');
  const result = await r.run(['start', 't-1']);
  expect(result.code).toBe(3);
  expect(result.next.cmd).toBe('adlc ticket edit t-1 --size xs');
  const human = await r.run(['start', 't-1'], r.cwd, {}, false);
  expect(human.stdout).toContain('NEXT: adlc ticket edit t-1 --size xs');
});
test.concurrent.each([
  ['usage', ['nonsense'], 2, {}],
  ['gate', ['start', 't-1'], 3, {}],
  ['human', ['wait', 't-1', '--reason', 'reserved', '-q', 'Which outcome?'], 4, {}],
  ['conflict', ['start', 't-1'], 5, {}],
  ['external', ['proof', 't-1', 'missing-tool'], 7, {}],
  ['policy', ['approve', 't-1'], 8, { ADLC_AGENT: '1' }],
])('json.every-nonzero-exit-has-next-cmd: %s', async (name, args, code, env) => {
  const r = await repo({
    unit: { run: [process.execPath, '-e', 'process.exit(0)'] },
    'missing-tool': { run: ['adlc-m1-missing-executable'] },
  });
  const at = await started(r);
  if (name === 'gate') await r.run(['ticket', 'new', 'unsized']);
  const result = await r.run(name === 'gate' ? ['start', 't-2'] : args, at, env);
  expect(result.code).toBe(code);
  expect(result.ok).toBe(false);
  const expected = {
    usage: ['usage.command', 'adlc status'],
    gate: ['start.unsized', 'adlc ticket edit t-2 --size xs'],
    human: [null, 'adlc approve t-1 -m "Answer"'],
    conflict: ['start.exists', 'adlc take t-1'],
    external: ['proof.unavailable', 'adlc proof t-1 missing-tool'],
    policy: ['approve.human', 'adlc next t-1'],
  } as const;
  const [id, cmd] = expected[name as keyof typeof expected];
  if (id) expect(result.problems[0].id).toBe(id);
  expect(result.next.cmd).toBe(cmd);
  {
    expect(result.next.cmd).not.toBe('adlc --help');
    expect(result.next.cmd).not.toMatch(/<[a-z-]+>/);
    for (const problem of result.problems) expect(problem.id).toMatch(/^[a-z-]+\.[a-z-]+$/);
  }
  if (name === 'conflict' || name === 'policy')
    expect((await r.run(['next', 't-1'], at)).ok).toBe(true);
});
test.concurrent('brief-hash.edit-stops-session', async () => {
  const r = await repo(),
    at = await toStage(r, 'gather');
  await r.session(at, (d) => {
    d.body = d.body.replace('Old greeting', 'Changed intent');
  });
  const result = await r.run(['next', 't-1'], at);
  expect(result.code).toBe(4);
  expect((await r.run(['advance', 't-1'], at)).code).toBe(4);
  expect((await r.session(at)).meta.wait?.reason).toBe('scope-change');
});
test.concurrent.each(['body', 'kind'])('ticket-rev.%s', async (field) => {
  const r = await repo(),
    at = await toStage(r, 'gather');
  await r.run([
    'ticket',
    'edit',
    't-1',
    ...(field === 'kind'
      ? ['--kind', 'evidence']
      : [
          '--body',
          '## Problem\nChanged request\n## Outcome\nChanged result\n## Out of scope\nNone\n## Verification\n- it works',
        ]),
  ]);
  expect((await r.run(['advance', 't-1'], at)).code).toBe(4);
  expect((await r.session(at)).meta.wait?.reason).toBe('scope-change');
});
test.concurrent('ticket-rev.drift-stops-session', async () => {
  const r = await repo(),
    at = await toStage(r, 'gather');
  await r.run(['ticket', 'edit', 't-1', '--title', 'Different outcome']);
  expect((await r.run(['next', 't-1'], at)).code).toBe(4);
  const head = await r.git(['rev-parse', 'HEAD'], at);
  expect((await r.run(['next', 't-1'], at)).code).toBe(4);
  expect(await r.git(['rev-parse', 'HEAD'], at)).toBe(head);
});
test.concurrent('ticket-rev.kind-flip', async () => {
  const r = await repo(),
    at = await started(r);
  expect((await r.run(['ticket', 'edit', 't-1', '--kind', 'evidence'])).ok).toBe(true);
  const result = await r.submit('t-1', { brief: briefText }, at);
  expect(result.code).toBe(4);
  expect((await r.run(['advance', 't-1'], at)).code).toBe(4);
  expect((await r.session(at)).meta.wait?.reason).toBe('scope-change');
  expect((await r.session(at)).meta.ticket.kind).toBe('change');
});
test.concurrent('version.mismatch-refused', async () => {
  const r = await repo();
  r.config.requires = '9.9.9';
  await writeFile(join(r.cwd, 'adlc.yaml'), stringify(r.config));
  await r.commit(r.cwd);
  const result = await r.run(['status']);
  expect(result.code).toBe(7);
  expect(result.next.cmd).toBe('npm i -g adlc-loop@9.9.9');
});
test.concurrent('proof.only-named-checks', async () => {
  const r = await repo(),
    at = await started(r);
  expect((await r.run(['proof', 't-1', 'node'], at)).code).toBe(2);
  expect((await r.session(at)).meta.proof).toEqual({});
});
test.concurrent('proof.dirty-is-diagnostic', async () => {
  const r = await repo(),
    at = await started(r);
  await writeFile(join(at, 'untracked'), 'dirty');
  const result = await r.run(['proof', 't-1', 'unit'], at);
  expect(result.code).toBe(3);
  expect(result.data.diagnostic).toBe(true);
  expect((await r.session(at)).meta.proof).toEqual({});
});
test.concurrent('proof.head-moved-is-diagnostic', async () => {
  const r = await repo({ unit: { run: ['git', 'commit', '--allow-empty', '-m', 'head moved'] } }),
    at = await started(r);
  const result = await r.run(['proof', 't-1', 'unit'], at);
  expect(result.data.diagnostic).toBe(true);
  expect((await r.session(at)).meta.proof).toEqual({});
});
test.concurrent('proof.freshness', async () => {
  const r = await repo(),
    at = await toStage(r, 'build');
  await built(r, at);
  await writeFile(join(at, 'src/app.ts'), 'export const greeting = "newer";\n');
  await r.commit(at);
  const result = await r.run(['advance', 't-1'], at);
  expect(result.problems[0].id).toBe('proof.stale');
  expect((await r.run(['proof', 't-1', 'unit'], at)).ok).toBe(true);
  expect((await r.run(['advance', 't-1'], at)).ok).toBe(true);
});
test.concurrent('state-write.ignores-staged-files', async () => {
  const r = await repo(),
    at = await started(r),
    before = await r.git(['rev-parse', 'HEAD'], at);
  await writeFile(join(at, 'src/app.ts'), 'staged user work\n');
  await r.git(['add', 'src/app.ts'], at);
  expect(
    (await r.run(['wait', 't-1', '--reason', 'reserved', '-q', 'Which greeting?'], at)).code,
  ).toBe(4);
  expect(await r.git(['diff', '--name-only', before, 'HEAD'], at)).toBe('.adlc/sessions/t-1.md');
  expect(await r.git(['diff', '--cached', '--name-only'], at)).toBe('src/app.ts');
  expect(await readFile(join(at, 'src/app.ts'), 'utf8')).toBe('staged user work\n');
});
test.concurrent('approve.refused-under-agent-env', async () => {
  const r = await repo(),
    at = await started(r);
  await r.submit('t-1', { brief: briefText }, at);
  expect((await r.run(['approve', 't-1'], at, { ADLC_AGENT: '1' })).code).toBe(8);
  expect((await r.session(at)).meta.brief_hash).toBeNull();
});
test.concurrent('ticket.agent-cannot-remove-blocker', async () => {
  const r = await repo();
  await r.run(['ticket', 'new', 'dependency', '--size', 'xs']);
  await r.run(['ticket', 'new', 'dependent', '--size', 'xs', '--blocked-by', 't-1']);
  const result = await r.run(['ticket', 'edit', 't-2', '--blocked-by', ''], r.cwd, {
    ADLC_AGENT: '1',
  });
  expect(result.code).toBe(8);
  expect((await r.run(['status', 't-2'])).data.rows[0].blocked_by).toEqual(['t-1']);
});
test.concurrent('start.unsized-refused', async () => {
  const r = await repo();
  await r.run(['ticket', 'new', 'unsized']);
  expect((await r.run(['start', 't-1'])).code).toBe(3);
  expect(await r.git(['ls-remote', '--heads', 'origin', 'adlc/t-1'])).toBe('');
});
test.concurrent('gather.cite-out-of-range-refused', async () => {
  const r = await repo(),
    at = await toStage(r, 'gather');
  expect(
    (await r.submit('t-1', { evidence: 'E1 | Fact | src/app.ts:999 | verified' }, at)).code,
  ).toBe(3);
  expect((await r.session(at)).meta.stage).toBe('gather');
});
test.concurrent('grill.intent-without-H-refused', async () => {
  const r = await repo(),
    at = await toStage(r, 'grill');
  expect(
    (
      await r.submit(
        't-1',
        { decisions: 'D1 (intent) Q: Goal? A: Offline. by: human cite: H1' },
        at,
      )
    ).code,
  ).toBe(2);
  expect((await r.run(['wait', 't-1', '--reason', 'reserved', '-q', 'Offline?'], at)).code).toBe(4);
  expect((await r.run(['approve', 't-1', '-m', 'Offline'], at)).ok).toBe(true);
  expect(
    (
      await r.submit(
        't-1',
        { decisions: 'D1 (intent) Q: Goal? A: Offline. by: human cite: H1' },
        at,
      )
    ).ok,
  ).toBe(true);
});
test.concurrent('brief.ml-needs-H', async () => {
  const r = await repo(),
    at = await started(r);
  expect(
    (await r.submit('t-1', { brief: briefText.replace('Size: xs', 'Size: m') }, at)).code,
  ).toBe(3);
  await r.run(['wait', 't-1', '--reason', 'reserved', '-q', 'Intent?'], at);
  await r.run(['approve', 't-1', '-m', 'Build offline greeting'], at);
  const allowed = await r.submit(
    't-1',
    { brief: briefText.replace('Size: xs', 'Size: m') + '\nInterview: H1' },
    at,
  );
  expect(allowed.code).toBe(4);
  expect(allowed.problems[0].id).toBe('brief.approval');
});
test.concurrent('plan.ac-uncovered-refused', async () => {
  const r = await repo(),
    at = await toStage(r, 'plan'),
    dir = join(at, 'openspec/changes/t-1');
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'tasks.md'), '- [ ] T1 Work [AC2] (check: unit)\n');
  await r.commit(at);
  const result = await r.submit('t-1', { scope: ['src/**'] }, at);
  expect(result.code).toBe(2);
  expect(result.problems[0].id).toBe('plan.input');
  expect(result.problems[0].msg).toBe('Plan input is invalid: Every AC needs a task');
});
test.concurrent('scope.root-glob-refused', async () => {
  const r = await repo(),
    at = await toStage(r, 'build');
  await r.run(['regress', 't-1', 'plan', '--kind', 'material', '--reason', 'test'], at);
  expect((await r.submit('t-1', { scope: ['**/*'] }, at)).code).toBe(2);
});
test.concurrent('tasks.only-box-flips-after-plan', async () => {
  const r = await repo(),
    at = await toStage(r, 'build');
  await built(r, at);
  const path = join(at, 'openspec/changes/t-1/tasks.md');
  await writeFile(
    path,
    (await readFile(path, 'utf8')).replace('Change greeting', 'Different task'),
  );
  await r.commit(at);
  const result = await r.run(['advance', 't-1'], at);
  expect(result.problems[0].id).toBe('tasks.box-flips');
});
test.concurrent('build.out-of-scope-refused', async () => {
  const r = await repo(),
    at = await toStage(r, 'build');
  await built(r, at, 'outside.txt');
  expect((await r.run(['advance', 't-1'], at)).problems[0].id).toBe('build.scope');
});
test.concurrent('build.size-budget-regresses', async () => {
  const r = await repo(),
    at = await toStage(r, 'build');
  await built(r, at, 'src/app.ts', 'line\n'.repeat(151));
  const result = await r.run(['advance', 't-1'], at);
  expect(result.problems[0].id).toBe('build.size');
  expect(result.next.cmd).toContain('office-hours --kind material');
});
test.concurrent('gate.change-empty-diff-refused', async () => {
  const r = await repo(),
    at = await toStage(r, 'build');
  const path = join(at, 'openspec/changes/t-1/tasks.md');
  await writeFile(path, (await readFile(path, 'utf8')).replace('[ ]', '[x]'));
  await r.commit(at);
  await r.run(['proof', 't-1', 'unit'], at);
  expect((await r.run(['advance', 't-1'], at)).problems[0].id).toBe('build.empty-diff');
});
test.concurrent('rounds.monotonic-across-regress', async () => {
  const r = await repo(),
    at = await toStage(r, 'build');
  await r.run(['regress', 't-1', 'build', '--kind', 'narrow', '--reason', 'repair'], at);
  await r.run(['regress', 't-1', 'build', '--kind', 'narrow', '--reason', 'second repair'], at);
  const before = (await r.session(at)).meta.rounds;
  await r.run(['regress', 't-1', 'plan', '--kind', 'material', '--reason', 'replan'], at);
  expect(before.repair).toBe(2);
  expect((await r.session(at)).meta.rounds).toEqual(before);
});
test.concurrent('regress.material-clears-later-gates', async () => {
  const r = await repo(),
    at = await toStage(r, 'build');
  await r.run(['regress', 't-1', 'gather', '--kind', 'material', '--reason', 'new evidence'], at);
  expect(Object.keys((await r.session(at)).meta.gates)).toEqual(['office-hours']);
});
test.concurrent('regress.office-hours-clears-brief-hash', async () => {
  const r = await repo(),
    at = await toStage(r, 'build');
  await r.run(
    ['regress', 't-1', 'office-hours', '--kind', 'material', '--reason', 'new scope'],
    at,
  );
  const doc = await r.session(at);
  expect(doc.meta.brief_hash).toBeNull();
  expect(doc.meta.gates).toEqual({});
});

test.concurrent('state-write.preserves-edited-session', async () => {
  const r = await repo(),
    at = await started(r),
    path = join(at, '.adlc/sessions/t-1.md');
  const edited = (await readFile(path, 'utf8')).replace('## Brief', '## Brief\nUncommitted note');
  await writeFile(path, edited);
  const result = await r.run(['wait', 't-1', '--reason', 'reserved', '-q', 'Outcome?'], at);
  expect(result.problems[0].id).toBe('session.dirty');
  expect(await readFile(path, 'utf8')).toBe(edited);
});
test.concurrent('config.branch-cannot-loosen-checks', async () => {
  const r = await repo(),
    at = await started(r);
  r.config.verify.checks.unit.run = [process.execPath, '-e', 'process.exit(99)'];
  await writeFile(join(at, 'adlc.yaml'), stringify(r.config));
  await r.commit(at);
  const result = await r.run(['proof', 't-1', 'unit'], at);
  expect(result.ok).toBe(true);
  expect(result.data.rows.unit.exit).toBe(0);
});
test.concurrent('input.strict-and-complete-example', async () => {
  const r = await repo(),
    at = await started(r);
  const invalid = await r.submit('t-1', { brief: briefText, stage: 'land' }, at);
  expect(invalid.code).toBe(2);
  expect(invalid.problems[0].fix).toContain('Disposition: proceed');
});
