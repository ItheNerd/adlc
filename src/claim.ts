import { z } from 'zod';
import { createTracker, type Tracker } from './tracker/index.js';
import { mkdir, readdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import {
  putSection,
  readiness,
  admission,
  isLive,
  humanGates,
  isAgent,
  hasHeading,
  terminal,
  stringFlag,
  listFlag,
  type Command,
  refuse,
  refusal,
  Refusal,
} from './contracts.js';
import { worktreePath, command, type Config } from './config.js';
import { type Git, lock } from './git.js';
import {
  identity,
  holds,
  loadSession,
  now,
  commitSession,
  sessionPath,
  park,
  pushFirst,
  readInput,
  view,
  type Document,
  type Session,
} from './session.js';
import { proc } from './proc.js';
import { agent, quote, remote } from './env.js';
import { ranked, revision, type Ticket } from './tracker/markdown.js';

export async function sync(git: Git, key: string, stale: boolean, human = false) {
  const ref = `adlc/${key}`,
    remote = await git.tip(`origin/${ref}`),
    local = await git.tip(ref);
  refuse(remote || (stale && local), 'session.missing', `adlc start ${key}`, 'No session');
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
  refuse(
    mine,
    'claim.held',
    doc.meta.claim.holder ? `adlc status ${key}` : `adlc take ${key}`,
    'Session belongs to another holder',
  );
  return doc;
}
/** DESIGN §3 admission for start and take: the live-session cap, then overlap with live work. */
async function admit(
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
  const live = docs.filter((doc) => isLive(doc.meta, merged.has(sessionPath(doc.meta.key)))),
    all = await tracker.list();
  const running = new Set(live.filter((d) => d.meta.state === 'running').map((d) => d.meta.key));
  const yielder = ranked(all).findLast((t) => running.has(t.key));
  const room = live.length < config.concurrency.max_live_sessions,
    ready = 'adlc status --ready';
  const yieldTo =
    ticket.priority === 0 && yielder && `adlc handoff ${yielder.key} -m "yield to P0"`;
  refuse(room, 'start.cap', yieldTo || idle);
  const tickets = new Map(all.map((t) => [t.key, t]));
  const conflict = overlap ? undefined : admission(config, ticket, live, tickets, scope);
  refuse(!conflict, 'start.admission', ready, conflict);
}
/** The session's worktree: an existing one must be clean, a new one needs a free path. */
async function workspace(git: Git, config: Config, key: string) {
  const existing = await git.worktree(`adlc/${key}`),
    path = existing ?? worktreePath(config, key, git.root);
  if (existing) refuse(await git.clean(existing), 'take.dirty', `git -C "${existing}" diff HEAD`);
  else {
    const entries = await readdir(path).catch((e: NodeJS.ErrnoException) => {
      refuse(e.code === 'ENOENT', 'start.worktree', `adlc status ${key}`, e.message);
      return [];
    });
    refuse(
      !entries.length,
      'start.worktree',
      `git diff origin/${git.branch} -- adlc.yaml`,
      'Worktree path occupied; choose another env.root',
    );
    await mkdir(dirname(path), { recursive: true });
  }
  return {
    path,
    attach: async () => existing ?? git.exec(['worktree', 'add', path, `adlc/${key}`]),
  };
}
async function start(
  git: Git,
  config: Config,
  tracker: Tracker,
  ticket: Ticket,
  human: Session['human'],
  allowOverlap: boolean,
  spawn: boolean,
) {
  const key = ticket.key;
  return lock(git, key, async () => {
    const preflight = readiness(ticket);
    refuse(
      !preflight.some((p) => p.includes('size')),
      'start.unsized',
      `adlc ticket edit ${key} --size xs`,
    );
    refuse(
      !preflight.includes('missing Verification'),
      'start.no-verification',
      `adlc ticket edit ${key} --body -`,
    );
    refuse(
      !preflight.includes('needs-review'),
      'start.needs-review',
      `adlc ticket edit ${key} --label "${ticket.labels.filter((l) => l !== 'needs-review').join('" --label "')}"`,
    );
    for (const blocker of ticket.blocked_by)
      refuse(await tracker.done(blocker), 'start.blocked', `adlc status ${blocker}`, blocker);
    const ref = `adlc/${key}`;
    refuse(
      !(await git.tip(`origin/${ref}`)),
      'start.exists',
      `adlc take ${key}`,
      'Session already exists',
    );
    refuse(!allowOverlap || !isAgent(), 'start.overlap-human', `adlc start ${key}`);
    const { path, attach } = await workspace(git, config, key);
    await admit(git, config, tracker, ticket, [], allowOverlap, 'adlc status');
    const launch = spawn ? await agent(git, config, key) : null;
    if (config.concurrency.gate.length) {
      const r = await proc(command(config.concurrency.gate, key, git.root), {
        cwd: git.root,
        timeoutMs: 30_000,
      });
      refuse(r.code === 0, 'start.queued', `adlc start ${key}`, r.stderr.slice(-2000));
    }
    const base = (await git.tip(`origin/${git.branch}`))!;
    const meta: Session = {
      adlc: 1,
      key,
      ticket: { ref: key, kind: ticket.kind, rev: revision(ticket) },
      base: { branch: git.branch, sha: base },
      stage: 'office-hours',
      state: 'running',
      wait: null,
      human: [...new Set([...config.human, ...human])],
      claim: { holder: await identity(git), epoch: 1, at: now() },
      brief_hash: null,
      scope: [],
      gates: {},
      rounds: { repair: 0, plan: 0, cap: config.rounds.cap, rung: 0, red: {} },
      proof: {},
      review: null,
      findings: [],
    };
    const sha = await commitSession(git, { meta, body: putSection('', 'Brief', '') }, base);
    if (!(await git.accepted(sha, ref, true)))
      throw refusal('start.exists', 'adlc next', 'Another clone started this ticket');
    await git.update(ref, sha);
    await attach();
    await launch?.(path);
    return { ...meta, worktree: path };
  });
}
async function take(git: Git, config: Config, key: string, steal: boolean) {
  refuse(!steal || !isAgent(), 'take.human', `adlc take ${key}`);
  const ref = `adlc/${key}`,
    { path, attach } = await workspace(git, config, key),
    me = await identity(git);
  let doc = await loadSession(git, key, `origin/${ref}`);
  refuse(!terminal(doc.meta), 'take.terminal', 'adlc status');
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
      (d) => {
        const holder = d.meta.claim.holder;
        refuse(!holder || steal, 'claim.held', `adlc status ${key}`, `Ask ${holder} to handoff`);
        if (steal)
          d.body = putSection(d.body, 'Handoff', `stolen from ${holder}@${d.meta.claim.epoch}`);
        d.meta.claim = { holder: me, epoch: d.meta.claim.epoch + 1, at: now() };
      },
      false,
    );
  const current = await git.tip(ref);
  if (current !== doc.tip)
    await git.adopt(ref, doc.tip, current, !!current && !(await git.ancestor(current, doc.tip)));
  await attach();
  return { ...doc.meta, worktree: path };
}
async function handoff(git: Git, doc: Document, message: string) {
  const key = doc.meta.key,
    cwd = await git.worktree(`adlc/${key}`);
  refuse(
    message.trim() && message.split(/\r?\n/).length <= 30 && !hasHeading(message),
    'handoff.note',
    `adlc handoff ${key} --input -`,
  );
  refuse(!cwd || (await git.clean(cwd)), 'handoff.dirty', 'git commit');
  refuse(!terminal(doc.meta), 'session.terminal', 'adlc status --ready');
  return pushFirst(
    git,
    key,
    (d) => {
      refuse(
        d.meta.claim.holder === doc.meta.claim.holder &&
          d.meta.claim.epoch === doc.meta.claim.epoch,
        'claim.lost',
        `adlc status ${key}`,
        'Claim changed',
      );
      d.body = putSection(d.body, 'Handoff', message);
      d.meta.claim.holder = null;
    },
    false,
  );
}

