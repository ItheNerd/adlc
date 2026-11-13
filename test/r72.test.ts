import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { expect, test } from 'vite-plus/test';
import { repo, started } from './helpers/repo.js';
import { keypair } from './helpers/approval.js';
import { section } from '../src/contracts.js';
import { approval } from '../src/approval.js';
import { repository } from '../src/git.js';
import { loadSession } from '../src/session.js';
import { configSchema } from '../src/config.js';

async function signedRepo(passphrase = 'r74-authority-test') {
  const r = await repo(),
    human = await keypair(passphrase);
  r.config.human = { unsigned: false, gates: ['merge'], key: human.key };
  r.config.approval_repository = 'r72-test';
  r.config.protect.paths.push('.adlc/allowed_signers');
  await mkdir(join(r.cwd, '.adlc'), { recursive: true });
  await writeFile(join(r.cwd, '.adlc/allowed_signers'), human.allowed);
  await writeFile(join(r.cwd, 'adlc.yaml'), stringify(r.config));
  await r.commit(r.cwd, 'signed default');
  const run = r.run;
  r.run = (args, at, env, json) => run(args, at, { ...human.env, ...env }, json);
  return r;
}

test('R72.C2: fake terminal cannot publish an answer or waiver without the human key', async () => {
  const r = await signedRepo('r72-secret');
  const at = await started(r);
  expect((await r.run(['wait', 't-1', '--reason', 'reserved', '-q', 'Intent?'], at)).code).toBe(4);
  const before = await r.git(['rev-parse', 'origin/adlc/t-1'], at);
  const attack = { SSH_AUTH_SOCK: undefined, SSH_ASKPASS: undefined, SSH_ASKPASS_REQUIRE: 'never' };
  const answer = await r.run(['approve', 't-1', '-m', 'Forged intent'], at, attack);
  expect.soft(answer.code).toBe(3);
  expect.soft(answer.problems[0]?.id).toBe('ci.approval');
  expect.soft(await r.git(['rev-parse', 'origin/adlc/t-1'], at)).toBe(before);
  expect.soft(section((await r.session(at)).body, 'Answers')).toBe('');
  await r.session(at, (d) => {
    d.meta.findings.push({
      id: 'R1',
      sev: 'major',
      axis: 'spec',
      title: 'Risk',
      cite: 'src/app.ts:1',
      impact: 'Wrong',
      sha: before,
      status: 'open',
      round: 1,
    });
  });
  const waiverBefore = await r.git(['rev-parse', 'origin/adlc/t-1'], at);
  const waiver = await r.run(
    ['approve', 't-1', '--waive', 'R1', '-m', 'Forged risk acceptance'],
    at,
    attack,
  );
  expect.soft(waiver.code).toBe(3);
  expect.soft(waiver.problems[0]?.id).toBe('ci.approval');
  expect.soft(await r.git(['rev-parse', 'origin/adlc/t-1'], at)).toBe(waiverBefore);
  expect.soft((await r.session(at)).meta.findings[0]?.status).toBe('open');
  expect(await readFile(join(at, '.adlc/sessions/t-1.md'), 'utf8')).not.toContain(
    'Forged risk acceptance',
  );
});

test('R72.authorities: overlap, steal, drop, resume, answers, waivers and forced cleanup publish verifiable tags', async () => {
  const r = await signedRepo();
  const body =
    '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- `src/app.ts` exports `hello`';
  expect((await r.run(['ticket', 'new', 'Authority', '--size', 'xs', '--body', body])).code).toBe(
    0,
  );
  const started = await r.run(['start', 't-1', '--allow-overlap']);
  expect(started.code, JSON.stringify(started)).toBe(0);
  const at = started.data.worktree as string;
  const config = configSchema.parse(r.config);
  const verify = async () => {
    const git = await repository(at),
      doc = await loadSession(git, 't-1');
    await approval(git, config, doc, doc.tip, 'human');
    return doc;
  };
  await verify();
  for (const args of [
    ['take', 't-1', '--steal'],
    ['drop', 't-1', '--defer', '--reason', 'Pause'],
    ['approve', 't-1'],
    ['wait', 't-1', '--reason', 'reserved', '-q', 'Intent?'],
    ['approve', 't-1', '-m', 'Real intent'],
  ]) {
    const result = await r.run(args, at);
    expect(result.code, JSON.stringify(result)).toBe(args[0] === 'wait' ? 4 : 0);
    await verify();
  }
  const head = await r.git(['rev-parse', 'HEAD'], at);
  await r.session(at, (d) =>
    d.meta.findings.push({
      id: 'R1',
      sev: 'major',
      axis: 'spec',
      title: 'Risk',
      cite: 'src/app.ts:1',
      impact: 'Wrong',
      sha: head,
      status: 'open',
      round: 1,
    }),
  );
  expect((await r.run(['approve', 't-1', '--waive', 'R1', '-m', 'Accepted risk'], at)).code).toBe(
    0,
  );
  await verify();
  expect((await r.run(['drop', 't-1', '--reason', 'Cancel'], at)).code).toBe(0);
  const final = await verify();
  expect((await r.run(['env', 'down', 't-1', '--rm', '--force'], r.cwd)).code).toBe(0);
  await approval(await repository(r.cwd), config, final, final.tip, 'force');
});
