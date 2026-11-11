import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { clock, isFree, occupy, readEnvFile } from './helpers/net.js';
import {
  exec,
  gitEnv,
  installStubs,
  pathKey,
  pathWithout,
  posixShell,
  TOOLS,
  type Stubs,
} from './helpers/stubs.js';

const scratch = process.env.ADLC_TEST_TMPDIR ?? tmpdir();
// A directory with a space: launchers and scenario paths must survive it (env.windows-path-with-spaces).
const fresh = async () => mkdtemp(join(await mkdtemp(join(scratch, 'infra-')), 'with space '));
async function setup(options?: Parameters<typeof installStubs>[1]) {
  const dir = await fresh();
  const stubs = await installStubs(join(dir, 'stubs'), options);
  const env = { [pathKey]: stubs.path(), ...(await gitEnv(dir)) };
  const run = (argv: [string, ...string[]], more: Parameters<typeof exec>[1] = {}) =>
    exec(argv, { cwd: dir, ...more, env: { ...env, ...more.env } });
  return { dir, stubs, env, run };
}
/** A bare origin with `main` and a pushed `adlc/t-1` branch one commit ahead. */
async function origin(dir: string, env: NodeJS.ProcessEnv) {
  const bare = join(dir, 'origin.git');
  const clone = join(dir, 'clone');
  const git = async (args: string[], cwd = clone) => {
    const r = await exec(['git', ...args], { cwd, env });
    if (r.code !== 0) throw new Error(r.stderr + r.stdout);
    return r.stdout.trim();
  };
  await git(['init', '--bare', '--initial-branch=main', bare], dir);
  await git(['init', '--initial-branch=main', clone], dir);
  await git(['config', 'user.name', 'Infra']);
  await git(['config', 'user.email', 'infra@example.invalid']);
  await git(['remote', 'add', 'origin', bare]);
  async function commit(file: string, text: string, branch: string) {
    await writeFile(join(clone, file), text);
    await git(['add', '.']);
    await git(['commit', '-m', `${file} on ${branch}`]);
    await git(['push', 'origin', `HEAD:refs/heads/${branch}`]);
    return git(['rev-parse', 'HEAD']);
  }
  await commit('base.txt', 'base\n', 'main');
  await git(['switch', '-c', 'adlc/t-1']);
  const head = await commit('feature.txt', 'one\n', 'adlc/t-1');
  return { bare: bare.replaceAll('\\', '/'), clone, git, commit, head };
}
const gh = (s: Awaited<ReturnType<typeof setup>>, ...argv: string[]) => s.run(['gh', ...argv]);
const state = (stubs: Stubs) =>
  stubs.read<{
    prs: { state: string; headRefOid: string }[];
    issues: { title: string; body: string; labels: { name: string }[]; state: string }[];
  }>('gh');

test.concurrent.each(TOOLS)('infra.stub-records-invocation: %s', async (tool) => {
  const s = await setup();
  await s.stubs.script(tool, { rules: [{ match: ['say'], stdout: 'scripted\n', code: 3 }] });
  const awkward = ['say', 'two words', 'a&b', 'pipe|x', '--flag=v', '"quoted"'];
  const r = await s.run([tool, ...awkward], { input: 'from stdin', env: { ADLC_KEY: 't-1' } });
  expect(r).toMatchObject({ code: 3, stdout: 'scripted\n', killed: false });
  const [call] = await s.stubs.calls(tool);
  expect(call).toMatchObject({ tool, argv: awkward, stdin: 'from stdin' });
  expect(call!.cwd.toLowerCase()).toBe(s.dir.toLowerCase());
  expect(call!.env.ADLC_KEY).toBe('t-1');
  expect(call!.env).not.toHaveProperty(pathKey);
  // Both launchers exist on every OS; the POSIX one is what a remote (sh) command resolves.
  expect(existsSync(join(s.stubs.bin, tool))).toBe(true);
  expect(existsSync(join(s.stubs.bin, `${tool}.cmd`))).toBe(true);
  const viaSh = await s.run([
    await posixShell(),
    join(s.stubs.bin, tool).replaceAll('\\', '/'),
    'say',
    'from sh',
  ]);
  expect(viaSh.code).toBe(3);
  expect((await s.stubs.calls(tool))[1]!.argv).toEqual(['say', 'from sh']);
});

