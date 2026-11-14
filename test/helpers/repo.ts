import { existsSync } from 'node:fs';
import { appendFile, cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { parse, stringify } from 'yaml';
import { beforeAll } from 'vite-plus/test';
import { proc } from '../../src/proc.js';
import { readSession, serialize, type Document } from '../../src/session.js';
import { attest } from '../m3fix-attestation.js';
import { briefText } from './brief.js';
import { once, packedCli, scratch, setupTimeout } from './cli.js';
import { traced } from './trace.js';
import { terminalArgs } from './terminal.js';

export { briefText, scratch };
const root = resolve(import.meta.dirname, '../..');
const slash = (path: string) => path.replaceAll('\\', '/');
const text = async (path: string) => (await readFile(path, 'utf8')).trim();

type Checks = Record<string, { run: string[] }>;
const defaults: Checks = { unit: { run: [process.execPath, '-e', 'process.exit(0)'] } };
const order = ['base', 'started', 'gather', 'grill', 'plan', 'build', 'verify', 'land'] as const;
type Stage = (typeof order)[number];

/**
 * Snapshots: the default repo and each stage of ticket t-1 in it are produced once per run, by
 * the real CLI, and kept as `<scratch>/snapshots/<stage>`. A test then copies a directory
 * instead of repeating up to fourteen CLI steps. `done` lists the stages that could be built; a test
 * that needs a later one runs the steps itself and so reports the CLI's own failure.
 */
function snapshots() {
  return once('snapshots', async (dir) => {
    const r = await create(defaults, false);
    // As after `git clone`: origin/HEAD is known, which saves each CLI run an `ls-remote`.
    // Repos with other checks and every `world()` keep the path without it.
    await r.git(['remote', 'set-head', 'origin', 'main']);
    const done: Stage[] = [];
    let at = '';
    for (const stage of order) {
      try {
        if (stage !== 'base') at = await step(r, stage, at);
      } catch {
        break;
      }
      await cp(r.dir, join(dir, stage), { recursive: true });
      done.push(stage);
    }
    // The CLI prints the worktree under the scratch path as git resolves it; keep that form.
    return { dir, done, parent: at ? resolve(at, '../../..') : scratch };
  });
}
// Before the first test of a file, so building them is not on a test's clock.
beforeAll(async () => void (await snapshots()), setupTimeout(180_000));

/** Copy a snapshot over `dir` and point the absolute paths git stores at the new place. */
export async function restore(from: string, dir: string) {
  await cp(from, dir, { recursive: true, force: true });
  const config = join(dir, 'clone/.git/config');
  await writeFile(
    config,
    (await readFile(config, 'utf8')).replace(
      /^(\s*url = ).*$/m,
      (_, key: string) => `${key}${slash(join(dir, 'origin.git'))}`,
    ),
  );
  const admin = join(dir, 'clone/.git/worktrees');
  for (const entry of existsSync(admin) ? await readdir(admin) : []) {
    const name = basename(dirname(await text(join(admin, entry, 'gitdir'))));
    const worktree = join(dir, 'worktrees', name);
    await writeFile(join(admin, entry, 'gitdir'), `${slash(join(worktree, '.git'))}\n`);
    // Git for Windows hides `.git`, and a hidden file cannot be opened for writing: replace it.
    await rm(join(worktree, '.git'), { force: true });
    await writeFile(join(worktree, '.git'), `gitdir: ${slash(join(admin, entry))}\n`);
  }
}

/** The committed adlc.yaml of a repo no test command has run on yet (see `untouched`). */
const pristine = new WeakMap<object, string>();

async function create(checks: Checks, shared: boolean) {
  const bin = await packedCli(),
    dir = await mkdtemp(join(scratch, 'repo-')),
    bare = join(dir, 'origin.git'),
    cwd = join(dir, 'clone');
  async function git(args: string[], at = cwd) {
    pristine.delete(self);
    const r = await traced('git', ['git', ...args], undefined, () =>
      proc(['git', ...args], { cwd: at }),
    );
    if (r.code !== 0) throw new Error(r.stderr + r.stdout);
    return r.stdout.trimEnd();
  }
  const config = parse(await readFile(join(root, 'test/fixtures/adlc.yaml'), 'utf8'));
  // Relative, so the committed config (and every sha after it) is the same in each copy.
  config.env.root = '../worktrees/{key}';
  config.verify = { checks, profiles: { code: Object.keys(checks) }, rules: [], fallback: 'code' };
  const yaml = stringify(config);
  async function run(args: string[], at = cwd, env: NodeJS.ProcessEnv = {}, json = true) {
    pristine.delete(self);
    const r = await traced('cli', args, { ADLC_AGENT: '0', ...env }, (all) =>
      proc(
        [process.execPath, ...terminalArgs(args, env), bin, ...args, ...(json ? ['--json'] : [])],
        { cwd: at, env: all },
      ),
    );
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
  const self = { dir, cwd, bare, git, run, submit, commit, session, config };
  if (shared) {
    await restore(join((await snapshots()).dir, 'base'), dir);
    pristine.set(self, yaml);
    return self;
  }
  await git(['init', '--bare', '--initial-branch=main', bare], dir);
  await git(['init', '--initial-branch=main', cwd], dir);
  await git(['config', 'user.name', 'M1 Test']);
  await git(['config', 'user.email', 'm1@example.invalid']);
  await git(['remote', 'add', 'origin', slash(bare)]);
  await writeFile(join(cwd, 'adlc.yaml'), yaml);
  await mkdir(join(cwd, 'src'));
  await writeFile(join(cwd, 'src/app.ts'), 'export const greeting = "old";\n');
  await git(['add', '.']);
  await git(['commit', '-m', 'base']);
  await git(['push', '-u', 'origin', 'main']);
  // No detached `git maintenance` after each fetch: it outlives the test and holds files.
  const quiet = '[maintenance]\n\tauto = false\n[gc]\n\tauto = 0\n';
  await appendFile(join(cwd, '.git/config'), quiet);
  return self;
}
/**
 * A bare origin and one clone with `adlc.yaml` and `src/app.ts` on `main`. The default repo is
 * a copy of the base snapshot; other `checks` change the committed config, so that repo is
 * built with git each time.
 */
export const repo = (checks: Checks = defaults) => create(checks, checks === defaults);
export type Repo = Awaited<ReturnType<typeof repo>>;

/** One step of the M1 loop, through the CLI: from the stage before `stage` to `stage`. */
async function step(r: Repo, stage: Stage, at: string): Promise<string> {
  const ok = (result: { ok: boolean }) => {
    if (!result.ok) throw new Error(JSON.stringify(result));
  };
  if (stage === 'started') {
    // M2 admission: `start` refuses a ticket without a `## Verification` section.
    const body =
      '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- `src/app.ts` exports `hello`';
    ok(await r.run(['ticket', 'new', 'New greeting', '--size', 'xs', '--body', body]));
    const result = await r.run(['start', 't-1']);
    ok(result);
    return result.data.worktree as string;
  }
  if (stage === 'gather') {
    const result = await r.submit('t-1', { brief: briefText }, at);
    if (result.code !== 4) throw new Error(JSON.stringify(result));
    ok(await r.run(['approve', 't-1'], at));
  }
  if (stage === 'grill')
    ok(await r.submit('t-1', { evidence: 'E1 | Greeting source | src/app.ts:1 | verified' }, at));
  if (stage === 'plan')
    ok(await r.submit('t-1', { decisions: 'D1 (fact) Q: Entry? A: app. by: agent cite: E1' }, at));
  if (stage === 'build') {
    const path = join(at, 'openspec/changes/t-1');
    await mkdir(path, { recursive: true });
    await writeFile(join(path, 'tasks.md'), '- [ ] T1 Change greeting [AC1] (check: unit)\n');
    await r.commit(at);
    ok(await r.submit('t-1', { scope: ['src/**', 'test/**'] }, at));
  }
  if (stage === 'verify') {
    ok(await built(r, at));
    const advanced = await r.run(['advance', 't-1'], at);
    ok(advanced);
    if (advanced.data.stage !== 'verify') throw new Error(JSON.stringify(advanced));
  }
  if (stage === 'land') {
    // An independent review with no findings, then the real verify gate.
    const input = join(r.dir, 'review.yaml');
    await writeFile(
      input,
      stringify({ findings: [], ac_confirmed: [{ ac: 'AC1', cite: 'src/app.ts:1' }] }),
    );
    // The attestation is the one-use receipt the host hook hands a reviewer (ADR 0014).
    const review = ['review', 't-1', '--stage', 'code', '--attest', await attest(at)];
    ok(await r.run([...review, '--input', input], at));
  }
  return at;
}
/** Whether `r` still equals the base snapshot: no command run, no file added or edited. */
async function untouched(r: Repo) {
  return (
    pristine.has(r) &&
    (await readdir(r.dir)).sort().join() === 'clone,origin.git' &&
    (await readdir(r.cwd)).sort().join() === '.git,adlc.yaml,src' &&
    (await readdir(join(r.cwd, 'src'))).join() === 'app.ts' &&
    (await readFile(join(r.cwd, 'adlc.yaml'), 'utf8')) === pristine.get(r)
  );
}
/**
 * Bring ticket t-1 in `r` to `stage` and return its worktree. An untouched default repo
 * (`shared`) takes the stage from its snapshot; anything else runs every step through the CLI.
 */
async function reach(r: Repo, stage: Stage, shared: boolean): Promise<string> {
  const snapshot = await snapshots();
  if (shared && snapshot.done.includes(stage)) {
    await restore(join(snapshot.dir, stage), r.dir);
    return join(snapshot.parent, basename(r.dir), 'worktrees', 't-1');
  }
  const before = order[order.indexOf(stage) - 1]!;
  return step(r, stage, before === 'base' ? '' : await reach(r, before, shared));
}
export async function started(r: Repo) {
  return reach(r, 'started', await untouched(r));
}
export async function toStage(r: Repo, stage: Exclude<Stage, 'base' | 'started'>) {
  return reach(r, stage, await untouched(r));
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
