import { commandInfo } from './contracts.js';
import platforms from '../templates/platforms.json' with { type: 'json' };
import { mkdir } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';
import { join } from 'node:path';
import { type Command, archivePath, inScope, onlyBoxFlips, product, refuse } from './contracts.js';
import { checkNames, refusal } from './contracts.js';

import { type Config, command, template } from './config.js';

import type { Git } from './git.js';
import { proc } from './proc.js';
import * as session from './session.js';
type Doc = session.Document;
import { dotenv } from './env.js';

export async function taskFile(git: Git, config: Config, doc: session.Document) {
  const s = doc.meta,
    path = template(config.plan.tasks, s.key, git.root),
    ref = s.stage === 'land' ? (s.gates.verify?.sha ?? 'HEAD') : 'HEAD',
    prefix = `openspec/changes/${s.key}/`;
  let text = await git.show(ref, path);
  if (text === null && path.startsWith(prefix) && ['build', 'verify', 'land'].includes(s.stage)) {
    const archived = (await git.files(ref, archivePath))
      .filter((p) => p.endsWith(`-${s.key}/${path.slice(prefix.length)}`))
      .at(-1);
    if (archived) text = await git.show(ref, archived);
  }
  return { path, text };
}

async function selected(git: Git, config: Config, doc: session.Document) {
  const { verify } = config;
  const paths = (await git.diff(doc.meta.base.sha)).filter((p) => !p.startsWith('.adlc/'));
  const profiles = paths
    .map((p) => verify.rules.find((r) => inScope(p, r.paths))?.profile ?? verify.fallback)
    .filter((p): p is string => !!p);
  const names = new Set(profiles.flatMap((p) => verify.profiles[p]!));
  const { text } = await taskFile(git, config, doc);
  for (const m of (text ?? '').matchAll(/\(check:\s*([^)]+)\)/g))
    for (const name of checkNames(m[1]!)) names.add(name);
  return [...names];
}
function stamp(config: Config, name: string, git: Git, key = '', base = '') {
  const check = config.verify.checks[name]!;
  return session
    .hash(JSON.stringify([check, command(check.run, key, git.root, base)]))
    .slice(7, 19);
}
export async function unchanged(git: Git, sha: string, tasks: string, head = 'HEAD') {
  const moved = await git.diff(sha, head, true);
  if (product(moved).length) return false;
  const paired = new Set<string>();
  for (const p of moved
    .filter((p) => p.startsWith('openspec/'))
    .sort((a, b) => Number(a.includes('/archive/')) - Number(b.includes('/archive/')))) {
    if (paired.has(p)) continue;
    const [was, is] = await Promise.all([git.show(sha, p), git.show(head, p)]);
    if (p === tasks && was !== null && is !== null && onlyBoxFlips(was, is)) continue;
    const source = p.match(/^openspec\/changes\/(t-\d+)\/(.+)$/);
    if (!source || was === null || is !== null) return false;
    const archive = moved.find(
      (a) =>
        new RegExp(`^${archivePath}[^/]+-${source[1]}/`).test(a) && a.endsWith(`/${source[2]}`),
    );
    if (!archive) return false;
    if ((await git.show(sha, archive)) !== null || (await git.show(head, archive)) !== was)
      return false;
    paired.add(archive);
  }
  return true;
}
export async function fresh(
  git: Git,
  config: Config,
  row: session.Session['proof'][string] | undefined,
  check: string,
  tasks = '',
  key = '',
  base = '',
) {
  if (
    !row ||
    !config.verify.checks[check] ||
    row.exit !== 0 ||
    row.cmd !== stamp(config, check, git, key, base) ||
    !(await git.tip(row.sha)) ||
    !(await unchanged(git, row.sha, tasks))
  )
    return false;
  const labels = config.machines[row.machine]?.labels ?? [];
  return config.verify.checks[check]!.machines.every((l) => {
    const os = platforms[l as keyof typeof platforms];
    return labels.includes(l) && (!os || os === row.platform);
  });
}
export async function runProof(git: Git, config: Config, doc: Doc, requested: string[]) {
  const s = doc.meta,
    key = s.key,
    names = requested.length ? [...new Set(requested)] : await selected(git, config, doc);
  const known = Object.keys(config.verify.checks),
    cwd = await git.worktree(`adlc/${key}`);
  refuse(names.length, 'proof.none', `adlc proof ${key} ${known[0] ?? '--help'}`);
  refuse(
    names.every((n) => known.includes(n)),
    'proof.unknown',
    `adlc proof ${key}`,
  );
  const add = `git worktree add "${git.root}/../${key}" adlc/${key}`;
  refuse(cwd === git.root, 'proof.cwd', cwd ? `cd "${cwd}"` : add);
  const head = (await git.tip('HEAD'))!,
    clean = await git.clean(),
    rows: session.Session['proof'] = {};
  const host = s.claim.holder!.split('/')[0]!,
    configured = await session.machine(git),
    why = `adlc.machine ${configured} disagrees with claim holder ${host}`;
  refuse(
    !configured || configured === host,
    'proof.machine',
    `git config adlc.machine "${host}"`,
    why,
  );
  for (const name of names) {
    const check = config.verify.checks[name]!,
      began = Date.now();
    let ready = true;
    if (check.env === 'ready') {
      const file = await dotenv(cwd!),
        retry = `adlc env up ${key}`,
        cmd = command(config.env.hooks.ready, key, git.root);
      refuse(file.text.startsWith('# up\n') && file.vars.ADLC_READY_AT, 'env.not-up', retry);
      if (cmd.length) {
        refuse(await proc.available(cmd[0], cwd!), 'env.hook-missing', retry, cmd[0]);
        ready = (await proc(cmd, { cwd, env: file.vars })).code === 0;
      }
    }
    const argv = command(check.run, key, git.root, s.base.sha);
    const dir = join(git.common, 'adlc', 'logs', key);
    await mkdir(dir, { recursive: true });
    const log = createWriteStream(join(dir, `${name}.log`));
    log.on('error', () => {}); // finished() propagates disk errors before a row is written.
    const onOutput = (chunk: string) => {
      log.write(chunk);
      process.stderr.write(chunk);
    };
    let exit = 1;
    try {
      if (ready) {
        const r = await proc(argv, { cwd, timeoutMs: check.timeout * 1000, onOutput });
        exit = r.timedOut ? 1 : (r.code ?? 1);
      } else onOutput('env ready failed\n');
    } catch (error) {
      throw refusal('proof.unavailable', `adlc proof ${key} ${name}`, (error as Error).message);
    } finally {
      log.end();
      await finished(log);
    }
    const ms = Date.now() - began,
      { platform } = process,
      { epoch } = s.claim;
    const cmd = stamp(config, name, git, key, s.base.sha);
    rows[name] = { exit, sha: head, ms, machine: host, platform, epoch, at: session.now(), cmd };
  }
  const cleanAfter = await git.clean();
  const diagnostic = !clean || head !== (await git.tip('HEAD')) || !cleanAfter;
  const failed = Object.values(rows).some((r) => r.exit !== 0),
    bare = failed && !(await dotenv(cwd!)).exists, // a new worktree has no dependencies yet
    install = bare && config.env.hooks.create.length > 0; // red before the create hook ran
  if (!diagnostic) {
    Object.assign(s.proof, rows);
    for (const [name, row] of Object.entries(rows)) {
      s.rounds.red[name] = row.exit === 0 ? 0 : (s.rounds.red[name] ?? 0) + (install ? 0 : 1);
      if (s.rounds.red[name] < 2) continue;
      if (s.rounds.rung < config.roles.builder.escalate.length) {
        s.rounds.rung++;
        s.rounds.red = {};
      } else session.stop(doc, 'stuck', ['Escalation exhausted; provide guidance']);
    }
    await session.writeSession(git, doc, true);
  }
  const rerun = `adlc proof ${key} ${names.join(' ')}`;
  const next = doc.meta.wait
    ? { cmd: `adlc approve ${key} -m "Answer"`, why: 'Escalation exhausted' }
    : {
        cmd:
          diagnostic && !cleanAfter
            ? `git add -A && git commit -m "Finish changes" && ${rerun}`
            : diagnostic || failed
              ? `${install ? `adlc env up ${key} && ` : ''}${rerun}`
              : ['build', 'verify'].includes(s.stage)
                ? `adlc advance ${key}`
                : `adlc next ${key} --card`,
        why: diagnostic
          ? 'Diagnostic run; use a clean, stable HEAD'
          : install
            ? 'New worktree: env up runs env.hooks.create (install dependencies), then rerun proof'
            : failed
              ? `Fix the failing checks${bare ? ' (or install dependencies via env.hooks.create)' : ''} and rerun proof`
              : `${s.stage}: submit with adlc advance ${key}`,
      };
  return { rows, diagnostic, failed, next };
}

export const commands: Command<Git, Config, session.Document>[] = [
  {
    ...commandInfo('proof.proof'),

    async run({ git, config, doc, rest }) {
      session.refuseIfWaiting(doc, 'proof');
      const result = await runProof(git, config, doc, rest);
      return {
        data: result,
        next: result.next,
        code: doc.meta.wait ? 4 : result.diagnostic || result.failed ? 3 : 0,
      };
    },
  },
];
export async function verifyProofs(git: Git, config: Config, doc: Doc, named?: string[]) {
  const { key, proof } = doc.meta,
    tasks = template(config.plan.tasks, key, git.root),
    names = named ?? (await selected(git, config, doc)),
    why = 'needs fresh passing proof on a permitted machine';
  refuse(names.length, 'proof.none', `adlc next ${key} --card`);
  for (const name of names)
    refuse(
      await fresh(git, config, proof[name], name, tasks, key, doc.meta.base.sha),
      'proof.stale',
      `adlc proof ${key} ${name}`,
      `${name} ${why}`,
    );
}
