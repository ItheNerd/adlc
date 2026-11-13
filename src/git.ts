import * as fs from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { refuse, refusal } from './contracts.js';
import { proc } from './proc.js';

export const isSha = (text: string) => /^[a-f0-9]{40,64}$/.test(text);
export const setIdentity =
  'git config user.name "Your Name" && git config user.email "you@example.com"';
export class Git {
  refs = new Map<string, string>();
  objects = new Map<string, string | null>();
  trees = new Map<string, string[]>();
  refsLoaded = false;
  worktrees?: Promise<string>;
  identity?: string;
  stale = false;
  root!: string;
  common!: string;
  branch!: string;
  constructor(root: string, common: string, branch: string) {
    Object.assign(this, { root, common, branch });
  }
  async run(args: string[], options: NonNullable<Parameters<typeof proc>[1]> = {}) {
    return proc(['git', ...args], {
      cwd: this.root,
      tailChars: 16_000_000,
      ...options,
      env: { ...options.env, GIT_NO_REPLACE_OBJECTS: '1' },
    });
  }
  async exec(args: string[], options?: Parameters<Git['run']>[1]) {
    const r = await this.run(args, options);
    if (r.code && /identity unknown|auto-detect/.test(r.stderr))
      throw refusal('git.identity', setIdentity);
    if (r.code !== 0)
      throw refusal('git.failed', 'git status', `git ${args[0]}: ${r.stderr.trim()}`);
    return r.stdout.trimEnd();
  }
  /** After `snapshot`, a named ref outside the batch does not exist: no spawn to learn that. */
  private absent(ref: string) {
    return this.refsLoaded && ref !== 'HEAD' && !isSha(ref) && !this.refs.has(ref);
  }
  async tip(ref: string) {
    if (this.refs.has(ref)) return this.refs.get(ref)!;
    if (this.absent(ref)) return null;
    const r = await this.run(['rev-parse', '--verify', ref]);
    if (r.code === 0 && isSha(ref)) this.refs.set(ref, r.stdout.trim());
    return r.code === 0 ? r.stdout.trim() : null;
  }
  async show(ref: string, path: string) {
    if (this.absent(ref)) return null;
    const object = `${this.refs.get(ref) ?? ref}:${path}`;
    if (this.objects.has(object)) return this.objects.get(object)!;
    const r = await this.run(['show', `${ref}:${path}`]);
    if (r.code === 0 && isSha(ref)) this.objects.set(object, r.stdout);
    return r.code === 0 ? r.stdout : null;
  }
  async files(ref: string, path = '') {
    const key = `${ref}:${path}`;
    if (this.trees.has(key)) return this.trees.get(key)!;
    const files = (
      await this.exec(['ls-tree', '-r', '--name-only', ref, ...(path ? ['--', path] : [])])
    )
      .split('\n')
      .filter(Boolean);
    this.trees.set(key, files);
    return files;
  }
  async diff(from: string, to = 'HEAD', trees = false) {
    const range = trees ? [from, to] : [`${from}...${to}`];
    const paths = await this.exec(['diff', '--no-renames', '--name-only', '-z', ...range]);
    return paths.split('\0').filter(Boolean);
  }
  async clean(cwd = this.root) {
    return !(await this.exec(['status', '--porcelain'], { cwd }));
  }
  async fetch() {
    for (const cache of [this.refs, this.objects, this.trees]) cache.clear();
    this.refsLoaded = false;
    this.stale =
      (
        await this.run([
          'fetch',
          'origin',
          '--prune',
          '--no-tags',
          '+refs/heads/*:refs/remotes/origin/*',
          '+refs/tags/adlc/*:refs/adlc-approvals/adlc/*',
        ])
      ).code !== 0;
    if (
      !this.stale &&
      !(await fs.stat(join(this.common, 'refs/remotes/origin/HEAD')).catch(() => false))
    )
      await this.exec([
        'symbolic-ref',
        'refs/remotes/origin/HEAD',
        `refs/remotes/origin/${this.branch}`,
      ]);
    return !this.stale;
  }

