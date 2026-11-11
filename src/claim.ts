import { mkdir, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { requireThat, putSection, verification, overlaps, Refusal } from './contracts.js';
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
} from './session.js';
import { proc } from './proc.js';
import { MarkdownTracker, ranked, revision, type Ticket } from './tracker/markdown.js';

export async function sync(git: Git, key: string, stale: boolean, human = false) {
  const ref = `adlc/${key}`,
    remote = await git.tip(`origin/${ref}`),
    local = await git.tip(ref);
  requireThat(remote || (stale && local), 'session.missing', 'No session', `adlc start ${key}`);
  if (remote && local && remote !== local) {
    if (await git.ancestor(local, remote)) {
      await git.guardFile(ref, sessionPath(key));
      await git.update(ref, remote, local);
      await git.refresh(ref, sessionPath(key));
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
export async function liveSessions(git: Git) {
  const merged = new Set(await git.files(`origin/${git.branch}`, '.adlc/sessions/'));
  const docs = await Promise.all(
    [...git.refs.keys()]
      .filter((ref) => /^origin\/adlc\/t-[1-9]\d*$/.test(ref))
      .map((ref) => loadSession(git, ref.split('/').at(-1)!, ref)),
  );
  return docs.filter((doc) => doc.meta.claim.holder && !merged.has(sessionPath(doc.meta.key)));
}
export function admission(
  config: Config,
  ticket: Ticket,
  live: Document[],
  tickets: Map<string, Ticket>,
) {
  return live.find((doc) => {
    const other = tickets.get(doc.meta.key);
    const files = doc.meta.scope.length ? doc.meta.scope : (other?.files ?? []);
    return (
      !ticket.files.length ||
      ticket.labels.includes('solo') ||
      other?.labels.includes('solo') ||
      overlaps(ticket.files, files) ||
      Object.values(config.risk).some(
        (r) => overlaps(ticket.files, r.paths) && overlaps(files, r.paths),
      )
    );
  })?.meta.key;
}
async function workspace(git: Git, config: Config, key: string) {
  const existing = await git.worktree(`adlc/${key}`),
    path = existing ?? worktreePath(config, key, git.root);
  if (existing)
    requireThat(
      !(await git.run(['status', '--porcelain'], { cwd: existing })).stdout,
      'take.dirty',
      'Commit worktree changes first',
      'git commit',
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
  if (existing) await git.run(['read-tree', '--reset', '-u', `adlc/${key}`], { cwd: existing });
  else await git.exec(['worktree', 'add', path, `adlc/${key}`]);
}
export async function start(
  git: Git,
  config: Config,
  key: string,
  ticket: Ticket,
  human: ('plan' | 'verify' | 'merge')[],
  allowOverlap = false,
  spawn = false,
) {
  return lock(git, key, async () => {
    const tracker = new MarkdownTracker(git, config);
    requireThat(
      ticket.status === 'open' && ticket.size,
      'start.unsized',
      'Ticket must be open and sized',
      `adlc ticket edit ${key} --size xs`,
    );
    requireThat(
      verification(ticket.body),
      'start.no-verification',
      'Ticket needs Verification',
      `adlc ticket edit ${key} --body -`,
    );
    requireThat(
      !ticket.labels.includes('needs-review'),
      'start.needs-review',
      'A human must clear needs-review',
      `adlc ticket edit ${key} --labels "${ticket.labels.filter((l) => l !== 'needs-review').join(',')}"`,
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
      `adlc next ${key}`,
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
      `adlc handoff ${conflict} -m "yield overlapping work"`,
    );
    const machine = (await git.run(['config', '--get', 'adlc.machine'])).stdout.trim(),
      agent = config.machines[machine]?.agent;
    requireThat(
      !spawn || agent?.length,
      'start.agent',
      'Configure this machine agent in adlc.yaml',
      'git diff -- adlc.yaml',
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
export async function take(git: Git, config: Config, key: string, steal: boolean) {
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
    if (doc.meta.claim.holder === me && !steal) doc = await sync(git, key, false);
    else await park(git, await loadSession(git, key, local), false);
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
          `adlc take ${key} --steal`,
          5,
        );
        if (steal)
          d.body = putSection(d.body, 'Handoff', `stolen from ${holder}@${d.meta.claim.epoch}`);
        d.meta.claim = { holder: me, epoch: d.meta.claim.epoch + 1, at: now() };
      },
      false,
      false,
      true,
    );
  await git.update(`adlc/${key}`, doc.tip!);
  await attach(git, key, path, existing);
  return { ...doc.meta, worktree: path };
}
export async function handoff(git: Git, doc: Document, message: string) {
  const key = doc.meta.key,
    cwd = await git.worktree(`adlc/${key}`);
  requireThat(
    message.trim() && message.split(/\r?\n/).length <= 30 && !/^#{1,6}(?:\s|$)/m.test(message),
    'handoff.note',
    'Use a note of 1–30 lines without headings',
    `adlc handoff ${key} -m "<note>"`,
    2,
  );
  requireThat(
    cwd && !(await git.run(['status', '--porcelain'], { cwd })).stdout,
    'handoff.dirty',
    'Commit worktree changes first',
    'git commit',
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

export async function snapshot(git: Git, tracker: string) {
  const refs = await git.exec(['for-each-ref', '--format=%(refname:short) %(objectname)']);
  for (const row of refs.split('\n').filter(Boolean)) {
    const [ref, sha] = row.split(' ');
    git.refs.set(ref!, sha!);
  }
  git.refsLoaded = true;
  const files = git.refs.has(`origin/${tracker}`)
    ? await git.files(`origin/${tracker}`, 'tickets/')
    : [];
  const keys = files.filter((p) => /^tickets\/t-[1-9]\d*\.md$/.test(p)).map((p) => p.slice(8, -3));
  const objects = new Set(files.map((p) => `${git.refs.get(`origin/${tracker}`)}:${p}`));
  for (const key of keys)
    for (const ref of [`adlc/${key}`, `origin/adlc/${key}`, `origin/${git.branch}`]) {
      if (git.refs.has(ref)) objects.add(`${git.refs.get(ref)}:.adlc/sessions/${key}.md`);
    }
  if (!objects.size) return;
  const result = await git.run(['cat-file', '--batch'], {
    input: [...objects].join('\n') + '\n',
  });
  requireThat(result.code === 0, 'git.failed', result.stderr, 'git status', 7);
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
