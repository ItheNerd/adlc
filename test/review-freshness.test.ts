import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { repo, toStage, type Repo } from './helpers/repo.js';
import { world } from './helpers/machine.js';
import { put } from './helpers/fresh.js';
import { attest } from './m3fix-attestation.js';
import { green, ready } from './m4-ready.js';

async function review(r: Repo, at: string, code = 0) {
  const input = join(r.dir, 'clean-review.yaml');
  await writeFile(input, 'findings: []\nac_confirmed: [{ ac: AC1, cite: "src/app.ts:1" }]\n');
  const result = await r.run(
    ['review', 't-1', '--stage', 'code', '--attest', await attest(at), '--input', input],
    at,
  );
  expect(result.code, JSON.stringify(result)).toBe(code);
  if (code) expect(result.problems[0].id).toBe('build.tasks');
  return result.data.review.sha as string;
}
const nextReview = 'adlc review t-1 --stage code --input -';
async function semanticEdit(r: Repo, at: string) {
  await mkdir(join(at, 'openspec/specs/security'), { recursive: true });
  await writeFile(join(at, 'openspec/specs/security/spec.md'), 'New security policy\n');
  await r.commit(at, 'semantic spec edit');
  expect((await r.run(['proof', 't-1'], at)).code).toBe(0);
}

test.concurrent('review.semantic-edit-after-reproof: the old clean review cannot advance', async () => {
  const r = await repo(),
    at = await toStage(r, 'verify'),
    sha = await review(r, at);
  await semanticEdit(r, at);
  const refused = await r.run(['land', 't-1'], at);
  expect([refused.code, refused.problems[0]?.id, refused.next.cmd]).toEqual([
    3,
    'land.verify',
    nextReview,
  ]);
  expect((await r.session(at)).meta.review?.sha).toBe(sha);
  await review(r, at);
  expect((await r.run(['next', 't-1'], at)).data.stage).toBe('land');
});

test.concurrent('land.semantic-edit-after-reproof: land refuses and re-review reopens verify', async () => {
  const s = await ready();
  await s.github(green);
  await semanticEdit(s.r, s.at);
  const refused = await s.run(['land', 't-1']);
  expect([refused.code, refused.problems[0]?.id, refused.next.cmd]).toEqual([
    3,
    'land.verify',
    nextReview,
  ]);
  expect((await s.gh()).some((argv) => argv[1] === 'create' || argv[1] === 'merge')).toBe(false);
  await review(s.r, s.at);
  expect((await s.session()).meta.stage).toBe('land');
  expect((await s.run(['land', 't-1'])).problems[0]?.id).toBe('land.merge');
});

test.concurrent.each(['boxes', 'archive'])(
  'review.bookkeeping-%s: the clean review stays fresh',
  async (kind) => {
    const s = await ready(),
      r = s.r,
      at = s.at,
      tasks = join(at, 'openspec/changes/t-1/tasks.md');
    const done = await readFile(tasks, 'utf8');
    if (kind === 'boxes') {
      await writeFile(tasks, done.replace('- [x]', '- [ ]'));
      await r.commit(at, 'unchecked task before review');
    }
    await s.github(green);
    const sha = await review(r, at, kind === 'boxes' ? 3 : 0);
    if (kind === 'boxes') await writeFile(tasks, done);
    else {
      await mkdir(join(at, 'openspec/changes/archive'), { recursive: true });
      await rename(
        join(at, 'openspec/changes/t-1'),
        join(at, 'openspec/changes/archive/2026-11-12-t-1'),
      );
    }
    await r.commit(at, kind);
    if (kind === 'boxes') expect((await r.run(['advance', 't-1'], at)).code).toBe(0);
    const landed = await s.run(['land', 't-1']);
    expect(landed.code, JSON.stringify(landed)).toBe(4);
    expect((await r.session(at)).meta.review?.sha).toBe(sha);
  },
);

test.concurrent('doctor.skill-readiness-current-host: disabled Codex metadata cannot hide behind the Claude copy', async () => {
  const w = await world({
      config: (c) => {
        c.slots.gather = 'probe';
      },
    }),
    a = w.machines[0]!;
  for (const [host, disabled] of [
    ['.claude', false],
    ['.agents', true],
  ] as const)
    await put(a.cwd, {
      [`${host}/skills/probe/SKILL.md`]: `---\ndisable-model-invocation: ${disabled}\n---\nProbe\n`,
    });
  for (const [CLAUDECODE, state] of [
    ['', 'warning'],
    ['1', 'ok'],
  ]) {
    const result = await a.run(['doctor'], { env: { CLAUDECODE } });
    const row = result.json.data.rows.find((r: { detail: string }) =>
      r.detail.startsWith('skill probe '),
    );
    expect(row?.state).toBe(state);
    expect(row?.detail).toContain(CLAUDECODE ? 'resolves' : 'disable-model-invocation');
  }
});