  async syncAge() {
    const stamp = await fs.stat(join(this.common, 'FETCH_HEAD')).catch(() => null);
    return stamp ? Math.max(0, Date.now() - stamp.mtimeMs) : null;
  }
  async ancestor(a: string, b: string) {
    return (await this.run(['merge-base', '--is-ancestor', a, b])).code === 0;
  }
  async worktree(ref: string) {
    this.worktrees ??= this.exec(['worktree', 'list', '--porcelain']);
    const path = (await this.worktrees)
      .split('\n\n')
      .find((e) => e.split('\n').includes(`branch refs/heads/${ref}`))
      ?.match(/^worktree (.+)$/m)?.[1];
    return path ? resolve(path) : null;
  }
  async commitFiles(
    tip: string | null,
    files: Record<string, string>,
    key: string,
    epoch: number,
    human = false,
    blobs: Record<string, string> = {},
  ) {
    const temp = await fs.mkdtemp(join(this.common, 'adlc-index-'));
    const env = { GIT_INDEX_FILE: join(temp, 'index') };
    try {
      await this.exec(tip ? ['read-tree', tip] : ['read-tree', '--empty'], { env });
      for (const [path, blob] of Object.entries(blobs))
        await this.exec(['update-index', '--add', '--cacheinfo', '100644', blob, path], { env });
      for (const [path, input] of Object.entries(files)) {
        const blob = await this.exec(['hash-object', '-w', '--stdin'], { input });
        await this.exec(['update-index', '--add', '--cacheinfo', '100644', blob, path], { env });
      }
      const tree = await this.exec(['write-tree'], { env });
      // The message goes through stdin: a `.cmd` shim cuts an argument at its first newline.
      const input = commitMessage(key, epoch, human);
      return await this.exec(['commit-tree', tree, ...(tip ? ['-p', tip] : [])], { env, input });
    } finally {
      await fs.rm(temp, { recursive: true, force: true });
    }
  }
  async update(ref: string, sha: string, old?: string) {
    const result = await this.run(['update-ref', `refs/heads/${ref}`, sha, ...(old ? [old] : [])]);
    const id = /but expected|reference already exists/.test(result.stderr)
      ? 'session.moved'
      : 'git.failed';
    refuse(result.code === 0, id, `adlc next ${ref.replace('adlc/', '')}`, result.stderr);
    this.refs.set(ref, sha);
  }
  async adopt(ref: string, sha: string, old: string | null, parked = false) {
    const cwd = await this.worktree(ref);
    if (!cwd) return this.update(ref, sha, old ?? undefined);
    refuse(await this.clean(cwd), 'sync.dirty', `git -C "${cwd}" diff HEAD`);
    const r = await this.run(parked ? ['reset', '--hard', sha] : ['merge', '--ff-only', sha], {
      cwd,
    });
    refuse(r.code === 0, 'sync.worktree', `git -C "${cwd}" status`, r.stderr);
    this.refs.set(ref, sha);
  }
  /** A non-force push; `absent` also requires that the remote ref does not exist yet. */
  async push(sha: string, ref: string, absent = false) {
    const lease = absent ? [`--force-with-lease=refs/heads/${ref}:`] : [];
    return this.run(['push', '--porcelain', 'origin', `${sha}:refs/heads/${ref}`, ...lease]);
  }
  async accepted(sha: string, ref: string, absent = false) {
    const result = await this.push(sha, ref, absent);
    if (result.code === 0) {
      this.refs.set(`origin/${ref}`, sha);
      this.trees.clear();
      return true;
    }
    if (!(await this.fetch()))
      throw refusal('publish.offline', `adlc next ${ref.slice(5)}`, result.stderr);
    if ((await this.tip(`origin/${ref}`)) === sha) return true;
    const rejected = /\[rejected\]|\[remote rejected\]/.test(result.stdout + result.stderr);
    refuse(rejected, 'publish.failed', `adlc next ${ref.slice(5)}`, result.stderr || result.stdout);
    return false;
  }
  async refresh(ref: string, path: string) {
    const cwd = await this.worktree(ref);
    if (!cwd) return;
    const r = await this.run(['checkout', ref, '--', path], { cwd });
    refuse(r.code === 0, 'session.refresh', `git restore --source=${ref} -- ${path}`, r.stderr);
  }
  async guardFile(ref: string, path: string) {
    const cwd = await this.worktree(ref);
    if (!cwd) return;
    const result = await this.run(['status', '--porcelain', '--', path], { cwd });
    refuse(result.code === 0 && !result.stdout, 'session.dirty', `git diff HEAD -- ${path}`);
  }
}
export const commitMessage = (key: string, epoch: number, human = false) =>
  `adlc: ${key}\n\nAdlc-Key: ${key}\nAdlc-Epoch: ${epoch}\nAdlc-By: ${human ? 'human' : 'cli'}\n`;
