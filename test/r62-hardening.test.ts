import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { expect, test } from 'vite-plus/test';
import { parse } from 'yaml';
import { join } from 'node:path';
import { checkSigning, approval } from '../src/approval.js';
import { proc } from '../src/proc.js';
import { repository } from '../src/git.js';
import { keypair } from './helpers/approval.js';
import { unattended } from '../src/tracker/github.js';
import { localRepo, git } from './helpers/local.js';
import { commands } from '../src/setup.js';
import { refusal } from '../src/contracts.js';
import { doctorChecks } from '../src/land.js';
import { installStubs, pathKey } from './helpers/stubs.js';

test('R62-A.retarget-template: edited PRs reverify the current base policy', async () => {
  const text = await readFile('templates/ci.yml', 'utf8');
  const flow = parse(text);
  expect(flow.on.pull_request_target.types).toContain('edited');
  expect(text).toContain('origin/$GITHUB_BASE_REF:adlc.yaml');
  expect(text).toContain('+refs/heads/$GITHUB_BASE_REF:refs/remotes/origin/$GITHUB_BASE_REF');
});

test('R62-A.workflow-binding: a same-named check cannot authorize signed agent merge', async () => {
  const r = await localRepo(),
    stubs = await installStubs(r.dir);
  const prior = process.env[pathKey];
  process.env[pathKey] = stubs.path();
  const { repository } = await import('../src/git.js');
  const git = await repository(r.root);
  r.config.human.unsigned = false;
  r.config.protect.paths = ['.github/workflows/**'];
  const workflow = {
    path: '.github/workflows/adlc.yml',
    repository_id: 123,
    ref: 'refs/heads/main',
  };
  try {
    for (const workflows of [
      [],
      [{ ...workflow, repository_id: 666 }],
      [{ ...workflow, ref: 'refs/heads/evil' }],
      [{ ...workflow, path: '.github/workflows/evil.yml' }],
      [workflow],
    ]) {
      await stubs.script('gh', {
        api: {
          'repos/acme/widgets/rules/branches/main': [
            { type: 'workflows', ruleset_id: 69, parameters: { workflows } },
          ],
          'repos/acme/widgets/rulesets/69': { enforcement: 'active', bypass_actors: [] },
        },
        protection: {
          required_status_checks: { strict: true, contexts: ['adlc'] },
          enforce_admins: { enabled: true },
          required_pull_request_reviews: {},
        },
      });
      const call = unattended(git, ['adlc'], ['adlc'], false);
      if (workflows[0] === workflow) await expect(call).resolves.toBeUndefined();
      else await expect(call).rejects.toMatchObject({ id: 'land.agent-merge' });
    }
    await mkdir(join(r.root, '.github/workflows'), { recursive: true });
    const flow = await readFile('templates/ci.yml', 'utf8');
    for (const path of ['adlc.yml', 'other.yml']) {
      await writeFile(
        join(r.root, '.github/workflows', path),
        path === 'adlc.yml' ? flow.replace(', edited', '') : flow,
      );
    }
    await r.commit('unbound witness or no retarget trigger');
    await expect(doctorChecks.local[0]!(await repository(r.root), r.config)).rejects.toMatchObject({
      id: 'doctor.pr-workflow',
    });
    await writeFile(join(r.root, '.github/workflows/adlc.yml'), flow);
    await r.commit('current base witness');
    await expect(
      doctorChecks.local[0]!(await repository(r.root), r.config),
    ).resolves.toBeUndefined();
    r.config.land.ci = ['adlc', 'ci'];
    await writeFile(
      join(r.root, '.github/workflows/other.yml'),
      'on: pull_request\njobs:\n  ci:\n    steps:\n      - run: npm test\n',
    );
    await r.commit('project checks stay in their own workflow');
    await expect(
      doctorChecks.local[0]!(await repository(r.root), r.config),
    ).resolves.toBeUndefined();
    await stubs.script('gh', {
      rules: [
        {
          match: ['api', 'repos/{owner}/{repo}/rules/branches/main'],
          code: 1,
          stderr: 'HTTP 403: rules unavailable',
        },
      ],
      protection: { required_status_checks: { strict: true, contexts: ['adlc'] } },
    });
    await expect(unattended(git, ['adlc'], ['adlc'], false)).rejects.toMatchObject({
      id: 'land.protection-unreadable',
      message: expect.stringContaining('rules'),
    });
  } finally {
    process.env[pathKey] = prior;
  }
});

