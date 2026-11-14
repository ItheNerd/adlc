import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { stringify } from 'yaml';
import { doctorChecks, commands as landCommands } from '../src/land.js';
import { repository } from '../src/git.js';
import { commands as setupCommands } from '../src/setup.js';
import { localRepo, git, hook } from './helpers/local.js';
import { keypair } from './helpers/approval.js';
import { installStubs, pathKey } from './helpers/stubs.js';
import { directPush, required, unattended } from '../src/tracker/github.js';
import { baseHistory } from '../src/approval.js';

test('R69.accident-guards: reported literal variants refuse and ordinary commands stay usable', async () => {
  const r = await localRepo();
  for (const command of [
    'git push origin HEAD:main; true',
    'git push origin HEAD:main&&true',
    '(git push origin HEAD:main)',
    'FOO=1 git push origin HEAD:main',
    'sudo git push origin HEAD:main',
    'command git push origin HEAD:main',
    'env FOO=1 git push origin HEAD:main',
    'git --git-dir=x push origin HEAD:main',
    'git -C x -c y=z push origin HEAD:main',
    'git push --quiet origin',
    'git push -o ci.skip origin',
    'git commit -nm "x"',
    'git commit -nmfoo',
    'git commit --amend -nm "x"',
    'gh api repos/o/r/git/refs/heads/main -X PATCH -f sha=abc',
    'gh api repos/o/r/git/refs --method POST -f ref=refs/heads/main',
    'cat prod.env',
    'cat .env2',
  ]) {
    const result = await hook(r.root, 'PreToolUse', { tool_name: 'Bash', tool_input: { command } });
    expect.soft(result.code, command + result.stderr).toBe(2);
  }
  for (const command of [
    'env FOO=1 npm test',
    'command -v gh',
    'git push origin HEAD:adlc/t-1',
    'git commit -m "handle -n flag"',
    'gh api repos/x/y/pulls/1',
    'printenv HOME',
    'printenv ADLC_AGENT',
    'env | grep ADLC_AGENT',
    'cat prod.env.example',
  ])
    expect
      .soft(
        (await hook(r.root, 'PreToolUse', { tool_name: 'Bash', tool_input: { command } })).code,
        command,
      )
      .toBe(0);
  expect(
    (
      await hook(r.root, 'PreToolUse', {
        tool_name: 'Bash',
        tool_input: { command: 'env | grep PATH' },
      })
    ).code,
  ).toBe(2);
});

test('R69.repair: a forged marker cannot authorize no-verify on a valid base', async () => {
  const r = await localRepo();
  await writeFile(
    join(r.root, 'adlc.yaml'),
    (await readFile(join(r.root, 'adlc.yaml'), 'utf8')) + '\n# forged repair\n',
  );
  await git(r.root, 'add', 'adlc.yaml');
  await mkdir(join(r.root, '.git/adlc'), { recursive: true });
  await writeFile(
    join(r.root, '.git/adlc/repair'),
    `${r.root}\n${await git(r.root, 'rev-parse', 'HEAD', 'origin/HEAD')}\n${await git(r.root, 'write-tree')}`,
  );
  expect(
    (
      await hook(r.root, 'PreToolUse', {
        tool_name: 'Bash',
        tool_input: { command: 'git commit --no-verify' },
      })
    ).code,
  ).toBe(2);
  expect((await hook(r.root, 'pre-commit')).code).toBe(0); // Human ordinary commit still works.
});

async function signedBase() {
  const human = await keypair();
  const r = await localRepo((c) => {
    c.human = { unsigned: false, gates: ['merge'], key: human.key };
    c.approval_repository = 'r69-test';
    c.protect.paths.push('.adlc/allowed_signers');
  });
  await mkdir(join(r.root, '.adlc'), { recursive: true });
  await writeFile(join(r.root, '.adlc/allowed_signers'), human.allowed);
  const anchor = await r.commit('bootstrap signers');
  await baseHistory(await repository(r.root), true);
  const sign = async (head: string, base: string) => {
    const tree = await git(r.root, 'rev-parse', `${head}^{tree}`),
      name = `adlc/merge/${tree}`;
    await git(
      r.root,
      '-c',
      'gpg.format=ssh',
      '-c',
      `user.signingKey=${human.key}`,
      'tag',
      '-s',
      '-f',
      '-m',
      JSON.stringify(['adlc-approval-v1', 'r69-test', '', 'merge', base, tree, '', '', '']),
      name,
      head,
    );
    await git(r.root, 'update-ref', `refs/adlc-approvals/${name}`, `refs/tags/${name}`);
  };
  return { ...r, sign, anchor };
}