export async function repository(cwd: string, empty = false) {
  const directory = (await fs.stat(cwd).catch(() => null))?.isDirectory();
  refuse(directory, 'git.repository', 'git status');
  const ask = '--show-toplevel --path-format=absolute --git-common-dir --symbolic-full-name';
  const location = await proc(
    ['git', 'rev-parse', ...ask.split(' '), '--verify', 'refs/remotes/origin/HEAD'],
    { cwd },
  );
  const [root, common, head] = location.stdout.trim().split('\n');
  // Missing remote HEAD still leaves both repository paths in stdout.
  refuse(root && common, 'git.repository', 'git status');
  let branch = head?.replace(/^refs\/remotes\/origin\//, '') ?? '';
  if (!branch) {
    const remote = await proc(['git', 'ls-remote', '--symref', 'origin', 'HEAD'], { cwd });
    branch = remote.stdout.match(/ref: refs\/heads\/(\S+)\s+HEAD/)?.[1] ?? '';
  }
  if (!branch && empty)
    branch = (await proc(['git', 'branch', '--show-current'], { cwd })).stdout.trim();
  refuse(branch, 'git.default', 'git remote set-head origin -a');
  return new Git(resolve(root!), await fs.realpath(common!), branch);
}

// A fresh sibling then rename replaces links; exclusive link lets an existing writer win.
export async function writeAtomic(path: string, text: string, exclusive = false) {
  await fs.mkdir(dirname(path), { recursive: true });
  const temp = `${path}.${randomBytes(6).toString('hex')}.tmp`;
  await fs.writeFile(temp, text, { flag: 'wx' });
  try {
    if (exclusive) await fs.chmod(temp, 0o755);
    await (exclusive ? fs.link(temp, path) : fs.rename(temp, path));
  } finally {
    await fs.rm(temp, { force: true });
  }
}
export async function lock<T>(git: Git, key: string, action: () => Promise<T>): Promise<T> {
  const dir = join(git.common, 'adlc', 'lock');
  await fs.mkdir(dir, { recursive: true });
  const path = join(dir, key),
    token = `${process.pid} ${randomBytes(8).toString('hex')}`;
  const end = Date.now() + 30_000;
  const candidate = join(dir, `${key}.${randomBytes(8).toString('hex')}`);
  const read = (file: string) => fs.readFile(file, 'utf8').catch(() => '');
  // A hard link is an exclusive create of a file that already holds its whole token.
  const linked = (file: string) =>
    fs.link(candidate, file).then(
      () => true,
      (e: NodeJS.ErrnoException) => {
        if (e.code !== 'EEXIST') throw e;
        return false;
      },
    );
  await fs.writeFile(candidate, token);
  try {
    while (!(await linked(path))) {
      const old = await read(path),
        pid = Number(old.split(' ')[0]);
      let dead = false;
      try {
        if (pid > 0) process.kill(pid, 0);
      } catch (e) {
        dead = (e as NodeJS.ErrnoException).code === 'ESRCH';
      }
      // Eviction is exclusive too: only the waiter holding the grave named after the stale token
      // unlinks that token's lock, so a late waiter can never unlink a live successor.
      // shortcut: a crash while holding a grave keeps that stale lock (exit 5 names it), evict graves if seen.
      const grave = `${path}.${createHash('sha256').update(old).digest('hex')}`;
      if (dead && (await linked(grave))) {
        try {
          if ((await read(path)) === old) await fs.unlink(path);
        } finally {
          await fs.unlink(grave);
        }
        continue;
      }
      refuse(
        Date.now() < end,
        'lock.held',
        `adlc status${key === 'tickets' ? '' : ` ${key}`}`,
        path,
      );
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  } finally {
    await fs.unlink(candidate);
  }
  try {
    return await action();
  } finally {
    if ((await read(path)) === token) await fs.unlink(path);
  }
}

export async function snapshot(git: Git, tracker: string, extra: string[] = []) {
  const refs = git.refsLoaded
    ? ''
    : await git.exec(['for-each-ref', '--format=%(refname:short) %(objectname)']);
  for (const row of refs.split('\n').filter(Boolean)) {
    const [ref, sha] = row.split(' ');
    git.refs.set(ref!, sha!);
  }
  git.refsLoaded = true;
  const files = git.refs.has(`origin/${tracker}`)
    ? await git.files(`origin/${tracker}`, 'tickets/')
    : [];
  const objects = new Set(files.map((p) => `${git.refs.get(`origin/${tracker}`)}:${p}`));
  for (const [ref, sha] of git.refs) {
    const key = ref.match(/^(?:origin\/)?adlc\/(t-[1-9]\d*)$/)?.[1];
    if (key) objects.add(`${sha}:.adlc/sessions/${key}.md`);
  }
  objects.add(`${git.refs.get(`origin/${git.branch}`)}:adlc.yaml`);
  for (const object of extra) objects.add(object);
  for (const object of objects) if (git.objects.has(object)) objects.delete(object);
  if (!objects.size) return;
  const result = await git.run(['cat-file', '--batch'], {
    input: [...objects].join('\n') + '\n',
  });
  refuse(result.code === 0, 'git.failed', 'git status', result.stderr);
  const bytes = Buffer.from(result.stdout);
  let offset = 0;
  for (const object of objects) {
    const end = bytes.indexOf(10, offset),
      header = bytes.subarray(offset, end).toString();
    offset = end + 1;
    if (header.endsWith(' missing')) git.objects.set(object, null);
    else {
      const size = Number(header.split(' ')[2]);
      git.objects.set(object, bytes.subarray(offset, offset + size).toString());
      offset += size + 1;
    }
  }
}
