import { z } from 'zod';
import { createTracker } from './tracker/index.js';
import { mkdir, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import {
  requireThat,
  putSection,
  readiness,
  admission,
  isLive,
  Refusal,
  stringFlag,
  listFlag,
  type Command,
} from './contracts.js';
import { worktreePath, template, type Config } from './config.js';
import { type Git, lock } from './git.js';
import {
  identity,
  loadSession,
  now,
  serialize,
  sessionPath,
  park,
  pushFirst,
  type Document,
  readInput,
} from './session.js';
import { proc } from './proc.js';
import { ranked, revision, type Ticket } from './tracker/markdown.js';

export async function sync(git: Git, key: string, stale: boolean, human = false) {
  const ref = `adlc/${key}`,
    remote = await git.tip(`origin/${ref}`),
    local = await git.tip(ref);
  requireThat(remote || (stale && local), 'session.missing', 'No session', `adlc start ${key}`);
  if (remote && local && remote !== local) {
    if (await git.ancestor(local, remote)) {
      await git.adopt(ref, remote, local);
    } else if (await git.ancestor(remote, local)) {
      const cached = await loadSession(git, key, remote),
        own = await loadSession(git, key, local);
      if (
        cached.meta.claim.holder !== (await identity(git)) ||
        cached.meta.claim.epoch !== own.meta.claim.epoch
      )
        await park(git, own);
      if (!stale && !(await git.accepted(local, ref))) return sync(git, key, git.stale, human);
    } else await park(git, await loadSession(git, key, local));
  }
  const doc = await loadSession(git, key, local ? ref : `origin/${ref}`);
  if (!human && !local && doc.meta.claim.holder === (await identity(git)))
    throw new Refusal(5, 'session.detached', 'Attach the published session', `adlc take ${key}`);
  if (!human)
    requireThat(
      doc.meta.claim.holder === (await identity(git)),
      'claim.held',
      'Session belongs to another holder',
      doc.meta.claim.holder ? `adlc status ${key}` : `adlc take ${key}`,
      5,
    );
  return doc;
}
async function liveSessions(git: Git) {
  const merged = new Set(await git.files(`origin/${git.branch}`, '.adlc/sessions/'));
  const docs = await Promise.all(
    [...git.refs.keys()]
      .filter((ref) => /^origin\/adlc\/t-[1-9]\d*$/.test(ref))
      .map((ref) => loadSession(git, ref.split('/').at(-1)!, ref)),
  );
  return docs.filter((doc) => isLive(doc.meta, merged.has(sessionPath(doc.meta.key))));
}
async function workspace(git: Git, config: Config, key: string) {
  const existing = await git.worktree(`adlc/${key}`),
    path = existing ?? worktreePath(config, key, git.root);
  if (existing)
    requireThat(
      !(await git.run(['status', '--porcelain'], { cwd: existing })).stdout,
      'take.dirty',
      'Preserve and inspect worktree edits before taking',
      `git -C "${existing}" diff HEAD`,
    );
  else {
    const entries = await readdir(path).catch((e: NodeJS.ErrnoException) => {
      requireThat(e.code === 'ENOENT', 'start.worktree', e.message, `adlc status ${key}`);
      return [];
    });
    requireThat(
      !entries.length,
      'start.worktree',
      'Worktree path occupied; choose another env.root',
      `git diff origin/${git.branch} -- adlc.yaml`,
    );
    await mkdir(dirname(path), { recursive: true });
  }
  return { path, existing };
}
async function attach(git: Git, key: string, path: string, existing: string | null) {
  if (!existing) await git.exec(['worktree', 'add', path, `adlc/${key}`]);
}
async function start(
  git: Git,
  config: Config,
  key: string,
  ticket: Ticket,
  human: ('plan' | 'verify' | 'merge')[],
  allowOverlap = false,
  spawn = false,
  tracker = createTracker(git, config),
) {
  return lock(git, key, async () => {
    const preflight = readiness(ticket);
    requireThat(
      !preflight.some((p) => p.includes('size')),
      'start.unsized',
      'Ticket must be open and sized',
      `adlc ticket edit ${key} --size xs`,
    );
    requireThat(
      !preflight.includes('missing Verification'),
      'start.no-verification',
      'Ticket needs Verification',
      `adlc ticket edit ${key} --body -`,
    );
    requireThat(
      !preflight.includes('needs-review'),
      'start.needs-review',
      'A human must clear needs-review',
      `adlc ticket edit ${key} --label "${ticket.labels.filter((l) => l !== 'needs-review').join('" --label "')}"`,
    );
    for (const blocker of ticket.blocked_by)
      requireThat(
        await tracker.done(blocker),
        'start.blocked',
        `Blocked by ${blocker}`,
        `adlc status ${blocker}`,
      );
    const ref = `adlc/${key}`;
    requireThat(
      !(await git.tip(`origin/${ref}`)),
      'start.exists',
      'Session already exists',
      `adlc take ${key}`,
      5,
    );
    requireThat(
      !allowOverlap || process.env.ADLC_AGENT !== '1',
      'start.overlap-human',
      'Overlap override is human-only',
      `adlc start ${key}`,
      8,
    );
    const { path, existing } = await workspace(git, config, key);
    const live = await liveSessions(git),
      all = await tracker.list(),
      tickets = new Map(all.map((t) => [t.key, t]));
    const running = new Set(live.filter((d) => d.meta.state === 'running').map((d) => d.meta.key));
    const yielder = ranked(all).findLast((t) => running.has(t.key));
    requireThat(
      live.length < config.concurrency.max_live_sessions,
      'start.cap',
      'Live session cap reached',
      ticket.priority === 0 && yielder
        ? `adlc handoff ${yielder.key} -m "yield to P0"`
        : 'adlc status',
    );
    const conflict = allowOverlap ? undefined : admission(config, ticket, live, tickets);
    requireThat(
      !conflict,
      'start.admission',
      `Admission conflicts with ${conflict}`,
      'adlc status --ready',
    );
    const machine = (await git.run(['config', '--get', 'adlc.machine'])).stdout.trim(),
      agent = config.machines[machine]?.agent;
    requireThat(
      !spawn || agent?.length,
      'start.agent',
      'Configure this machine agent in adlc.yaml',
      `adlc start ${key}`,
    );
    requireThat(
      !spawn || (await proc.available(template(agent![0]!, key, git.root), git.root)),
      'start.agent-missing',
      'Agent executable is missing from PATH',
      `adlc start ${key}`,
      7,
    );
    if (config.concurrency.gate.length) {
      const r = await proc(
        config.concurrency.gate.map((a) => template(a, key, git.root)) as [string, ...string[]],
        { cwd: git.root, timeoutMs: 30_000 },
      );
      requireThat(
        r.code === 0,
        'start.queued',
        `queued: ${r.stderr.slice(-2000)}`,
        `adlc start ${key}`,
        7,
      );
    }
    const base = (await git.tip(`origin/${git.branch}`))!,
      holder = await identity(git);
    const doc: Document = {
      meta: {
        adlc: 1,
        key,
        ticket: { ref: key, kind: ticket.kind, rev: revision(ticket) },
        base: { branch: git.branch, sha: base },
        stage: 'office-hours',
        state: 'running',
        wait: null,
        human: [...new Set([...config.human, ...human])],
        claim: { holder, epoch: 1, at: now() },
        brief_hash: null,
        scope: [],
        gates: {},
        rounds: { repair: 0, plan: 0, cap: config.rounds.cap, rung: 0, red: {} },
        proof: {},
        review: null,
        findings: [],
      },
      body: putSection('', 'Brief', ''),
    };
    const sha = await git.commitFiles(
      base,
      { [sessionPath(key)]: serialize(doc.meta, doc.body) },
      key,
      1,
    );
    if (!(await git.accepted(sha, ref, true)))
      throw new Refusal(5, 'start.exists', 'Another clone started this ticket', 'adlc next');
    await git.update(ref, sha);
    await attach(git, key, path, existing);
    if (spawn)
      await proc.spawnDetached(
        agent!.map((a) => template(a, key, git.root)) as [string, ...string[]],
        path,
        join(git.common, 'adlc', 'logs', key, 'agent.log'),
      );
    return { ...doc.meta, worktree: path };
  });
}
async function take(git: Git, config: Config, key: string, steal: boolean) {
  requireThat(
    !steal || process.env.ADLC_AGENT !== '1',
    'take.human',
    'Steal is human-only',
    `adlc take ${key}`,
    8,
  );
  const { path, existing } = await workspace(git, config, key),
    me = await identity(git);
  let doc = await loadSession(git, key, `origin/adlc/${key}`);
  requireThat(
    !['done', 'dropped'].includes(doc.meta.state),
    'take.terminal',
    'Terminal sessions cannot be resumed',
    'adlc status',
  );
  const local = await git.tip(`adlc/${key}`);
  if (local && !(await git.ancestor(local, doc.tip!))) {
    if (doc.meta.claim.holder === me && !steal && (await git.ancestor(doc.tip!, local)))
      doc = await sync(git, key, false);
    else await park(git, await loadSession(git, key, local), false);
  }
  if (!doc.meta.claim.holder) {
    const tracker = createTracker(git, config);
    const ticket = await tracker.get(key),
      all = await tracker.list();
    const live = await liveSessions(git);
    requireThat(
      live.length < config.concurrency.max_live_sessions,
      'start.cap',
      'Live session cap reached',
      'adlc status --ready',
    );
    requireThat(
      !admission(
        config,
        { ...ticket, files: doc.meta.scope.length ? doc.meta.scope : ticket.files },
        live,
        new Map(all.map((t) => [t.key, t])),
      ),
      'start.admission',
      'Admission conflicts with live work',
      'adlc status --ready',
    );
  }
  if (doc.meta.claim.holder !== me || steal)
    doc = await pushFirst(
      git,
      key,
      (d) => {
        const holder = d.meta.claim.holder;
        requireThat(
          !holder || steal,
          'claim.held',
          `Ask ${holder} to handoff`,
          `adlc status ${key}`,
          5,
        );
        if (steal)
          d.body = putSection(d.body, 'Handoff', `stolen from ${holder}@${d.meta.claim.epoch}`);
        d.meta.claim = { holder: me, epoch: d.meta.claim.epoch + 1, at: now() };
      },
      false,
      false,
    );
  const current = await git.tip(`adlc/${key}`);
  if (current !== doc.tip)
    await git.adopt(
      `adlc/${key}`,
      doc.tip!,
      current,
      !!current && !(await git.ancestor(current, doc.tip!)),
    );
  await attach(git, key, path, existing);
  return { ...doc.meta, worktree: path };
}
async function handoff(git: Git, doc: Document, message: string) {
  const key = doc.meta.key,
    cwd = await git.worktree(`adlc/${key}`);
  requireThat(
    message.trim() && message.split(/\r?\n/).length <= 30 && !/^#{1,6}(?:\s|$)/m.test(message),
    'handoff.note',
    'Use a note of 1–30 lines without headings',
    `adlc handoff ${key} --input -`,
    2,
  );
  requireThat(
    !cwd || !(await git.run(['status', '--porcelain'], { cwd })).stdout,
    'handoff.dirty',
    'Commit worktree changes first',
    'git commit',
  );
  requireThat(
    !['done', 'dropped'].includes(doc.meta.state),
    'session.terminal',
    'Terminal sessions cannot be written',
    'adlc status --ready',
  );
  return pushFirst(
    git,
    key,
    (d) => {
      requireThat(
        d.meta.claim.holder === doc.meta.claim.holder &&
          d.meta.claim.epoch === doc.meta.claim.epoch,
        'claim.lost',
        'Claim changed',
        `adlc status ${key}`,
        5,
      );
      d.body = putSection(d.body, 'Handoff', message);
      d.meta.claim.holder = null;
    },
    false,
    false,
  );
}

function attached(data: { worktree: string; key: string }) {
  return {
    data,
    next: {
      cmd: `cd "${data.worktree}" && adlc next ${data.key} --card`,
      why: 'Open one chat in the session worktree',
    },
  };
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
      requireThat(!stale, 'start.offline', 'Origin unavailable', `adlc start ${key}`, 7);
      const tracker = createTracker(git, config);
      return attached(
        await start(
          git,
          config,
          key,
          await tracker.get(key),
          z.array(z.enum(['plan', 'verify'])).parse(stringFlag(v, 'human')?.split(',') ?? []),
          !!v['allow-overlap'],
          !!v.spawn,
          tracker,
        ),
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
      requireThat(!stale, 'take.offline', 'Origin unavailable', `adlc take ${key}`, 7);
      return attached(await take(git, config, key, !!v.steal));
    },
  },
  {
    name: 'handoff',
    synopsis: 'key -m "note" | --input -',
    purpose: 'Release the claim',
    key: 'required',
    session: 'holder',
    args: { m: { type: 'string', multiple: true }, input: { type: 'string' } },
    async run({ git, doc, key, values: v }) {
      const result = await handoff(
        git,
        doc,
        stringFlag(v, 'input')
          ? await readInput(stringFlag(v, 'input')!, 'handoff', key)
          : listFlag(v, 'm').join('\n'),
      );
      return {
        data: { ...result.meta, ...(result.warnings ? { warnings: result.warnings } : {}) },
        next: { cmd: `adlc status ${key}`, why: 'Claim released' },
      };
    },
  },
];
