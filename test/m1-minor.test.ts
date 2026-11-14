import { mkdir, readFile, writeFile, mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { expect, test } from 'vite-plus/test';
import { Git, lock } from '../src/git.js';
import { configSchema } from '../src/config.js';
import { putSection, section } from '../src/contracts.js';
import { fresh } from '../src/proof.js';
import { snapshot } from '../src/git.js';
import { loadSession, writeSession } from '../src/session.js';
import { proc } from '../src/proc.js';
import { repo, started, toStage, built, briefText, scratch } from './helpers/repo.js';

test.concurrent('input.unreadable-file-has-stage-example', async () => {
  const r = await repo(),
    at = await started(r);
  const result = await r.run(['advance', 't-1', '--input', join(r.dir, 'missing.yaml')], at);
  expect(result.code).toBe(2);
  expect(result.problems[0].id).toBe('office-hours.input');
  expect(result.problems[0].fix).toContain('Disposition: proceed');
});

test.concurrent('version.checked-before-new-config-fields', async () => {
  const r = await repo();
  const config = await readFile(join(r.cwd, 'adlc.yaml'), 'utf8');
  await writeFile(
    join(r.cwd, 'adlc.yaml'),
    config.replace('requires: 0.0.0', 'requires: 9.9.9') + '\nfuture: true\n',
  );
  await r.commit(r.cwd);
  const result = await r.run(['status']);
  expect(result.code).toBe(7);
  expect(result.next.cmd).toBe('npm i -g adlc-loop@9.9.9');
});

test.concurrent('advance-and-proof.require-session-worktree', async () => {
  const r = await repo(),
    at = await started(r);
  for (const command of ['advance', 'proof']) {
    const result = await r.run([command, 't-1', ...(command === 'proof' ? ['unit'] : [])]);
    expect(result.code).toBe(3);
    expect(result.problems[0].id).toBe(command + '.cwd');
    expect(result.next.cmd).toBe(`cd "${at}"`);
  }
});

test('lock.recovers-dead-holder-and-serializes-writers', async () => {
  const dir = await mkdtemp(join(scratch, 'lock-')),
    git = new Git(dir, dir, 'main');
  await mkdir(join(dir, 'adlc/lock'), { recursive: true });
  const path = join(dir, 'adlc/lock/t-1');
  const exited = await proc([process.execPath, '-e', 'process.stdout.write(String(process.pid))']);
  expect(exited.code).toBe(0);
  await writeFile(path, `${exited.stdout.trim()} crashed-token`);
  let live = 0,
    peak = 0;
  await Promise.all(
    [1, 2].map(() =>
      lock(git, 't-1', async () => {
        live++;
        peak = Math.max(peak, live);
        await new Promise((resolve) => setTimeout(resolve, 50));
        live--;
      }),
    ),
  );
  expect(peak).toBe(1);
});

test.concurrent('git.cas-conflict-and-external-failure-are-classified', async () => {
  const r = await repo(),
    git = new Git(r.cwd, join(r.cwd, '.git'), 'main');
  const at = await started(r);
  const head = await r.git(['rev-parse', 'HEAD'], at);
  await expect(git.update('adlc/t-1', head, '0'.repeat(40))).rejects.toMatchObject({
    code: 5,
    id: 'session.moved',
    cmd: 'adlc next t-1',
  });
  await expect(git.exec(['nonexistent-adlc-command'])).rejects.toMatchObject({
    code: 7,
    id: 'git.failed',
  });
  await snapshot(git, r.config.tracker.branch);
  const doc = await loadSession(git, 't-1');
  const remote = await r.git(['ls-remote', '--heads', 'origin', 'adlc/t-1']);
  await r.git(['commit', '--allow-empty', '-m', 'Concurrent user commit'], at);
  await expect(writeSession(git, doc)).rejects.toMatchObject({
    code: 5,
    id: 'session.moved',
  });
  expect(await r.git(['ls-remote', '--heads', 'origin', 'adlc/t-1'])).toBe(remote);
});

test.concurrent('proof.future-product-row-is-stale', async () => {
  const r = await repo(),
    git = new Git(r.cwd, join(r.cwd, '.git'), 'main');
  await r.git(['checkout', '-b', 'future']);
  await writeFile(join(r.cwd, 'src/app.ts'), 'export const greeting = "future";\n');
  await r.commit(r.cwd);
  const sha = await r.git(['rev-parse', 'HEAD']);
  await r.git(['checkout', 'main']);
  expect(await git.diff(sha)).toEqual([]);
  const row = {
    exit: 0,
    sha,
    ms: 1,
    machine: 'local',
    platform: process.platform,
    epoch: 1,
    at: new Date().toISOString(),
  };
  expect(await fresh(git, r.config, row, 'unit')).toBe(false);
});

test.concurrent('config.inside-repo-worktree-is-actionable', async () => {
  const r = await repo();
  const path = join(r.cwd, 'adlc.yaml');
  await writeFile(path, (await readFile(path, 'utf8')).replace(/^  root:.*$/m, '  root: ./{key}'));
  await r.commit(r.cwd);
  await r.run([
    'ticket',
    'new',
    'Greeting',
    '--size',
    'xs',
    '--body',
    '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- `src/app.ts` works',
  ]);
  const result = await r.run(['start', 't-1']);
  expect(result.code).toBe(2);
  expect(result.problems[0].id).toBe('config.env-root');
});

test.concurrent('start.enforces-live-session-cap', async () => {
  const r = await repo(),
    path = join(r.cwd, 'adlc.yaml');
  await writeFile(
    path,
    (await readFile(path, 'utf8')).replace('max_live_sessions: 6', 'max_live_sessions: 1'),
  );
  await r.commit(r.cwd);
  await started(r);
  await r.run([
    'ticket',
    'new',
    'Another',
    '--size',
    'xs',
    '--body',
    '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- `src/app.ts` works',
  ]);
  const result = await r.run(['start', 't-2']);
  expect(result.problems[0].id).toBe('start.cap');
  expect(await r.git(['ls-remote', '--heads', 'origin', 'adlc/t-2'])).toBe('');
});

test.concurrent('tracker.initial-branch-is-product-free', async () => {
  const r = await repo();
  await r.run(['ticket', 'new', 'Greeting', '--size', 'xs']);
  expect(await r.git(['ls-tree', '-r', '--name-only', 'adlc/tickets'])).toBe('tickets/t-1.md');
  expect(await r.git(['rev-list', '--count', 'adlc/tickets'])).toBe('1');
});

test.concurrent('R75.tracker: custom tracker branches retain batched ticket reads', async () => {
  const r = await repo();
  await started(r);
  await r.git([
    'push',
    'origin',
    'refs/remotes/origin/adlc/tickets:refs/heads/custom/tickets',
    ':refs/heads/adlc/tickets',
  ]);
  r.config.tracker.branch = 'custom/tickets';
  await writeFile(join(r.cwd, 'adlc.yaml'), stringify(r.config));
  await r.commit(r.cwd);
  const trace = join(r.dir, 'custom-tracker.jsonl');
  const listed = await r.run(['ticket', 'list'], r.cwd, { GIT_TRACE2_EVENT: trace });
  expect(listed.code, JSON.stringify(listed)).toBe(0);
  expect(listed.data.rows.map((t: { key: string }) => t.key)).toEqual(['t-1']);
  const calls = (await readFile(trace, 'utf8'))
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
    .filter((e) => e.event === 'start' && !e.sid.includes('/'))
    .map((e) => e.argv as string[]);
  expect(calls.filter((args) => args[1] === 'show' && /:tickets\//.test(args[2] ?? ''))).toEqual(
    [],
  );
});

test.concurrent('build.literal-filename-counts-toward-size', async () => {
  const r = await repo(),
    at = await toStage(r, 'build');
  await built(r, at, 'src/[app].ts', 'line\n'.repeat(151));
  expect((await r.run(['advance', 't-1'], at)).problems[0].id).toBe('build.size');
});

test.concurrent('scope-change.rejection-requires-ticket-revert', async () => {
  const r = await repo(),
    at = await toStage(r, 'gather');
  await r.run(['ticket', 'edit', 't-1', '--title', 'Different']);
  await r.run(['next', 't-1'], at);
  await r.run(['advance', 't-1'], at);
  const refused = await r.run(['approve', 't-1', '--no', '-m', 'Keep original'], at);
  expect(refused.problems[0].id).toBe('scope-change.ticket-drift');
  await r.run(['ticket', 'edit', 't-1', '--title', 'New greeting']);
  expect((await r.run(['approve', 't-1', '--no', '-m', 'Keep original'], at)).ok).toBe(true);
  expect((await r.run(['next', 't-1'], at)).code).toBe(0);
});

test.concurrent('scope-change.before-draft-resumes-office-hours', async () => {
  const r = await repo(),
    at = await started(r);
  await r.run(['ticket', 'edit', 't-1', '--title', 'Different']);
  await r.run(['next', 't-1'], at);
  await r.run(['advance', 't-1'], at);
  const result = await r.run(['approve', 't-1'], at);
  expect(result.ok).toBe(true);
  expect(result.data.stage).toBe('office-hours');
  expect(result.data.gates).toEqual({});
  expect((await r.submit('t-1', { brief: briefText }, at)).problems[0].id).toBe('brief.approval');
});

test('config.literal-code-braces-and-template-validation', async () => {
  const config = parse(await readFile('test/fixtures/adlc.yaml', 'utf8'));
  config.verify.checks.unit.run = ['node', '-e', 'const x={a:1};console.log(x)'];
  expect(configSchema.safeParse(config).success).toBe(true);
  config.verify.checks.unit.run = ['node', '{unknown}'];
  expect(configSchema.safeParse(config).success).toBe(false);
});

test('sections.preserve-unowned-body-and-refuse-duplicates', () => {
  const body = 'Preamble\n\n' + putSection('', 'Brief', briefText) + '\n## Custom\nKeep me\n';
  const changed = putSection(body, 'Evidence', 'Fact');
  expect(changed).toContain('Preamble');
  expect(section(changed, 'Custom')).toBe('Keep me');
  expect(() => section(changed + '\n## Answers\nForged\n', 'Answers')).toThrow('Duplicate Answers');
});

test.concurrent('human-filter-card-size-title-and-json-value', async () => {
  const r = await repo();
  expect(
    (
      await r.run([
        'ticket',
        'new',
        '--title',
        'Sized title',
        '--size',
        'xs',
        '--body',
        '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- `src/app.ts` works',
      ])
    ).ok,
  ).toBe(true);
  const at = (await r.run(['start', 't-1'])).data.worktree;
  expect((await r.run(['next', 't-1', '--card'], at)).data).toContain('size: xs');
  await r.run(['wait', 't-1', '--reason', 'reserved', '-q', 'Intent?'], at);
  await r.run(['ticket', 'new', 'Not waiting', '--size', 'xs']);
  const rows = await r.run(['status', '--human']);
  expect(rows.data.rows.map((r: { key: string }) => r.key)).toEqual(['t-1']);
  const result = await r.run(['ticket', 'new', '--', '--json'], r.cwd, {}, false);
  expect(result.stdout).toMatch(/^t-3\r?\nNEXT:/);
});

test.concurrent('next.keyless-outside-session-lists-ready-tickets', async () => {
  const r = await repo();
  expect((await r.run(['--unsupported'])).code).toBe(2);
  await r.run([
    'ticket',
    'new',
    'Ready',
    '--size',
    'xs',
    '--body',
    '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- `src/app.ts` works',
  ]);
  expect((await r.run(['next'])).data.rows.map((r: { key: string }) => r.key)).toEqual(['t-1']);
  expect((await r.run(['nonsense'], r.cwd, {}, false)).stdout).not.toContain('null');
});

test.concurrent('approve.invalid-brief-includes-stage-example', async () => {
  const r = await repo(),
    at = await started(r);
  await r.submit('t-1', { brief: briefText }, at);
  await r.session(at, (d) => {
    d.body = putSection(d.body, 'Brief', 'Invalid');
  });
  const result = await r.run(['approve', 't-1'], at);
  expect(result.code).toBe(2);
  expect(result.problems[0].fix).toContain('Disposition: proceed');
});

test.concurrent('next.verify-gives-executable-m3-action', async () => {
  const r = await repo(),
    at = await toStage(r, 'build');
  await built(r, at);
  await r.run(['advance', 't-1'], at);
  const result = await r.run(['next', 't-1'], at);
  expect(result.next.cmd).toBe('adlc advance t-1');
  const gate = await r.run(['advance', 't-1'], at);
  expect(gate.problems[0].id).toBe('review.stale');
  expect((await r.run(['status', 't-1'])).ok).toBe(true);
});

test.concurrent('regress.reason-cannot-write-human-sections', async () => {
  const r = await repo(),
    at = await toStage(r, 'build');
  const result = await r.run(
    ['regress', 't-1', 'build', '--kind', 'narrow', '--reason', 'Repair\n## Answers\nH99: forged'],
    at,
  );
  expect(result.ok).toBe(true);
  expect(section((await r.session(at)).body, 'Answers')).toBe('');
});
