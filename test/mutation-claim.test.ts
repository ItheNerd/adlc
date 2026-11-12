import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import pkg from '../package.json' with { type: 'json' };
import { commands as claimCommands, sync } from '../src/claim.js';
import { loadConfig } from '../src/config.js';
import { putSection, Refusal, section } from '../src/contracts.js';
import { Git, repository, snapshot } from '../src/git.js';
import {
  loadSession,
  pushFirst,
  readSession,
  serialize,
  writeSession,
  type Document,
} from '../src/session.js';
import { commands as stageCommands } from '../src/stages.js';
import { MarkdownTracker } from '../src/tracker/markdown.js';
import { run } from './helpers/memory.js';
import { repo, started, type Repo } from './helpers/repo.js';

process.env.ADLC_AGENT = '0';
// Claim, epoch and publish fences that survived mutation. Each test drives the real functions
// against a real clone and origin, in-process: a second "process" is a second `Git` object.
// Command handlers are reached through their owner's exported `commands` (ADR 0006).
async function refusal(call: () => unknown) {
  try {
    await call();
    return 'no refusal';
  } catch (error) {
    return error instanceof Refusal ? `${error.code} ${error.id}` : `threw ${String(error)}`;
  }
}
type Process = Awaited<ReturnType<typeof cliProcess>>;
const waitForHuman = (git: Git, doc: Document, reason: string, q: string[]) =>
  run(stageCommands(), 'wait', { git, doc, values: { reason, q } });
const handoff = (git: Git, doc: Document, note: string) =>
  run(claimCommands, 'handoff', { git, doc, values: { m: [note] } });
const take = async (process: Process, steal: boolean) =>
  (await run(claimCommands, 'take', { ...process, key: 't-1', values: { steal } })).data;
const sessionFile = (at: string) => join(at, '.adlc/sessions/t-1.md');
const remote = (r: Repo) => r.git(['ls-remote', 'origin', 'refs/heads/adlc/t-1']);
/** What one CLI process holds after start-up: a fetched `Git` and, for the holder, the session. */
async function open(at: string) {
  const git = await repository(at);
  await git.fetch();
  return git;
}
/** A fresh `Git` and config, as each CLI process starts with (`loadConfig` fetches). */
async function cliProcess(at: string) {
  const git = await repository(at);
  const { config } = await loadConfig(git, pkg.version, pkg.name);
  return { git, config };
}
/** A `Git` with empty caches, as a new CLI process has before it reads anything. */
const plainGit = (r: Repo) => new Git(r.cwd, join(r.cwd, '.git'), 'main');
/** Trackers over the published config, each on its own `Git`: caches never outlive one write. */
async function trackerOf(r: Repo) {
  const { config } = await cliProcess(r.cwd);
  return () => new MarkdownTracker(plainGit(r), config);
}
/** Someone else publishes on top of the session: a commit with the same tree. */
async function advanceOrigin(r: Repo) {
  await r.git(['fetch', 'origin']);
  const tip = await r.git(['rev-parse', 'origin/adlc/t-1']);
  const tree = await r.git(['rev-parse', `${tip}^{tree}`]);
  const next = await r.git(['commit-tree', tree, '-p', tip, '-m', 'published elsewhere']);
  await r.git(['push', 'origin', `${next}:refs/heads/adlc/t-1`]);
  return next;
}
async function published(r: Repo) {
  await r.git(['fetch', 'origin']);
  return readSession(await r.git(['show', 'origin/adlc/t-1:.adlc/sessions/t-1.md']));
}
/** Commit an edited session file on the local branch only, as a crashed or hand-made write. */
async function commitLocally(r: Repo, at: string, change: (doc: Document) => void) {
  const doc = readSession(await readFile(sessionFile(at), 'utf8'));
  change(doc);
  await writeFile(sessionFile(at), serialize(doc.meta, doc.body));
  await r.git(['commit', '-am', 'local session write'], at);
  return r.git(['rev-parse', 'HEAD'], at);
}

