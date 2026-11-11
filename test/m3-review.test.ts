import { writeFile, mkdir, appendFile } from 'node:fs/promises';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { expect, test } from 'vite-plus/test';
import { repo, toStage, built, type Repo } from './helpers/repo.js';
import { attest } from './m3fix-attestation.js';
const finding = {
  sev: 'major',
  axis: 'security',
  title: 'Unsafe greeting',
  impact: 'Wrong output',
  cite: 'src/app.ts:1',
};
async function review(r: Repo, at: string, input: unknown, flags?: string[], stage = 'code') {
  const file = join(r.dir, 'review.yaml');
  await writeFile(file, stringify(input));
  return r.run(
    [
      'review',
      't-1',
      '--stage',
      stage,
      '--input',
      file,
      ...(flags ?? ['--attest', await attest(at, stage)]),
    ],
    at,
  );
}
async function verified() {
  const r = await repo(),
    at = await toStage(r, 'build');
  expect((await built(r, at)).ok).toBe(true);
  expect((await r.run(['advance', 't-1'], at)).data.stage).toBe('verify');
  return { r, at };
}
test.concurrent('review.self-attested-refused', async () => {
  const { r, at } = await verified();
  const bad = await review(r, at, { findings: [] }, []);
  expect(bad.code).toBe(8);
  expect(bad.problems[0].id).toBe('review.attestation');
  expect((await review(r, at, { findings: [] })).ok).toBe(true);
  const advanced = await r.run(['advance', 't-1'], at);
  expect(advanced.ok, JSON.stringify(advanced)).toBe(true);
  expect(advanced.data.stage).toBe('land');
});
test.concurrent('F2 review.agent-cannot-supply-or-replay-hook-attestation', async () => {
  const { r, at } = await verified(),
    file = join(r.dir, 'review.yaml');
  await writeFile(file, 'findings: []\n');
  const run = (token: string) =>
    r.run(['review', 't-1', '--stage', 'code', '--input', file, '--attest', token], at, {
      ADLC_AGENT: '1',
    });
  const forged = await run('adlc-reviewer');
  expect([forged.code, forged.problems[0]?.id]).toEqual([8, 'review.attestation']);
  const token = await attest(at);
  expect((await run(token)).ok).toBe(true);
  const replay = await run(token);
  expect([replay.code, replay.problems[0]?.id]).toEqual([8, 'review.attestation']);
});
test.concurrent('review.close-needs-change', async () => {
  const { r, at } = await verified();
  expect((await review(r, at, { findings: [finding] })).data.findings[0].id).toBe('R1');
  const bad = await review(r, at, { findings: [], closed: ['R1'] });
  expect(bad.problems[0].id).toBe('review.unchanged');
  expect(bad.code).toBe(2);
  await appendFile(join(at, 'src/app.ts'), '// fixed\n');
  await r.commit(at);
  expect((await review(r, at, { findings: [], closed: ['R1'] })).data.findings[0].status).toBe(
    'closed',
  );
});
test.concurrent('review.withdraw-needs-cite', async () => {
  const { r, at } = await verified();
  await review(r, at, { findings: [finding] });
  const bad = await review(r, at, {
    findings: [],
    withdrawn: [{ id: 'R1', why: 'False positive', cite: 'missing.ts:1' }],
  });
  expect(bad.code).toBe(2);
  expect(bad.problems[0].id).toBe('review.withdraw');
  const url = await review(r, at, {
    findings: [],
    withdrawn: [{ id: 'R1', why: 'Opinion', cite: 'http://x' }],
  });
  expect([url.code, url.problems[0].id]).toEqual([2, 'review.withdraw']);
  const good = await review(r, at, {
    findings: [],
    withdrawn: [{ id: 'R1', why: 'Existing invariant', cite: 'src/app.ts:1' }],
  });
  expect(good.data.findings[0]).toMatchObject({
    status: 'withdrawn',
    resolution: { cite: 'src/app.ts:1', why: 'Existing invariant' },
  });
});
test.concurrent('review.major-needs-impact', async () => {
  const { r, at } = await verified(),
    { impact: _, ...noImpact } = finding;
  const bad = await review(r, at, { findings: [noImpact] });
  expect(bad.code).toBe(2);
  expect(bad.problems[0].id).toBe('review.impact');
  expect((await review(r, at, { findings: [finding] })).ok).toBe(true);
});
test.concurrent('review.open-id-cannot-disappear-or-be-forged', async () => {
  const { r, at } = await verified();
  await review(r, at, { findings: [finding] });
  expect((await review(r, at, { findings: [] })).problems[0].id).toBe('review.omitted');
  expect((await review(r, at, { findings: [], closed: ['R999'] })).problems[0].id).toBe(
    'review.id',
  );
  expect(
    (await review(r, at, { findings: [{ ...finding, id: 'R1' }], closed: ['R1'] })).problems[0].id,
  ).toBe('review.duplicate');
  expect(
    (await review(r, at, { findings: [{ ...finding, status: 'waived' }] })).problems[0].id,
  ).toBe('review.input');
  expect(
    (await review(r, at, { findings: [{ ...finding, id: 'R1' }] })).data.findings,
  ).toHaveLength(1);
});
test.concurrent('approve.waive-human-only', async () => {
  const { r, at } = await verified();
  await review(r, at, { findings: [finding] });
  await r.run(['wait', 't-1', '--reason', 'reserved', '-q', 'Accept risk?'], at);
  const stopped = await review(r, at, { findings: [{ ...finding, id: 'R1' }] });
  expect([stopped.code, stopped.next.cmd]).toEqual([4, 'adlc approve t-1 --input -']);
  const args = ['approve', 't-1', '--waive', 'R1', '-m', 'Accepted output risk'];
  const bad = await r.run(args, at, { ADLC_AGENT: '1' });
  expect(bad.code).toBe(8);
  expect(bad.problems[0].id).toBe('approve.human');
  const good = await r.run(args, at);
  expect(good.ok).toBe(true);
  expect(good.data.findings[0]).toMatchObject({ status: 'waived', resolution: { cite: 'H1' } });
  expect(good.data.wait.reason).toBe('reserved');
  expect((await r.session(at)).body).toContain('H1: Accepted output risk');
});
test.concurrent('review.repair-two-rounds-then-stuck', async () => {
  const { r, at } = await verified();
  await review(r, at, { findings: [finding] });
  for (let round = 1; round <= 3; round++) {
    if (round > 1) expect((await r.run(['advance', 't-1'], at)).data.stage).toBe('verify');
    const result = await r.run(['advance', 't-1'], at);
    expect(result.problems[0].id).toBe('review.repair');
    expect(result.code).toBe(round > 2 ? 4 : 3);
    const d = await r.session(at);
    expect(d.meta.rounds.repair).toBe(round);
    expect(d.meta.stage).toBe('build');
  }
  expect((await r.session(at)).meta.wait?.reason).toBe('stuck');
  expect((await r.run(['approve', 't-1', '-m', 'Use a smaller fix'], at)).data.rounds.cap).toBe(3);
});
async function ui(two = false) {
  const r = await repo(),
    at = await toStage(r, 'gather');
  await r.run(
    ['regress', 't-1', 'office-hours', '--kind', 'material', '--reason', 'Add UI requirement'],
    at,
  );
  const doc = await r.session(at);
  const brief = doc.body
    .match(/## Brief\n([\s\S]*?)\n## Evidence/)![1]!
    .replace('AC1:', 'AC1: [ui]')
    .replace(
      'Size:',
      two ? 'AC2: [ui] `src/app.ts` renders a second observed step\nSize:' : 'Size:',
    );
  expect((await r.submit('t-1', { brief }, at)).code).toBe(4);
  await r.run(['approve', 't-1'], at);
  expect((await r.submit('t-1', { evidence: 'E1 | App | src/app.ts:1 | verified' }, at)).ok).toBe(
    true,
  );
  expect(
    (await r.submit('t-1', { decisions: 'D1 (fact) Q: Entry? A: App. by: agent cite: E1' }, at)).ok,
  ).toBe(true);
  await mkdir(join(at, 'openspec/changes/t-1'), { recursive: true });
  await writeFile(
    join(at, 'openspec/changes/t-1/tasks.md'),
    `- [ ] T1 Show UI [AC1] ${two ? '[AC2] ' : ''}(check: unit)\n`,
  );
  await r.commit(at);
  expect((await r.submit('t-1', { scope: ['src/**', 'test/**'] }, at)).ok).toBe(true);
  expect((await built(r, at)).ok).toBe(true);
  await r.run(['advance', 't-1'], at);
  await appendFile(join(r.cwd, '.git/info/exclude'), '\n.adlc/evidence/\n');
  return { r, at };
}
test.concurrent('ui.ac-needs-screenshot', async () => {
  const { r, at } = await ui();
  const bad = await review(r, at, {
    findings: [],
    ac_confirmed: [{ ac: 'AC1', cite: 'src/app.ts:1' }],
  });
  expect(bad.code).toBe(2);
  expect(bad.problems[0].id).toBe('review.ui');
  await review(r, at, { findings: [] });
  expect((await r.run(['advance', 't-1'], at)).problems[0].id).toBe('review.ui');
  const cite = '.adlc/evidence/t-1/desktop.png';
  await mkdir(join(at, '.adlc/evidence/t-1'), { recursive: true });
  await writeFile(join(at, cite), 'not an image');
  const fake = await review(r, at, { findings: [], ac_confirmed: [{ ac: 'AC1', cite }] });
  expect([fake.code, fake.problems[0].id]).toEqual([2, 'review.evidence']);
  await writeFile(
    join(at, cite),
    Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL1kAAAAASUVORK5CYII=',
      'base64',
    ),
  );
  expect((await review(r, at, { findings: [], ac_confirmed: [{ ac: 'AC1', cite }] })).ok).toBe(
    true,
  );
  const advanced = await r.run(['advance', 't-1'], at);
  expect(advanced.ok, JSON.stringify(advanced)).toBe(true);
  expect(advanced.data.stage).toBe('land');
});
test.concurrent('ui.evidence-not-staling-proof', async () => {
  const { r, at } = await ui(),
    before = (await r.session(at)).meta.proof.unit;
  const cite = '.adlc/evidence/t-1/mobile.png';
  await mkdir(join(at, '.adlc/evidence/t-1'), { recursive: true });
  await writeFile(
    join(at, cite),
    Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL1kAAAAASUVORK5CYII=',
      'base64',
    ),
  );
  const result = await review(r, at, { findings: [], ac_confirmed: [{ ac: 'AC1', cite }] });
  expect(result.ok).toBe(true);
  expect((await r.session(at)).meta.proof.unit).toEqual(before);
  expect(await r.git(['ls-tree', '-r', '--name-only', result.data.review.sha], at)).toContain(cite);
  expect(await r.git(['status', '--porcelain'], at)).toBe('');
  const advanced = await r.run(['advance', 't-1'], at);
  expect(advanced.ok, JSON.stringify(advanced)).toBe(true);
  expect(advanced.data.stage).toBe('land');
});
test.concurrent('F11 ui.each-ac-needs-a-distinct-screenshot', async () => {
  const { r, at } = await ui(true),
    first = '.adlc/evidence/t-1/one.png',
    second = '.adlc/evidence/t-1/two.png';
  await mkdir(join(at, '.adlc/evidence/t-1'), { recursive: true });
  const image = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL1kAAAAASUVORK5CYII=',
    'base64',
  );
  await writeFile(join(at, first), image);
  const reused = await review(r, at, {
    findings: [],
    ac_confirmed: [
      { ac: 'AC1', cite: first },
      { ac: 'AC2', cite: first },
    ],
  });
  expect([reused.code, reused.problems[0].id]).toEqual([2, 'review.ui']);
  await writeFile(join(at, second), image);
  expect(
    (
      await review(r, at, {
        findings: [],
        ac_confirmed: [
          { ac: 'AC1', cite: first },
          { ac: 'AC2', cite: second },
        ],
      })
    ).ok,
  ).toBe(true);
  expect((await r.run(['advance', 't-1'], at)).data.stage).toBe('land');
});