test.concurrent('infra.stub-rules: prefix, wildcard, times, effect, unscripted is loud', async () => {
  const s = await setup();
  await s.stubs.script('claude', {
    rules: [
      { match: ['-p', '*', '--model'], stdout: 'wild\n' },
      { match: ['-p'], times: 1, stderr: 'first\n', code: 2, set: { 'seen.once': true } },
      { match: ['-p'], stdout: 'later\n' },
      { match: ['--version'], builtin: true, code: 5, stderr: 'after builtin\n' },
    ],
  });
  expect(await s.run(['claude', '-p', 'hi', '--model', 'opus'])).toMatchObject({
    stdout: 'wild\n',
  });
  expect(await s.run(['claude', '-p', 'hi'])).toMatchObject({ code: 2, stderr: 'first\n' });
  expect(await s.run(['claude', '-p', 'hi'])).toMatchObject({ code: 0, stdout: 'later\n' });
  expect(await s.stubs.read('claude')).toMatchObject({ seen: { once: true } });
  expect(await s.run(['claude', '--version'])).toMatchObject({
    code: 5,
    stdout: '2.1.0 (Claude Code)\n',
    stderr: 'after builtin\n',
  });
  expect((await s.run(['claude', 'anything'])).stdout).toBe('claude stub: ok\n');
  const loud = await s.run(['gh', 'gist', 'list']);
  expect(loud.code).toBe(97);
  expect(loud.stderr).toContain('no rule or built-in');
});

test.concurrent('infra.gh-pr: create, live head, checks pending to pass, pinned merge', async () => {
  const s = await setup();
  const o = await origin(s.dir, s.env);
  await s.stubs.script('gh', {
    origin: o.bare,
    checks: [
      { name: 'ci', bucket: 'pending' },
      { name: 'optional-lint', bucket: 'fail', required: false },
    ],
    // The first required-checks read is answered as-is, then CI finishes.
    rules: [
      {
        match: ['pr', 'checks'],
        times: 1,
        builtin: true,
        set: { 'checks.0.bucket': 'pass' },
      },
    ],
  });
  const body = join(s.dir, 'body.md');
  await writeFile(body, 'Brief\n\nUnverified: none\nCloses #7\n');
  const create = ['pr', 'create', '--base', 'main', '--head', 'adlc/t-1', '--title', 'T-1: greet'];
  const created = await gh(s, ...create, '--body-file', body);
  expect(created).toMatchObject({ code: 0, stdout: 'https://github.com/acme/widgets/pull/1\n' });
  const duplicate = await gh(s, ...create, '--body', 'x');
  expect(duplicate.code).toBe(1);
  expect(duplicate.stderr).toContain('already exists');

  const view = async () =>
    JSON.parse(
      (await gh(s, 'pr', 'view', 'adlc/t-1', '--json', 'number,headRefOid,state,body')).stdout,
    );
  expect(await view()).toEqual({
    number: 1,
    headRefOid: o.head,
    state: 'OPEN',
    body: 'Brief\n\nUnverified: none\nCloses #7\n',
  });
  expect((await gh(s, 'pr', 'view', '1', '--json', 'nope')).stderr).toContain('Unknown JSON field');
  expect((await gh(s, 'pr', 'view', 'adlc/none', '--json', 'state')).code).toBe(1);

  const pending = await gh(s, 'pr', 'checks', '1', '--required');
  expect(pending).toMatchObject({ code: 8, stdout: expect.stringContaining('ci\tpending') });
  expect(pending.stdout).not.toContain('optional-lint');
  expect(await gh(s, 'pr', 'checks', '1', '--required')).toMatchObject({ code: 0 });
  expect((await gh(s, 'pr', 'checks', '1')).code).toBe(1); // the optional check is red
  const rows = await gh(s, 'pr', 'checks', '1', '--required', '--json', 'name,state,bucket');
  expect(JSON.parse(rows.stdout)).toEqual([{ name: 'ci', state: 'SUCCESS', bucket: 'pass' }]);

  // Someone pushes to the branch: the PR head follows, so a merge pinned to the old head refuses.
  const moved = await o.commit('feature.txt', 'two\n', 'adlc/t-1');
  expect((await view()).headRefOid).toBe(moved);
  const merge = ['pr', 'merge', '1', '--squash', '--match-head-commit'];
  const refused = await gh(s, ...merge, o.head);
  expect(refused.code).toBe(1);
  expect(refused.stderr).toContain('Head branch was modified');
  expect((await view()).state).toBe('OPEN');
  expect((await gh(s, 'pr', 'merge', '1', '--match-head-commit', moved)).code).toBe(1); // no method

  expect((await gh(s, ...merge, moved)).code).toBe(0);
  expect(await view()).toMatchObject({ state: 'MERGED', headRefOid: moved });
  await o.git(['fetch', 'origin']);
  expect(await o.git(['show', 'origin/main:feature.txt'])).toBe('two');
  expect(await o.git(['rev-list', '--count', 'origin/main'])).toBe('2'); // squash: one new commit
  expect(await o.git(['rev-parse', 'origin/adlc/t-1'])).toBe(moved); // branch kept
  expect((await gh(s, ...merge, moved)).stdout).toContain('already merged');

  // Close and list; a test can also flip state directly through a rule's `set`.
  expect((await gh(s, ...create, '--body', 'again')).stdout).toContain('/pull/2');
  const open = await gh(
    s,
    'pr',
    'list',
    '--head',
    'adlc/t-1',
    '--state',
    'open',
    '--json',
    'number',
  );
  expect(JSON.parse(open.stdout)).toEqual([{ number: 2 }]);
  expect((await gh(s, 'pr', 'close', 'adlc/t-1')).code).toBe(0);
  expect((await state(s.stubs)).prs.map((p) => p.state)).toEqual(['MERGED', 'CLOSED']);
  expect((await s.stubs.calls('gh')).at(-1)!.argv).toEqual(['pr', 'close', 'adlc/t-1']);
});

