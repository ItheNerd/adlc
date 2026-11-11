import { createHash } from 'node:crypto';
import { cp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { basename, dirname, join } from 'node:path';
import { parseEnv } from 'node:util';
import { inScope, Refusal, requireThat, type Command } from './contracts.js';
import { command, type Config } from './config.js';
import type { Git } from './git.js';
import { proc } from './proc.js';
import { loadSession, machine } from './session.js';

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
    await Promise.all(
      servers
        .filter((s) => s.listening)
        .map((s) => new Promise<void>((done) => s.close(() => done()))),
    );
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
  const cwd = await git.worktree(`adlc/${key}`);
  requireThat(cwd, 'env.no-worktree', 'No session worktree in this clone', `adlc take ${key}`);
  return cwd;
}
const envFile = async (cwd: string) =>
  parseEnv(await readFile(join(cwd, '.adlc.env'), 'utf8').catch(() => ''));
async function hook(git: Git, config: Config, name: 'create' | 'stop', key: string, cwd: string) {
  const argv = config.env.hooks[name],
    retry = `adlc env ${name === 'create' ? 'up' : 'down'} ${key}`;
  if (!argv.length) return;
  const cmd = command(argv, key, git.root);
  requireThat(await proc.available(cmd[0], cwd), 'env.hook-missing', cmd[0], retry, 7);
  const r = await proc(cmd, { cwd, env: await envFile(cwd) });
  requireThat(!r.code, `env.${name}-failed`, `hooks.${name}: ${r.stderr.slice(-2000)}`, retry);
}
async function up(git: Git, config: Config, key: string) {
  const cwd = await worktree(git, key),
    main = dirname(git.common);
  const ignored = (await git.run(['check-ignore', '-q', '.adlc.env'], { cwd })).code === 0;
  requireThat(ignored, 'env.unignored', '.adlc.env must be gitignored', 'adlc doctor --fix');
  // §8 step 1: files the include list names (gitignore syntax) that are also gitignored.
  const include = `--exclude-from=${join(main, config.env.include)}`;
  const listed = await git.run(['ls-files', '-z', '--others', '--ignored', include], { cwd: main });
  const check = ['check-ignore', '-z', '--stdin'];
  const copy = await git.run(check, { cwd: main, input: listed.code ? '' : listed.stdout });
  for (const f of copy.stdout.split('\0').filter(Boolean))
    await cp(join(main, f), join(cwd, f), { force: false });
  const repo = basename(main),
    clone = createHash('sha1').update(git.common).digest('hex').slice(0, 6);
  const vars = {
    ADLC_KEY: key,
    ADLC_EPOCH: String((await loadSession(git, key)).meta.claim.epoch),
    ADLC_WORKTREE: cwd,
    // A rerun keeps its block: the bind test would collide with this session's own services.
    ADLC_PORT_BASE: (await envFile(cwd)).ADLC_PORT_BASE ?? (await portBase(repo, key)),
    ADLC_PORT_SPAN: '10',
    ADLC_MACHINE: await machine(git),
    COMPOSE_PROJECT_NAME: `${repo}-${key}-${clone}`.toLowerCase().replace(/[^a-z0-9_-]/g, '-'),
  };
  // Single quotes are literal in dotenv and Compose: Windows `\` and spaces survive.
  const text = Object.entries(vars).map(([name, value]) => `${name}='${value}'\n`);
  await writeFile(join(cwd, '.adlc.env'), text.join(''));
  await hook(git, config, 'create', key, cwd);
  return vars;
}
async function down(git: Git, config: Config, key: string, remove: boolean, force: boolean) {
  const human = !force || process.env.ADLC_AGENT !== '1';
  requireThat(human, 'env.force-human', '--force is human-only', `adlc env down ${key} --rm`, 8);
  const cwd = await worktree(git, key);
  await hook(git, config, 'stop', key, cwd);
  if (!remove) return { key, worktree: cwd, removed: false };
  if (!force) {
    const status = ['status', '--porcelain', '-z', '--ignored', '--untracked-files=all'];
    const entries = (await git.exec(status, { cwd })).split('\0').filter(Boolean),
      path = (entry: string) => entry.slice(3);
    const disposable = (e: string) =>
      /^(\?\?|!!) /.test(e) && inScope(path(e), config.env.disposable);
    const kept = entries.filter((e) => !disposable(e));
    requireThat(
      !kept.length,
      'env.rm-kept',
      `Commit, delete or list in env.disposable: ${kept.map(path).join(', ')}`,
      `git -C "${cwd}" status --ignored`,
    );
    const remote = await git.tip(`origin/adlc/${key}`);
    requireThat(
      remote && (await git.ancestor((await git.tip(`adlc/${key}`))!, remote)),
      'env.rm-unpushed',
      `adlc/${key} has commits origin lacks`,
      `git -C "${cwd}" push origin adlc/${key}`,
    );
    await Promise.all(entries.map((e) => rm(join(cwd, path(e)), { recursive: true, force: true })));
  }
  const removal = ['worktree', 'remove', ...(force ? ['--force'] : []), cwd];
  await git.exec(removal, { cwd: dirname(git.common) });
  return { key, worktree: cwd, removed: true };
}