test('R69.history: land and base CI reject direct advances even behind a later signed merge', async () => {
  const r = await signedBase();
  const ci = () => doctorChecks.ci[0]!(repositoryFor(), r.config);
  let current = await repository(r.root);
  const repositoryFor = () => current;
  await git(r.worktree, 'merge', '--ff-only', 'main');
  await writeFile(join(r.worktree, 'src/app.ts'), 'signed product\n');
  const candidate = await r.commit('candidate', r.worktree);
  await r.sign(candidate, r.anchor);
  current = await repository(r.worktree);
  await expect(ci()).resolves.toBeUndefined();
  await git(r.root, 'merge', '--squash', 'adlc/t-1');
  const merged = await r.commit('signed squash');
  current = await repository(r.root);
  await expect(ci()).resolves.toBeUndefined();
  await writeFile(join(r.root, 'rogue'), 'direct base push\n');
  const rogue = await r.commit('direct write');
  current = await repository(r.root);
  await expect(ci()).rejects.toMatchObject({
    id: 'ci.approval',
    message: expect.stringContaining('base history'),
  });
  const land = landCommands.find((c) => c.name === 'land')!;
  await expect(
    land.run!({
      git: current,
      config: r.config,
      doc: { meta: { key: 't-1' } } as never,
      values: {},
      key: 't-1',
      rest: [],
    } as never),
  ).rejects.toMatchObject({ id: 'ci.approval' });
  await writeFile(join(r.root, 'later'), 'signed later\n');
  const later = await r.commit('later approval');
  await r.sign(later, rogue);
  current = await repository(r.root);
  await expect(ci()).rejects.toMatchObject({
    id: 'ci.approval',
    message: expect.stringContaining(merged),
  });
});

test('R69.protected: unsigned mode and forged repairs cannot waive policy tree signatures', async () => {
  const r = await localRepo();
  await writeFile(
    join(r.worktree, 'adlc.yaml'),
    (await readFile(join(r.worktree, 'adlc.yaml'), 'utf8')) + '\n# unsigned policy edit\n',
  );
  await r.commit('policy edit', r.worktree);
  await expect(doctorChecks.ci[0]!(await repository(r.worktree), r.config)).rejects.toMatchObject({
    id: 'ci.approval',
  });
});

test('R69.bootstrap: trusting the initial policy does not authorize an empty PR candidate', async () => {
  const r = await signedBase();
  await expect(doctorChecks.ci[0]!(await repository(r.root), r.config)).rejects.toMatchObject({
    id: 'ci.approval',
  });
  await r.sign(r.anchor, r.anchor);
  await expect(doctorChecks.ci[0]!(await repository(r.root), r.config)).resolves.toBeUndefined();
});

test('R69.protected: signer rotation needs approval from the previous base signers', async () => {
  const r = await signedBase(),
    attacker = await keypair();
  await git(r.worktree, 'merge', '--ff-only', 'main');
  await writeFile(join(r.worktree, '.adlc/allowed_signers'), attacker.allowed);
  const head = await r.commit('rotate signers', r.worktree);
  await expect(doctorChecks.ci[0]!(await repository(r.worktree), r.config)).rejects.toMatchObject({
    id: 'ci.approval',
  });
  await r.sign(head, r.anchor);
  await expect(
    doctorChecks.ci[0]!(await repository(r.worktree), r.config),
  ).resolves.toBeUndefined();
});

test('R69.host: classic and ruleset PR requirements reject bypass actors and missing witness', async () => {
  const r = await localRepo(),
    stubs = await installStubs(r.dir),
    prior = process.env[pathKey];
  process.env[pathKey] = stubs.path();
  const classic = {
    enforce_admins: { enabled: true },
    required_pull_request_reviews: {
      bypass_pull_request_allowances: { users: [], teams: [], apps: [] },
    },
  };
  const check = async () => directPush(await repository(r.root), ['adlc'], ['adlc']);
  try {
    await stubs.script('gh', { protection: classic });
    await expect(check()).resolves.toBeUndefined();
    for (const protection of [
      { ...classic, enforce_admins: { enabled: false } },
      {
        ...classic,
        required_pull_request_reviews: {
          bypass_pull_request_allowances: { users: [{ id: 1 }], teams: [], apps: [] },
        },
      },
    ]) {
      await stubs.script('gh', { protection });
      await expect(check()).rejects.toMatchObject({ id: 'land.unprotected' });
    }
    for (const [bypass_actors, enforcement] of [
      [[], 'active'],
      [[{ actor_id: 1 }], 'active'],
      [[], 'evaluate'],
    ] as const) {
      await stubs.script('gh', {
        protection: null,
        api: {
          'repos/acme/widgets/rules/branches/main': [{ type: 'pull_request', ruleset_id: 69 }],
          'repos/acme/widgets/rulesets/69': { enforcement, bypass_actors },
        },
      });
      if (!bypass_actors.length && enforcement === 'active')
        await expect(check()).resolves.toBeUndefined();
      else await expect(check()).rejects.toMatchObject({ id: 'land.unprotected' });
    }
    await expect(directPush(await repository(r.root), ['project'], ['adlc'])).rejects.toMatchObject(
      { id: 'land.unprotected' },
    );
  } finally {
    process.env[pathKey] = prior;
  }
});