test.concurrent('infra.gh-issues: create, list, view, edit, close', async () => {
  const s = await setup();
  const first = await s.run(
    ['gh', 'issue', 'create', '--title', 'Add greeting', '--label', 'adlc', '--body-file', '-'],
    { input: '## Problem\nold\n\nadlc-source: slack:C1/p9\n' },
  );
  expect(first.stdout).toBe('https://github.com/acme/widgets/issues/1\n');
  await gh(s, 'issue', 'create', '--title', 'Other', '--body', 'none', '-l', 'adlc,size:xs');
  const fields = 'number,title,state,labels';
  const list = async (...more: string[]) =>
    JSON.parse((await gh(s, 'issue', 'list', '--json', fields, ...more)).stdout) as {
      number: number;
    }[];
  expect((await list()).map((i) => i.number)).toEqual([2, 1]);
  expect(await list('--label', 'size:xs')).toEqual([
    { number: 2, title: 'Other', state: 'OPEN', labels: [{ name: 'adlc' }, { name: 'size:xs' }] },
  ]);
  expect((await list('--search', '"slack:C1/p9" in:body')).map((i) => i.number)).toEqual([1]);
  expect(await list('--limit', '1')).toHaveLength(1);

  const edit = [
    'issue',
    'edit',
    '1',
    '--title',
    'Greet',
    '--add-label',
    'ready',
    '--remove-label',
    'adlc',
  ];
  expect((await gh(s, ...edit)).code).toBe(0);
  expect((await gh(s, 'issue', 'close', '2')).code).toBe(0);
  expect((await list()).map((i) => i.number)).toEqual([1]);
  expect((await list('--state', 'all')).map((i) => i.number)).toEqual([2, 1]);
  const viewed = await gh(s, 'issue', 'view', '1', '--json', 'title,body,labels,state');
  expect(JSON.parse(viewed.stdout)).toEqual({
    title: 'Greet',
    body: '## Problem\nold\n\nadlc-source: slack:C1/p9\n',
    labels: [{ name: 'ready' }],
    state: 'OPEN',
  });
  expect((await gh(s, 'issue', 'view', '9', '--json', 'title')).code).toBe(1);
  // Concurrent writers (two clones filing at once) never lose an issue or reuse a number.
  await Promise.all(
    Array.from({ length: 8 }, (_, i) => gh(s, 'issue', 'create', '--title', `race ${i}`)),
  );
  expect((await state(s.stubs)).issues).toHaveLength(10);
});

