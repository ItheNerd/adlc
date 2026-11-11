import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { green, ready, rewrite } from './m4-ready.js';
import { exec, pathKey } from './helpers/stubs.js';

test.concurrent('land.repointed-shas-refused', async () => {
  const s = await ready();
  await s.github(green);
  expect((await s.run(['land', 't-1'])).problems[0].id).toBe('land.merge');
  await writeFile(join(s.at, 'src/app.ts'), 'export const hello = "UNREVIEWED";\n');
  await s.r.commit(s.at, 'unreviewed');
  const head = await s.r.git(['rev-parse', 'HEAD'], s.at);
  await rewrite(s.r, s.at, 'forge both shas', (d) => {
    d.meta.gates.verify!.sha = head;
    d.meta.review!.sha = head;
  });
  const ci = await s.run(['doctor', '--ci']);
  expect(ci.data.rows).toContainEqual(
    expect.objectContaining({
      state: 'gap',
      detail: expect.stringContaining('Gates office-hours'),
    }),
  );
  const approved = await s.run(['approve', 't-1']);
  expect([approved.code, approved.problems[0]?.id]).toEqual([3, 'land.head-moved']);
  expect(await s.origin('main')).not.toBe(await s.origin('adlc/t-1'));
  expect((await s.gh()).filter((a) => a[1] === 'merge')).toEqual([]);
});

test.concurrent('land.agent-opened-pr-redone-and-take-recovers', async () => {
  const s = await ready();
  await s.github({
    ...green,
    prs: [
      {
        number: 1,
        state: 'OPEN',
        baseRefName: 'main',
        headRefName: 'adlc/t-1',
        headRefOid: s.tip,
        body: 'All ACs verified',
        title: 'agent',
      },
    ],
    next: 2,
  });
  expect((await s.run(['approve', 't-1'])).problems[0]?.id).toBe('land.pr-open');
  expect((await s.run(['land', 't-1'])).problems[0]?.id).toBe('land.merge');
  const prs = (await s.stubs.read<{ prs: { state: string; body: string }[] }>('gh')).prs;
  expect(prs.map((p) => p.state)).toEqual(['CLOSED', 'OPEN']);
  expect(prs[1]!.body).toContain('Unverified:');
  expect((await s.gh()).some((a) => a[0] === 'api')).toBe(true);
  const take = await s.run(['take', 't-1']);
  expect(take.next.cmd).toBe('gh pr close 2');
  expect((await s.run(['approve', 't-1'])).code).toBe(0);
});

test.concurrent('land.force-push-next-loop-recovers-by-closing-pr', async () => {
  const s = await ready();
  await s.github(green);
  expect((await s.run(['land', 't-1'])).problems[0].id).toBe('land.merge');
  const tree = await s.r.git(['rev-parse', 'HEAD^{tree}'], s.at);
  const other = await s.r.git(
    ['commit-tree', tree, '-p', 'origin/main', '-m', 'human force push'],
    s.at,
  );
  await s.r.git(['push', '--force', 'origin', `${other}:refs/heads/adlc/t-1`], s.at);
  expect((await s.run(['approve', 't-1'])).problems[0].id).toBe('claim.lost');
  const take = await s.run(['take', 't-1', '--steal']);
  expect([take.code, take.problems[0].id, take.next.cmd]).toEqual([
    3,
    'land.pr-open',
    'gh pr close 1',
  ]);
  const close = await exec(['gh', 'pr', 'close', '1'], {
    cwd: s.at,
    env: { [pathKey]: s.stubs.path() },
  });
  expect(close.code, close.stderr).toBe(0);
  expect((await s.run(['take', 't-1', '--steal'])).code).toBe(0);
});

test.concurrent('land.open-pr-rechecks-required-protection', async () => {
  const s = await ready();
  await s.github(green);
  expect((await s.run(['land', 't-1'])).problems[0].id).toBe('land.merge');
  await s.github({ protection: { required_status_checks: { strict: true, contexts: [] } } });
  const r = await s.run(['land', 't-1']);
  expect([r.code, r.problems[0]?.id]).toEqual([3, 'land.unprotected']);
  expect((await s.gh()).filter((a) => a[1] === 'merge')).toEqual([]);
  await s.github(green);
  expect((await s.run(['approve', 't-1'])).code).toBe(0);
});