test('R69.host: a ruleset-only repository supplies required checks and strict signed workflow protection', async () => {
  const r = await localRepo(),
    stubs = await installStubs(r.dir),
    prior = process.env[pathKey];
  process.env[pathKey] = stubs.path();
  try {
    await stubs.script('gh', {
      protection: null,
      api: {
        'repos/acme/widgets/rules/branches/main': [
          { type: 'pull_request', ruleset_id: 69 },
          {
            type: 'required_status_checks',
            ruleset_id: 69,
            parameters: {
              required_status_checks: [{ context: 'adlc' }],
              strict_required_status_checks_policy: true,
            },
          },
          {
            type: 'workflows',
            ruleset_id: 69,
            parameters: {
              workflows: [
                { path: '.github/workflows/adlc.yml', repository_id: 123, ref: 'refs/heads/main' },
              ],
            },
          },
        ],
        'repos/acme/widgets/rulesets/69': { enforcement: 'active', bypass_actors: [] },
      },
    });
    const host = await repository(r.root);
    expect(await required(host)).toEqual(['adlc']);
    await expect(directPush(host, ['adlc'], ['adlc'])).resolves.toBeUndefined();
    await expect(unattended(host, ['adlc'], ['adlc'], false)).resolves.toBeUndefined();
  } finally {
    process.env[pathKey] = prior;
  }
});

test('R69.host: a missing ruleset source is unknown because its bypass list cannot be read', async () => {
  const r = await localRepo(),
    stubs = await installStubs(r.dir),
    prior = process.env[pathKey];
  process.env[pathKey] = stubs.path();
  try {
    await stubs.script('gh', {
      protection: null,
      api: { 'repos/acme/widgets/rules/branches/main': [{ type: 'pull_request' }] },
    });
    await expect(directPush(await repository(r.root), ['adlc'], ['adlc'])).rejects.toMatchObject({
      id: 'land.protection-unreadable',
      message: expect.stringContaining('source'),
    });
  } finally {
    process.env[pathKey] = prior;
  }
});

test('R74.doctor: a non-hosted origin names the local-only enforcement warning', async () => {
  const r = await localRepo(),
    stubs = await installStubs(r.dir),
    prior = process.env[pathKey];
  process.env[pathKey] = stubs.path();
  try {
    await stubs.script('gh', {
      rules: [{ match: ['repo', 'view'], code: 1, stderr: 'none of the git remotes are GitHub' }],
    });
    const doctor = setupCommands(doctorChecks).find((c) => c.name === 'doctor')!;
    const result = await doctor.bootstrap!({ cwd: r.root, key: '', rest: [], values: {} });
    expect((result.data as { rows: unknown[] }).rows).toContainEqual(
      expect.objectContaining({ state: 'warning', detail: 'enforcement is local only' }),
    );
    expect(
      (result.data as { rows: { detail: string }[] }).rows.some((r) =>
        r.detail.includes('GitHub checks skipped'),
      ),
    ).toBe(false);
  } finally {
    process.env[pathKey] = prior;
  }
});

test('R69.doctor: absent protection fails; unreadable protection is unknown with its reason', async () => {
  const r = await localRepo(),
    stubs = await installStubs(r.dir),
    prior = process.env[pathKey];
  await mkdir(join(r.root, '.github/workflows'), { recursive: true });
  await writeFile(
    join(r.root, '.github/workflows/adlc.yml'),
    await readFile('templates/ci.yml', 'utf8'),
  );
  r.config.protect.paths.push('.github/workflows/**');
  await writeFile(join(r.root, 'adlc.yaml'), stringify(r.config));
  await r.commit('base witness');
  process.env[pathKey] = stubs.path();
  const doctor = setupCommands(doctorChecks).find((c) => c.name === 'doctor')!;
  try {
    for (const [protection, rules, state] of [
      [null, [], 'gap'],
      [{ required_status_checks: { contexts: ['adlc'] } }, [], 'gap'],
      [null, [{ match: ['api'], code: 1, stderr: 'HTTP 403: cannot read protection' }], 'unknown'],
    ] as const) {
      await stubs.script('gh', {
        protection,
        rules: rules.map((r) => ({ ...r, match: [...r.match] })),
      });
      const result = await doctor.bootstrap!({ cwd: r.root, key: '', rest: [], values: {} });
      expect((result.data as { rows: unknown[] }).rows).toContainEqual(
        expect.objectContaining({
          state,
          detail: expect.stringMatching(
            state === 'unknown' ? /403.*cannot read protection/ : /direct push/i,
          ),
        }),
      );
      expect(result.code).not.toBe(0);
    }
  } finally {
    process.env[pathKey] = prior;
  }
});