/** NEXT after start/take: `env up` first when hooks or `env: ready` checks need the environment. */
function attached(data: { worktree: string; key: string }, config: Config) {
  const { create, ready } = config.env.hooks,
    checks = Object.values(config.verify.checks);
  const env = create.length || ready.length || checks.some((c) => c.env === 'ready');
  const cmd = `cd "${data.worktree}" && adlc ${env ? 'env up' : 'next'} ${data.key}`;
  const why = 'Open one chat in the session worktree';
  return { data, next: { cmd: env ? cmd : `${cmd} --card`, why } };
}
export const commands: Command<Git, Config, Document>[] = [
  {
    name: 'start',
    synopsis: 'key [--human plan,verify] [--spawn] [--allow-overlap]',
    purpose: 'Claim a ticket and create its worktree',
    key: 'required',
    args: {
      human: { type: 'string' },
      spawn: { type: 'boolean' },
      'allow-overlap': { type: 'boolean' },
    },
    async run({ git, config, key, stale, values: v }) {
      refuse(!stale, 'start.offline', `adlc start ${key}`);
      const tracker = createTracker(git, config),
        ticket = await tracker.get(key);
      const gates = stringFlag(v, 'human')?.split(',') ?? [];
      const human = z.array(humanGates.exclude(['merge'])).parse(gates);
      return attached(
        await start(git, config, tracker, ticket, human, !!v['allow-overlap'], !!v.spawn),
        config,
      );
    },
  },
  {
    name: 'take',
    synopsis: 'key [--steal]',
    purpose: 'Take a released claim or resume',
    key: 'required',
    args: { steal: { type: 'boolean' } },
    async run({ git, config, key, stale, values: v }) {
      refuse(!stale, 'take.offline', `adlc take ${key}`);
      return attached(await take(git, config, key, !!v.steal), config);
    },
  },
  {
    name: 'handoff',
    synopsis: 'key -m "note" | --input - [--to machine]',
    purpose: 'Release the claim; --to takes it and spawns its agent on a machine',
    key: 'required',
    session: 'holder',
    args: {
      m: { type: 'string', multiple: true },
      input: { type: 'string' },
      to: { type: 'string' },
    },
    async run({ git, config, doc, key, values: v }) {
      const input = stringFlag(v, 'input'),
        to = stringFlag(v, 'to');
      const note = input ? await readInput(input, 'handoff', key) : listFlag(v, 'm').join('\n');
      const go = to ? await remote(git, config, key, to) : null; // checked before the release
      const data = view(await handoff(git, doc, to ? `${note}\nTo: ${to}` : note));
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
        const now = view(await loadSession(git, key, `origin/adlc/${key}`)),
          e = error as Refusal;
        if (!now.claim.holder) e.cmd = e.fix = `adlc take ${key}`;
        else if (!back && e.cmd === retry) e.cmd = e.fix = go.recover;
        e.message += `; claim ${back ? 'is back on' : 'held by'} ${now.claim.holder}`;
        throw Object.assign(e, { data: now });
      }
    },
  },
];