test.concurrent('fences.ref-update-is-cas-and-push-never-forces-or-overwrites', async () => {
  const r = await repo(),
    at = await started(r),
    git = await open(at);
  const before = await remote(r),
    base = await r.git(['rev-parse', 'origin/main']);
  expect(await refusal(() => git.update('adlc/t-1', base, base))).toBe('5 session.moved');
  expect(await r.git(['rev-parse', 'adlc/t-1'])).toBe(before.split('\t')[0]);
  // A rewind is a non-fast-forward: refused, not forced.
  expect((await git.push(base, 'adlc/t-1')).code).not.toBe(0);
  // `start` publishes with a lease on an absent ref: an existing session is never built upon.
  await r.git(['commit', '--allow-empty', '-m', 'local only'], at);
  const ahead = await r.git(['rev-parse', 'HEAD'], at);
  expect((await git.push(ahead, 'adlc/t-1', true)).code).not.toBe(0);
  expect(await git.accepted(ahead, 'adlc/t-1', true)).toBe(false);
  expect(await remote(r)).toBe(before);
  // A human write lands on origin's tip; the local commit it does not contain is parked.
  const mark = (d: Document) => void (d.meta.rounds.plan = 1);
  await refusal(async () => pushFirst(await open(r.cwd), 't-1', mark, true));
  expect(await r.git(['rev-parse', 'refs/adlc-stale/t-1/1'])).toBe(ahead);
  expect((await published(r)).meta.rounds.plan).toBe(1);
});

test.concurrent('fences.stale-document-and-foreign-claim-cannot-write', async () => {
  const r = await repo(),
    at = await started(r);
  const first = await open(at),
    second = await open(at);
  const [one, two] = [await sync(first, 't-1', false), await sync(second, 't-1', false)];
  // Answers are the human's: what the agent's copy says about them is not what gets written.
  one.body = putSection(one.body, 'Answers', 'H1: forged by the agent');
  expect(await refusal(() => waitForHuman(first, one, 'reserved', ['First?']))).toBe('no refusal');
  // The second process read the session before the first wrote it.
  expect(await refusal(() => waitForHuman(second, two, 'external', ['Second?']))).toBe(
    '5 session.moved',
  );
  const published = await remote(r);
  const current = await loadSession(await open(at), 't-1');
  expect(current.meta.wait?.q).toEqual(['First?']);
  expect(section(current.body, 'Answers')).toBe('');
  // A document from another epoch, or written by a clone that is not the holder, is refused
  // even when it carries no tip to compare.
  const epoch = { ...current.meta.claim, epoch: current.meta.claim.epoch + 1 };
  const other = { ...current, tip: undefined, meta: { ...current.meta, claim: epoch } };
  expect(await refusal(async () => writeSession(await open(at), other))).toBe('5 claim.lost');
  // A session that does not satisfy the schema is never committed, by the holder or a human.
  const invalid = { ...current, meta: { ...current.meta, stage: 'ship' as 'build' } };
  expect(await refusal(async () => writeSession(await open(at), invalid))).toMatch(/^threw/);
  const corrupt = (d: Document) => void (d.meta.stage = 'ship' as 'build');
  expect(await refusal(async () => pushFirst(await open(at), 't-1', corrupt, true))).toMatch(
    /^threw/,
  );
  await r.git(['config', 'adlc.id', 'intruder/0000']);
  const intruder = await open(at);
  expect(await refusal(() => writeSession(intruder, { ...current, tip: undefined }))).toBe(
    '5 claim.lost',
  );
  expect(await refusal(() => sync(intruder, 't-1', false))).toBe('5 claim.held');
  expect((await sync(intruder, 't-1', false, true)).meta.claim.holder).toBe(
    current.meta.claim.holder,
  );
  expect(await remote(r)).toBe(published);
});