test('R62-A.doctor-warning: unreadable workflow binding is stated precisely', async () => {
  const r = await localRepo();
  const doctor = commands({
    local: [
      async () => {
        throw refusal(
          'land.protection-unreadable',
          'gh browse --settings',
          'Cannot read required-workflow binding: HTTP 403',
        );
      },
    ],
    ci: [],
  }).find((c) => c.name === 'doctor')!;
  const result = await doctor.bootstrap!({ cwd: r.root, key: '', rest: [], values: {} });
  expect((result.data as { rows: unknown[] }).rows).toContainEqual(
    expect.objectContaining({
      state: 'unknown',
      detail: expect.stringContaining('Cannot read required-workflow binding: HTTP 403'),
    }),
  );
});

test.concurrent('R62.doctor: test verification leaves the repository object database intact', async () => {
  const human = await keypair('doctor-test-secret');
  const r = await localRepo((c) => {
    c.human = { gates: ['merge'], key: human.key, unsigned: false };
    c.approval_repository = 'doctor-probe';
    c.protect.paths.push('.adlc/allowed_signers');
  });
  await mkdir(join(r.root, '.adlc'), { recursive: true });
  await writeFile(join(r.root, '.adlc/allowed_signers'), human.allowed);
  await r.commit('add a human');
  const unencrypted = await keypair();
  for (const [key, detail, next] of [
    [unencrypted.key, 'no passphrase', 'ssh-keygen -p'],
    [join(r.dir, 'missing-key'), 'missing', 'ssh-keygen -t'],
  ]) {
    await expect(
      checkSigning(await repository(r.root), { ...r.config, human: { ...r.config.human, key } }),
    ).rejects.toMatchObject({
      id: 'ci.approval',
      message: expect.stringContaining(detail!),
      cmd: expect.stringContaining(next!),
    });
    await expect(
      checkSigning(
        await repository(r.root),
        { ...r.config, human: { ...r.config.human, key } },
        true,
      ),
    ).resolves.toBeUndefined(); // Agent machines need published policy, not the human private file.
  }
  await checkSigning(await repository(r.root), r.config);
  const checked = await proc(['git', 'fsck', '--full'], { cwd: r.root });
  expect(checked.code, checked.stderr).toBe(0);
  expect(
    await checkSigning(await repository(r.root), {
      ...r.config,
      human: { ...r.config.human, unsigned: true },
    }),
  ).toContain('accident guard');
});

test('R62-S3.empty-diff: missing merge approval has plain detail and a runnable next', async () => {
  const human = await keypair();
  const r = await localRepo((c) => {
    c.human = { key: human.key, gates: ['merge'], unsigned: false };
    c.approval_repository = 'empty-diff';
    c.protect.paths.push('.adlc/allowed_signers');
  });
  await mkdir(join(r.root, '.adlc'), { recursive: true });
  await writeFile(join(r.root, '.adlc/allowed_signers'), human.allowed);
  await r.commit('signers');
  await expect(
    approval(await repository(r.root), r.config, null, 'HEAD', 'merge'),
  ).rejects.toMatchObject({
    id: 'ci.approval',
    cmd: 'adlc status',
    message: expect.stringContaining('No approval tag for this tree'),
  });
});

test('R62-S1.local-ci-fetches: poisoned tracking policy is replaced; offline verification refuses', async () => {
  const r = await localRepo(),
    origin = join(r.dir, 'origin.git');
  await git(r.dir, 'init', '--bare', '--initial-branch=main', origin);
  await git(r.root, 'remote', 'add', 'origin', origin);
  await git(r.root, 'push', 'origin', 'main');
  const trusted = await git(r.root, 'rev-parse', 'HEAD');
  await writeFile(join(r.root, 'poison'), 'local-only policy');
  await r.commit('poison local origin/main');
  const doctor = commands({ local: [], ci: [] }).find((c) => c.name === 'doctor')!;
  const context = { cwd: r.root, key: '', rest: [], values: { ci: true } };
  await doctor.bootstrap!(context);
  expect(await git(r.root, 'rev-parse', 'origin/main')).toBe(trusted);
  await git(r.root, 'remote', 'set-url', 'origin', join(r.dir, 'offline.git'));
  await expect(doctor.bootstrap!(context)).rejects.toMatchObject({
    id: 'publish.offline',
    code: 7,
  });
});
