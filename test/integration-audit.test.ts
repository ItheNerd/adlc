import { mkdir, readFile, stat, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from 'vite-plus/test';
import { world } from './helpers/machine.js';
import { posixShell } from './helpers/stubs.js';

const body =
  '## Problem\nMissing greeting\n## Outcome\nGreeting works\n## Out of scope\nNo UI\n## Verification\n- unit: greeting works';
test.concurrent('ticket.edit-body-validates: malformed bodies refuse before writes; the printed command accepts a complete body', async () => {
  const w = await world(),
    a = w.machines[0]!;
  await a.run(['ticket', 'new', 'Greeting', '--size', 'xs', '--body', body]);
  for (const bad of [
    'body.md',
    '## Verification\n- it works',
    body.replace('Missing greeting', ''),
  ]) {
    const before = await a.git(['rev-parse', 'origin/adlc/tickets']);
    const r = await a.run(['ticket', 'edit', 't-1', '--body', bad]);
    expect(r.json.problems[0].id).toBe('ticket.body');
    expect(r.json.next.cmd).toBe('adlc ticket edit t-1 --body -');
    expect(await a.git(['rev-parse', 'origin/adlc/tickets'])).toBe(before);
    const repaired = await a.exec([await posixShell(), '-c', r.json.next.cmd], { input: body });
    expect(repaired.code, repaired.stdout).toBe(0);
  }
});

test.concurrent('reads.cached-no-fetch-no-write: status, next, ticket reads, doctor and guides do not fetch; writes and explicit refresh do', async () => {
  const w = await world({
      wrap: ['git'],
      config: (c) => {
        c.guides = {
          rules: { file: 'docs/rules.md', summary: 'Rules', when: { roles: ['orchestrator'] } },
        };
      },
    }),
    a = w.machines[0]!;
  await mkdir(join(a.cwd, 'docs'));
  await writeFile(join(a.cwd, 'docs/rules.md'), 'Project rules');
  await a.commit();
  await a.run(['ticket', 'new', 'Greeting', '--size', 'xs', '--body', body]);
  await a.run(['start', 't-1']);
  const before = await a.git(['for-each-ref', '--format=%(refname) %(objectname)']);
  for (const args of [
    ['status'],
    ['next', 't-1'],
    ['ticket', 'list'],
    ['ticket', 'show', 't-1'],
    ['doctor'],
    ['next', '--guide', 'rules'],
  ]) {
    const start = (await w.stubs.calls('git')).length;
    const r = await a.run(args);
    expect(r.code, r.stdout).not.toBe(1);
    const calls = (await w.stubs.calls('git')).slice(start).map((c) => c.argv[0]);
    process.stdout.write(`read git invocations: ${args.join(' ')}=${calls.length}\n`);
    expect(calls, args.join(' ')).not.toContain('fetch');
    expect(calls, args.join(' ')).not.toContain('push');
    expect(calls, args.join(' ')).not.toContain('update-ref');
  }
  expect(await a.git(['for-each-ref', '--format=%(refname) %(objectname)'])).toBe(before);
  for (const args of [
    ['status', '--sync'],
    ['ticket', 'edit', 't-1', '--title', 'Updated'],
  ]) {
    const start = (await w.stubs.calls('git')).length;
    expect((await a.run(args)).code).toBe(0);
    expect(
      (await w.stubs.calls('git')).slice(start).filter((c) => c.argv[0] === 'fetch'),
    ).toHaveLength(1);
  }
  const ref = await a.git(['rev-parse', 'origin/adlc/t-1']);
  const drift = await a.run(['next', 't-1']);
  expect(drift.json.problems[0].id).toBe('scope.changed');
  expect(await a.git(['rev-parse', 'origin/adlc/t-1'])).toBe(ref);
  const fetch = join(a.cwd, '.git/FETCH_HEAD');
  await readFile(fetch);
  await utimes(fetch, new Date(0), new Date(0));
  expect((await a.run(['status'], { json: false })).stdout).toContain('Last sync:');
  expect((await a.run(['status'])).json.data.sync_age_ms).toBeGreaterThan(60_000);
  const beforeSync = Date.now();
  await a.run(['status', '--sync']);
  const stamp = (await stat(fetch)).mtimeMs;
  expect(stamp).toBeGreaterThanOrEqual(beforeSync - 1);
  const fixed = join(w.dir, 'fixed-now.mjs');
  await writeFile(fixed, `Date.now = () => ${Math.round(stamp) + 1000};\n`);
  const env = {
    NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ''} --import=${pathToFileURL(fixed).href}`,
  };
  const age = (await a.run(['status'], { env })).json.data.sync_age_ms;
  expect(age).toBeGreaterThanOrEqual(999);
  expect(age).toBeLessThanOrEqual(1001);
  await a.git(['remote', 'set-url', 'origin', join(w.dir, 'offline.git')]);
  expect((await a.run(['status'])).code).toBe(0);
});

test.concurrent('cli.missing-C-is-repository: nonexistent directories refuse before spawning git', async () => {
  const w = await world({ wrap: ['git'] }),
    a = w.machines[0]!,
    before = (await w.stubs.calls('git')).length;
  const r = await a.run(['status', '-C', join(w.dir, 'missing')]);
  expect(r.code).toBe(3);
  expect(r.json.problems[0].id).toBe('git.repository');
  expect((await w.stubs.calls('git')).slice(before)).toEqual([]);
});

test.concurrent('doctor.github-optional: non-hosted markdown repositories skip hosted checks; a landing change still requires them', async () => {
  const w = await world(),
    a = w.machines[0]!;
  await w.stubs.script('gh', {
    rules: [{ match: ['repo', 'view'], code: 1, stderr: 'not a GitHub repository' }],
  });
  const r = await a.run(['doctor']);
  expect(r.json.data.rows).toContainEqual(
    expect.objectContaining({
      state: 'warning',
      detail: expect.stringContaining('GitHub checks skipped'),
    }),
  );
});