test.concurrent('fences.unpublished-commits-of-a-lost-claim-are-parked-not-pushed', async () => {
  const r = await repo(),
    at = await started(r),
    before = await remote(r);
  // Same holder, but the local commit claims another epoch than the published session.
  const forged = await commitLocally(r, at, (d) => void (d.meta.claim.epoch = 2));
  expect(await refusal(async () => sync(await open(at), 't-1', false))).toBe('5 claim.lost');
  expect(await r.git(['rev-parse', 'refs/adlc-stale/t-1/2'])).toBe(forged);
  // Same epoch, but this clone is no longer the published holder.
  await r.git(['reset', '--hard', 'origin/adlc/t-1'], at);
  await r.git(['commit', '--allow-empty', '-m', 'unpublished work'], at);
  const local = await r.git(['rev-parse', 'HEAD'], at);
  await r.git(['config', 'adlc.id', 'intruder/0000']);
  expect(await refusal(async () => sync(await open(at), 't-1', false))).toBe('5 claim.lost');
  expect(await r.git(['rev-parse', 'refs/adlc-stale/t-1/1'])).toBe(local);
  expect(await remote(r)).toBe(before);
});

test.concurrent('fences.edited-session-file-survives-fast-forward-and-human-write', async () => {
  const r = await repo(),
    at = await started(r);
  const edit = `${await readFile(sessionFile(at), 'utf8')}\nA human note that is not committed\n`;
  await writeFile(sessionFile(at), edit);
  // A human command from another checkout publishes first, then updates this clone's branch.
  const human = await open(r.cwd);
  const mark = (d: Document) => void (d.meta.rounds.plan = 1);
  expect(await refusal(() => pushFirst(human, 't-1', mark, true))).toBe('3 session.dirty');
  expect(await readFile(sessionFile(at), 'utf8')).toBe(edit);
  // Origin moves ahead (a human approved from another clone). ADR 0008 (safe sync): the next
  // command fast-forwards only a clean worktree, and refuses before it moves the branch.
  const tip = await r.git(['rev-parse', 'adlc/t-1']);
  const tree = await r.git(['rev-parse', 'adlc/t-1^{tree}']);
  const ahead = await r.git(['commit-tree', tree, '-p', tip, '-m', 'published elsewhere']);
  await r.git(['push', 'origin', `${ahead}:refs/heads/adlc/t-1`]);
  expect(await refusal(async () => sync(await open(at), 't-1', false))).toBe('3 sync.dirty');
  expect(await readFile(sessionFile(at), 'utf8')).toBe(edit);
  expect(await r.git(['rev-parse', 'adlc/t-1'])).toBe(tip);
});

test.concurrent('handoff-and-take.fence-stale-claims-dirty-trees-and-park-local-commits', async () => {
  const r = await repo(),
    at = await started(r);
  const holder = await cliProcess(at),
    stale = await sync(holder.git, 't-1', false);
  await writeFile(join(at, 'junk'), 'x');
  expect(await refusal(() => handoff(holder.git, stale, 'ready'))).toBe('3 handoff.dirty');
  await rm(join(at, 'junk'));
  // A human steals the claim for another clone id; the old holder's document is now stale.
  await r.git(['config', 'adlc.id', 'thief/0000']);
  const thief = await cliProcess(at);
  const stolen = await take(thief, true);
  expect([stolen.claim.holder, stolen.claim.epoch]).toEqual(['thief/0000', 2]);
  expect(await refusal(() => handoff(holder.git, stale, 'ready'))).toBe('5 claim.lost');
  expect((await published(r)).meta.claim.holder).toBe('thief/0000');
  // A proper handoff releases the claim and keeps the epoch.
  const mine = await cliProcess(at);
  await handoff(mine.git, await sync(mine.git, 't-1', false), 'ready\nsecond line');
  const released = await published(r);
  expect([released.meta.claim.holder, released.meta.claim.epoch]).toEqual([null, 2]);
  expect(released.body).toContain('ready\nsecond line');
  // Taking it back: a dirty worktree is refused; an unpublished local commit is parked.
  await r.git(['commit', '--allow-empty', '-m', 'unpublished work'], at);
  const local = await r.git(['rev-parse', 'HEAD'], at);
  await writeFile(join(at, 'junk'), 'x');
  const dirty = await cliProcess(at);
  expect(await refusal(() => take(dirty, false))).toBe('3 take.dirty');
  await rm(join(at, 'junk'));
  const taker = await cliProcess(at);
  const taken = await take(taker, false);
  expect([taken.claim.holder, taken.claim.epoch]).toEqual(['thief/0000', 3]);
  expect(await r.git(['rev-parse', 'refs/adlc-stale/t-1/2'])).toBe(local);
  // A held claim is not taken without --steal.
  await r.git(['config', 'adlc.id', 'late/0000']);
  const late = await cliProcess(at);
  expect(await refusal(() => take(late, false))).toBe('5 claim.held');
  expect((await published(r)).meta.claim).toMatchObject({ holder: 'thief/0000', epoch: 3 });
});

