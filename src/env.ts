import { commandInfo } from './contracts.js';
import { approval } from './approval.js';
import { createHash } from 'node:crypto';
import { cp, lstat, readdir, readFile, realpath, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { createServer } from 'node:net';
import { basename, dirname, join, posix } from 'node:path';
import { parseEnv } from 'node:util';
import { type Command, inScope, isAgent, within, refuse, refusal, quote } from './contracts.js';

import { type Config, command, worktreePath } from './config.js';

import { type Git, writeAtomic } from './git.js';

import { proc } from './proc.js';
import { type Document, holds, loadSession, machine } from './session.js';

const free = async (base: number) => {
  const servers = Array.from({ length: 10 }, () => createServer());
  try {
    const at = (i: number) => ({ port: base + i, host: '127.0.0.1', exclusive: true });
    for (const [i, server] of servers.entries())
      await new Promise((done, fail) => server.once('error', fail).listen(at(i), () => done(i)));
    return true;
  } catch {
    return false;
  } finally {
    const open = servers.filter((s) => s.listening);
    await Promise.all(open.map((s) => new Promise((done) => s.close(done))));
  }
};
// shortcut: one temp dir per OS user, so other users' sessions are unseen; use a shared root then.
const reservation = (base: number) => join(tmpdir(), 'adlc-ports', String(base));
const holder = (base: number) => readFile(reservation(base), 'utf8').catch(() => '');
const taken = async (base: number, owner: string) => {
  const held = await holder(base);
  return !!held && held !== owner && !!(await stat(held).catch(() => null));
};
async function reserve(base: number, owner: string) {
  if (await taken(base, owner)) return false;
  if ((await holder(base)) === owner) return true;
  await rm(reservation(base), { force: true });
  return writeAtomic(reservation(base), owner, true)
    .then(() => true)
    .catch(() => false);
}
async function portBase(repo: string, key: string, owner: string) {
  let hash = 0x811c9dc5;
  for (const byte of Buffer.from(repo + key)) hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
  for (let i = 0, tries = 0; i < 1000 && tries < 20; i++) {
    const base = 20000 + ((hash + i) % 1000) * 10;
    if (await taken(base, owner)) continue;
    if ((await free(base)) && (await reserve(base, owner))) return String(base);
    tries++;
  }
  throw refusal('env.ports', `adlc env up ${key}`);
}
async function worktree(git: Git, key: string) {
  const cwd = await git.worktree(`adlc/${key}`),
    next = (await git.tip(`origin/adlc/${key}`)) ? `adlc take ${key}` : 'adlc status';
  refuse(cwd, 'env.no-worktree', next);
  return cwd;
}
const isLink = async (path: string) =>
  (await lstat(path).catch(() => null))?.isSymbolicLink() ?? false;
async function linkAt(root: string, rel: string) {
  const parts = rel.split('/').filter((p) => p && p !== '.');
  const prefix = (i: number) => join(root, ...parts.slice(0, i + 1));
  const links = await Promise.all(parts.map((_, i) => isLink(prefix(i))));
  const found = links.indexOf(true);
  return found < 0 ? undefined : parts.slice(0, found + 1).join('/');
}
export async function dotenv(cwd: string) {
  const path = join(cwd, '.adlc.env'),
    found = await lstat(path).catch(() => null);
  refuse(!found || found.isFile(), 'env.linked', `rm "${path}"`, path);
  const text = found ? await readFile(path, 'utf8') : '';
  return { path, text, exists: !!found, vars: parseEnv(text) };
}
const serialize = (vars: Record<string, string>) =>
  Object.entries(vars).map(([name, value]) => {
    const q = value.includes("'") ? '`' : "'";
    const ok = !/[\r\n]/.test(value) && !value.includes(q);
    refuse(ok, 'env.value', 'git diff -- adlc.yaml', name);
    return `${name}=${q}${value}${q}\n`;
  });
type Env = NodeJS.Dict<string>;
type At = { git: Git; config: Config; key: string; cwd: string };
async function hook(name: 'create' | 'ready' | 'stop', { git, config, key, cwd }: At, env: Env) {
  const argv = config.env.hooks[name],
    retry = `adlc env ${name === 'stop' ? 'down' : 'up'} ${key}`;
  if (!argv.length) return;
  const cmd = command(argv, key, git.root);
  refuse(await proc.available(cmd[0], cwd), 'env.hook-missing', retry, cmd[0]);
  const r = await proc(cmd, { cwd, env });
  refuse(!r.code, `env.${name}-failed`, retry, r.stderr.slice(-2000));
}
async function up(git: Git, config: Config, key: string) {
  refuse(!git.stale, 'publish.offline', `adlc env up ${key}`);
  const cwd = await worktree(git, key),
    main = dirname(git.common);
  const published = (await git.tip(`origin/adlc/${key}`)) ? `origin/adlc/${key}` : undefined;
  const doc = await loadSession(git, key, published);
  const next = doc.meta.claim.holder ? `adlc status ${key}` : `adlc take ${key}`;
  refuse(await holds(git, doc.meta.claim), 'claim.held', next);
  const ignored = (await git.run(['check-ignore', '-q', '.adlc.env'], { cwd })).code === 0;
  const exclude = join(git.common, 'info', 'exclude').replaceAll('\\', '/');
  const fix = `node -e "fs.appendFileSync('${exclude}', '\\n.adlc.env\\n')"`;
  refuse(ignored, 'env.unignored', fix);
  const file = await dotenv(cwd);
  for (const name of await readdir(cwd))
    if (/^\.adlc\.env\.[a-f0-9]{12}\.tmp$/.test(name) && (await lstat(join(cwd, name))).isFile())
      await rm(join(cwd, name));
  const include = `--exclude-from=${join(main, config.env.include)}`;
  const listed = await git.run(['ls-files', '-z', '--others', '--ignored', include], { cwd: main });
  const check = ['check-ignore', '-z', '--stdin'];
  const copy = await git.run(check, { cwd: main, input: listed.code ? '' : listed.stdout });
  for (const f of copy.stdout.split('\0').filter(Boolean)) {
    const link = await linkAt(cwd, f);
    refuse(!link, 'env.linked', `git -C "${cwd}" status --ignored`, link);
    await cp(join(main, f), join(cwd, f), { force: false });
  }
  const repo = basename(main),
    clone = createHash('sha1').update(git.common).digest('hex').slice(0, 6);
  const saved = Number(file.vars.ADLC_PORT_BASE);
  const valid = Number.isInteger(saved) && saved >= 20000 && saved < 30000 && saved % 10 === 0;
  const keep =
    valid && (await reserve(saved, cwd)) && (file.text.startsWith('# up\n') || (await free(saved)));
  const vars = {
    ADLC_KEY: key,
    ADLC_EPOCH: String(doc.meta.claim.epoch),
    ADLC_WORKTREE: cwd,
    ADLC_PORT_BASE: keep ? String(saved) : await portBase(repo, key, cwd),
    ADLC_PORT_SPAN: '10',
    ADLC_MACHINE: await machine(git),
    COMPOSE_PROJECT_NAME: `${repo}-${key}-${clone}`.toLowerCase().replace(/[^a-z0-9_-]/g, '-'),
  };
  await writeAtomic(file.path, serialize(vars).join(''));
  await hook('create', { git, config, key, cwd }, vars);
  await hook('ready', { git, config, key, cwd }, vars);
  const head = await git.exec(['rev-parse', 'HEAD'], { cwd }),
    ready = { ...vars, ADLC_READY_AT: new Date().toISOString(), ADLC_READY_HEAD: head };
  await writeAtomic(file.path, `# up\n${serialize(ready).join('')}`);
  return { key, ...ready };
}
async function entries(git: Git, cwd: string, disposable: string[], force: boolean) {
  const status = ['status', '--porcelain', '-z', '--ignored', '--untracked-files=all'];
  const fields = (await git.exec(status, { cwd })).split('\0'),
    files = new Set(await readdir(cwd)),
    kept: string[] = [];
  const tracked = (await git.exec(['ls-files', '-z'], { cwd })).split('\0').filter(Boolean);
  files.delete('.git');
  for (const path of tracked) {
    files.delete(path.split('/')[0]!);
    if (await linkAt(cwd, posix.dirname(path))) kept.push(path);
  }
  for (let i = 0; i < fields.length; i++) {
    const [xy, path] = [fields[i]!.slice(0, 2), fields[i]!.slice(3)];
    if (/^[RC]/.test(xy)) i++; // a rename's source path follows as a field of its own
    if (!path) continue;
    if (!/^(\?\?|!!)$/.test(xy)) {
      if (!force) kept.push(path); // tracked dirt: only a human may discard it
      continue;
    }
    files.add(path.split('/')[0]!);
  }
  kept.push(
    ...[...files].filter(
      (f) =>
        tracked.some((t) => t === f || t.startsWith(`${f}/`)) ||
        !(inScope(f, disposable) || disposable.includes(`${f}/**`)),
    ),
  );
  return { files, kept: [...new Set(kept)] };
}
export async function down(git: Git, config: Config, key: string, remove: boolean, force: boolean) {
  refuse(!force || remove, 'env.flags', `adlc env down ${key}`, '--force needs --rm');
  refuse(!force || !isAgent(), 'env.force-human', `adlc env down ${key} --rm`);
  if (force) {
    const doc = await loadSession(git, key);
    await approval(git, config, doc, doc.tip!, 'force', 'sign');
  }
  const main = dirname(git.common),
    retry = `cd "${main}" && adlc env down ${key} --rm${force ? ' --force' : ''}`,
    recovery = join(git.common, 'adlc', 'env', key),
    residue = parseEnv(await readFile(recovery, 'utf8').catch(() => '')).ADLC_WORKTREE;
  // Git can unregister a worktree and then fail on a Windows handle: the residue is removed here.
  const finish = async (path: string) => {
    refuse(
      path === worktreePath(config, key, main) && !(await isLink(path)),
      'env.linked',
      retry,
      path,
    );
    const gone = { recursive: true, force: true, maxRetries: 5, retryDelay: 200 };
    await rm(path, gone).catch((e: Error) => {
      throw refusal('env.rm-failed', retry, e.message);
    });
    await rm(recovery, { force: true });
    return { key, worktree: path, removed: true };
  };
  if (remove && residue && !(await git.worktree(`adlc/${key}`))) return finish(residue);
  const cwd = await worktree(git, key);
  const inside = remove && within(await realpath(cwd), await realpath(process.cwd()));
  refuse(!inside, 'env.rm-inside', retry);
  const file = await dotenv(cwd);
  if (!file.exists) file.vars = parseEnv(await readFile(recovery, 'utf8').catch(() => ''));
  await hook('stop', { git, config, key, cwd }, file.vars);
  if (file.text.startsWith('# up\n')) await writeAtomic(file.path, file.text.slice(5));
  if (!remove) return { key, worktree: cwd, removed: false };
  refuse(!(await isLink(cwd)), 'env.linked', 'adlc status', cwd);
  const { files, kept } = await entries(git, cwd, config.env.disposable, force);
  const why = `Commit, delete or list in env.disposable: ${kept.join(', ')}`;
  refuse(!kept.length, 'env.rm-kept', `git -C "${cwd}" status --ignored`, why);
  const ref = `adlc/${key}`,
    remote = await git.tip(`origin/${ref}`),
    local = await git.tip(ref);
  if (!force && local && (!remote || !(await git.ancestor(local, remote)))) {
    const paths = remote ? await git.diff(remote, local, true) : [];
    const evidence = paths.length && paths.every((p) => /^(\.adlc\/evidence|openspec)\//.test(p));
    const landed = local === (await git.tip(`origin/${git.branch}`));
    refuse(
      remote && (landed || evidence),
      'env.rm-unpushed',
      `git -C "${cwd}" push origin ${ref}`,
      key,
    );
    const doc = await loadSession(git, key);
    refuse(await holds(git, doc.meta.claim), 'claim.held', `adlc take ${key}`);
    refuse(await git.accepted(local, ref), 'env.rm-unpushed', `adlc take ${key}`, key);
  }
  const saved = { ...(file.vars as Record<string, string>), ADLC_WORKTREE: cwd };
  await writeAtomic(recovery, serialize(saved).join(''));
  for (const f of files)
    await rm(join(cwd, f), { recursive: true, force: true }).catch((e: Error) => {
      throw refusal('env.rm-failed', retry, `${f}: ${e.message}`);
    });
  const removal = ['worktree', 'remove', ...(force ? ['--force'] : []), cwd];
  const r = await git.run(removal, { cwd: main });
  const listed = await git.exec(['worktree', 'list', '--porcelain']);
  const stuck = r.code && listed.includes(`worktree ${cwd.replaceAll('\\', '/')}`);
  refuse(!stuck, 'env.rm-failed', retry, r.stderr.slice(-2000));
  const base = Number(file.vars.ADLC_PORT_BASE);
  if ((await holder(base)) === cwd) await rm(reservation(base), { force: true });
  return finish(cwd);
}

export async function agent(git: Git, config: Config, key: string) {
  const argv = config.machines[await machine(git)]?.agent ?? [];
  refuse(argv.length, 'start.agent', `adlc start ${key}`);
  const cmd = command(argv, key, git.root);
  const found = await proc.available(cmd[0], git.root);
  refuse(found, 'start.agent-missing', `adlc start ${key}`);
  const log = join(git.common, 'adlc', 'logs', key, 'agent.log');
  return (cwd: string) => proc.spawnDetached(cmd, cwd, log);
}
type Envelope = { ok: boolean; code: number; data?: { worktree?: unknown } } & Refused;
type Refused = { next?: { cmd?: string }; problems?: { id?: string; msg?: string }[] };
const envelopes = (stdout: string) =>
  stdout.split(/\r?\n/).flatMap((line): Envelope[] => {
    try {
      const e = JSON.parse(line);
      return typeof e?.code === 'number' && typeof e.ok === 'boolean' ? [e] : [];
    } catch {
      return [];
    }
  });
export async function remote(git: Git, config: Config, key: string, name: string) {
  const { ssh: alias = '', path = '', agent = [] } = config.machines[name] ?? {};
  const control = (v: string) => !v || Array.from(v).some((c) => c < ' '); // NUL, newline, escapes
  const valid = !control(alias) && !control(path) && /^[^-\s]\S*$/.test(alias);
  const why = `${name} needs a valid ssh alias and path (have: ${Object.keys(config.machines).join(', ')})`;
  refuse(valid, 'handoff.machine', `git diff origin/${git.branch} -- adlc.yaml`, why);
  const found = await proc.available('ssh', git.root);
  refuse(found, 'handoff.ssh', `adlc status ${key}`);
  const ssh = ['ssh', '-o', 'BatchMode=yes', '--', alias] as const;
  const at = path.startsWith('~/') ? `~/${quote(path.slice(2))}` : quote(path);
  const destination = /^[\w.-]+$/.test(alias) ? alias : quote(alias);
  const there = (cmd: string) => `ssh -- ${destination} ${quote(`cd ${at} && ${cmd}`)}`;
  const take = `cd ${at} && git fetch origin && adlc take ${key} --json && adlc env up ${key} --json`;
  const go = async (retry: string) => {
    const r = await proc([...ssh, take]);
    const [taken, ready] = envelopes(r.stdout),
      failed = [taken, ready].find((e) => e && !e.ok);
    if (r.code || !ready?.ok) {
      const step = !taken ? 'ssh, cd or git fetch' : !taken.ok ? 'take' : 'env up';
      const p = failed?.problems?.[0],
        tail = (r.stderr || r.stdout).slice(-2000);
      const code = failed && [2, 3, 4, 5, 7, 8].includes(failed.code) ? failed.code : 7;
      const fix = failed?.next?.cmd
        ? there(failed.next.cmd)
        : taken?.ok
          ? there(`adlc env up ${key}`)
          : retry;
      const why = `${name} ${step}: ${p ? `${p.id}: ${p.msg}` : tail}`;
      throw refusal('handoff.remote', fix, why, code);
    }
    const cwd = taken!.data?.worktree;
    const lost = there(`adlc status ${key}`);
    refuse(typeof cwd === 'string', 'handoff.remote', lost, 'No worktree in reply');
    if (agent.length) {
      const log = `"$(git rev-parse --path-format=absolute --git-common-dir)/adlc/logs/${key}"`;
      const argv = command(agent, key, git.root).map(quote).join(' ');
      const run = `ADLC_AGENT=1 nohup ${argv} > ${log}/agent.log 2>&1 < /dev/null & pid=$!; kill -0 "$pid" 2>/dev/null || wait "$pid"`;
      const line = `cd ${quote(cwd)} || exit; command -v ${quote(command(agent, key, git.root)[0])} >/dev/null || exit; mkdir -p ${log} || exit; ${run}`;
      const s = await proc([...ssh, line], { timeoutMs: 60_000 });
      const failure = `${name} holds ${key}; agent launch: ${(s.stderr || s.stdout).slice(-2000)}`;
      refuse(!s.code, 'handoff.spawn', `ssh -- ${destination} ${quote(line)}`, failure);
    }
    return { machine: name, worktree: cwd, spawned: agent.length > 0 };
  };
  return Object.assign(go, { recover: there(`adlc env up ${key}`) });
}

export const commands: Command<Git, Config, Document>[] = [
  {
    ...commandInfo('env.env'),

    async run({ git, config, arg, key, values: v }) {
      const valid = arg === 'up' || arg === 'down';
      refuse(valid, 'env.command', `adlc env up ${key}`);
      if (arg === 'down') {
        const data = await down(git, config, key, !!v.rm, !!v.force);
        const why = data.removed ? 'Worktree removed; branch kept' : 'Owned compute stopped';
        return { data, next: { cmd: `adlc status ${key}`, why } };
      }
      refuse(!v.rm && !v.force, 'env.flags', `adlc env up ${key}`, 'up takes no --rm or --force');
      const data = await up(git, config, key);
      const cmd = `cd "${data.ADLC_WORKTREE}" && adlc next ${key} --card`;
      return { data, next: { cmd, why: 'Environment ready' } };
    },
  },
];
