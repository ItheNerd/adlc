import { mkdir } from 'node:fs/promises';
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
    const path = worktreePath(config, key, git.root);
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
    await mkdir(dirname(path), { recursive: true });
    await git.exec(['worktree', 'add', path, ref]);
    return { ...doc.meta, worktree: path };
  });
}