test.concurrent('infra.gh-api: branch protection and required checks', async () => {
  const s = await setup();
  const branch = 'repos/{owner}/{repo}/branches/main';
  const api = async (path: string) => {
    const r = await gh(s, 'api', path);
    return { code: r.code, body: JSON.parse(r.stdout), stderr: r.stderr };
  };
  expect((await api(branch)).body).toMatchObject({
    protected: false,
    protection: { required_status_checks: { contexts: [] } },
  });
  const bare = await api(`${branch}/protection`);
  expect(bare).toMatchObject({ code: 1, body: { message: 'Branch not protected', status: '404' } });
  expect(bare.stderr).toContain('HTTP 404');

  await s.stubs.script('gh', {
    protection: { required_status_checks: { strict: true, contexts: ['ci'] } },
    api: { 'repos/acme/widgets/rulesets': [{ id: 1, name: 'merge-queue' }] },
    rules: [{ match: ['api', 'rate_limit'], stderr: 'gh: Forbidden (HTTP 403)\n', code: 1 }],
  });
  expect((await api('/repos/acme/widgets/branches/main')).body).toMatchObject({
    protected: true,
    protection: { required_status_checks: { enforcement_level: 'non_admins', contexts: ['ci'] } },
  });
  expect((await api(`${branch}/protection/required_status_checks`)).body).toEqual({
    strict: true,
    contexts: ['ci'],
  });
  expect((await api(`${branch}/protection`)).code).toBe(0);
  expect((await api('repos/acme/widgets/branches/dev/protection')).code).toBe(1);
  expect((await api('repos/{owner}/{repo}/rulesets')).body).toEqual([
    { id: 1, name: 'merge-queue' },
  ]);
  expect(await gh(s, 'api', 'rate_limit')).toMatchObject({ code: 1, stdout: '' });
  expect(JSON.parse((await gh(s, 'repo', 'view', '--json', 'nameWithOwner')).stdout)).toEqual({
    nameWithOwner: 'acme/widgets',
  });
  expect((await gh(s, 'api', '-X', 'PUT', `${branch}/protection`)).code).toBe(97);
});

test.concurrent('infra.openspec: validate json and archive', async () => {
  const s = await setup();
  await mkdir(join(s.dir, 'openspec/changes/t-1'), { recursive: true });
  await writeFile(join(s.dir, 'openspec/changes/t-1/tasks.md'), '- [x] T1\n');
  const validate = [
    'openspec',
    'validate',
    't-1',
    '--strict',
    '--json',
    '--no-interactive',
  ] as const;
  const good = await s.run([...validate]);
  expect(good.code).toBe(0);
  expect(JSON.parse(good.stdout)).toMatchObject({
    items: [{ id: 't-1', type: 'change', valid: true, issues: [] }],
    summary: { totals: { items: 1, passed: 1, failed: 0 } },
  });
  await s.stubs.script('openspec', { invalid: { 't-1': 'must include at least one scenario' } });
  const bad = await s.run([...validate]);
  expect(bad.code).toBe(1);
  expect(JSON.parse(bad.stdout).items[0].issues[0].level).toBe('ERROR');
  expect((await s.run(['openspec', 'validate', 'missing', '--json'])).code).toBe(1);

  expect((await s.run(['openspec', 'archive', 't-1'])).code).toBe(1); // would prompt
  expect((await s.run(['openspec', 'archive', 't-1', '--yes'])).code).toBe(0);
  expect(existsSync(join(s.dir, 'openspec/changes/t-1'))).toBe(false);
  const archived = `openspec/changes/archive/${new Date().toISOString().slice(0, 10)}-t-1/tasks.md`;
  expect(await readFile(join(s.dir, archived), 'utf8')).toBe('- [x] T1\n');
  expect((await s.run(['openspec', 'archive', 't-1', '-y'])).code).toBe(1); // already archived
});

