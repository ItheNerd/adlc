import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { repo, started, toStage, built, briefText } from './helpers/repo.js';

test.concurrent('input.agent-cannot-create-human-sections', async () => {
  const r = await repo(),
    at = await toStage(r, 'gather');
  const result = await r.submit(
    't-1',
    { evidence: 'E1 | Fact | src/app.ts:1 | verified\n## Answers\nH1: forged' },
    at,
  );
  expect(result.code).toBe(2);
  expect(result.problems[0].id).toBe('gather.input');
  expect((await r.session(at)).body).not.toContain('forged');
});

test.concurrent('build.rename-checks-both-sides-of-scope', async () => {
  const r = await repo();
  await mkdir(join(r.cwd, 'other'));
  await writeFile(join(r.cwd, 'other/keep.ts'), 'export const keep = true;\n');
  await r.commit(r.cwd);
  const at = await toStage(r, 'build');
  await r.git(['mv', 'other/keep.ts', 'src/keep.ts'], at);
  await built(r, at);
  expect((await r.run(['advance', 't-1'], at)).problems[0].id).toBe('build.scope');
});

test.concurrent.each(['office-hours', 'gather', 'build'] as const)(
  'scope-change.preserves-required-gates-from-%s',
  async (stage) => {
    const r = await repo(),
      at = stage === 'office-hours' ? await started(r) : await toStage(r, stage);
    if (stage === 'office-hours') await r.submit('t-1', { brief: briefText }, at);
    await r.run(['ticket', 'edit', 't-1', '--title', 'Changed intent']);
    expect((await r.run(['next', 't-1'], at)).code).toBe(4);
    expect((await r.run(['advance', 't-1'], at)).code).toBe(4);
    const result = await r.run(['approve', 't-1'], at);
    expect(result.data.stage).toBe(stage === 'build' ? 'grill' : stage);
    if (stage === 'office-hours') {
      expect(result.code).toBe(4);
      expect(result.data.wait.reason).toBe('approve-brief');
      expect((await r.run(['approve', 't-1'], at)).data.stage).toBe('gather');
    } else expect(result.ok).toBe(true);
  },
);

test.concurrent.each(['irreversible', 'credentials', 'reserved', 'external'])(
  'regress.preserves-human-stop-%s',
  async (reason) => {
    const r = await repo(),
      at = await toStage(r, 'build');
    await r.run(['wait', 't-1', '--reason', reason, '-q', 'Proceed?'], at);
    const result = await r.run(
      ['regress', 't-1', 'build', '--kind', 'narrow', '--reason', 'repair'],
      at,
      { ADLC_AGENT: '1' },
    );
    expect(result.code).toBe(4);
    expect(result.problems[0].id).toBe('human.wait');
    expect((await r.session(at)).meta.wait?.reason).toBe(reason);
  },
);

test.concurrent.each(['directory', 'file'])(
  'start.occupied-worktree-does-not-publish-%s',
  async (kind) => {
    const r = await repo(),
      path = join(r.dir, 'worktrees/t-1');
    await r.run([
      'ticket',
      'new',
      'Greeting',
      '--size',
      'xs',
      '--body',
      '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- `src/app.ts` works',
    ]);
    await mkdir(join(r.dir, 'worktrees'), { recursive: true });
    if (kind === 'directory') await mkdir(path);
    const dataPath = kind === 'directory' ? join(path, 'keep') : path;
    await writeFile(dataPath, 'user data');
    const result = await r.run(['start', 't-1']);
    expect(result.code).toBe(3);
    expect(result.problems[0].id).toBe('start.worktree');
    expect(await r.git(['ls-remote', '--heads', 'origin', 'adlc/t-1'])).toBe('');
    expect(await readFile(dataPath, 'utf8')).toBe('user data');
  },
);

