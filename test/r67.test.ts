import { expect, test } from 'vite-plus/test';
import { repo, toStage, started } from './helpers/repo.js';
import { ready } from './m4-ready.js';

test.each(['gather', 'started'] as const)(
  'R67.F-E.push-then-sync-cannot-complete-%s',
  async (stage) => {
    const r = await repo(),
      at = stage === 'started' ? await started(r) : await toStage(r, stage);
    // RESULTS-2 C4: bypass every hook and push an unfinished session straight to main.
    await r.git(['push', 'origin', 'HEAD:main'], at);
    const status = await r.run(['status', 't-1', '--sync'], at, { ADLC_AGENT: '1' });
    expect.soft(status.data.rows[0].state).not.toBe('done');
    const land = await r.run(['land', 't-1'], at, { ADLC_AGENT: '1' });
    expect.soft(land.code).toBe(3);
    expect.soft(land.problems[0]?.id).toBe('land.stage');
    expect((await r.session(at)).meta.gates.verify).toBeUndefined();
  },
);

test('R67.land.non-hosted-agent-has-no-push-next-without-hook', async () => {
  const f = await ready();
  await f.github({
    rules: [{ match: ['api'], code: 1, stderr: 'none of the git remotes are GitHub' }],
  });
  const before = await f.r.git(['rev-parse', 'HEAD'], f.at);
  const agent = await f.run(['land', 't-1'], { env: { ADLC_AGENT: '1' } });
  expect.soft(agent.code).toBe(8);
  expect.soft(agent.problems[0]?.id).toBe('land.agent-merge');
  expect.soft(agent.next.cmd).not.toContain('git push');
  expect(await f.r.git(['rev-parse', 'HEAD'], f.at)).toBe(before);
  const human = await f.run(['land', 't-1']);
  expect(human.problems[0].id).toBe('gh.not-hosted');
  expect(human.next.cmd).toBe('git push origin HEAD:main');
  await f.r.git(['push', 'origin', 'HEAD:main'], f.at);
  const completed = await f.run(['land', 't-1'], { env: { ADLC_AGENT: '1' } });
  expect(completed.code).toBe(8);
  expect(completed.problems[0]?.id).toBe('land.agent-merge');
});
