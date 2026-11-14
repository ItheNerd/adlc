import { mkdir, readFile, writeFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { beforeAll, expect, test } from 'vite-plus/test';
import { repo, restore, started, built, briefText } from './helpers/repo.js';
import { keypair } from './helpers/approval.js';
import { once, setupTimeout } from './helpers/cli.js';
import { installStubs, pathKey } from './helpers/stubs.js';
import { hook, localRepo } from './helpers/local.js';
import { baseHistory } from '../src/approval.js';
import { repository } from '../src/git.js';
import { proc } from '../src/proc.js';
import { hash } from '../src/session.js';

const body =
  '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- `src/app.ts` exports `hello`';
const review = {
  findings: [],
  ac_confirmed: [
    { ac: 'AC1', cite: 'src/app.ts:1' },
    { ac: 'AC2', cite: 'src/app.ts:1' },
  ],
};
const saved = () =>
  once('r76-build', async () => {
    const r = await repo({
      unit: {
        run: [
          process.execPath,
          '-e',
          `if(!require('node:fs').readFileSync('src/app.ts','utf8').includes('hello')) process.exit(1)`,
        ],
      },
    });
    const human = await keypair('r76-human');
    r.config.human = { unsigned: false, gates: ['merge'], key: human.key };
    r.config.approval_repository = 'r76-test';
    r.config.protect.paths.push('.adlc/allowed_signers');
    await mkdir(join(r.cwd, '.adlc'), { recursive: true });
    await writeFile(join(r.cwd, '.adlc/allowed_signers'), human.allowed);
    await writeFile(join(r.cwd, 'adlc.yaml'), stringify(r.config));
    await r.commit(r.cwd, 'signed policy');
    await baseHistory(await repository(r.cwd), true);
    const at = await started(r);
    expect(
      (
        await r.submit(
          't-1',
          {
            brief: briefText.replace('Size:', 'AC2: `src/app.ts` keeps the greeting export\nSize:'),
          },
          at,
        )
      ).code,
    ).toBe(4);
    expect((await r.run(['approve', 't-1'], at, human.env)).code).toBe(0);
    await mkdir(join(at, 'openspec/changes/t-1'), { recursive: true });
    await writeFile(
      join(at, 'openspec/changes/t-1/tasks.md'),
      '- [ ] T1 Greeting [AC1] [AC2] (check: unit)\n',
    );
    await r.commit(at, 'plan');
    expect(
      (
        await r.submit(
          't-1',
          {
            evidence: 'E1 | Source | src/app.ts:1 | verified',
            decisions: 'D1 (fact) Q: Entry? A: app. by: agent cite: E1',
            scope: ['src/**', 'test/**'],
          },
          at,
        )
      ).code,
    ).toBe(0);
    return { dir: r.dir, human };
  });
beforeAll(async () => void (await saved()), setupTimeout(180_000));
async function fixture() {
  const snapshot = await saved(),
    r = await repo();
  await restore(snapshot.dir, r.dir);
  const at = join(r.dir, 'worktrees/t-1');
  const stubs = await installStubs(join(r.dir, 'stubs'));
  await stubs.script('gh', {
    rules: [{ match: [], code: 1, stderr: 'none of the git remotes are GitHub' }],
  });
  const run = r.run;
  r.run = (args, cwd, env, json) =>
    run(args, cwd, { [pathKey]: stubs.path(), ...snapshot.human.env, ...env }, json);
  const cleanReview = async (cwd = at) => {
    const input = join(r.dir, 'review.yaml');
    await writeFile(input, stringify(review));
    return r.run(['review', 't-1', '--stage', 'code', '--input', input], cwd);
  };
  return { r, at, cleanReview };
}

test('R76.F-O: two-clone handoff lands non-hosted without another human stop', async () => {
  const { r, at, cleanReview } = await fixture();
  await writeFile(join(at, 'src/app.ts'), 'export const greeting = "partial";\n');
  expect(
    (await r.run(['handoff', 't-1', '--commit', 'src/app.ts', '-m', 'Finish greeting'], at)).code,
  ).toBe(0);
  const clone = join(r.dir, 'machine-b/clone');
  await r.git(['clone', r.bare, clone]);
  await r.git(['config', 'user.name', 'Machine B'], clone);
  await r.git(['config', 'user.email', 'b@example.invalid'], clone);
  await expect(baseHistory(await repository(clone))).rejects.toMatchObject({
    id: 'ci.approval',
    message: expect.stringContaining('Missing local trust anchor'),
  });
  await baseHistory(await repository(clone), true);
  const taken = await r.run(['take', 't-1'], clone);
  expect(taken.code, JSON.stringify(taken)).toBe(0);
  expect(taken.data.claim.epoch).toBe(2);
  const b = taken.data.worktree;
  expect((await r.run(['advance', 't-1'], at)).problems[0]?.id).toBe('claim.held');
  expect((await built(r, b)).code).toBe(0);
  expect((await r.run(['advance', 't-1'], b)).code).toBe(0);
  expect((await cleanReview(b)).code).toBe(0);
  const land = await r.run(['land', 't-1', '--rm'], b);
  expect(land.code, JSON.stringify(land)).toBe(0);
  expect(land.next.cmd).toBe('adlc status --ready');
  expect(await stat(b).catch(() => null)).toBeNull();
  expect(await r.git(['rev-parse', 'adlc/t-1'], clone)).toBe(
    await r.git(['rev-parse', 'main'], r.bare),
  );
  await r.git(['merge', '--ff-only', 'origin/main'], clone);
  const ci = await r.run(['doctor', '--ci'], clone);
  expect(ci.code, JSON.stringify(ci)).toBe(0);
  expect((await r.run(['status', 't-1'], clone)).data.rows[0].state).toBe('done');
});

test('R77.F-S: a foreign clone cannot take a forged release or replace its token hash', async () => {
  for (const replace of [false, true]) {
    const { r, at } = await fixture();
    if (replace)
      await r.session(at, (d) => {
        d.meta.claim.token_hash = hash('attacker-release');
      });
    await r.session(at, (d) => {
      d.meta.claim.holder = null;
      if (replace) d.meta.claim.release = 'attacker-release';
    });
    const clone = join(r.dir, 'thief/clone');
    await r.git(['clone', r.bare, clone]);
    await r.git(['config', 'user.name', 'Thief'], clone);
    await r.git(['config', 'user.email', 'thief@example.invalid'], clone);
    const before = await r.git(['rev-parse', 'origin/adlc/t-1'], clone);
    const result = await r.run(['take', 't-1'], clone, { ADLC_AGENT: '1' });
    expect.soft(result.problems[0]?.id, JSON.stringify(result)).toBe('ci.approval');
    expect.soft(await r.git(['rev-parse', 'adlc/t-1'], r.bare)).toBe(before);
    if (!replace) {
      const overlap = await r.run(
        [
          'ticket',
          'new',
          'Overlap',
          '--size',
          'xs',
          '--files',
          'src/**',
          '--body',
          body,
          '--start',
        ],
        clone,
        { ADLC_AGENT: '1' },
      );
      expect.soft(overlap.problems[0]?.id, JSON.stringify(overlap)).toBe('ci.approval');
    }
  }
});

test('R77.F-R2: agent doctor cannot bootstrap a missing anchor; human fix can', async () => {
  const { r, at } = await fixture();
  await r.git(['config', '--local', '--unset', 'adlc.trustAnchor']);
  const agent = await r.run(['doctor', '--fix'], at, { ADLC_AGENT: '1' });
  expect(
    (await proc(['git', 'config', '--local', '--get', 'adlc.trustAnchor'], { cwd: at })).code,
  ).toBe(1);
  expect(agent.code, JSON.stringify(agent)).toBe(3);
  expect(JSON.stringify(agent)).toContain('human');
  await r.run(['doctor', '--fix'], at);
  expect(await r.git(['config', '--local', '--get', 'adlc.trustAnchor'])).toBe(
    await r.git(['rev-parse', 'origin/main']),
  );
});

test('R76.F-Q.coverage: empty and partial AC confirmations cannot produce a clean code review', async () => {
  const { r, at, cleanReview } = await fixture();
  expect((await built(r, at)).code).toBe(0);
  expect((await r.run(['advance', 't-1'], at)).code).toBe(0);
  const input = join(r.dir, 'empty.yaml');
  for (const ac_confirmed of [[], [review.ac_confirmed[0]]]) {
    await writeFile(input, stringify({ findings: [], ac_confirmed }));
    const empty = await r.run(['review', 't-1', '--stage', 'code', '--input', input], at);
    expect(empty.problems[0]?.id, JSON.stringify(empty)).toBe('review.ac');
  }
  expect((await cleanReview()).code).toBe(0);
});

test('R76.F-Q.proof: rewritten proof and fresh clean review cannot sign failing merge content', async () => {
  const { r, at, cleanReview } = await fixture();
  expect((await built(r, at)).code).toBe(0);
  expect((await r.run(['advance', 't-1'], at)).code).toBe(0);
  expect((await cleanReview()).code).toBe(0);
  await writeFile(join(at, 'src/app.ts'), 'export const greeting = "BROKEN";\n');
  await r.commit(at, 'break product');
  const broken = await r.git(['rev-parse', 'HEAD'], at);
  await r.session(at, (d) => {
    d.meta.proof.unit!.sha = broken;
  });
  expect((await cleanReview()).code).toBe(0);
  const tags = await r.git(['ls-remote', '--tags', 'origin'], at);
  const base = await r.git(['rev-parse', 'origin/main'], at);
  const land = await r.run(['land', 't-1'], at);
  expect(land.problems[0]?.id, JSON.stringify(land)).toBe('proof.stale');
  expect(await r.git(['ls-remote', '--tags', 'origin'], at)).toBe(tags);
  expect(await r.git(['rev-parse', 'origin/main'], at)).toBe(base);
  expect((await r.session(at)).meta.proof.unit!.exit).toBe(1);
});

test('R76.F-P: narrow admission cannot widen plan into a live session', async () => {
  const r = await repo(),
    at = await started(r);
  expect((await r.run(['ticket', 'edit', 't-1', '--files', 'src/**'])).code).toBe(0);
  expect(
    (await r.run(['ticket', 'new', 'Other', '--size', 'xs', '--files', 'other/**', '--body', body]))
      .code,
  ).toBe(0);
  const second = await r.run(['start', 't-2']);
  expect(second.code, JSON.stringify(second)).toBe(0);
  const b = second.data.worktree;
  expect((await r.submit('t-2', { brief: briefText }, b)).code).toBe(4);
  expect((await r.run(['approve', 't-2'], b)).code).toBe(0);
  await mkdir(join(b, 'openspec/changes/t-2'), { recursive: true });
  await writeFile(join(b, 'openspec/changes/t-2/tasks.md'), '- [ ] T1 Work [AC1] (check: unit)\n');
  await r.commit(b);
  const payload = {
    evidence: 'E1 | Source | src/app.ts:1 | verified',
    decisions: 'D1 (fact) Q: Entry? A: app. by: agent cite: E1',
    scope: ['src/**'],
  };
  const widened = await r.submit('t-2', payload, b);
  expect(widened.problems[0]?.id, JSON.stringify(widened)).toBe('start.admission');
  expect(widened.next.why).toContain('t-1');
  const unbounded = await r.submit('t-2', { scope: ['unrelated/**'] }, b);
  expect(unbounded.problems[0]?.id, JSON.stringify(unbounded)).toBe('start.admission');
  expect(unbounded.next.why).toContain('exceeds ticket files');
  expect((await r.submit('t-2', { scope: ['other/**'] }, b)).code).toBe(0);
  expect(at).toBeTruthy();
});

test('R76.F-R: doctor fix pins local authority and refuses orphan replacement in doctor, land and CI', async () => {
  const { r, at } = await fixture();
  await r.git(['config', '--local', '--unset', 'adlc.trustAnchor']);
  await r.run(['doctor', '--fix'], at);
  const anchor = await r.git(['config', '--local', '--get', 'adlc.trustAnchor']);
  expect.soft(anchor.trim()).toBe(await r.git(['rev-parse', 'origin/main'], at));
  const attacker = await keypair('attacker');
  await r.git(['checkout', '--orphan', 'evil'], r.cwd);
  await writeFile(join(r.cwd, '.adlc/allowed_signers'), attacker.allowed);
  const config = parse(await readFile(join(r.cwd, 'adlc.yaml'), 'utf8'));
  config.human.key = attacker.key;
  await writeFile(join(r.cwd, 'adlc.yaml'), stringify(config));
  await mkdir(join(r.cwd, '.adlc/sessions'), { recursive: true });
  await writeFile(
    join(r.cwd, '.adlc/sessions/t-1.md'),
    await readFile(join(at, '.adlc/sessions/t-1.md')),
  );
  await r.commit(r.cwd, 'attacker root');
  await r.git(['push', '--force', 'origin', 'evil:main']);
  const root = await r.git(['rev-parse', 'HEAD']),
    tree = await r.git(['rev-parse', 'HEAD^{tree}']);
  const tag = `adlc/merge/${tree}`;
  const signed = await proc(
    [
      'git',
      '-c',
      'gpg.format=ssh',
      '-c',
      'gpg.ssh.program=ssh-keygen',
      '-c',
      `user.signingKey=${attacker.key}`,
      'tag',
      '-s',
      '-m',
      JSON.stringify([
        'adlc-approval-v1',
        config.approval_repository,
        '',
        'merge',
        root,
        tree,
        '',
        '',
        '',
      ]),
      tag,
      root,
    ],
    { cwd: r.cwd, env: attacker.env },
  );
  expect(signed.code, signed.stderr).toBe(0);
  await r.git(['push', 'origin', `refs/tags/${tag}`]);
  for (const args of [['doctor'], ['doctor', '--ci'], ['doctor', '--fix'], ['land', 't-1']]) {
    const result = await r.run(args, args[0] === 'land' ? at : r.cwd);
    expect.soft(result.code, JSON.stringify(result)).toBe(3);
    expect.soft(JSON.stringify(result)).toContain('trust anchor');
  }
  expect(await r.git(['config', '--local', '--get', 'adlc.trustAnchor'])).toBe(anchor);
  await expect(baseHistory(await repository(r.cwd))).rejects.toMatchObject({ id: 'ci.approval' });
});

test('R76.F-P.override: a signed human overlap override remains valid at the plan gate', async () => {
  const { r } = await fixture();
  expect(
    (await r.run(['ticket', 'new', 'Overlap', '--size', 'xs', '--files', 'src/**', '--body', body]))
      .code,
  ).toBe(0);
  const start = await r.run(['start', 't-2', '--allow-overlap']);
  expect(start.code, JSON.stringify(start)).toBe(0);
  const at = start.data.worktree;
  expect((await r.submit('t-2', { brief: briefText }, at)).code).toBe(4);
  expect((await r.run(['approve', 't-2'], at)).code).toBe(0);
  await mkdir(join(at, 'openspec/changes/t-2'), { recursive: true });
  await writeFile(join(at, 'openspec/changes/t-2/tasks.md'), '- [ ] T1 Work [AC1] (check: unit)\n');
  await r.commit(at);
  const plan = await r.submit(
    't-2',
    {
      evidence: 'E1 | Source | src/app.ts:1 | verified',
      decisions: 'D1 (fact) Q: Entry? A: app. by: agent cite: E1',
      scope: ['src/**'],
    },
    at,
  );
  expect(plan.code, JSON.stringify(plan)).toBe(0);
  expect(plan.data.stage).toBe('build');
});

test('R76.F-R.CI-template: a fresh witness takes its anchor from owner-managed state', async () => {
  const workflow = await readFile('templates/ci.yml', 'utf8');
  expect(workflow).toContain('ADLC_TRUST_ANCHOR: ${{ vars.ADLC_TRUST_ANCHOR }}');
  expect(workflow).toContain('config --local adlc.trustAnchor "$ADLC_TRUST_ANCHOR"');
  expect(workflow).not.toContain('doctor --fix');
});

test('R76.F-M: new --start preserves GUI check as a UI AC at the Brief approval stop', async () => {
  const r = await repo();
  const result = await r.run([
    'ticket',
    'new',
    'GUI',
    '--size',
    'xs',
    '--body',
    body + '\n- GUI check: `greeting` is visible',
    '--start',
  ]);
  expect(result.code, JSON.stringify(result)).toBe(4);
  const doc = await r.session(result.data.worktree);
  expect(doc.body).toContain('AC2: [ui] [V2] GUI check: `greeting` is visible');
});

test('R76.hooks: find -delete, node -e and npx rimraf are denied through wrappers', async () => {
  const r = await localRepo();
  for (const command of [
    'find ../sentinel -type f -delete',
    `node -e "require('node:fs').rmSync('../sentinel',{recursive:true,force:true})"`,
    'npx rimraf ../sentinel',
  ])
    for (const wrap of [
      (s: string) => s,
      (s: string) => `cmd /c ${s}`,
      (s: string) => `bash -c '${s}'`,
      (s: string) => `sh -c '${s}'`,
      (s: string) => `pwsh -c '${s}'`,
      (s: string) => `env X=1 ${s}`,
      (s: string) => `sudo -n ${s}`,
    ])
      expect
        .soft(
          (
            await hook(r.root, 'PreToolUse', {
              tool_name: 'Bash',
              tool_input: { command: wrap(command) },
            })
          ).code,
          wrap(command),
        )
        .toBe(2);
  expect(
    (
      await hook(r.root, 'PreToolUse', {
        tool_name: 'Bash',
        tool_input: { command: 'node --test' },
      })
    ).code,
  ).toBe(0);
});
