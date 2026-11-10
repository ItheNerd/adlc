import { mkdtemp, readFile, rm, writeFile, realpath, mkdir, open, unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { requireThat } from './contracts.js';
import { proc } from './proc.js';

export class Git {
  root: string;
  common: string;
  branch: string;
  constructor(root: string, common: string, branch: string) {
    this.root = root;
    this.common = common;
    this.branch = branch;
  }
  async run(args: string[], options: { env?: NodeJS.ProcessEnv; cwd?: string } = {}) {
    return proc(['git', ...args], {
      cwd: options.cwd ?? this.root,
      env: options.env,
      tailChars: 16_000_000,
    });
  }
  async exec(args: string[], env?: NodeJS.ProcessEnv) {
    const r = await this.run(args, { env });
    if (r.code !== 0)
      throw Object.assign(new Error(`git ${args[0]}: ${r.stderr.trim()}`), {
        code: 7,
        cmd: 'git status',
      });
    return r.stdout.trimEnd();
  }
  async tip(ref: string) {
    const r = await this.run(['rev-parse', '--verify', ref]);
    return r.code === 0 ? r.stdout.trim() : null;
  }
  async show(ref: string, path: string) {
    const r = await this.run(['show', `${ref}:${path}`]);
    return r.code === 0 ? r.stdout : null;
  }
  async files(ref: string, path = '') {
    return (await this.exec(['ls-tree', '-r', '--name-only', ref, '--', path]))
      .split('\n')
      .filter(Boolean);
  }
  async diff(from: string, to = 'HEAD') {
    return (await this.exec(['diff', '--name-only', '-z', `${from}..${to}`]))
      .split('\0')
      .filter(Boolean);
  }
  async clean() {
    return !(await this.exec(['status', '--porcelain']));
  }
  async fetch() {
    return (await this.run(['fetch', 'origin', '+refs/heads/*:refs/remotes/origin/*'])).code === 0;
  }
  async push(sha: string, ref: string, absent = false) {
    const args = ['push', '--porcelain', 'origin', `${sha}:refs/heads/${ref}`];
    if (absent) args.push(`--force-with-lease=refs/heads/${ref}:`);
    return this.run(args);
  }
  async ancestor(a: string, b: string) {
    return (await this.run(['merge-base', '--is-ancestor', a, b])).code === 0;
  }
  async worktree(ref: string) {
    const entries = (await this.exec(['worktree', 'list', '--porcelain'])).split('\n\n');
    const path = entries
      .find(
        (e) => e.includes(`branch refs/heads/${ref}\n`) || e.endsWith(`branch refs/heads/${ref}`),
      )
      ?.match(/^worktree (.+)$/m)?.[1];
    return path ? resolve(path) : null;
  }
  async commitFile(
    tip: string,
    path: string,
    contents: string,
    key: string,
    epoch: number,
    human = false,
  ) {
    const temp = await mkdtemp(join(this.common, 'adlc-index-'));
    const env = { GIT_INDEX_FILE: join(temp, 'index') };
    try {
      await writeFile(join(temp, 'file'), contents);
      await this.exec(['read-tree', tip], env);
      const blob = await this.exec(['hash-object', '-w', join(temp, 'file')]);
      await this.exec(['update-index', '--add', '--cacheinfo', '100644', blob, path], env);
      const tree = await this.exec(['write-tree'], env);
      await writeFile(
        join(temp, 'message'),
        `adlc: ${key}\n\nAdlc-Key: ${key}\nAdlc-Epoch: ${epoch}\nAdlc-By: ${human ? 'human' : 'cli'}\n`,
      );
      return await this.exec(['commit-tree', tree, '-p', tip, '-F', join(temp, 'message')], env);
    } finally {
      await rm(temp, { recursive: true, force: true });
    }
  }
  async update(ref: string, sha: string, old?: string) {
    await this.exec(['update-ref', `refs/heads/${ref}`, sha, ...(old ? [old] : [])]);
  }
  async refresh(ref: string, path: string) {
    const cwd = await this.worktree(ref);
    if (cwd) {
      const r = await this.run(['checkout', ref, '--', path], { cwd });
      if (r.code !== 0) throw new Error(r.stderr);
    }
  }
  async guardFile(ref: string, path: string) {
    const cwd = await this.worktree(ref);
    if (cwd) {
      const result = await this.run(['status', '--porcelain', '--', path], { cwd });
      requireThat(
        result.code === 0 && !result.stdout,
        'session.dirty',
        'Preserve the edited session file; inspect its diff',
        `git diff HEAD -- ${path}`,
      );
    }
  }
}
export async function repository(cwd: string) {
  const root = await proc(['git', 'rev-parse', '--show-toplevel'], { cwd });
  requireThat(
    root.code === 0,
    'git.repository',
    'Run inside a git repository with origin',
    'git status',
  );
  const common = await proc(['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'], {
    cwd,
  });
  const head = await proc(['git', 'symbolic-ref', '--short', 'refs/remotes/origin/HEAD'], { cwd });
  let branch = head.stdout.trim().replace(/^origin\//, '');
  if (head.code !== 0) {
    const remote = await proc(['git', 'ls-remote', '--symref', 'origin', 'HEAD'], { cwd });
    branch = remote.stdout.match(/ref: refs\/heads\/(\S+)\s+HEAD/)?.[1] ?? '';
  }
  requireThat(
    branch,
    'git.default',
    'Cannot resolve origin default branch',
    'git remote set-head origin -a',
    7,
  );
  return new Git(resolve(root.stdout.trim()), await realpath(common.stdout.trim()), branch);
}

export async function lock<T>(git: Git, key: string, action: () => Promise<T>): Promise<T> {
  const dir = join(git.common, 'adlc', 'lock');
  await mkdir(dir, { recursive: true });
  const path = join(dir, key),
    token = `${process.pid} ${randomBytes(8).toString('hex')}`;
  const end = Date.now() + 30_000;
  for (;;) {
    try {
      const file = await open(path, 'wx');
      await file.writeFile(token);
      await file.close();
      break;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
      const old = await readFile(path, 'utf8').catch(() => '');
      const pid = Number(old.split(' ')[0]);
      let dead = false;
      if (pid > 0) {
        try {
          process.kill(pid, 0);
        } catch (error) {
          dead = (error as NodeJS.ErrnoException).code === 'ESRCH';
        }
      }
      if (dead) {
        if ((await readFile(path, 'utf8').catch(() => '')) === old)
          await unlink(path).catch(() => {});
        continue;
      }
      requireThat(
        Date.now() < end,
        'lock.held',
        `Lock held: ${path}`,
        `adlc status${key === 'tickets' ? '' : ` ${key}`}`,
        5,
      );
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  try {
    return await action();
  } finally {
    if ((await readFile(path, 'utf8').catch(() => '')) === token) await unlink(path);
  }
}