/** `start --spawn`: this machine's agent, checked before anything is published. */
export async function agent(git: Git, config: Config, key: string) {
  const argv = config.machines[await machine(git)]?.agent ?? [];
  requireThat(argv.length, 'start.agent', 'Configure this machine agent', `adlc start ${key}`);
  const cmd = command(argv, key, git.root);
  const found = await proc.available(cmd[0], git.root);
  requireThat(found, 'start.agent-missing', 'Agent is missing from PATH', `adlc start ${key}`, 7);
  const log = join(git.common, 'adlc', 'logs', key, 'agent.log');
  return (cwd: string) => proc.spawnDetached(cmd, cwd, log);
}
const quote = (s: string) => `'${s.replaceAll("'", `'\\''`)}'`;
/** `handoff --to`, checked before the release; the step it returns takes, env-ups and spawns. */
export async function remote(git: Git, config: Config, key: string, name: string) {
  const m = config.machines[name],
    next = `git diff origin/${git.branch} -- adlc.yaml`;
  requireThat(m?.ssh && m.path, 'handoff.machine', `${name} needs ssh and path`, next);
  const found = await proc.available('ssh', git.root);
  requireThat(found, 'handoff.ssh', 'ssh is missing from PATH', `adlc status ${key}`, 7);
  const ssh = ['ssh', '-o', 'BatchMode=yes', m.ssh!, '--'] as const;
  const logs = join(git.common, 'adlc', 'logs', key);
  const at = m.path.startsWith('~/') ? `~/${quote(m.path.slice(2))}` : quote(m.path);
  const take = `cd ${at} && git fetch origin && adlc take ${key} --json && adlc env up ${key} --json`;
  return async () => {
    const r = await proc([...ssh, take]);
    // adlc's own exit codes cross ssh unchanged; ssh (255), shell or git failures are external.
    const code = [0, 2, 3, 4, 5, 7, 8].includes(r.code!) ? r.code! : 7;
    const why = `${name}: ${(r.stderr || r.stdout).slice(-2000)}`;
    if (code) throw new Refusal(code, 'handoff.remote', why, `ssh ${m.ssh} -- "${take}"`);
    const taken = JSON.parse(r.stdout.split(/\r?\n/).find((l) => l.startsWith('{'))!);
    const cwd: string = taken.data.worktree,
      log = `"$(git rev-parse --path-format=absolute --git-common-dir)/adlc/logs/${key}"`;
    if (m.agent?.length) {
      const argv = command(m.agent, key, git.root).map(quote).join(' ');
      const run = `ADLC_AGENT=1 nohup ${argv} > ${log}/agent.log 2>&1 < /dev/null &`;
      const line = `cd ${quote(cwd)} && mkdir -p ${log} && ${run}`;
      await proc.spawnDetached([...ssh, line], git.root, join(logs, 'agent.log'));
    }
    return { machine: name, worktree: cwd, spawned: !!m.agent?.length };
  };
}

export const commands: Command<Git, Config>[] = [
  {
    name: 'env',
    synopsis: 'up|down key [--rm [--force]]',
    purpose: 'Ports, .adlc.env and hooks; down stops, --rm removes a clean worktree',
    positionals: 1,
    key: 'required',
    keyPosition: 1,
    args: { rm: { type: 'boolean' }, force: { type: 'boolean' } },
    async run({ git, config, arg, key, values: v }) {
      const valid = arg === 'up' || arg === 'down';
      requireThat(valid, 'env.command', 'Choose up or down', `adlc env up ${key}`, 2);
      if (arg === 'up') {
        const data = await up(git, config, key);
        const cmd = `cd "${data.ADLC_WORKTREE}" && adlc next ${key}`;
        return { data, next: { cmd, why: 'Environment ready' } };
      }
      const data = await down(git, config, key, !!v.rm, !!v.force);
      const why = data.removed ? 'Worktree removed; branch kept' : 'Owned compute stopped';
      return { data, next: { cmd: `adlc status ${key}`, why } };
    },
  },
];
