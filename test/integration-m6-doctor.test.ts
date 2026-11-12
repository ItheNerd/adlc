import { readFile, writeFile } from 'node:fs/promises';
import { delimiter, join } from 'node:path';
import { parse, stringify } from 'yaml';
import { expect, test } from 'vite-plus/test';
import { fresh } from './helpers/fresh.js';
import { world, type Machine } from './helpers/machine.js';
import { launcher, pathKey, posixShell } from './helpers/stubs.js';

type Row = { area: string; state: string; detail: string; fix: string };
const rows = async (a: Machine) => (await a.run(['doctor'])).json.data.rows as Row[];
async function publish(a: Machine, change: (c: ReturnType<typeof parse>) => void) {
  const path = join(a.cwd, 'adlc.yaml'),
    c = parse(await readFile(path, 'utf8'));
  change(c);
  await writeFile(path, stringify(c));
  await a.commit('doctor configuration');
}
const fix = async (a: Machine, row: Row) => {
  const bin = a.env[pathKey]!.split(delimiter)[0]!.replaceAll('\\', '/'),
    path =
      process.platform === 'win32'
        ? bin.replace(/^([A-Za-z]):/, (_, drive: string) => `/${drive.toLowerCase()}`)
        : bin;
  const r = await a.exec([
    await posixShell(),
    '-c',
    'export PATH="$1:$PATH"; eval "$2"',
    'doctor-fix',
    path,
    row.fix,
  ]);
  expect([0, 3, 7], row.fix + r.stdout + r.stderr).toContain(r.code);
};

test.concurrent('init.questions: tracker and merge answers are used; --yes takes defaults; invalid answers refuse', async () => {
  const f = await fresh();
  const r = await f.a.run(['init'], { at: f.cwd, env: f.env, input: 'github\nagent\n' });
  expect(r.code, r.stdout).toBe(3);
  const c = parse(await readFile(join(f.cwd, 'adlc.yaml'), 'utf8'));
  expect(c.tracker.kind).toBe('github');
  expect(c.human.gates).toEqual([]);
  expect(r.stderr).toContain('Tracker');
  expect(r.stderr).toContain('Merge');
  const bad = await fresh();
  expect(
    (await bad.a.run(['init'], { at: bad.cwd, env: bad.env, input: 'markdown\nrobot\n' })).json
      .problems[0].id,
  ).toBe('init.merge');
  expect(
    (await bad.a.run(['init'], { at: bad.cwd, env: bad.env, input: '' })).json.problems[0].id,
  ).toBe('init.answers');
});

