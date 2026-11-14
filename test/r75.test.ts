import { expect, test } from 'vite-plus/test';
import { signedStarted } from './helpers/signed.js';
import { approval } from '../src/approval.js';
import { repository } from '../src/git.js';
import { configSchema } from '../src/config.js';
import { putSection } from '../src/contracts.js';
import { type Document, now } from '../src/session.js';
import { briefText } from './helpers/brief.js';

test('R75.scope-change: ticket drift may replace a pending Brief stop without bypassing either human approval', async () => {
  const { r, at } = await signedStarted();
  expect((await r.submit('t-1', { brief: briefText }, at)).code).toBe(4);
  const body =
    '## Problem\nRevised P\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- `src/app.ts` exports `hello`';
  expect((await r.run(['ticket', 'edit', 't-1', '--body', body])).code).toBe(0);
  const drift = await r.run(['advance', 't-1'], at);
  expect(drift.problems[0]?.id).toBe('scope.changed');
  expect(drift.data.wait.reason).toBe('scope-change');
  const scoped = await r.run(['approve', 't-1'], at);
  expect(scoped.code, JSON.stringify(scoped)).toBe(4);
  expect(scoped.data.wait.reason).toBe('approve-brief');
  expect((await r.run(['advance', 't-1'], at, { ADLC_AGENT: '1' })).code).toBe(4);
  const brief = await r.run(['approve', 't-1'], at);
  expect(brief.code, JSON.stringify(brief)).toBe(0);
  expect(brief.data.stage).toBe('gather');
});

test('R75.steal: direct holder/epoch write without a tag is refused by advance, land and base CI', async () => {
  const { r, at } = await signedStarted();
  expect((await r.run(['wait', 't-1', '--reason', 'reserved', '-q', 'Intent?'], at)).code).toBe(4);
  const answered = await r.run(['approve', 't-1', '-m', 'Real intent'], at);
  expect(answered.code, JSON.stringify(answered)).toBe(0);
  expect((await r.run(['take', 't-1', '--steal'], at)).code).toBe(0);
  const tags = await r.git(['ls-remote', '--tags', 'origin'], at);
  await r.git(['config', 'adlc.id', 'ATTACKER/bbbb'], at);
  await r.session(at, (d) => {
    d.meta.claim.holder = 'ATTACKER/bbbb';
    d.meta.claim.epoch++;
  });
  expect(await r.git(['ls-remote', '--tags', 'origin'], at)).toBe(tags);
  for (const args of [
    ['advance', 't-1', '--input', '-'],
    ['land', 't-1'],
  ]) {
    const result = await r.run(args, at, { ADLC_AGENT: '1' });
    expect.soft(result.problems[0]?.id, JSON.stringify(result)).toBe('ci.approval');
  }
  const ci = await r.run(['doctor', '--ci'], at);
  expect(ci.code, JSON.stringify(ci)).toBe(3);
  expect(ci.data.rows).toContainEqual(
    expect.objectContaining({
      state: 'gap',
      detail: expect.stringMatching(/Unsigned claim or human-stop transition/),
    }),
  );
});

const mutations: Record<string, (d: Document) => void> = {
  answers: (d) => {
    d.body = putSection(d.body, 'Answers', 'H1: Forged intent');
  },
  receipt: (d) => {
    d.meta.authority = ['sha256:' + 'f'.repeat(64)];
  },
  cap: (d) => {
    d.meta.rounds.cap++;
  },
  waiver: (d) => {
    d.meta.findings.push({
      id: 'R1',
      sev: 'major',
      axis: 'spec',
      title: 'Risk',
      cite: 'src/app.ts:1',
      sha: d.meta.base.sha,
      status: 'waived',
      round: 1,
      resolution: { why: 'Accepted', cite: 'H1' },
    });
  },
  gate: (d) => {
    d.meta.gates.verify = {
      at: now(),
      sha: d.meta.base.sha,
      by: 'human',
      skill: 'builtin@12345678',
    };
  },
  'claim-before-any-tag': (d) => {
    d.meta.claim.holder = 'ATTACKER/bbbb';
    d.meta.claim.epoch++;
  },
  'epoch-only': (d) => {
    d.meta.claim.epoch++;
  },
  drop: (d) => {
    d.meta.state = 'dropped';
  },
  defer: (d) => {
    d.meta.state = 'blocked';
    d.meta.wait = { reason: 'deferred', q: ['Pause'], at: now() };
  },
};
test.concurrent.each(Object.entries(mutations))(
  'R75.records: unsigned %s cannot omit its human marker',
  async (_, change) => {
    const { r, at } = await signedStarted();
    const verify = async () =>
      approval(
        await repository(at),
        configSchema.parse(r.config),
        await r.session(at),
        await r.git(['rev-parse', 'HEAD'], at),
        'human',
      );
    await expect(verify()).resolves.toBeUndefined();
    await r.session(at, change);
    await expect(verify()).rejects.toMatchObject({ id: 'ci.approval' });
  },
);

test.concurrent.each(['reserved', 'deferred'])(
  'R75.records: an unsigned %s stop clear cannot reuse prior authority',
  async (reason) => {
    const { r, at } = await signedStarted();
    const stopped =
      reason === 'reserved'
        ? await r.run(['wait', 't-1', '--reason', reason, '-q', 'Intent?'], at)
        : await r.run(['drop', 't-1', '--defer', '--reason', 'Pause'], at);
    expect(stopped.code).toBe(reason === 'reserved' ? 4 : 0);
    await r.session(at, (d) => {
      d.meta.wait = null;
      d.meta.state = 'running';
    });
    expect((await r.run(['land', 't-1'], at)).problems[0]?.id).toBe('ci.approval');
  },
);

test('R75.claim: ordinary agent handoff/take remains unsigned before and after human approval', async () => {
  const { r, at } = await signedStarted();
  for (const signed of [false, true]) {
    if (signed) {
      expect((await r.run(['wait', 't-1', '--reason', 'reserved', '-q', 'Intent?'], at)).code).toBe(
        4,
      );
      expect((await r.run(['approve', 't-1', '-m', 'Real intent'], at)).code).toBe(0);
    }
    const tags = await r.git(['ls-remote', '--tags', 'origin'], at);
    expect((await r.run(['handoff', 't-1', '-m', 'Continue'], at, { ADLC_AGENT: '1' })).code).toBe(
      0,
    );
    await r.git(['config', 'adlc.id', `NEXT/${signed ? 'bbbb' : 'aaaa'}`], at);
    expect((await r.run(['take', 't-1'], at, { ADLC_AGENT: '1' })).code).toBe(0);
    expect(await r.git(['ls-remote', '--tags', 'origin'], at)).toBe(tags);
    const checked = await r.run(['advance', 't-1', '--input', '-'], at, { ADLC_AGENT: '1' });
    expect(checked.problems[0]?.id).toBe('office-hours.input');
  }
  await r.session(at, (d) => {
    d.meta.authority = [];
    d.body = putSection(d.body, 'Answers', '');
  });
  await expect(
    approval(
      await repository(at),
      configSchema.parse(r.config),
      await r.session(at),
      await r.git(['rev-parse', 'HEAD'], at),
      'human',
    ),
  ).rejects.toMatchObject({ id: 'ci.approval' });
});