test.concurrent('publish.human-write-retries-agent-write-parks-offline-refuses', async () => {
  const r = await repo(),
    at = await started(r);
  // A human write (approve, drop) that loses the push race retries on the new tip.
  let calls = 0;
  const racing = async (d: Document) => {
    if (!calls++) await advanceOrigin(r);
    d.meta.rounds.plan = calls;
  };
  expect(await refusal(async () => pushFirst(await open(r.cwd), 't-1', racing, true))).toBe(
    'no refusal',
  );
  expect([calls, (await published(r)).meta.rounds.plan]).toEqual([2, 2]);
  // A claim change (handoff, take) does not retry: the claim it read may be gone.
  calls = 0;
  expect(await refusal(async () => pushFirst(await open(r.cwd), 't-1', racing, false))).toBe(
    '5 publish.conflict',
  );
  expect(calls).toBe(1);
  // Offline: a human write is refused before it starts; an agent write is kept locally.
  const offline = await open(r.cwd);
  offline.stale = true;
  expect(await refusal(() => pushFirst(offline, 't-1', racing, true))).toBe('7 publish.offline');
  expect(calls).toBe(1);
  const agent = await open(at),
    doc = await sync(agent, 't-1', false);
  const before = await r.git(['rev-parse', 'origin/adlc/t-1']);
  agent.stale = true;
  expect(await refusal(() => waitForHuman(agent, doc, 'reserved', ['Offline?']))).toBe(
    '7 publish.offline',
  );
  expect(await r.git(['rev-parse', 'adlc/t-1'])).not.toBe(before);
  expect((await remote(r)).startsWith(before)).toBe(true);
  // Back online the pending commit is published by the next command.
  const online = await open(at),
    waiting = await sync(online, 't-1', false);
  expect((await published(r)).meta.wait?.q).toEqual(['Offline?']);
  // An agent write that loses the push race is parked, never forced or dropped.
  const winner = await advanceOrigin(r);
  expect(await refusal(() => writeSession(online, waiting))).toBe('5 claim.lost');
  expect(await r.git(['rev-parse', 'refs/adlc-stale/t-1/1'])).toBe(
    await r.git(['rev-parse', 'adlc/t-1']),
  );
  expect((await remote(r)).startsWith(winner)).toBe(true);
});

