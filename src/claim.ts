import { quote, refuse, refusal, Refusal, type Command } from './contracts.js';
import defaults from '../templates/vocabulary.json' with { type: 'json' };
import { identity, holds, loadSession, now, commitSession, sessionPath } from './session.js';
import { park, pushFirst, checkpoint, readInput, view } from './session.js';
import { recordAnswers, type Document, sessionSchema, hash } from './session.js';
import * as C from './contracts.js';
import { approval, authorize, checkSigning } from './approval.js';
import { randomBytes } from 'node:crypto';

import { z } from 'zod';
import { type Tracker, createTracker } from './tracker/index.js';

import { mkdir, readdir } from 'node:fs/promises';
import { dirname } from 'node:path';

import { type Config, worktreePath, command } from './config.js';

import { type Git, lock } from './git.js';

import { proc } from './proc.js';
import { agent, remote } from './env.js';
import { type Ticket, ranked, revision } from './tracker/markdown.js';

export async function sync(git: Git, key: string, stale: boolean, human = false) {
  const ref = `adlc/${key}`,
    remote = await git.tip(`origin/${ref}`),
    local = await git.tip(ref);
  refuse(remote || (stale && local), 'session.missing', `adlc start ${key}`);
  if (remote && local && remote !== local) {
    if (await git.ancestor(local, remote)) {
      await git.adopt(ref, remote, local);
    } else if (await git.ancestor(remote, local)) {
      const cached = await loadSession(git, key, remote),
        own = await loadSession(git, key, local);
      if (!(await holds(git, cached.meta.claim, own.meta.claim.epoch))) await park(git, own);
      if (!stale && !(await git.accepted(local, ref))) return sync(git, key, git.stale, human);
    } else await park(git, await loadSession(git, key, local));
  }
  const doc = await loadSession(git, key, local ? ref : `origin/${ref}`);
  if (human) return doc;
  const mine = await holds(git, doc.meta.claim);
  if (mine && !local) throw refusal('session.detached', `adlc take ${key}`);
  refuse(mine, 'claim.held', doc.meta.claim.holder ? `adlc status ${key}` : `adlc take ${key}`);
  return doc;
}
export async function admit(
  git: Git,
  config: Config,
  tracker: Tracker,
  ticket: Ticket,
  scope: string[],
  overlap = false,
  idle = 'adlc status --ready', // start's cap NEXT is plain status
) {
  const merged = new Set(await git.files(`origin/${git.branch}`, '.adlc/sessions/'));
  const docs = await Promise.all(
    [...git.refs.keys()]
      .filter((ref) => /^origin\/adlc\/t-[1-9]\d*$/.test(ref))
      .map((ref) => loadSession(git, ref.split('/').at(-1)!, ref)),
  );
  for (const doc of docs)
    if (!doc.meta.claim.holder) await approval(git, config, doc, doc.tip, 'human');
  const live = docs.filter(
      (doc) =>
        doc.meta.key !== ticket.key && C.isLive(doc.meta, merged.has(sessionPath(doc.meta.key))),
    ),
    all = await tracker.list();
  const running = new Set(live.filter((d) => d.meta.state === 'running').map((d) => d.meta.key));
  const yielder = ranked(all).findLast((t) => running.has(t.key));
  const room = live.length < config.concurrency.max_live_sessions,
    ready = 'adlc status --ready';
  const yieldTo =
    ticket.priority === 0 && yielder && `adlc handoff ${yielder.key} -m "yield to P0"`;
  refuse(room, 'start.cap', yieldTo || idle);
  const tickets = new Map(all.map((t) => [t.key, t]));
  const conflict = overlap ? undefined : C.admission(config, ticket, live, tickets, scope);
  refuse(!conflict, 'start.admission', ready, conflict);
  const bounded =
    !ticket.files.length ||
    scope.every((p) =>
      ticket.files.some(
        (f) =>
          p === f ||
          (f.endsWith('/**') && p.startsWith(f.slice(0, -2))) ||
          (!/[?*[{(!]/.test(p) && C.inScope(p, [f])),
      ),
    );
  refuse(
    overlap || bounded,
    'start.admission',
    `adlc ticket edit ${ticket.key} ${scope.map((p) => `--files=${C.quote(p)}`).join(' ')}`,
    'Plan scope exceeds ticket files; update the ticket and obtain scope approval',
  );
}
async function workspace(git: Git, config: Config, key: string) {
  const existing = await git.worktree(`adlc/${key}`),
    path = existing ?? worktreePath(config, key, git.root);
  if (existing) refuse(await git.clean(existing), 'take.dirty', `git -C "${existing}" diff HEAD`);
  else {
    const entries = await readdir(path).catch((e: NodeJS.ErrnoException) => {
      refuse(e.code === 'ENOENT', 'start.worktree', `adlc status ${key}`, e.message);
      return [];
    });
    const why = 'Worktree path occupied; choose another env.root';
    refuse(!entries.length, 'start.worktree', `git diff origin/${git.branch} -- adlc.yaml`, why);
    await mkdir(dirname(path), { recursive: true });
  }
  return {
    path,
    attach: async () => {
      if (!existing) await git.exec(['worktree', 'add', path, `adlc/${key}`]);
      git.worktrees = undefined;
      return path;
    },
  };
}
async function claim(git: Git, epoch: number) {
  const secret = randomBytes(32).toString('hex');
  await git.exec(['config', '--local', `adlc.release${hash(secret).slice(7)}`, secret]);
  return { holder: await identity(git), epoch, at: now(), token_hash: hash(secret) };
}
async function take(git: Git, config: Config, key: string, steal: boolean) {
  refuse(!(await createTracker(git, config).done(key)), 'take.terminal', `adlc status ${key}`);
  refuse(!steal || !C.isAgent(), 'take.human', `adlc take ${key}`);
  const ref = `adlc/${key}`,
    { path, attach } = await workspace(git, config, key),
    me = await identity(git);
  let doc = await loadSession(git, key, `origin/${ref}`);
  await approval(git, config, doc, doc.tip, 'human');
  refuse(!C.terminal(doc.meta), 'take.terminal', 'adlc status');
  const local = await git.tip(ref);
  if (local && !(await git.ancestor(local, doc.tip))) {
    if (doc.meta.claim.holder === me && !steal && (await git.ancestor(doc.tip, local)))
      doc = await sync(git, key, false);
    else await park(git, await loadSession(git, key, local), false);
  }
  if (!doc.meta.claim.holder) {
    const tracker = createTracker(git, config);
    await admit(git, config, tracker, await tracker.get(key), doc.meta.scope);
  }
  if (doc.meta.claim.holder !== me || steal)
    doc = await pushFirst(
      git,
      key,
      async (d) => {
        const holder = d.meta.claim.holder;
        refuse(!holder || steal, 'claim.held', `adlc status ${key}`, `Ask ${holder} to handoff`);
        if (steal)
          d.body = C.putSection(d.body, 'Handoff', `stolen from ${holder}@${d.meta.claim.epoch}`);
        d.meta.claim = await claim(git, d.meta.claim.epoch + 1);
      },
      steal,
      steal ? authorize(git, config) : undefined,
    );
  const current = await git.tip(ref);
  if (current !== doc.tip)
    await git.adopt(ref, doc.tip, current, !!current && !(await git.ancestor(current, doc.tip)));
  await attach();
  const head = await git.exec(['rev-parse', 'HEAD'], { cwd: path });
  refuse(head === doc.tip, 'session.moved', `adlc take ${key}`);
  return { ...doc.meta, worktree: path, head };
}

function attached<T extends { worktree: string; key: string }>(data: T, config: Config) {
  const { create, ready } = config.env.hooks,
    checks = Object.values(config.verify.checks);
  const env = create.length || ready.length || checks.some((c) => c.env === 'ready');
  const cmd = `cd "${data.worktree}" && adlc ${env ? 'env up' : 'next'} ${data.key}`;
  const why = 'Open one chat in the session worktree';
  return { data, next: { cmd: env ? cmd : `${cmd} --card`, why } };
}
export const commands: Command<Git, Config, Document>[] = [
  {
    ...C.commandInfo('claim.start'),

    async run({ git, config, key, stale, values: v }) {
      refuse(!stale, 'start.offline', `adlc start ${key}`);
      await checkSigning(git, config);
      const tracker = createTracker(git, config),
        ticket = await tracker.get(key);
      const gates = C.stringFlag(v, 'human')?.split(',') ?? [];
      const human = z.array(C.humanGates.exclude(['merge'])).parse(gates);
      const data = await lock(git, key, async () => {
        refuse(ticket.status !== 'dropped', 'start.closed', 'adlc status --ready');
        const preflight = C.readiness(ticket).join(),
          edit = `adlc ticket edit ${key}`,
          // `--label=` form: PowerShell drops an empty quoted argument.
          labels = ticket.labels
            .filter((l) => l !== 'needs-review')
            .map((l) => `--label=${/[\s,;]/.test(l) ? `"${l}"` : l}`);
        refuse(!preflight.includes('size'), 'start.unsized', `${edit} --size xs`);
        const gaps = preflight.match(/missing [A-Z][a-z ]+/g)?.join(', ');
        refuse(!gaps, 'start.no-verification', `${edit} --body -`, gaps);
        refuse(
          !preflight.includes('needs-review'),
          'start.needs-review',
          `${edit} ${labels.join(' ') || '--label='}`,
        );
        for (const blocker of ticket.blocked_by)
          refuse(await tracker.done(blocker), 'start.blocked', `adlc status ${blocker}`, blocker);
        const ref = `adlc/${key}`;
        refuse(!(await git.tip(`origin/${ref}`)), 'start.exists', `adlc take ${key}`);
        refuse(!v['allow-overlap'] || !C.isAgent(), 'start.overlap-human', `adlc start ${key}`);
        const { path, attach } = await workspace(git, config, key);
        await admit(git, config, tracker, ticket, [], !!v['allow-overlap'], 'adlc status');
        const launch = v.spawn ? await agent(git, config, key) : null;
        if (config.concurrency.gate.length) {
          const r = await proc(command(config.concurrency.gate, key, git.root), {
            cwd: git.root,
            timeoutMs: 30_000,
          });
          const state = C.usage(r.code, r.stdout),
            after = state.split(' until ')[1];
          refuse(
            state === 'ok',
            'start.queued',
            `adlc start ${key}${after ? `  # retry after ${after}` : ''}`,
            r.stderr.slice(-2000),
          );
        }
        const base = (await git.tip(`origin/${git.branch}`))!;
        const meta = sessionSchema.parse({
          ...defaults.session,
          key,
          ticket: { ref: key, kind: ticket.kind, rev: revision(ticket) },
          base: { branch: git.branch, sha: base },
          human: [...new Set([...config.human.gates, ...human])],
          claim: await claim(git, 1),
          rounds: { repair: 0, plan: 0, cap: config.rounds.cap, rung: 0, red: {} },
        });
        const doc = { meta, body: C.putSection('', 'Brief', '') };
        if (v['allow-overlap']) recordAnswers(doc, ['start --allow-overlap'], false);
        const sha = await commitSession(git, doc, base);
        if (v['allow-overlap']) await authorize(git, config)(doc, sha);
        if (!(await git.accepted(sha, ref, true))) {
          refuse(!(await git.tip(`origin/${ref}`)), 'start.exists', `adlc take ${key}`);
          throw refusal(
            'start.admission',
            'adlc status --ready',
            'Concurrent admission changed; check live sessions',
          );
        }
        await git.update(ref, sha);
        await attach();
        await launch?.(path);
        return { ...meta, worktree: path };
      });
      return attached(data, config);
    },
  },
  {
    ...C.commandInfo('claim.take'),

    async run({ git, config, key, stale, values: v }) {
      refuse(!stale, 'take.offline', `adlc take ${key}`);
      const out = attached(await take(git, config, key, !!v.steal), config);
      out.next.why = `Verified HEAD ${out.data.head}; epoch ${out.data.claim.epoch}`;
      return out;
    },
  },
  {
    ...C.commandInfo('claim.handoff'),

    async run({ git, config, doc, key, rest, values: v }) {
      const input = C.stringFlag(v, 'input'),
        to = C.stringFlag(v, 'to');
      const note = input ? await readInput(input, 'handoff', key) : C.listFlag(v, 'm').join('\n');
      const go = to ? await remote(git, config, key, to) : null; // checked before the release
      const message = to ? `${note}\nTo: ${to}` : note;
      const cwd = await git.worktree(`adlc/${key}`);
      refuse(
        message.trim() && message.split(/\r?\n/).length <= 30 && !C.hasHeading(message),
        'handoff.note',
        `adlc handoff ${key} --input -`,
      );
      refuse(!C.terminal(doc.meta), 'session.terminal', 'adlc status --ready');
      refuse(
        v.commit || !rest.length,
        'usage.args',
        `adlc handoff ${key} -m "Note"`,
        'pathspec requires --commit',
      );
      if (v.commit) await checkpoint(git, config, doc, { paths: rest, message: note });
      refuse(!cwd || (await git.clean(cwd)), 'handoff.dirty', 'git commit');
      const { holder, epoch, token_hash } = doc.meta.claim;
      const secret = (
        await git.run(['config', '--local', '--get', `adlc.release${token_hash?.slice(7)}`])
      ).stdout.trim();
      refuse(hash(secret) === token_hash, 'claim.lost', `adlc take ${key} --steal`);
      const release = (d: Document) => {
        const same = d.meta.claim.holder === holder && d.meta.claim.epoch === epoch;
        refuse(same, 'claim.lost', `adlc status ${key}`);
        d.body = C.putSection(d.body, 'Handoff', message);
        d.meta.claim.holder = null;
        d.meta.claim.release = secret;
      };
      const data = view(await pushFirst(git, key, release, false));
      const next = { cmd: `adlc status ${key}`, why: to ? `Taken on ${to}` : 'Claim released' };
      if (!go) return { data, next };
      const first = note.split(/\r?\n/)[0]!;
      const retry = `adlc handoff ${key} -m ${quote(first)} --to ${quote(to!)}`;
      try {
        return { data: { ...data, remote: await go(retry) }, next };
      } catch (error) {
        // T4: never strand a released claim. Take it back unless the machine (or anyone) holds it.
        const back = await take(git, config, key, false).catch(() => null);
        await git.fetch();
        const current = view(await loadSession(git, key, `origin/adlc/${key}`)),
          e = error as Refusal;
        if (!current.claim.holder) e.cmd = e.fix = `adlc take ${key}`;
        else if (!back && e.cmd === retry) e.cmd = e.fix = go.recover;
        e.message += `; claim ${back ? 'is back on' : 'held by'} ${current.claim.holder}`;
        throw Object.assign(e, { data: current });
      }
    },
  },
];