test.concurrent('infra.ssh: runs the remote command in the host clone, detached agent', async () => {
  const s = await setup();
  const box = join(s.dir, 'box clone');
  await mkdir(join(box, 'logs'), { recursive: true });
  await s.stubs.script('ssh', {
    shell: await posixShell(),
    hosts: { 'jay@box': { cwd: box, env: { ADLC_AGENT: '1' } } },
    rules: [
      {
        match: ['down'],
        stderr: 'ssh: connect to host down port 22: Connection refused\n',
        code: 255,
      },
    ],
  });
  const path = box.replaceAll('\\', '/');
  // The §8 shapes: `cd <path> && a && b`, exit code propagated, env not forwarded.
  const remote = `cd "${path}" && pwd && echo "agent=$ADLC_AGENT key=\${ADLC_KEY:-unset} host=$ADLC_STUB_HOST" && exit 6`;
  const r = await s.run(['ssh', '-o', 'BatchMode=yes', 'jay@box', '--', remote], {
    env: { ADLC_KEY: 't-1', ADLC_AGENT: '0' },
  });
  expect(r.code).toBe(6);
  expect(r.stdout).toContain('agent=1 key=unset host=jay@box');
  expect(r.stdout.split('\n')[0]).toMatch(/box clone$/);
  expect((await s.stubs.calls('ssh'))[0]!.argv).toEqual([
    '-o',
    'BatchMode=yes',
    'jay@box',
    '--',
    remote,
  ]);

  // Agent spawn: nohup + background + log redirect returns at once; the stub agent runs in cwd.
  const spawn = `cd "${path}" && nohup claude -p "adlc next t-1" > "$(pwd)/logs/agent.log" 2>&1 &`;
  expect((await s.run(['ssh', 'jay@box', '--', spawn])).code).toBe(0);
  const agent = await s.stubs.waitForCall((c) => c.tool === 'claude');
  expect(agent.argv).toEqual(['-p', 'adlc next t-1']);
  expect(agent.cwd.replaceAll('\\', '/').toLowerCase()).toBe(path.toLowerCase());
  expect(agent.env.ADLC_AGENT).toBe('1');
  await expect
    .poll(() => readFile(join(box, 'logs/agent.log'), 'utf8'))
    .toContain('claude stub: ok');

  expect((await s.run(['ssh', 'nowhere', '--', 'true'])).code).toBe(255);
  expect(await s.run(['ssh', 'down', 'true'])).toMatchObject({ code: 255, stdout: '' });
});