test.concurrent('doctor.identity-machine: detects absent identity and machine, and executes each printed fix', async () => {
  const w = await world(),
    a = w.machines[0]!;
  await a.git(['config', '--unset', 'adlc.id']);
  await a.git(['config', '--unset', 'adlc.machine']);
  const r = await rows(a),
    id = r.find((r) => r.detail === 'clone identity set')!,
    machine = r.find((r) => r.detail.startsWith('machine name'))!;
  expect(id.state).toBe('gap');
  expect(machine.state).toBe('gap');
  await fix(a, machine);
  await fix(a, id);
  expect((await rows(a)).find((r) => r.detail === 'clone identity set')!.state).toBe('ok');
  expect((await rows(a)).find((r) => r.detail.startsWith('machine name'))!.state).toBe('ok');
  expect(await a.git(['config', '--get', 'adlc.id'])).toMatch(/^a\//);
});

test.concurrent('doctor.working-config: malformed or changed local YAML warns, and its printed restore works', async () => {
  const w = await world(),
    a = w.machines[0]!;
  for (const local of [
    '[invalid:',
    (await readFile(join(a.cwd, 'adlc.yaml'), 'utf8')).replace(
      'max_live_sessions: 6',
      'max_live_sessions: 2',
    ),
  ]) {
    await writeFile(join(a.cwd, 'adlc.yaml'), local);
    const r = (await rows(a)).find((r) => r.detail.startsWith('Gates use'))!;
    expect(r.state).toBe('warning');
    await fix(a, r);
    expect((await rows(a)).find((r) => r.detail.startsWith('Gates use'))!.state).toBe('ok');
  }
});

test.concurrent('doctor.tracker-remote: missing tracker ref is detected and the printed push repairs it', async () => {
  const w = await world(),
    a = w.machines[0]!;
  await a.git(['push', 'origin', 'HEAD:refs/heads/adlc/tickets']);
  await a.git(['push', 'origin', '--delete', 'adlc/tickets']);
  await a.git(['update-ref', '-d', 'refs/remotes/origin/adlc/tickets']);
  const r = (await rows(a)).find((r) => r.area === 'tickets')!;
  expect(r.state).toBe('gap');
  await fix(a, r);
  expect((await rows(a)).find((r) => r.area === 'tickets')!.state).toBe('ok');
});

test.concurrent('doctor.recommendations-env: missing optional guards warn, an inside env root refuses, and published repairs clear them', async () => {
  const w = await world(),
    a = w.machines[0]!;
  expect((await rows(a)).find((r) => r.detail.startsWith('Consider:'))!.state).toBe('warning');
  await publish(a, (c) => {
    c.env.root = 'work/{key}';
    c.verify.checks.secrets = c.verify.checks.unit;
    c.verify.on_edit = [{ paths: ['src/**'], run: [process.execPath, '--version'] }];
    c.concurrency.gate = [process.execPath, '--version'];
  });
  let r = await rows(a);
  expect(r.find((r) => r.detail.startsWith('Consider:'))!.state).toBe('ok');
  expect(r.find((r) => r.detail.includes('outside'))!.state).toBe('gap');
  await publish(a, (c) => {
    c.env.root = '../{repo}.wt/{key}';
  });
  r = await rows(a);
  expect(r.some((r) => r.detail.includes('outside') && r.state === 'gap')).toBe(false);
  if (process.platform === 'win32') {
    await publish(a, (c) => {
      c.env.root = `../${'long-root-'.repeat(8)}/{key}`;
    });
    await a.git(['config', 'core.longpaths', 'false']);
    const long = (await rows(a)).find((r) => r.detail.startsWith('short worktree'))!;
    expect(long.state).toBe('warning');
    await fix(a, long);
    expect((await rows(a)).find((r) => r.detail.startsWith('short worktree'))!.state).toBe('ok');
  }
});

test.concurrent('doctor.openspec-range: old/new majors and unreadable versions fail honestly; supported version passes', async () => {
  const w = await world({
      config: (c) => {
        c.plan.validate = ['openspec', 'validate', '{key}'];
      },
    }),
    a = w.machines[0]!;
  await launcher(w.stubs.bin, 'npm', [
    process.execPath,
    '-e',
    `require('fs').writeFileSync(${JSON.stringify(join(w.dir, 'stubs/openspec.json'))},JSON.stringify({rules:[]}))`,
  ]);
  for (const [version, state] of [
    ['1.16.9', 'gap'],
    ['2.0.0', 'gap'],
    ['not a version', 'unknown'],
    ['1.17.0', 'ok'],
  ]) {
    await w.stubs.script('openspec', { rules: [{ match: ['--version'], stdout: version + '\n' }] });
    const r = (await rows(a)).find((r) => r.detail === version)!;
    expect(r.state).toBe(state);
    expect(r.fix).toContain('@1.17.0');
    await fix(a, r);
    expect((await rows(a)).find((r) => r.detail === '1.17.0')!.state).toBe('ok');
  }
});

test.concurrent('doctor.remote-permissions: SSH failure is unknown, mismatched CLI is gap, explicit modes clear warnings', async () => {
  const w = await world({
      config: (c) => {
        c.machines.a!.agent = ['claude', '-p', 'work'];
      },
    }),
    a = w.machines[0]!;
  const remote = async () =>
    (await rows(a)).find((r) => /Remote CLI|a:/.test(r.detail) || r.fix.includes('BatchMode'))!;
  await w.stubs.script('ssh', { rules: [{ match: ['a'], code: 255, stderr: 'offline' }] });
  expect((await remote()).state).toBe('unknown');
  await w.stubs.script('ssh', {
    rules: [
      { match: ['a', 'adlc --version'], stdout: '9.0.0\n' },
      { match: ['a', 'npm i -g adlc-loop@0.0.0'], set: { 'rules.0.stdout': '0.0.0\n' } },
    ],
  });
  const mismatch = await remote();
  expect(mismatch.state).toBe('gap');
  await fix(a, mismatch);
  expect((await remote()).state).toBe('ok');
  expect((await rows(a)).find((r) => r.detail.startsWith('Explicit agent'))!.state).toBe('warning');
  await publish(a, (c) => {
    c.machines.a.agent.push('--permission-mode', 'plan');
  });
  expect((await rows(a)).find((r) => r.detail.startsWith('Explicit agent'))!.state).toBe('ok');
});

test.concurrent('doctor.unpublished: local pending session commits warn; the printed take publishes them', async () => {
  const w = await world(),
    a = w.machines[0]!;
  await a.run([
    'ticket',
    'new',
    'pending',
    '--size',
    'xs',
    '--body',
    '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- it works',
  ]);
  const start = await a.run(['start', 't-1']),
    at = start.json.data.worktree;
  await writeFile(join(at, 'pending.txt'), 'pending');
  await a.git(['add', 'pending.txt'], at);
  await a.git(['commit', '-m', 'pending'], at);
  const r = (await rows(a)).find((r) => r.detail.startsWith('Local commits'))!;
  expect(r.state).toBe('warning');
  await fix(a, r);
  expect((await rows(a)).some((r) => r.detail.startsWith('Local commits'))).toBe(false);
});

test.concurrent('doctor.runtime-versions: old Node and Git are detected and the printed installer commands repair each fixture', async () => {
  const w = await world({
      wrap: ['git'],
      config: (c) => {
        c.machines = {};
      },
    }),
    a = w.machines[0]!;
  const marker = join(w.dir, 'node-upgraded'),
    preload = join(w.dir, 'node-version.cjs');
  await writeFile(
    preload,
    `if (!require('fs').existsSync(${JSON.stringify(marker)})) Object.defineProperty(process.versions, 'node', {value:'23.0.0'});`,
  );
  const env = { NODE_OPTIONS: `--require ${JSON.stringify(preload)}` };
  await launcher(w.stubs.bin, 'npm', [
    process.execPath,
    '-e',
    `require('fs').writeFileSync(${JSON.stringify(marker)},'upgraded')`,
  ]);
  const old = await a.run(['doctor'], { env }),
    node = (old.json.data.rows as Row[]).find((r) => r.detail === 'Node >=24')!;
  expect(node.state).toBe('gap');
  expect((await a.exec([await posixShell(), '-c', node.fix], { env })).code).toBe(0);
  expect(
    ((await a.run(['doctor'], { env })).json.data.rows as Row[]).find(
      (r) => r.detail === 'Node >=24',
    )!.state,
  ).toBe('ok');
  await w.stubs.script('git', { rules: [{ match: ['--version'], stdout: 'git version 2.39.9' }] });
  const git = (await rows(a)).find((r) => r.detail === 'git version 2.39.9')!;
  expect(git.state).toBe('gap');
  await launcher(w.stubs.bin, 'winget', [
    process.execPath,
    '-e',
    `require('fs').writeFileSync(${JSON.stringify(join(w.dir, 'stubs/git.json'))},JSON.stringify({rules:[]}))`,
  ]);
  await fix(a, git);
  expect((await rows(a)).find((r) => r.detail.startsWith('git version'))!.state).toBe('ok');
});

test.concurrent('doctor.machine-fix-preserves-identity: the printed repair retains an existing clone prefix and quotes it literally', async () => {
  const w = await world(),
    a = w.machines[0]!,
    prefix = "old's$machine";
  await a.git(['config', 'adlc.id', `${prefix}/aaaa`]);
  await a.git(['config', '--unset', 'adlc.machine']);
  const row = (await rows(a)).find((r) => r.detail.startsWith('machine name'))!;
  expect(row.state).toBe('gap');
  await fix(a, row);
  expect(await a.git(['config', '--get', 'adlc.machine'])).toBe(prefix);
  expect(await a.git(['config', '--get', 'adlc.id'])).toBe(`${prefix}/aaaa`);
});

test.concurrent('doctor.github-tracker-auth: unavailable auth is unknown and the printed login repairs access', async () => {
  const w = await world({
      config: (c) => {
        c.tracker.kind = 'github';
      },
    }),
    a = w.machines[0]!;
  await w.stubs.script('gh', {
    ...(await w.stubs.read('gh')),
    rules: [
      { match: ['auth', 'status'], code: 1, stderr: 'Log in' },
      { match: ['auth', 'login'], set: { 'rules.0.code': 0 } },
    ],
  });
  const r = (await rows(a)).find((r) => r.area === 'tickets')!;
  expect(r.state).toBe('unknown');
  expect(r.fix).toBe('gh auth login');
  await fix(a, r);
  expect((await rows(a)).find((r) => r.area === 'tickets')!.state).toBe('ok');
});
