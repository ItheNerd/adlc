import { attest } from './m3fix-attestation.js';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { expect, test } from 'vite-plus/test';
import { world } from './helpers/machine.js';
import { repo, toStage, built } from './helpers/repo.js';

test.concurrent.each([
  ['verify.profile-union', ['src/new.ts', 'docs/new.md'], ['unit', 'docs', 'extra']],
  ['verify.unknown-path-fallback', ['other.txt'], ['unit', 'docs', 'extra']],
])('%s', async (_, files, expected) => {
  const pass = { run: [process.execPath, '-e', 'process.exit(0)'] };
  const w = await world({
      checks: { unit: pass, docs: pass, extra: pass },
      config(c) {
        c.verify.profiles = { code: ['unit'], docs: ['docs'], full: ['unit', 'docs'] };
        c.verify.rules = [
          { paths: ['src/**'], profile: 'code' },
          { paths: ['docs/**'], profile: 'docs' },
        ];
        c.verify.fallback = 'full';
      },
    }),
    a = w.machines[0]!;
  await a.run([
    'ticket',
    'new',
    'Select checks',
    '--size',
    'xs',
    '--body',
    '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- checks run',
  ]);
  const at = (await a.run(['start', 't-1'])).json.data.worktree as string;
  for (const file of files) {
    await mkdir(join(at, file, '..'), { recursive: true });
    await writeFile(join(at, file), 'example\n');
  }
  await mkdir(join(at, 'openspec/changes/t-1'), { recursive: true });
  await writeFile(
    join(at, 'openspec/changes/t-1/tasks.md'),
    '- [ ] T1 Confirm [AC1] (check: extra)\n',
  );
  await a.commit('work', at);
  const result = await a.run(['proof', 't-1'], { at });
  expect(result.code).toBe(0);
  expect(Object.keys(result.json.data.rows).sort()).toEqual(expected.sort());
});
test.concurrent('escalate.red-twice-bumps-rung', async () => {
  const r = await repo({ unit: { run: [process.execPath, '-e', 'process.exit(1)'] } });
  r.config.roles.builder.escalate = [{ model: r.config.roles.builder.models[0], effort: 'high' }];
  await writeFile(join(r.cwd, 'adlc.yaml'), stringify(r.config));
  await r.commit(r.cwd);
  const at = await toStage(r, 'build');
  expect((await r.run(['proof', 't-1'], at)).code).toBe(3);
  expect((await r.session(at)).meta.rounds.rung).toBe(0);
  expect((await r.run(['proof', 't-1'], at)).code).toBe(3);
  expect((await r.session(at)).meta.rounds.rung).toBe(1);
  expect((await r.run(['next', 't-1', '--card'], at)).data).toContain('effort: high');
  expect((await r.run(['proof', 't-1'], at)).code).toBe(3);
  expect((await r.run(['proof', 't-1'], at)).code).toBe(4);
  expect((await r.session(at)).meta.wait?.reason).toBe('stuck');
});
test.concurrent.each([
  ['verify.machine-labels', ['elsewhere']],
  ['proof.platform-label-mismatch', [process.platform === 'win32' ? 'linux' : 'windows']],
])('%s', async (_, required) => {
  const r = await repo();
  r.config.verify.checks.unit.machines = required;
  r.config.machines.local = { labels: [required[0]] };
  if (required[0] === 'elsewhere') r.config.machines.local.labels = ['here'];
  await writeFile(join(r.cwd, 'adlc.yaml'), stringify(r.config));
  await r.commit(r.cwd);
  const at = await toStage(r, 'build');
  expect((await built(r, at)).ok).toBe(true);
  const bad = await r.run(['advance', 't-1'], at);
  expect(bad.code).toBe(3);
  expect(bad.problems[0].id).toBe('proof.stale');
  r.config.verify.checks.unit.machines = [];
  await writeFile(join(r.cwd, 'adlc.yaml'), stringify(r.config));
  await r.commit(r.cwd);
  expect((await r.run(['advance', 't-1'], at)).problems[0].id).toBe('proof.stale');
  expect((await r.run(['proof', 't-1', 'unit'], at)).ok).toBe(true);
  expect((await r.run(['advance', 't-1'], at)).ok).toBe(true);
});
test.concurrent('verify.selected-profile-is-required-beyond-task-checks', async () => {
  const r = await repo({
    unit: { run: [process.execPath, '-e', 'process.exit(0)'] },
    integration: { run: [process.execPath, '-e', 'process.exit(0)'] },
  });
  const at = await toStage(r, 'build');
  await built(r, at);
  await r.run(['advance', 't-1'], at);
  const path = join(r.dir, 'review.yaml');
  await writeFile(path, 'findings: []\nac_confirmed: [{ ac: AC1, cite: "src/app.ts:1" }]\n');
  await r.run(
    ['review', 't-1', '--stage', 'code', '--attest', await attest(at), '--input', path],
    at,
  );
  const bad = await r.run(['advance', 't-1'], at);
  expect(bad.problems[0].id).toBe('proof.stale');
  expect(bad.next.cmd).toBe('adlc proof t-1 integration');
  await r.run(['proof', 't-1', 'integration'], at);
  expect((await r.run(['advance', 't-1'], at)).data.stage).toBe('land');
});
