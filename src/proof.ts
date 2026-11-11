import platforms from '../templates/platforms.json' with { type: 'json' };
import { mkdir } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';
import { join } from 'node:path';
import { inScope, product, requireThat, Refusal, type Command } from './contracts.js';
import { command, template, type Config } from './config.js';
import type { Git } from './git.js';
import { proc } from './proc.js';
import * as session from './session.js';
import { dotenv } from './env.js';

export async function taskFile(git: Git, config: Config, doc: session.Document) {
  const s = doc.meta,
    path = template(config.plan.tasks, s.key, git.root),
    ref = s.stage === 'land' ? (s.gates.verify?.sha ?? 'HEAD') : 'HEAD',
    prefix = `openspec/changes/${s.key}/`;
  let text = await git.show(ref, path);
  // Land can archive before sending a base merge or conflict back through build/verify.
  if (text === null && path.startsWith(prefix) && ['build', 'verify', 'land'].includes(s.stage)) {
    const archived = (await git.files(ref, 'openspec/changes/archive/'))
      .filter((p) => p.endsWith(`-${s.key}/${path.slice(prefix.length)}`))
      .at(-1);
    if (archived) text = await git.show(ref, archived);
  }
  return { path, text };
}

async function selected(git: Git, config: Config, doc: session.Document) {
  const paths = (await git.diff(doc.meta.base.sha)).filter((p) => !p.startsWith('.adlc/'));
  const profiles = new Set(
    paths
      .map(
        (p) =>
          config.verify.rules.find((r) => inScope(p, r.paths))?.profile ?? config.verify.fallback,
      )
      .filter((p): p is string => !!p),
  );
  const names = new Set([...profiles].flatMap((p) => config.verify.profiles[p]!));
  const { text } = await taskFile(git, config, doc);
  for (const m of (text ?? '').matchAll(/\(check:\s*([^)]+)\)/g))
    m[1]!
      .split(/[ ,]+/)
      .filter(Boolean)
      .forEach((n) => names.add(n));
  return [...names];
}
export async function fresh(
  git: Git,
  config: Config,
  row: session.Session['proof'][string] | undefined,
  check: string,
) {
  if (
    !row ||
    row.exit !== 0 ||
    !(await git.tip(row.sha)) ||
    product(await git.diff(row.sha, 'HEAD', true)).length
  )
    return false;
  const labels = config.machines[row.machine]?.labels ?? [];
  return config.verify.checks[check]!.machines.every((l) => {
    const os = platforms[l as keyof typeof platforms];
    return labels.includes(l) && (!os || os === row.platform);
  });
}
async function runProof(git: Git, config: Config, doc: session.Document, requested: string[]) {
  const s = doc.meta,
    key = s.key,
    names = requested.length ? [...new Set(requested)] : await selected(git, config, doc);
  requireThat(
    names.length,
    'proof.none',
    'No check selected',
    `adlc proof ${key} ${Object.keys(config.verify.checks)[0] ?? '--help'}`,
  );
  requireThat(
    names.every((n) => Object.hasOwn(config.verify.checks, n)),
    'proof.unknown',
    'Only configured named checks may run',
    `adlc proof ${key}`,
    2,
  );
  const cwd = await git.worktree(`adlc/${key}`);
  requireThat(
    cwd === git.root,
    'proof.cwd',
    'Run proof from the session worktree',
    cwd ? `cd "${cwd}"` : `git worktree add "${git.root}/../${key}" adlc/${key}`,
  );
  const head = (await git.tip('HEAD'))!,
    clean = await git.clean(),
    rows: session.Session['proof'] = {};
  const host = s.claim.holder!.split('/')[0]!,
    configured = await session.machine(git);
  requireThat(
    !configured || configured === host,
    'proof.machine',
    `adlc.machine ${configured} disagrees with claim holder ${host}`,
    `git config adlc.machine "${host}"`,
    5,
  );
  for (const name of names) {
    const check = config.verify.checks[name]!,
      began = Date.now();
    let ready = true;
    if (check.env === 'ready' && config.env.hooks.ready.length) {
      const file = await dotenv(cwd!),
        retry = `adlc env up ${key}`,
        cmd = command(config.env.hooks.ready, key, git.root);
      requireThat(file.exists, 'env.not-up', '.adlc.env is missing', retry);
      requireThat(await proc.available(cmd[0], cwd!), 'env.hook-missing', cmd[0], retry, 7);
      ready = (await proc(cmd, { cwd, env: file.vars })).code === 0;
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
      throw new Refusal(
        7,
        'proof.unavailable',
        (error as Error).message,
        `adlc proof ${key} ${name}`,
      );
    } finally {
      log.end();
      await finished(log);
    }
    rows[name] = {
      exit,
      sha: head,
      ms: Date.now() - began,
      machine: host,
      platform: process.platform,
      epoch: s.claim.epoch,
      at: session.now(),
    };
  }
  const cleanAfter = await git.clean();
  const diagnostic = !clean || head !== (await git.tip('HEAD')) || !cleanAfter;
  if (!diagnostic) {
    Object.assign(s.proof, rows);
    for (const [name, row] of Object.entries(rows)) {
      s.rounds.red[name] = row.exit === 0 ? 0 : (s.rounds.red[name] ?? 0) + 1;
      if (s.rounds.red[name] < 2) continue;
      if (s.rounds.rung < config.roles.builder.escalate.length) {
        s.rounds.rung++;
        s.rounds.red = {};
      } else {
        s.state = 'awaiting-human';
        s.wait = {
          reason: 'stuck',
          q: ['Escalation exhausted; provide guidance'],
          at: session.now(),
        };
      }
    }
    await session.writeSession(git, doc, true);
  }
  const failed = Object.values(rows).some((r) => r.exit !== 0);
  const rerun = `adlc proof ${key} ${names.join(' ')}`;
  const next = {
    cmd:
      diagnostic && !cleanAfter
        ? `git add -A && git commit -m "Finish changes" && ${rerun}`
        : diagnostic || failed
          ? rerun
          : `adlc advance ${key}`,
    why: diagnostic
      ? 'Diagnostic run; use a clean, stable HEAD'
      : failed
        ? 'Fix the failing checks and rerun proof'
        : 'Evaluate build gate',
  };
  return { rows, diagnostic, failed, next };
}

export const commands: Command<Git, Config, session.Document>[] = [
  {
    name: 'proof',
    synopsis: 'key [check...]',
    purpose: 'Run configured checks and record proof',
    key: 'required',
    session: 'holder',
    positionals: 'many',
    async run({ git, config, doc, rest }) {
      session.refuseIfWaiting(doc, 'proof');
      const result = await runProof(git, config, doc, rest);
      if (doc.meta.wait)
        result.next = {
          cmd: `adlc approve ${doc.meta.key} -m "Guidance"`,
          why: 'Escalation exhausted',
        };
      return {
        data: result,
        next: result.next,
        code: doc.meta.wait ? 4 : result.diagnostic || result.failed ? 3 : 0,
      };
    },
  },
];
export async function verifyProofs(git: Git, config: Config, doc: session.Document) {
  const s = doc.meta,
    names = await selected(git, config, doc);
  requireThat(names.length, 'proof.none', 'No checks selected', `adlc next ${s.key} --card`);
  for (const name of names)
    requireThat(
      await fresh(git, config, s.proof[name], name),
      'proof.stale',
      `${name} needs fresh passing proof on a permitted machine`,
      `adlc proof ${s.key} ${name}`,
    );
}
