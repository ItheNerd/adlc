// Invariant (DESIGN §8, ADR 0016): ADLC never deletes, truncates or overwrites anything outside the
// session's own worktree, and inside it removes only what is tracked-and-pushed or listed in
// env.disposable. Links and reparse points (symlinks, junctions) are never followed for deletion or
// writes: a link is unlinked as an entry of its own, or refused. Anything else is refused with the
// exact next command; only a human can --force, and --force never deletes an unlisted file.
import { createHash, randomBytes } from 'node:crypto';
import { cp, lstat, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { basename, dirname, isAbsolute, join, posix, relative } from 'node:path';
import { parseEnv } from 'node:util';
import { inScope, Refusal, requireThat, type Command } from './contracts.js';
import { command, type Config } from './config.js';
import type { Git } from './git.js';
import { proc } from './proc.js';
import { identity, loadSession, machine, type Document } from './session.js';

const free = async (base: number) => {
  const servers = Array.from({ length: 10 }, () => createServer());
  try {
    // Hold the whole block while probing: concurrent partial probes otherwise collide forever.
    for (const [i, server] of servers.entries())
      await new Promise<void>((done, fail) => {
        server
          .once('error', fail)
          .listen({ port: base + i, host: '127.0.0.1', exclusive: true }, done);
      });
    return true;
  } catch {
    return false;
  } finally {
    const open = servers.filter((s) => s.listening);
    await Promise.all(open.map((s) => new Promise((done) => s.close(done))));
  }
};
/** §8 step 2: the fnv1a block for repo + key, or the next free one. */
async function portBase(repo: string, key: string) {
  let hash = 0x811c9dc5;
  for (const byte of Buffer.from(repo + key)) hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
  for (let tries = 0; tries < 20; tries++) {
    const base = 20000 + ((hash + tries) % 1000) * 10;
    if (await free(base)) return String(base);
  }
  throw new Refusal(7, 'env.ports', 'No free port block in 20 tries', `adlc env up ${key}`);
}
async function worktree(git: Git, key: string) {
  const cwd = await git.worktree(`adlc/${key}`),
    next = (await git.tip(`origin/adlc/${key}`)) ? `adlc take ${key}` : 'adlc status';
  requireThat(cwd, 'env.no-worktree', 'No session worktree in this clone', next);
  return cwd;
}
type Seen = Map<string, Promise<boolean>>;
const isLink = (path: string) =>
  lstat(path).then(
    (s) => s.isSymbolicLink(),
    () => false,
  );
/** The first link (symlink or junction) at or above `rel` in `root`; lstat never follows one. */
async function linkAt(root: string, rel: string, seen: Seen = new Map()) {
  const parts = rel.split('/').filter((p) => p && p !== '.');
  for (let i = 1; i <= parts.length; i++) {
    const p = parts.slice(0, i).join('/');
    if (!seen.has(p)) seen.set(p, isLink(join(root, p)));
    if (await seen.get(p)) return p;
  }
}
/** `<cwd>/.adlc.env`, ADLC-owned (hooks must not append); a link or directory there is refused. */
export async function dotenv(cwd: string) {
  const path = join(cwd, '.adlc.env'),
    found = await lstat(path).catch(() => null);
  requireThat(!found || found.isFile(), 'env.linked', `${path} is a link`, `rm "${path}"`);
  const text = found ? await readFile(path, 'utf8') : '';
  return { path, text, exists: !!found, vars: parseEnv(text) };
}
/** A fresh sibling temp file renamed into place: rename replaces a link, never writes through it. */
async function put(path: string, text: string) {
  const temp = `${path}.${randomBytes(6).toString('hex')}.tmp`;
  await writeFile(temp, text, { flag: 'wx' });
  await rename(temp, path).catch((error) =>
    rm(temp, { force: true }).then(() => Promise.reject(error)),
  );
}
// Single quotes are literal in dotenv, sh and Compose; parseEnv also reads a backtick-quoted `'`.
const serialize = (vars: Record<string, string>) =>
  Object.entries(vars).map(([name, value]) => {
    const q = value.includes("'") ? '`' : "'";
    const ok = !/[\r\n]/.test(value) && !value.includes(q);
    requireThat(ok, 'env.value', `${name} cannot be quoted in .adlc.env`, 'git diff -- adlc.yaml');
    return `${name}=${q}${value}${q}\n`;
  });
type Env = NodeJS.Dict<string>;
type At = { git: Git; config: Config; key: string; cwd: string };
async function hook(name: 'create' | 'stop', { git, config, key, cwd }: At, env: Env) {
  const argv = config.env.hooks[name],
    retry = `adlc env ${name === 'create' ? 'up' : 'down'} ${key}`;
  if (!argv.length) return;
  const cmd = command(argv, key, git.root);
  requireThat(await proc.available(cmd[0], cwd), 'env.hook-missing', cmd[0], retry, 7);
  const r = await proc(cmd, { cwd, env });
  requireThat(!r.code, `env.${name}-failed`, `hooks.${name}: ${r.stderr.slice(-2000)}`, retry);
}
async function up(git: Git, config: Config, key: string) {
  // Fenced read-only on the published session: env never syncs, so it never pushes the branch.
  const published = (await git.tip(`origin/adlc/${key}`)) ? `origin/adlc/${key}` : undefined;
  const doc = await loadSession(git, key, published);
  const holder = doc.meta.claim.holder,
    next = holder ? `adlc status ${key}` : `adlc take ${key}`;
  requireThat(holder === (await identity(git)), 'claim.held', 'Not the holder', next, 5);
  const cwd = await worktree(git, key),
    main = dirname(git.common);
  const ignored = (await git.run(['check-ignore', '-q', '.adlc.env'], { cwd })).code === 0;
  const exclude = join(git.common, 'info', 'exclude').replaceAll('\\', '/');
  const fix = `node -e "fs.appendFileSync('${exclude}', '\\n.adlc.env\\n')"`;
  requireThat(ignored, 'env.unignored', '.adlc.env must be gitignored', fix);
  const file = await dotenv(cwd);
  // §8 step 1: files the include list names (gitignore syntax) that are also gitignored.
  const include = `--exclude-from=${join(main, config.env.include)}`;
  const listed = await git.run(['ls-files', '-z', '--others', '--ignored', include], { cwd: main });
  const check = ['check-ignore', '-z', '--stdin'];
  const copy = await git.run(check, { cwd: main, input: listed.code ? '' : listed.stdout });
  for (const f of copy.stdout.split('\0').filter(Boolean)) {
    const link = await linkAt(cwd, f);
    requireThat(!link, 'env.linked', `${link} is a link`, `git -C "${cwd}" status --ignored`);
    await cp(join(main, f), join(cwd, f), { force: false });
  }
  const repo = basename(main),
    clone = createHash('sha1').update(git.common).digest('hex').slice(0, 6);
  // A rerun keeps a valid block that came up (its own services hold it) or that is still free.
  const saved = Number(file.vars.ADLC_PORT_BASE);
  const valid = Number.isInteger(saved) && saved >= 20000 && saved < 30000 && saved % 10 === 0;
  const keep = valid && (file.text.startsWith('# up\n') || (await free(saved)));
  const vars = {
    ADLC_KEY: key,
    ADLC_EPOCH: String(doc.meta.claim.epoch),
    ADLC_WORKTREE: cwd,
    ADLC_PORT_BASE: keep ? String(saved) : await portBase(repo, key),
    ADLC_PORT_SPAN: '10',
    ADLC_MACHINE: await machine(git),
    COMPOSE_PROJECT_NAME: `${repo}-${key}-${clone}`.toLowerCase().replace(/[^a-z0-9_-]/g, '-'),
  };
  const text = serialize(vars).join('');
  await put(file.path, text);
  await hook('create', { git, config, key, cwd }, vars);
  await put(file.path, `# up\n${text}`); // only a block that came up is owned; down drops this
  return { key, ...vars };
}
/** --rm's entries: untracked/ignored files (a link standing for all git listed behind it). */
async function entries(git: Git, cwd: string, disposable: string[], force: boolean) {
  const status = ['status', '--porcelain', '-z', '--ignored', '--untracked-files=all'];
  const fields = (await git.exec(status, { cwd })).split('\0'),
    seen: Seen = new Map(),
    files = new Set<string>(),
    links = new Set<string>(),
    kept: string[] = [];
  for (let i = 0; i < fields.length; i++) {
    const [xy, path] = [fields[i]!.slice(0, 2), fields[i]!.slice(3)];
    if (/^[RC]/.test(xy)) i++; // a rename's source path follows as a field of its own
    if (!path) continue;
    if (!/^(\?\?|!!)$/.test(xy)) {
      if (!force) kept.push(path); // tracked dirt: only a human may discard it
      continue;
    }
    const link = await linkAt(cwd, path, seen); // git lists files behind a junction as inside
    if (link) links.add(link);
    files.add(link ?? path.replace(/\/$/, ''));
  }
  // Tracked files behind a link live outside the worktree: never removable, even with --force.
  for (const t of (await git.exec(['ls-files', '-z'], { cwd })).split('\0').filter(Boolean)) {
    const link = await linkAt(cwd, posix.dirname(t), seen);
    if (link) kept.push(link);
  }
  const listed = (f: string) =>
    inScope(f, disposable) || (links.has(f) && inScope(`${f}/x`, disposable));
  kept.push(...[...files].filter((f) => !listed(f)));
  return { files, kept: [...new Set(kept)] };
}
async function down(git: Git, config: Config, key: string, remove: boolean, force: boolean) {
  requireThat(!force || remove, 'env.flags', '--force needs --rm', `adlc env down ${key}`, 2);
  const human = !force || process.env.ADLC_AGENT !== '1';
  requireThat(human, 'env.force-human', '--force is human-only', `adlc env down ${key} --rm`, 8);
  const cwd = await worktree(git, key),
    main = dirname(git.common),
    retry = `cd "${main}" && adlc env down ${key} --rm${force ? ' --force' : ''}`;
  // Windows cannot delete a process's own working directory: refuse before anything changes.
  const here = relative(await realpath(cwd), await realpath(process.cwd()));
  const inside = remove && !here.startsWith('..') && !isAbsolute(here);
  requireThat(!inside, 'env.rm-inside', 'Run --rm from outside its worktree', retry);
  const file = await dotenv(cwd);
  await hook('stop', { git, config, key, cwd }, file.vars);
  if (file.text.startsWith('# up\n')) await put(file.path, file.text.slice(5));
  if (!remove) return { key, worktree: cwd, removed: false };
  requireThat(!(await isLink(cwd)), 'env.linked', `${cwd} is a link`, 'adlc status');
  const { files, kept } = await entries(git, cwd, config.env.disposable, force);
  const why = `Commit, delete or list in env.disposable: ${kept.join(', ')}`;
  requireThat(!kept.length, 'env.rm-kept', why, `git -C "${cwd}" status --ignored`);
  const remote = await git.tip(`origin/adlc/${key}`);
  requireThat(
    force || (remote && (await git.ancestor((await git.tip(`adlc/${key}`))!, remote))),
    'env.rm-unpushed',
    `adlc/${key} has commits origin lacks`,
    `git -C "${cwd}" push origin adlc/${key}`,
  );
  // rm unlinks a link entry and never descends through one (Node's recursive rm uses lstat).
  for (const f of files)
    await rm(join(cwd, f), { recursive: true, force: true }).catch((e: Error) => {
      throw new Refusal(7, 'env.rm-failed', `${f}: ${e.message}`, retry);
    });
  const removal = ['worktree', 'remove', ...(force ? ['--force'] : []), cwd];
  const r = await git.run(removal, { cwd: main });
  requireThat(!r.code, 'env.rm-failed', `git worktree remove: ${r.stderr.slice(-2000)}`, retry, 7);
  return { key, worktree: cwd, removed: true };
}

/** `start --spawn`: this machine's agent, checked before anything is published. */
export async function agent(git: Git, config: Config, key: string) {
  const argv = config.machines[await machine(git)]?.agent ?? [];
  const need = 'Configure this machine agent in adlc.yaml';
  requireThat(argv.length, 'start.agent', need, `adlc start ${key}`);
  const cmd = command(argv, key, git.root);
  const found = await proc.available(cmd[0], git.root);
  requireThat(found, 'start.agent-missing', 'Agent is missing from PATH', `adlc start ${key}`, 7);
  const log = join(git.common, 'adlc', 'logs', key, 'agent.log');
  return (cwd: string) => proc.spawnDetached(cmd, cwd, log);
}
const quote = (s: string) => `'${s.replaceAll("'", `'\\''`)}'`;
type Envelope = { ok: boolean; code: number; data?: { worktree?: unknown } } & Refused;
type Refused = { next?: { cmd?: string }; problems?: { id?: string; msg?: string }[] };
/** ADLC envelopes in remote stdout; any other line (a login banner) is not protocol. */
const envelopes = (stdout: string) =>
  stdout.split(/\r?\n/).flatMap((line): Envelope[] => {
    try {
      const e = JSON.parse(line);
      return typeof e?.code === 'number' && typeof e.ok === 'boolean' ? [e] : [];
    } catch {
      return [];
    }
  });
/** `handoff --to`, checked before the release; the step it returns takes, env-ups and spawns. */
export async function remote(git: Git, config: Config, key: string, name: string) {
  const { ssh: alias = '', path = '', agent = [] } = config.machines[name] ?? {};
  const control = (v: string) => !v || Array.from(v).some((c) => c < ' '); // NUL, newline, escapes
  const valid = !control(alias) && !control(path) && /^[^-\s]\S*$/.test(alias);
  const why = `${name} needs a valid ssh alias and path (have: ${Object.keys(config.machines).join(', ')})`;
  requireThat(valid, 'handoff.machine', why, `git diff origin/${git.branch} -- adlc.yaml`);
  const found = await proc.available('ssh', git.root);
  requireThat(found, 'handoff.ssh', 'ssh is missing from PATH', `adlc status ${key}`, 7);
  const ssh = ['ssh', '-o', 'BatchMode=yes', '--', alias] as const;
  const at = path.startsWith('~/') ? `~/${quote(path.slice(2))}` : quote(path);
  const there = (cmd: string) => `ssh ${alias} -- "cd ${at} && ${cmd.replaceAll('"', "'")}"`;
  const take = `cd ${at} && git fetch origin && adlc take ${key} --json && adlc env up ${key} --json`;
  /** `retry` recovers when the remote sent no fix of its own (ssh, shell or git failed). */
  return async (retry: string) => {
    const r = await proc([...ssh, take]);
    const [taken, ready] = envelopes(r.stdout),
      failed = [taken, ready].find((e) => e && !e.ok);
    if (r.code || !ready?.ok) {
      const step = !taken ? 'ssh, cd or git fetch' : !taken.ok ? 'take' : 'env up';
      const p = failed?.problems?.[0],
        tail = (r.stderr || r.stdout).slice(-2000);
      // adlc's own exit codes cross ssh unchanged; ssh (255), shell, git or bugs (1) are exit 7.
      const code = failed && [2, 3, 4, 5, 7, 8].includes(failed.code) ? failed.code : 7;
      const fix = failed?.next?.cmd ? there(failed.next.cmd) : retry;
      const why = `${name} ${step}: ${p ? `${p.id}: ${p.msg}` : tail}`;
      throw new Refusal(code, 'handoff.remote', why, fix);
    }
    const cwd = taken!.data?.worktree;
    const lost = there(`adlc status ${key}`);
    requireThat(typeof cwd === 'string', 'handoff.remote', 'No worktree in reply', lost, 7);
    if (agent.length) {
      const log = `"$(git rev-parse --path-format=absolute --git-common-dir)/adlc/logs/${key}"`;
      const argv = command(agent, key, git.root).map(quote).join(' ');
      const run = `ADLC_AGENT=1 nohup ${argv} > ${log}/agent.log 2>&1 < /dev/null &`;
      const line = `cd ${quote(cwd)} && mkdir -p ${log} && ${run}`;
      // Awaited: ssh returns once the agent is in the background, so exit 0 acknowledges the launch.
      const s = await proc([...ssh, line], { timeoutMs: 60_000 });
      const failure = `${name} holds ${key}; agent launch: ${(s.stderr || s.stdout).slice(-2000)}`;
      requireThat(!s.code, 'handoff.spawn', failure, `ssh ${alias} -- ${quote(line)}`, 7);
    }
    return { machine: name, worktree: cwd, spawned: agent.length > 0 };
  };
}

export const commands: Command<Git, Config, Document>[] = [
  {
    name: 'env',
    synopsis: 'up key | down key [--rm [--force]]',
    purpose: 'Ports, .adlc.env and hooks; down stops, --rm removes a clean worktree',
    positionals: 1,
    key: 'required',
    keyPosition: 1,
    args: { rm: { type: 'boolean' }, force: { type: 'boolean' } },
    async run({ git, config, arg, key, values: v }) {
      const valid = arg === 'up' || arg === 'down';
      requireThat(valid, 'env.command', 'Choose up or down', `adlc env up ${key}`, 2);
      if (arg === 'down') {
        const data = await down(git, config, key, !!v.rm, !!v.force);
        const why = data.removed ? 'Worktree removed; branch kept' : 'Owned compute stopped';
        return { data, next: { cmd: `adlc status ${key}`, why } };
      }
      requireThat(
        !v.rm && !v.force,
        'env.flags',
        'up takes no --rm or --force',
        `adlc env up ${key}`,
        2,
      );
      const data = await up(git, config, key);
      const cmd = `cd "${data.ADLC_WORKTREE}" && adlc next ${key} --card`;
      return { data, next: { cmd, why: 'Environment ready' } };
    },
  },
];