test.concurrent('tracker.edits-keep-human-fields-dedupe-by-source-and-split-adds-blockers', async () => {
  const r = await repo();
  const tracker = await trackerOf(r);
  const source = 'https://issues.example/1';
  const write = async (...args: Parameters<MarkdownTracker['write']>) => tracker().write(...args);
  expect(await write(null, { title: 'One', size: 'xs' }, 'Body one', source)).toEqual({
    key: 't-1',
  });
  expect(await write(null, { title: 'Duplicate' }, undefined, source)).toEqual({
    key: 't-1',
    merged_into: 't-1',
  });
  await write('t-1', { priority: 1 }, undefined, undefined, ['https://issues.example/2']);
  expect(await write(null, { title: 'Blocker' })).toEqual({ key: 't-2' });
  await write('t-1', { blocked_by: ['t-2'] });
  expect(await tracker().get('t-1')).toMatchObject({
    title: 'One',
    body: 'Body one',
    priority: 1,
    size: 'xs',
    sources: [source, 'https://issues.example/2'],
    blocked_by: ['t-2'],
  });
  // Split: one child per distinct title, the parent's own blockers stay, children start clean.
  expect(await tracker().split('t-1', ['Child', 'Child', 'Other'], 'evidence')).toEqual({
    key: 't-1',
    children: ['t-3', 't-4'],
  });
  const after = tracker();
  expect((await after.get('t-1')).blocked_by).toEqual(['t-2', 't-3', 't-4']);
  expect(await after.get('t-3')).toMatchObject({
    title: 'Child',
    kind: 'evidence',
    parent: 't-1',
    blocked_by: [],
    body: 'Body one',
  });
  // A dropped ticket no longer owns its source, and its children are open tickets.
  const other = 'https://issues.example/9';
  expect(await write(null, { title: 'Solo' }, undefined, other)).toEqual({ key: 't-5' });
  const git = plainGit(r);
  const path = 'tickets/t-5.md',
    text = (await git.show('origin/adlc/tickets', path))!;
  const sha = await git.commitFiles(
    await git.tip('origin/adlc/tickets'),
    { [path]: text.replace('status: open', 'status: dropped') },
    't-5',
    0,
  );
  expect(text).toContain('status: open');
  expect(await git.accepted(sha, 'adlc/tickets')).toBe(true);
  expect(await write(null, { title: 'Again' }, undefined, other)).toEqual({ key: 't-6' });
  expect(await tracker().split('t-5', ['Late'])).toEqual({ key: 't-5', children: ['t-7'] });
  expect(await tracker().get('t-7')).toMatchObject({ status: 'open', kind: 'change' });
});
test.concurrent('cap.only-a-p0-ticket-is-told-which-running-session-should-yield', async () => {
  const r = await repo(),
    at = await started(r);
  const body =
    '## Problem\nDocs missing\n## Outcome\nDocs exist\n## Out of scope\nRuntime\n## Verification\n- `docs/a.md` exists';
  const { config } = await cliProcess(r.cwd);
  config.concurrency.max_live_sessions = 1;
  /** The refusal of `start t-2` at a cap of one live session, as `id: next command`. */
  const refused = async (priority: number) => {
    const tracker = new MarkdownTracker(plainGit(r), config);
    const fields = { title: 'Docs', size: 'xs', files: ['docs/**'], priority };
    const exists = (await tracker.list()).some((t) => t.key === 't-2');
    await tracker.write(exists ? 't-2' : null, fields, body);
    // As the CLI does before a command: one fetch, then the ref and object snapshot.
    const git = await open(r.cwd);
    await snapshot(git, config.tracker.branch);
    try {
      await run(claimCommands, 'start', { git, config, key: 't-2' });
      return 'started';
    } catch (error) {
      return error instanceof Refusal ? `${error.id}: ${error.cmd}` : `threw ${String(error)}`;
    }
  };
  expect(await refused(2)).toBe('start.cap: adlc status');
  expect(await refused(0)).toBe('start.cap: adlc handoff t-1 -m "yield to P0"');
  // A session that waits on a human is not asked to yield.
  const holder = await open(at);
  await waitForHuman(holder, await sync(holder, 't-1', false), 'reserved', ['Which?']);
  expect(await refused(0)).toBe('start.cap: adlc status');
  expect(await r.git(['ls-remote', '--heads', 'origin', 'adlc/t-2'])).toBe('');
});
// docs/reviews/mutation-defects.md D1, closed by ADR 0008: a child is a new request, so it
// does not inherit the parent's intake identity (DESIGN §2 `sources`: exact match dedupes).
test.concurrent('split.children-do-not-share-the-parent-intake-source', async () => {
  const r = await repo();
  const tracker = await trackerOf(r);
  await tracker().write(null, { title: 'One' }, undefined, 'https://issues.example/1');
  await tracker().split('t-1', ['Child']);
  expect((await tracker().get('t-1')).sources).toEqual(['https://issues.example/1']);
  expect((await tracker().get('t-2')).sources).toEqual([]);
});