test.concurrent('infra.kill-point: wrapped git hangs before push, then a lost acknowledgement', async () => {
  const s = await setup({ tools: [], wrap: ['git'] });
  const o = await origin(s.dir, s.env);
  await writeFile(join(o.clone, 'feature.txt'), 'three\n');
  await o.git(['commit', '-am', 'three']);
  const local = await o.git(['rev-parse', 'HEAD']);
  const remote = () => o.git(['ls-remote', 'origin', 'refs/heads/adlc/t-1']);
  const push: [string, ...string[]] = [
    'git',
    'push',
    '--porcelain',
    'origin',
    'HEAD:refs/heads/adlc/t-1',
  ];
  // Stands in for the CLI: a parent process that commits, then pushes through PATH.
  const parent = (): [string, ...string[]] => [
    process.execPath,
    '-e',
    `const r = require('node:child_process').spawnSync(${JSON.stringify(push[0])}, ${JSON.stringify(push.slice(1))}, { stdio: 'inherit', shell: process.platform === 'win32' }); console.log('survived'); process.exit(r.status)`,
  ];

  await s.stubs.script('git', { rules: [{ match: ['push'], times: 1, hang: 'before-push' }] });
  const started = Date.now();
  const killed = await exec(
    parent(),
    { cwd: o.clone, env: s.env },
    () => s.stubs.hung('before-push'),
    () => s.stubs.hungPid('before-push'),
  );
  expect(killed.killed).toBe(true);
  expect(killed.stdout).not.toContain('survived');
  expect(Date.now() - started).toBeLessThan(30_000);
  expect(await remote()).toContain(o.head); // the commit exists locally, the push never happened
  expect((await s.stubs.calls('git')).some((c) => c.argv[0] === 'push')).toBe(true);

  // lost-ack: the push is accepted by origin, but the caller is told it failed.
  await s.stubs.script('git', {
    rules: [
      {
        match: ['push'],
        times: 1,
        builtin: true,
        code: 1,
        stderr: 'fatal: the remote end hung up unexpectedly\n',
      },
    ],
  });
  const lost = await exec(push, { cwd: o.clone, env: s.env });
  expect(lost.code).toBe(1);
  expect(lost.stderr).toContain('hung up');
  expect(await remote()).toContain(local);
  // No rule left: git passes straight through, output and exit code intact.
  expect(await exec(['git', 'rev-parse', 'HEAD'], { cwd: o.clone, env: s.env })).toMatchObject({
    code: 0,
    stdout: local + '\n',
  });
  expect((await exec(['git', 'rev-parse', 'nope'], { cwd: o.clone, env: s.env })).code).not.toBe(0);
});

test.concurrent('infra.path-without: a tool is missing while git and node stay reachable', async () => {
  const dir = await fresh();
  // `ssh` shares a directory with `sh` on most hosts (and with git on Linux), like gh does in CI.
  const env = { [pathKey]: await pathWithout(dir, ['gh', 'ssh']) };
  await expect(exec(['gh', '--version'], { env })).rejects.toMatchObject({ code: 'ENOENT' });
  await expect(exec(['ssh', '-V'], { env })).rejects.toMatchObject({ code: 'ENOENT' });
  expect((await exec(['git', '--version'], { env })).stdout).toContain('git version');
  expect((await exec(['node', '-p', '1+1'], { env })).stdout.trim()).toBe('2');
});

test.concurrent('infra.port-occupier: an occupied port collides in another process', async () => {
  const held = await occupy();
  const probe: [string, ...string[]] = [
    process.execPath,
    '-e',
    `require('node:net').createServer().once('error', (e) => { console.log(e.code); }).listen(${held.port}, '127.0.0.1', function () { console.log('bound'); this.close(); })`,
  ];
  expect(await isFree(held.port)).toBe(false);
  expect((await exec(probe)).stdout.trim()).toBe('EADDRINUSE');
  await held.close();
  expect(await isFree(held.port)).toBe(true);
  expect((await exec(probe)).stdout.trim()).toBe('bound');
  const file = join(await fresh(), '.adlc.env');
  await writeFile(
    file,
    'ADLC_PORT_BASE=20010\r\n# note\nCOMPOSE_PROJECT_NAME="widgets-t-1-ab12cd"\n',
  );
  expect(await readEnvFile(file)).toEqual({
    ADLC_PORT_BASE: '20010',
    COMPOSE_PROJECT_NAME: 'widgets-t-1-ab12cd',
  });
});

test.concurrent('infra.clock: a spawned process and its stubs start at the given instant', async () => {
  const s = await setup();
  const env = clock('2031-02-03T04:05:06Z');
  const print = 'console.log(new Date().toISOString(), new Date(0).getTime(), Date.now() > 1.9e12)';
  const r = await s.run([process.execPath, '-e', print], { env });
  expect(r.stdout).toMatch(/^2031-02-03T04:05:0\d\.\d{3}Z 0 true\n$/);
  await s.run(['claude', '-p', 'x'], { env });
  expect((await s.stubs.calls('claude'))[0]!.at).toMatch(/^2031-02-03T04:05:/);
  expect((await s.run([process.execPath, '-e', print])).stdout).not.toContain('2031');
});
