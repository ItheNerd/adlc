import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parse, stringify } from 'yaml';
import pkg from '../../package.json' with { type: 'json' };
import { proc } from '../../src/proc.js';
import { readSession, serialize, type Document } from '../../src/session.js';

const root = resolve(import.meta.dirname, '../..');
export const scratch = process.env.ADLC_TEST_TMPDIR ?? tmpdir();
let bin: Promise<string> | undefined;
async function packed() {
  await mkdir(scratch, { recursive: true });
  const temp = await mkdtemp(join(scratch, 'packed-'));
  for (const argv of [
    ['npm', 'run', 'build'],
    ['npm', 'pack', '--ignore-scripts', '--pack-destination', temp],
  ]) {
    const r = await proc(argv as [string, ...string[]], { cwd: root });
    if (r.code !== 0) throw new Error(r.stdout + r.stderr);
  }
  const r = await proc(
    [
      'npm',
      'install',
      '--offline',
      '--ignore-scripts',
      '--omit=dev',
      '--no-audit',
      '--no-fund',
      join(temp, `${pkg.name}-${pkg.version}.tgz`),
    ],
    { cwd: temp },
  );
  if (r.code !== 0) throw new Error(r.stdout + r.stderr);
  return join(temp, 'node_modules', pkg.name, 'dist/cli.js');
}
export async function repo(
  checks: Record<string, { run: string[] }> = {
    unit: { run: [process.execPath, '-e', 'process.exit(0)'] },
  },
) {
  bin ??= packed();
  const cli = await bin,
    dir = await mkdtemp(join(scratch, 'repo-')),
    bare = join(dir, 'origin.git'),
    cwd = join(dir, 'clone');
  async function git(args: string[], at = cwd) {
    const r = await proc(['git', ...args], { cwd: at });
    if (r.code !== 0) throw new Error(r.stderr + r.stdout);
    return r.stdout.trimEnd();
  }
  await git(['init', '--bare', '--initial-branch=main', bare], dir);
  await git(['init', '--initial-branch=main', cwd], dir);
  await git(['config', 'user.name', 'M1 Test']);
  await git(['config', 'user.email', 'm1@example.invalid']);
  await git(['remote', 'add', 'origin', bare]);
  const config = parse(await readFile(join(root, 'adlc.yaml'), 'utf8'));
  config.env.root = join(dir, 'worktrees', '{key}').replaceAll('\\', '/');
  config.verify = { checks, profiles: { code: Object.keys(checks) }, rules: [], fallback: 'code' };
  await writeFile(join(cwd, 'adlc.yaml'), stringify(config));
  await mkdir(join(cwd, 'src'));
  await writeFile(join(cwd, 'src/app.ts'), 'export const greeting = "old";\n');
  await git(['add', '.']);
  await git(['commit', '-m', 'base']);
  await git(['push', '-u', 'origin', 'main']);
  async function run(args: string[], at = cwd, env: NodeJS.ProcessEnv = {}, json = true) {
    const r = await proc([process.execPath, cli, ...args, ...(json ? ['--json'] : [])], {
      cwd: at,
      env: { ADLC_AGENT: '0', ...env },
    });
    if (!json) return { code: r.code, stdout: r.stdout, stderr: r.stderr };
    let value;
    try {
      value = JSON.parse(r.stdout);
    } catch {
      throw new Error(r.stdout + r.stderr);
    }
    if (value.code !== r.code) throw new Error('Envelope/exit mismatch');
    return value;
  }
  let serial = 0;
  async function submit(key: string, value: unknown, at = cwd) {
    const path = join(dir, `input-${++serial}.yaml`);
    await writeFile(path, stringify(value));
    return run(['advance', key, '--input', path], at);
  }
  async function commit(at: string, message = 'work') {
    await git(['add', '.'], at);
    await git(['commit', '-m', message], at);
    await git(['push', 'origin', 'HEAD'], at);
  }
  async function session(at: string, change?: (doc: Document) => void) {
    const path = join(at, '.adlc/sessions/t-1.md'),
      doc = readSession(await readFile(path, 'utf8'));
    if (change) {
      change(doc);
      await writeFile(path, serialize(doc.meta, doc.body));
      await commit(at, 'tamper');
    }
    return doc;
  }
  return { dir, cwd, bare, git, run, submit, commit, session, config };
}
export type Repo = Awaited<ReturnType<typeof repo>>;
export const briefText =
  'Problem: Old greeting\nOutcome: New greeting\nNon-goals: Network\nAC1: `src/app.ts` exports `hello`\nSize: xs\nDisposition: proceed';
export async function started(r: Repo) {
  const ticket = await r.run([
    'ticket',
    'new',
    'New greeting',
    '--size',
    'xs',
    '--body',
    '## Verification\n- `src/app.ts` exports `hello`',
  ]);
  if (!ticket.ok) throw new Error(JSON.stringify(ticket));
  const result = await r.run(['start', 't-1']);
  if (!result.ok) throw new Error(JSON.stringify(result));
  return result.data.worktree as string;
}
export async function toStage(r: Repo, stage: 'gather' | 'grill' | 'plan' | 'build') {
  const at = await started(r);
  let result = await r.submit('t-1', { brief: briefText }, at);
  if (result.code !== 4) throw new Error(JSON.stringify(result));
  result = await r.run(['approve', 't-1'], at);
  if (!result.ok) throw new Error(JSON.stringify(result));
  if (stage === 'gather') return at;
  result = await r.submit(
    't-1',
    { evidence: 'E1 | Greeting source | src/app.ts:1 | verified' },
    at,
  );
  if (!result.ok) throw new Error(JSON.stringify(result));
  if (stage === 'grill') return at;
  result = await r.submit(
    't-1',
    { decisions: 'D1 (fact) Q: Entry? A: app. by: agent cite: E1' },
    at,
  );
  if (!result.ok) throw new Error(JSON.stringify(result));
  if (stage === 'plan') return at;
  const path = join(at, 'openspec/changes/t-1');
  await mkdir(path, { recursive: true });
  await writeFile(join(path, 'tasks.md'), '- [ ] T1 Change greeting [AC1] (check: unit)\n');
  await r.commit(at);
  result = await r.submit('t-1', { scope: ['src/**', 'test/**'] }, at);
  if (!result.ok) throw new Error(JSON.stringify(result));
  return at;
}
export async function built(
  r: Repo,
  at: string,
  path = 'src/app.ts',
  content = 'export const greeting = "hello";\n',
) {
  await mkdir(resolve(at, path, '..'), { recursive: true });
  await writeFile(join(at, path), content);
  const tasks = join(at, 'openspec/changes/t-1/tasks.md');
  await writeFile(tasks, (await readFile(tasks, 'utf8')).replace('- [ ]', '- [x]'));
  await r.commit(at);
  return r.run(['proof', 't-1', 'unit'], at);
}