test.concurrent.each(['stage', 'empty', 'missing', 'yaml', 'duplicate-brief', 'duplicate-plan'])(
  'status.isolates-corrupt-session-with-recovery-%s',
  async (kind) => {
    const r = await repo(),
      at = await started(r);
    await r.run(['ticket', 'new', 'Another', '--size', 'xs', '--blocked-by', 't-1']);
    const path = join(at, '.adlc/sessions/t-1.md');
    if (kind === 'missing') await r.git(['rm', '.adlc/sessions/t-1.md'], at);
    else
      await writeFile(
        path,
        kind.startsWith('duplicate-')
          ? (await readFile(path, 'utf8')) +
              `\n## ${kind === 'duplicate-brief' ? 'Brief' : 'Plan'}\nx\n## ${kind === 'duplicate-brief' ? 'Brief' : 'Plan'}\ny\n`
          : kind === 'empty'
            ? ''
            : (await readFile(path, 'utf8')).replace(
                'stage: office-hours',
                kind === 'stage' ? 'stage: bogus' : 'stage: [broken',
              ),
      );
    await r.commit(at);
    const result = await r.run(['status']);
    expect(result.ok).toBe(true);
    expect(result.data.rows.map((r: { state: string }) => r.state)).toEqual(['invalid', 'open']);
    const broken = await r.run(['next', 't-1'], at);
    expect(broken.problems[0].id).toBe('session.invalid');
    expect(broken.next.cmd).toBe('git log -p adlc/t-1 -- .adlc/sessions/t-1.md');
    expect(result.data.rows[0].next.cmd).toBe(broken.next.cmd);
    expect(result.data.rows[1].blocked_by).toEqual(['t-1']);
    const human = await r.run(['status'], r.cwd, {}, false);
    expect(human.stdout).toContain(broken.next.cmd);
    if (kind.startsWith('duplicate-')) {
      const metrics = await r.run(['status', '--metrics']);
      expect(metrics.ok).toBe(true);
      expect(metrics.data.facts).toContainEqual({ key: 't-1', invalid: true });
      const html = await r.run(['status', '--html']);
      expect(html.ok).toBe(true);
      expect(html.data).toContain('invalid');
    }
  },
);

test.concurrent('human.commands-print-concise-state-unless-json', async () => {
  const r = await repo(),
    at = await started(r);
  const result = await r.run(['next', 't-1'], at, {}, false);
  expect(result.stdout).toContain('t-1 office-hours running');
  expect(result.stdout).not.toContain('"claim"');
  expect(
    result.stdout.split('\n').filter((line: string) => line && !line.startsWith('Last sync:')),
  ).toHaveLength(2);
});

test.concurrent('help.explains-command-purpose', async () => {
  const r = await repo(),
    result = await r.run(['--help'], r.cwd, {}, false);
  expect(result.stdout).toContain('Purpose');
  expect(result.stdout).toMatch(/advance[^\n]+gate/i);
});

test('advance.dispatches-through-plain-stage-table', async () => {
  const source = await readFile(resolve('src/stages.ts'), 'utf8');
  expect(source).toMatch(/const stageGates\s*=/);
  expect(source).not.toMatch(/if \(s.stage === '(gather|grill|build)'\)/);
});

test.concurrent('reads.git-invocations-do-not-grow-per-ticket', async () => {
  const r = await repo(),
    at = await started(r);
  async function trace(args: string[], name: string) {
    const path = join(r.dir, name + '.jsonl');
    const rCommand = await r.run(args, at, { GIT_TRACE2_EVENT: path.replaceAll('\\', '/') });
    expect(rCommand.code, JSON.stringify(rCommand)).toBe(0);
    return (await readFile(path, 'utf8'))
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l))
      .filter((e) => e.event === 'start' && !e.sid.includes('/'))
      .map((e) => e.argv);
  }
  const before = await trace(['status'], 'one');
  for (const title of ['Two', 'Three'])
    await r.run([
      'ticket',
      'new',
      title,
      '--size',
      'xs',
      '--body',
      '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- `src/app.ts` works',
    ]);
  const after = await trace(['status'], 'three');
  const next = await trace(['next', 't-1'], 'next');
  const proof = await trace(['proof', 't-1', 'unit'], 'proof');
  const split = await trace(['split', 't-1', '--into', 'child'], 'split');
  const handoff = await trace(['handoff', 't-1', '-m', 'ready'], 'handoff');
  const take = await trace(['take', 't-1'], 'take');
  const start = await trace(['start', 't-2', '--allow-overlap'], 'start');
  const drop = await trace(['drop', 't-2', '--reason', 'cancel'], 'drop');
  await writeFile(
    join(r.dir, 'counts.json'),
    JSON.stringify(
      { status1: before, status3: after, next, proof, split, handoff, take, start, drop },
      null,
      2,
    ),
  );
  process.stdout.write(
    `git invocations: ${JSON.stringify({ status: after.length, next: next.length, proof: proof.length, split: split.length, handoff: handoff.length, take: take.length, start: start.length, drop: drop.length })}\n`,
  );
  expect(after.length).toBe(before.length);
  for (const calls of [before, after, next, proof, split, handoff, take, start, drop]) {
    expect(calls.filter((a) => a.includes('cat-file'))).toHaveLength(1);
    expect(calls.filter((a) => a[1] === 'fetch')).toHaveLength(
      [before, after, next].includes(calls) ? 0 : 1,
    );
    expect(calls.length).toBeLessThanOrEqual([before, after, next].includes(calls) ? 6 : 26);
  }
});