test.concurrent('review.plan-cold-read-and-cap', async () => {
  const r = await repo(),
    at = await toStage(r, 'gather');
  const brief = (await r.session(at)).body
    .match(/## Brief\n([\s\S]*?)\n## Evidence/)![1]!
    .replace('Size: xs', 'Size: m')
    .replace('Problem:', 'Problem: H1');
  await r.run(
    ['regress', 't-1', 'office-hours', '--kind', 'material', '--reason', 'Medium change'],
    at,
  );
  await r.run(['wait', 't-1', '--reason', 'reserved', '-q', 'Which outcome?'], at);
  await r.run(['approve', 't-1', '-m', 'Change greeting only'], at);
  expect((await r.submit('t-1', { brief }, at)).code).toBe(4);
  await r.run(['approve', 't-1'], at);
  await r.submit(
    't-1',
    { evidence: [1, 2, 3].map((n) => `E${n} | App | src/app.ts:1 | verified`).join('\n') },
    at,
  );
  await r.submit('t-1', { decisions: 'D1 (fact) Q: Entry? A: App. by: agent cite: E1' }, at);
  await mkdir(join(at, 'openspec/changes/t-1'), { recursive: true });
  await writeFile(
    join(at, 'openspec/changes/t-1/tasks.md'),
    '- [ ] T1 Change [AC1] (check: unit)\n',
  );
  await r.commit(at);
  expect((await r.submit('t-1', { scope: ['src/**'] }, at)).problems[0].id).toBe('plan.review');
  for (let i = 1; i <= 3; i++) {
    const result = await review(
      r,
      at,
      { findings: [{ ...finding, ...(i > 1 ? { id: 'R1' } : {}) }] },
      undefined,
      'plan',
    );
    expect(result.code).toBe(i === 3 ? 4 : 0);
    expect(result.data.rounds.plan).toBe(i);
  }
  expect((await r.run(['approve', 't-1', '-m', 'Narrow the plan'], at)).ok).toBe(true);
  const result = await review(
    r,
    at,
    {
      findings: [],
      withdrawn: [{ id: 'R1', why: 'Existing guard is sufficient', cite: 'src/app.ts:1' }],
    },
    undefined,
    'plan',
  );
  expect(result.ok).toBe(true);
  expect((await r.submit('t-1', { scope: ['src/**'] }, at)).data.stage).toBe('build');
});
