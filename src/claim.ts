import { mkdir, readdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { requireThat, putSection } from './contracts.js';
import { worktreePath, type Config } from './config.js';
import { type Git, lock } from './git.js';
import { identity, loadSession, now, serialize, sessionPath, type Document } from './session.js';
import { MarkdownTracker, revision, type Ticket } from './tracker/markdown.js';

export async function sync(git: Git, key: string, stale: boolean, human = false) {
  const ref = `adlc/${key}`,
    remote = await git.tip(`origin/${ref}`),
    local = await git.tip(ref);
  requireThat(
    local && remote,
    'session.missing',
    'Session is not present locally and on origin',
    `adlc start ${key}`,
    3,
  );
  if (remote !== local) {
    if (await git.ancestor(local, remote)) {
      await git.guardFile(ref, sessionPath(key));
      await git.update(ref, remote, local);
      await git.refresh(ref, sessionPath(key));
    } else if (await git.ancestor(remote, local)) {
      const cached = await loadSession(git, key, remote),
        own = await loadSession(git, key, local);
      requireThat(
        cached.meta.claim.holder === (await identity(git)) &&
          cached.meta.claim.epoch === own.meta.claim.epoch,
        'claim.lost',
        'Remote claim differs',
        `adlc status ${key}`,
        5,
      );
      if (!stale) {
        const r = await git.push(local, ref);
        requireThat(r.code === 0, 'publish.failed', r.stderr, `adlc next ${key}`, 7);
      }
    } else {
      const doc = await loadSession(git, key, local);
      await git.exec(['update-ref', `refs/adlc-stale/${key}/${doc.meta.claim.epoch}`, local]);
      requireThat(
        false,
        'claim.lost',
        'Session history diverged; saved stale ref',
        `adlc status ${key}`,
        5,
      );
    }
  }
  const doc = await loadSession(git, key);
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
export async function start(
  git: Git,
  config: Config,
  key: string,
  ticket: Ticket,
  human: ('plan' | 'verify' | 'merge')[],
) {
  return lock(git, key, async () => {
    requireThat(
      ticket.status === 'open' && ticket.size,
      'start.unsized',
      'Ticket must be open and sized',
      `adlc ticket edit ${key} --size xs`,
    );
    for (const blocker of ticket.blocked_by)
      requireThat(
        await new MarkdownTracker(git, config).done(blocker),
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
    const path = worktreePath(config, key, git.root);
    requireThat(
      !(
        await readdir(path).catch((e: NodeJS.ErrnoException) => {
          requireThat(e.code === 'ENOENT', 'start.worktree', e.message, `adlc status ${key}`);
          return [];
        })
      ).length,
      'start.worktree',
      'Worktree path is occupied; preserve its contents and choose another env.root',
      `git diff origin/${git.branch} -- adlc.yaml`,
    );
    await mkdir(dirname(path), { recursive: true });
    const tracker = new MarkdownTracker(git, config);
    let live = 0;
    for (const ref of git.refs.keys())
      if (/^origin\/adlc\/t-[1-9]\d*$/.test(ref)) {
        const key = ref.split('/').at(-1)!;
        const session = await loadSession(git, key, ref);
        if (!['done', 'dropped'].includes(session.meta.state) && !(await tracker.done(key))) live++;
      }
    requireThat(
      live < config.concurrency.max_live_sessions,
      'start.cap',
      'Live session cap reached',
      'adlc status',
    );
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
    const sha = await git.commitFile(base, sessionPath(key), serialize(doc.meta, doc.body), key, 1);
    const result = await git.push(sha, ref, true);
    requireThat(
      result.code === 0,
      'start.push',
      result.stderr || result.stdout,
      `adlc start ${key}`,
      7,
    );
    await git.update(ref, sha);
    const added = await git.run(['worktree', 'add', path, ref]);
    requireThat(
      added.code === 0,
      'start.worktree-add',
      added.stderr,
      `git worktree add "${path}" ${ref}`,
      7,
    );
    return { ...doc.meta, worktree: path };
  });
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
