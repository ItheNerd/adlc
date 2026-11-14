import { readFile, writeFile, stat, mkdir, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { ready } from './m4-ready.js';
import { repo, started, toStage } from './helpers/repo.js';
import { green } from './m4-ready.js';
import { keypair } from './helpers/approval.js';
import { parse, stringify } from 'yaml';
import { briefText } from './helpers/brief.js';
import { fresh } from './helpers/fresh.js';

test('R74.doctor: fresh non-hosted init and signing setup yield warning-only exit zero; CI remains strict', async () => {
  const { w, a, cwd, env } = await fresh();
  await a.commit('initial package', cwd);
  expect((await a.run(['init', '--yes'], { at: cwd, env })).code).toBe(3);
  const human = await keypair('r74-onboarding'),
    config = parse(await readFile(join(cwd, 'adlc.yaml'), 'utf8'));
  config.human.key = human.key;
  await writeFile(join(cwd, 'adlc.yaml'), stringify(config));
  await writeFile(join(cwd, '.adlc/allowed_signers'), human.allowed);
  await a.commit('Configure ADLC', cwd);
  await w.stubs.script('gh', {
    rules: [{ match: [], code: 1, stderr: 'none of the git remotes are GitHub' }],
  });
  const fixed = await a.run(['doctor', '--fix'], { at: cwd, env });
  expect(fixed.code, fixed.stdout).toBe(0);
  const doctor = await a.run(['doctor'], { at: cwd, env });
  expect(doctor.code, doctor.stdout).toBe(0);
  expect(doctor.json.data.rows).toContainEqual(
    expect.objectContaining({ state: 'warning', detail: 'enforcement is local only' }),
  );
  expect((await a.run(['doctor', '--ci'], { at: cwd, env })).code).toBe(3);
});

async function signed() {
  const r = await repo(),
    human = await keypair('r74-local-only');
  r.config.human = { key: human.key, unsigned: false, gates: ['merge'] };
  r.config.approval_repository = 'r74-regression';
  r.config.protect.paths.push('.adlc/allowed_signers');
  await mkdir(join(r.cwd, '.adlc'), { recursive: true });
  await writeFile(join(r.cwd, '.adlc/allowed_signers'), human.allowed);
  await writeFile(join(r.cwd, 'adlc.yaml'), stringify(r.config));
  await r.commit(r.cwd, 'signed policy');
  return { r, human };
}

test('R74.Q1: start refuses a missing private key before publishing or creating a worktree', async () => {
  const { r, human } = await signed();
  const body =
    '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- `src/app.ts` works';
  expect((await r.run(['ticket', 'new', 'Keyless', '--size', 'xs', '--body', body])).code).toBe(0);
  await rename(human.key, human.key + '.hidden');
  const result = await r.run(['start', 't-1']);
  expect(result.code, JSON.stringify(result)).toBe(3);
  expect(result.problems[0]?.id).toBe('ci.approval');
  expect(result.next.cmd).toContain('ssh-keygen');
  expect(await r.git(['branch', '-a'])).not.toContain('adlc/t-1');
  await rename(human.key + '.hidden', human.key);
  expect((await r.run(['start', 't-1'])).code).toBe(0);
});

test('R74.Q6-Q8: stale Brief approval names update, which preserves the human stop and recovers', async () => {
  const { r, human } = await signed(),
    at = await started(r);
  expect((await r.submit('t-1', { brief: briefText }, at)).code).toBe(4);
  await writeFile(join(r.cwd, 'note.txt'), 'innocent note');
  await r.commit(r.cwd, 'base moved');
  const before = await r.git(['rev-parse', 'origin/adlc/t-1']);
  const stale = await r.run(['approve', 't-1'], at, human.env);
  expect(stale.code, JSON.stringify(stale)).toBe(3);
  expect(stale.next.cmd).toBe('adlc update t-1');
  expect(stale.next.why).toMatch(/stale/i);
  expect(await r.git(['rev-parse', 'origin/adlc/t-1'])).toBe(before);
  const updated = await r.run(['update', 't-1'], at);
  expect(updated.code, JSON.stringify(updated)).toBe(0);
  expect(updated.data.wait.reason).toBe('approve-brief');
  expect(updated.next.cmd).toBe('adlc approve t-1');
  const approved = await r.run(['approve', 't-1'], at, human.env);
  expect(approved.code, JSON.stringify(approved)).toBe(0);
  expect(approved.data.stage).toBe('gather');
});

test('R74.Q8: a broken published signer policy is a gate refusal, never an internal bug', async () => {
  const { r } = await signed(),
    at = await started(r);
  expect((await r.submit('t-1', { brief: briefText }, at)).code).toBe(4);
  await writeFile(join(r.cwd, '.adlc/allowed_signers'), 'broken policy\n');
  await r.commit(r.cwd);
  const result = await r.run(['approve', 't-1'], at);
  expect(result.code, JSON.stringify(result)).toBe(3);
  expect(result.problems[0]?.id).toBe('ci.approval');
});

test('R74.F2: new --start submits a complete ticket Brief and keeps the human approval stop', async () => {
  const r = await repo();
  const result = await r.run([
    'ticket',
    'new',
    'Greeting',
    '--size',
    'xs',
    '--files',
    'src/**',
    '--body',
    '## Problem\nOld greeting\n## Outcome\nNew greeting\n## Out of scope\nNetwork\n## Verification\n- `src/app.ts` exports `hello`',
    '--start',
  ]);
  expect(result.code, JSON.stringify(result)).toBe(4);
  expect(result.data).toMatchObject({ stage: 'office-hours', state: 'awaiting-human' });
  expect(result.next.cmd).toBe('adlc approve t-1');
  const doc = await r.session(result.data.worktree);
  expect(doc.body).toContain('AC1: [V1] `src/app.ts` exports `hello`');
  expect(doc.meta.gates['office-hours']).toBeUndefined();
  expect((await r.run(['ticket', 'show', 't-1'])).code).toBe(0);
});

test('R74.F2m: new --start reaches the mandatory medium-ticket interview without a separate wait', async () => {
  const r = await repo();
  const result = await r.run([
    'ticket',
    'new',
    'Interview',
    '--size',
    'm',
    '--body',
    '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- `src/app.ts` works',
    '--start',
  ]);
  expect(result.code, JSON.stringify(result)).toBe(4);
  expect(result.data.wait.reason).toBe('reserved');
  expect(result.next.cmd).toBe('adlc approve t-1 -m "Answer"');
  expect(result.data.gates['office-hours']).toBeUndefined();
});

test('R74.F5: clean code review automatically runs the input-free verify gate', async () => {
  const s = await ready();
  const input = join(s.r.dir, 'clean.yaml');
  await writeFile(input, 'findings: []\nac_confirmed: [{ ac: AC1, cite: "src/app.ts:1" }]\n');
  const result = await s.run(['review', 't-1', '--stage', 'code', '--input', input]);
  expect(result.code, JSON.stringify(result)).toBe(0);
  expect(result.data.stage).toBe('land');
  expect(result.data.gates.verify).toBeTruthy();
});

test('R74.F4: handoff checkpoint uses the supplied message and explicit scoped pathspec', async () => {
  const r = await repo(),
    at = await toStage(r, 'build');
  await writeFile(join(at, 'src/app.ts'), 'export const greeting = "partial";\n');
  const result = await r.run(
    ['handoff', 't-1', '--commit', 'src/app.ts', '-m', 'Review this partial greeting'],
    at,
  );
  expect(result.code, JSON.stringify(result)).toBe(0);
  expect(await r.git(['log', '-2', '--format=%s'], at)).toContain('Review this partial greeting');
  const resumed = await r.run(['take', 't-1']);
  expect(resumed.code, JSON.stringify(resumed)).toBe(0);
  expect(resumed.data.head).toBe(await r.git(['rev-parse', 'HEAD'], at));
  expect(resumed.data.claim.epoch).toBe(2);
  expect(resumed.data.stage).toBe('build');
  const printed = await r.run(['take', 't-1'], r.cwd, {}, false);
  expect(printed.stdout).toContain(`Verified HEAD ${resumed.data.head}; epoch 2`);
});

test('R73.F-H: cleanup publishes the local evidence-prune commit before removing the worktree', async () => {
  const s = await ready();
  await s.github({ rules: [{ match: [], code: 1, stderr: 'none of the git remotes are GitHub' }] });
  // Review evidence is deliberately pruned during integration, leaving a local-only commit.
  const evidence = '.adlc/evidence/t-1/notes.txt';
  const { mkdir } = await import('node:fs/promises');
  await mkdir(join(s.at, '.adlc/evidence/t-1'), { recursive: true });
  await writeFile(join(s.at, evidence), 'review evidence');
  await s.r.git(['add', '-f', evidence], s.at);
  await s.r.git(['commit', '-m', 'evidence'], s.at);
  await s.r.git(['push', 'origin', 'HEAD'], s.at);
  const landed = await s.run(['land', 't-1']);
  expect(landed.next.cmd, JSON.stringify(landed)).toBe('git push origin HEAD:main');
  await s.r.git(['push', 'origin', 'HEAD:main'], s.at);
  const head = await s.r.git(['rev-parse', 'HEAD'], s.at);
  expect(await s.r.git(['rev-parse', 'origin/adlc/t-1'], s.at)).not.toBe(head);
  const cleaned = await s.run(['env', 'down', 't-1', '--rm'], { at: s.r.cwd });
  expect(cleaned.code, JSON.stringify(cleaned)).toBe(0);
  expect(await s.r.git(['rev-parse', 'origin/adlc/t-1'])).toBe(head);
  expect(await stat(s.at).catch(() => null)).toBeNull();
  expect(cleaned.data.status.rows[0]).toMatchObject({ key: 't-1', state: 'done' });
});

test('R74.Q2-Q4: completed sessions report done and take never recreates their worktree', async () => {
  const s = await ready();
  await s.github(green);
  expect((await s.run(['land', 't-1'])).code).toBe(4);
  expect((await s.run(['approve', 't-1'])).code).toBe(0);
  expect((await s.run(['env', 'down', 't-1', '--rm'], { at: s.r.cwd })).code).toBe(0);
  await s.r.git(['merge', '--ff-only', 'origin/main']);
  // Even unexplained later history must not make an already-complete land demand repair.
  await writeFile(join(s.r.cwd, 'note.txt'), 'later note');
  await s.r.commit(s.r.cwd);
  const advance = await s.run(['advance', 't-1'], { at: s.r.cwd });
  expect(advance.data.state).toBe('done');
  const land = await s.run(['land', 't-1'], { at: s.r.cwd });
  expect(land.code, JSON.stringify(land)).toBe(0);
  expect(land.data.state).toBe('done');
  const take = await s.run(['take', 't-1'], { at: s.r.cwd });
  expect(take.problems[0]?.id).toBe('take.terminal');
  expect(await stat(s.at).catch(() => null)).toBeNull();
});

test('R74.Q7: successful proof outside build returns the current stage card', async () => {
  const r = await repo(),
    at = await started(r);
  const proof = await r.run(['proof', 't-1', 'unit'], at);
  expect(proof.code).toBe(0);
  expect(proof.next.cmd).toBe('adlc next t-1 --card');
  expect(proof.next.why).toContain('office-hours');
  const build = await repo(),
    building = await toStage(build, 'build');
  expect((await build.run(['proof', 't-1', 'unit'], building)).next.cmd).toBe('adlc advance t-1');
});

test('R74.Q9: an unstarted triage ticket can be dropped without creating a session', async () => {
  const r = await repo();
  expect((await r.run(['ticket', 'new', 'Untriaged'])).code).toBe(0);
  const result = await r.run(['drop', 't-1', '--reason', 'Duplicate']);
  expect(result.code, JSON.stringify(result)).toBe(0);
  const ticket = await r.run(['ticket', 'show', 't-1']);
  expect(ticket.data.status).toBe('dropped');
  expect(ticket.data.body).toContain('Reason: Duplicate');
  expect(await r.git(['branch', '-a'])).not.toContain('adlc/t-1');
});

test('R74.Q10: empty next and ready lead to intake instead of each other', async () => {
  const r = await repo();
  for (const args of [['next'], ['status', '--ready']]) {
    const result = await r.run(args);
    expect(result.data.rows).toEqual([]);
    expect(result.next.cmd).toBe('adlc ticket new "First change"');
    expect(result.next.why).toContain('No claimable');
  }
});
