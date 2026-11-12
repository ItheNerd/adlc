import { mkdirSync, mkdtempSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parse } from 'yaml';
import { expect, test } from 'vite-plus/test';
import { commands as claimCommands, sync } from '../src/claim.js';
import { configSchema } from '../src/config.js';
import { admission, putSection, section, within } from '../src/contracts.js';
import type { Git } from '../src/git.js';
import { approvals as landApprovals, commands as landCommands, doctorChecks } from '../src/land.js';
import { proc } from '../src/proc.js';
import { verifyProofs } from '../src/proof.js';
import { approvals as reviewApprovals, attest, gates as reviewGates } from '../src/review.js';
import { serialize, sessionPath, validCite, type Document, type Session } from '../src/session.js';
import { approve, commands as stageCommands, verifyGate } from '../src/stages.js';
import { commands as statusCommands } from '../src/status.js';
import { commands as trackerCommands, createTracker } from '../src/tracker/index.js';
import { MarkdownTracker, revision } from '../src/tracker/markdown.js';
import { briefText } from './helpers/brief.js';
import { refusal } from './helpers/local.js';
import { at, document, edited, memoryGit, run, session, sha, ticket } from './helpers/memory.js';

// Second mutation campaign (docs/reviews/mutation2.md): guards no test triggered, checked on
// their owner in-process. The trailing ids name the mutants each assertion kills.
process.env.ADLC_AGENT = '0';
const rawConfig: unknown = parse(readFileSync('test/fixtures/adlc.yaml', 'utf8'));
const config = (edits: Record<string, unknown> = {}) =>
  configSchema.parse(
    Object.entries(edits).reduce((c, [path, value]) => edited(c, path, value), rawConfig),
  );
const scratch = () => mkdtempSync(join(process.env.ADLC_TEST_TMPDIR ?? tmpdir(), 'adlc-m2-'));
const stages = stageCommands(),
  statuses = statusCommands();
const brief = (text = briefText) => putSection('', 'Brief', text);
const mBrief = briefText.replace('Size: xs', 'Size: m');
const uiBrief = briefText.replace('exports `hello`', 'exports `hello` [ui]');
const other = 'b'.repeat(40);
/** A memory git whose lock directory exists and whose worktree list is known (no git spawn). */
function writable(...args: Parameters<typeof memoryGit>) {
  const git = memoryGit(...args);
  git.common = scratch();
  git.root = resolve('/repo');
  git.worktrees = Promise.resolve('');
  git.identity = 'box/0000';
  return git;
}
const attached = (git: Git, at = git.root) => {
  git.worktrees = Promise.resolve(`worktree ${at}\nHEAD ${sha}\nbranch refs/heads/adlc/t-1`);
};

// ---- review: attestation receipts
test('attest.receipt-is-bound-to-repository-key-stage-and-head-once-for-a-minute', async () => {
  const common = scratch();
  let head = sha;
  const plain = { common, root: '/repo', tip: async () => head },
    git = plain as unknown as Git;
  const issue = () => attest(git, 't-1', 'code');
  expect(await attest(git, 't-1', 'code', await issue())).toBe('adlc-reviewer');
  expect(await attest(git, 't-1', 'plan', await issue())).toBe(''); /* R02: stage */
  expect(await attest(git, 't-2', 'code', await issue())).toBe(''); /* R02: key */
  const moved = await issue();
  head = other;
  expect(await attest(git, 't-1', 'code', moved)).toBe(''); /* R02: HEAD */
  head = sha;
  const elsewhere = { ...plain, root: '/other' } as unknown as Git;
  expect(await attest(elsewhere, 't-1', 'code', await issue())).toBe(''); /* R02: root */
  const used = await issue();
  expect(await attest(git, 't-1', 'code', used)).toBe('adlc-reviewer');
  expect(await attest(git, 't-1', 'code', used)).toBe(''); /* R04: one use */
  const old = await issue(),
    file = join(common, 'adlc/attest', old.slice(14)),
    row = JSON.parse(readFileSync(file, 'utf8'));
  expect(row.until - Date.now()).toBeLessThanOrEqual(60_000);
  writeFileSync(file, JSON.stringify({ ...row, until: Date.now() - 1 }));
  expect(await attest(git, 't-1', 'code', old)).toBe(''); /* R03: expiry */
  // A receipt is a file name under the attest directory, never a path out of it.
  const outside = join(common, 'adlc/planted');
  writeFileSync(outside, JSON.stringify(row));
  expect(await attest(git, 't-1', 'code', 'adlc-reviewer.../planted')).toBe(''); /* R01 */
  expect(readFileSync(outside, 'utf8')).toContain('binding');
});

// ---- review: the verify and plan gates over a recorded review row
const reviewed = (over: Partial<NonNullable<Session['review']>> = {}): Session['review'] => ({
  round: 1,
  sha,
  stage: 'code',
  agent: 'adlc-reviewer',
  attested: 'hook',
  at,
  ...over,
});
const finding = (over: Partial<Session['findings'][number]> = {}): Session['findings'][number] => ({
  id: 'R1',
  sev: 'major',
  axis: 'spec',
  title: 'Wrong output',
  impact: 'Users see the old greeting',
  cite: 'src/app.ts:1',
  sha,
  status: 'open',
  round: 1,
  ...over,
});
type Fake = { diff?: string[]; files?: string[]; contents?: Record<string, [string, string]> };
const fake = ({ diff = [], files = [], contents = {} }: Fake = {}) =>
  ({
    root: resolve('/repo'),
    diff: async () => diff,
    files: async () => files,
    show: async (ref: string, path: string) => contents[path]?.[ref === 'HEAD' ? 1 : 0] ?? null,
  }) as unknown as Git;
const gate = (name: 'verify' | 'plan', git: Git, doc: Document, edits = {}) =>
  refusal(() => reviewGates[name]!({ git, config: config(edits), doc, input: null }));
test.each<[string, Session['review'], Fake, string, string]>([
  ['a fresh hook-attested code review', reviewed(), {}, briefText, 'no refusal'],
  ['no review', null, {}, briefText, '3 review.stale'],
  ['a plan-stage review', reviewed({ stage: 'plan' }), {}, briefText, '3 review.stale' /* R06 */],
  [
    'product changed since the review',
    reviewed(),
    { diff: ['src/app.ts'] },
    briefText,
    '3 review.stale' /* R07 */,
  ],
  [
    'only session and task-box flips changed since',
    reviewed(),
    {
      diff: ['.adlc/sessions/t-1.md', 'openspec/changes/t-1/tasks.md'],
      contents: { 'openspec/changes/t-1/tasks.md': ['- [ ] Task\n', '- [x] Task\n'] },
    },
    briefText,
    'no refusal',
  ],
  ['a self-attested row', reviewed({ attested: 'self' }), {}, briefText, '3 review.attestation'],
  [
    'a hook row from another agent',
    reviewed({ agent: 'self' }),
    {},
    briefText,
    '3 review.attestation' /* R09 */,
  ],
  ['a [ui] AC with no cite', reviewed({ ac_confirmed: [] }), {}, uiBrief, '3 review.ui'],
  [
    'a [ui] AC whose screenshot is not in the reviewed commit',
    reviewed({ ac_confirmed: [{ ac: 'AC1', cite: '.adlc/evidence/t-1/home.png' }] }),
    { files: ['src/app.ts'] },
    uiBrief,
    '3 review.ui' /* R12 */,
  ],
  [
    'a [ui] AC whose cite is a source line',
    reviewed({ ac_confirmed: [{ ac: 'AC1', cite: 'src/app.ts' }] }),
    { files: ['src/app.ts'] },
    uiBrief,
    '3 review.ui' /* R11 */,
  ],
  [
    'a [ui] AC with its committed screenshot',
    reviewed({ ac_confirmed: [{ ac: 'AC1', cite: '.adlc/evidence/t-1/home.png' }] }),
    { files: ['.adlc/evidence/t-1/home.png'] },
    uiBrief,
    'no refusal',
  ],
])('verify-gate.review-row: %s', async (_name, review, git, text, expected) => {
  const doc = document(session({ stage: 'verify', review }), brief(text));
  expect(await gate('verify', fake(git), doc)).toBe(expected);
});
test('verify-gate.open-blocking-finding-is-a-repair-and-self-attest-is-a-config-choice', async () => {
  const open = document(
    session({ stage: 'verify', review: reviewed(), findings: [finding()] }),
    brief(),
  );
  expect(await gate('verify', fake(), open)).toBe('3 review.repair'); /* R05 */
  const minor = document(
    session({ stage: 'verify', review: reviewed(), findings: [finding({ sev: 'minor' })] }),
    brief(),
  );
  expect(await gate('verify', fake(), minor)).toBe('no refusal'); /* N04 */
  const closed = document(
    session({ stage: 'verify', review: reviewed(), findings: [finding({ status: 'closed' })] }),
    brief(),
  );
  expect(await gate('verify', fake(), closed)).toBe('no refusal'); /* N05 */
  const self = document(
    session({ stage: 'verify', review: reviewed({ attested: 'self', agent: 'self' }) }),
    brief(),
  );
  expect(await gate('verify', fake(), self)).toBe('3 review.attestation'); /* R10 */
  expect(await gate('verify', fake(), self, { 'roles.reviewer.attest': 'self' })).toBe(
    'no refusal',
  );
});
test.each<[string, Session['review'], Fake, Session['findings'], string, string]>([
  ['an xs plan needs no cold read', null, {}, [], briefText, 'no refusal'],
  ['an m plan with no review', null, {}, [], mBrief, '3 plan.review' /* R14 */],
  ['a code-stage review', reviewed(), {}, [], mBrief, '3 plan.review' /* R15 */],
  ['a fresh cold read', reviewed({ stage: 'plan' }), {}, [], mBrief, 'no refusal'],
  [
    'the plan changed product paths since the cold read',
    reviewed({ stage: 'plan' }),
    { diff: ['src/app.ts'] },
    [],
    mBrief,
    '3 plan.review' /* R16 */,
  ],
  [
    'the cold read left an open major finding',
    reviewed({ stage: 'plan' }),
    {},
    [finding()],
    mBrief,
    '3 plan.review' /* R17 */,
  ],
  [
    'the cold read left only a minor finding',
    reviewed({ stage: 'plan' }),
    {},
    [finding({ sev: 'minor' })],
    mBrief,
    'no refusal',
  ],
])('plan-gate.cold-read: %s', async (_name, review, git, findings, text, expected) => {
  const doc = document(session({ stage: 'plan', review, findings }), brief(text));
  expect(await gate('plan', fake(git), doc)).toBe(expected);
});

// ---- review: waivers are a human's explicit, reasoned acceptance of one open finding
const waive = (git: Git, doc: Document, messages: string[], no = false, id = 'R1') =>
  refusal(() =>
    (reviewApprovals[0] as { external: (c: object) => Promise<unknown> }).external({
      git,
      config: config(),
      doc,
      values: { waive: id },
      messages,
      no,
    }),
  );
test('waive.needs-a-reason-an-open-finding-and-no-refusal-flag', async () => {
  const doc = document(session({ stage: 'verify', findings: [finding()] }), brief());
  const none = {} as Git;
  expect(await waive(none, doc, [])).toBe('2 review.waiver'); /* R44 */
  expect(await waive(none, doc, ['  '])).toBe('2 review.waiver'); /* R45 */
  expect(await waive(none, doc, ['Accepted'], true)).toBe('2 review.waiver'); /* R43 */
  const closed = document(
    session({ stage: 'verify', findings: [finding({ status: 'closed' })] }),
    brief(),
  );
  const git = writable([ticket()], { 't-1': closed });
  expect(await waive(git, closed, ['Accepted risk'])).toBe('2 review.id'); /* R46 */
  expect(await waive(git, closed, ['Accepted risk'], false, 'R9')).toBe('2 review.id');
});

// ---- land
test('doctor.github-checks-are-skipped-only-with-no-landing-change-and-a-markdown-tracker', async () => {
  // `gh` cannot answer for a directory that does not exist (missing, or failing when one is
  // installed): the repository is unavailable.
  const unavailable = /^7 gh.(missing|failed)$/;
  const idle = memoryGit([ticket()], { 't-1': document(session()) });
  const landing = memoryGit([ticket()], { 't-1': document(session({ stage: 'land' })) });
  const merged = memoryGit([ticket()], { 't-1': document(session({ stage: 'land' })) }, ['t-1']);
  const done = memoryGit([ticket()], {
    't-1': document(session({ stage: 'land', state: 'done' })),
  });
  for (const check of doctorChecks.local) {
    expect(await check(idle, config())).toMatch(/^GitHub checks skipped/);
    expect(await refusal(() => check(landing, config()))).toMatch(unavailable); /* L57 */
    expect(await check(merged, config())).toMatch(/^GitHub checks skipped/);
    expect(await check(done, config())).toMatch(/^GitHub checks skipped/);
    const github = config({ 'tracker.kind': 'github' });
    expect(await refusal(() => check(idle, github))).toMatch(unavailable); /* L58 */
  }
});
const land = (git: Git, doc: Document) =>
  refusal(() => run(landCommands, 'land', { git, config: config(), doc }));
test('land.refused-before-the-land-stage-outside-the-worktree-and-while-stopped', async () => {
  const mine = ticket(),
    rev = { ref: 't-1', kind: 'change' as const, rev: revision(mine) };
  const at = (over: Partial<Session>) => document(session({ ticket: rev, ...over }), brief());
  const git = writable([mine], { 't-1': at({ stage: 'land' }) });
  attached(git);
  expect(await land(git, at({ stage: 'verify' }))).toBe('3 land.stage'); /* L27 */
  const stopped = at({
    stage: 'land',
    state: 'awaiting-human',
    wait: { reason: 'scope-change', q: ['Approve?'], at: '2026-01-01T00:00:00.000Z' },
  });
  expect(await land(git, stopped)).toBe('4 human.wait'); /* L30 */
  attached(git, resolve('/elsewhere'));
  expect(await land(git, at({ stage: 'land' }))).toBe('3 land.stage'); /* L28 */
});
test('approve.does-not-merge-a-pull-request-while-a-human-stop-is-open', async () => {
  const doc = document(
    session({
      stage: 'land',
      state: 'awaiting-human',
      wait: { reason: 'reserved', q: ['Ship?'], at },
    }),
    brief(),
  );
  // No `gh` call: the stop is answered first, by the ordinary approval rules.
  const external = (landApprovals[0] as { external: (c: object) => Promise<unknown> }).external;
  const git = memoryGit([ticket()]);
  expect(
    await external({ git, config: config(), doc, messages: ['Yes'], no: false, values: {} }),
  ).toBeUndefined(); /* L50 */
});

// ---- tracker
test('ticket.usage-and-offline-writes', async () => {
  const git = writable([ticket()]);
  const cmd = (arg: string, rest: string[], values = {}, stale = false) =>
    refusal(() =>
      run(trackerCommands, 'ticket', { git, config: config(), arg, rest, values, stale }),
    );
  expect(await cmd('show', ['t-1', 'extra'])).toBe('2 usage.args'); /* T02 */
  expect(await cmd('show', [])).toBe('2 usage.args');
  expect(await cmd('list', ['t-1'])).toBe('2 usage.args');
  expect(await cmd('show', ['t-1'])).toBe('no refusal');
  expect(await cmd('new', [])).toBe('2 usage.args'); /* T05 */
  expect(await cmd('edit', ['t-1', 't-2'])).toBe('2 usage.args');
  expect(await cmd('remove', ['t-1'])).toBe('2 ticket.command'); /* T04 */
  expect(await cmd('new', ['Title'], {}, true)).toBe('7 tracker.offline'); /* T03 */
  // The tracker refuses for itself when origin went away after the command began.
  git.stale = true;
  const tracker = new MarkdownTracker(git, config());
  expect(await refusal(() => tracker.write(null, { title: 'New' }))).toBe(
    '7 tracker.offline',
  ); /* K12 */
});

// ---- status
const body =
  '## Problem\nOld\n## Outcome\nNew\n## Out of scope\nNone\n## Verification\n- `src/app.ts` works';
const t = (n: number, over = {}) =>
  ticket({ key: `t-${n}`, files: [`src/m${n}/**`], body, ...over });
test('status.invalid-tickets-are-listed-but-never-offered-as-ready-or-human-work', async () => {
  const git = memoryGit([t(1), t(2)]);
  const [ref] = [...git.objects.keys()].filter((k) => k.endsWith('tickets/t-2.md'));
  git.objects.set(ref!, 'not a ticket');
  const rows = async (values: Record<string, boolean>) =>
    (await run(statuses, 'status', { git, config: config(), values })).data.rows.map(
      (r: { key: string; state: string }) => `${r.key} ${r.state}`,
    );
  expect(await rows({})).toEqual(['t-1 open', 't-2 invalid']);
  expect(await rows({ ready: true })).toEqual(['t-1 open']); /* ST18 */
  expect(await rows({ human: true })).toEqual([]); /* ST18 */
});

// ---- contracts
test('within.another-drive-is-outside', () => {
  expect(within(resolve('/repo'), resolve('/repo/src/app.ts'))).toBe(true);
  expect(within(resolve('/repo'), resolve('/repo'))).toBe(true);
  expect(within(resolve('/repo'), resolve('/repo/..x/app.ts'))).toBe(true); /* C03 */
  expect(within(resolve('/repo'), resolve('/repository/app.ts'))).toBe(false); /* C02 */
  expect(within(resolve('/repo'), resolve('/'))).toBe(false);
  if (process.platform === 'win32')
    expect(within('C:\\repo', 'D:\\repo\\app.ts')).toBe(false); /* C01 */
});
test('admission.a-live-session-without-files-or-scope-blocks-everything', () => {
  const liveDoc = document(session({ key: 't-2', ticket: { ...session().ticket, ref: 't-2' } }));
  const blind = ticket({ key: 't-2', files: [] });
  const mine = ticket({ key: 't-3', files: ['docs/**'] });
  expect(admission(config(), mine, [liveDoc], new Map([[blind.key, blind]]))).toBe('t-2'); /* C32 */
  const scoped = ticket({ key: 't-2', files: ['src/**'] });
  expect(admission(config(), mine, [liveDoc], new Map([[scoped.key, scoped]]))).toBeUndefined();
});

// ---- stages
test('verify.a-risk-class-touched-by-the-change-adds-its-human-gates', async () => {
  const risky = config({ risk: { db: { paths: ['migrations/**'], human: ['verify', 'merge'] } } });
  const at = (diff: string[]) => {
    const doc = document(session({ stage: 'verify', human: [] }), brief());
    return { doc, git: fake({ diff }) };
  };
  const touched = at(['migrations/001.sql']);
  // The gate goes on to refuse (no plan in this fixture); the human gates are added before that.
  await refusal(() =>
    verifyGate({ ...touched, config: risky, input: null }, () => Promise.resolve()),
  );
  expect(touched.doc.meta.human).toEqual(['verify', 'merge']); /* S36 */
  const clear = at(['src/app.ts']);
  await refusal(() =>
    verifyGate({ ...clear, config: risky, input: null }, () => Promise.resolve()),
  );
  expect(clear.doc.meta.human).toEqual([]);
});
test('gate.stamp-needs-the-slot-skill-installed', async () => {
  const waiting = () =>
    ({
      ...document(
        session({
          stage: 'office-hours',
          state: 'awaiting-human',
          wait: { reason: 'approve-brief', q: ['Approve?'], at },
        }),
        brief(),
      ),
      tip: sha,
    }) as Document;
  const git = memoryGit([ticket()]);
  git.root = scratch();
  const slot = { 'slots.office-hours': 'no-such-skill-for-adlc-tests' };
  expect(await refusal(() => approve(git, config(slot), waiting(), [], false))).toBe(
    '3 skill.missing',
  ); /* S08 */
  // An installed skill is stamped by name and content hash.
  for (const host of ['.claude', '.agents']) {
    mkdirSync(join(git.root, host, 'skills/no-such-skill-for-adlc-tests'), { recursive: true });
    writeFileSync(join(git.root, host, 'skills/no-such-skill-for-adlc-tests/SKILL.md'), 'Ask.\n');
  }
  const s = await approve(git, config(slot), waiting(), [], false);
  expect(s.gates['office-hours']?.skill).toMatch(/^no-such-skill-for-adlc-tests@[a-f0-9]{8}$/);
});
test('approve.blank-answer-refused-for-any-stop', async () => {
  const policy = document(
    session({
      stage: 'plan',
      state: 'awaiting-human',
      wait: { reason: 'policy', q: ['Approve plan?'], at },
    }),
    brief(),
  );
  expect(await refusal(() => approve({} as Git, config(), policy, ['  '], false))).toBe(
    '2 approve.answer',
  ); /* S40 */
  expect(policy.meta.stage).toBe('plan');
  expect(section(policy.body, 'Answers')).toBe('');
});
test('advance.refused-at-land-and-outside-the-worktree', async () => {
  const root = resolve('/repo');
  const git = (cwd: string | null) => ({ root, worktree: async () => cwd }) as unknown as Git;
  const advance = (cwd: string | null, stage: Session['stage']) =>
    refusal(() => run(stages, 'advance', { git: git(cwd), doc: document(session({ stage })) }));
  expect(await advance(root, 'land')).toBe('3 land.command'); /* S51 */
  expect(await advance(resolve('/elsewhere'), 'gather')).toBe('3 advance.cwd'); /* S50 */
  expect(await advance(null, 'gather')).toBe('3 advance.cwd');
});

// ---- claim
test('sync.a-holder-without-its-local-branch-is-sent-to-take', async () => {
  const git = memoryGit([ticket()], { 't-1': document(session()) });
  git.identity = 'box/0000';
  expect(await refusal(() => sync(git, 't-1', false))).toBe('5 session.detached'); /* A02 */
  git.identity = 'other/0001';
  expect(await refusal(() => sync(git, 't-1', false))).toBe('5 claim.held'); /* A03 */
  expect((await sync(git, 't-1', false, true)).meta.key).toBe('t-1');
});
test('handoff.refused-for-a-terminal-session-and-a-claim-that-changed', async () => {
  const handoff = (git: Git, doc: Document) =>
    refusal(() => run(claimCommands, 'handoff', { git, doc, values: { m: ['Paused here'] } }));
  const none = { worktree: async () => null } as unknown as Git;
  for (const state of ['done', 'dropped'] as const)
    expect(await handoff(none, document(session({ state })))).toBe('3 session.terminal'); /* A29 */
  // The published claim moved on (another epoch) after this command read the session.
  const published = document(session({ claim: { holder: 'box/0000', epoch: 2, at } }));
  const git = writable([ticket()], { 't-1': published });
  expect(await handoff(git, document(session()))).toBe('5 claim.lost'); /* A30 */
  const taken = document(session({ claim: { holder: 'other/0001', epoch: 1, at } }));
  const elsewhere = writable([ticket()], { 't-1': taken });
  expect(await handoff(elsewhere, document(session()))).toBe('5 claim.lost'); /* A30 */
});
test('start-and-take.refused-offline', async () => {
  const git = memoryGit([ticket()]);
  for (const name of ['start', 'take'])
    expect(
      await refusal(() =>
        run(claimCommands, name, { git, config: config(), key: 't-1', stale: true }),
      ),
    ).toBe(`7 ${name}.offline`); /* A32 A33 */
});

// ---- proof
test('verify.no-selected-check-is-never-a-pass', async () => {
  const none = config({ 'verify.fallback': undefined, 'verify.rules': [] });
  const doc = document(session({ stage: 'verify' }), brief());
  expect(await refusal(() => verifyProofs(fake({ diff: ['src/app.ts'] }), none, doc))).toBe(
    '3 proof.none',
  ); /* PF20 */
});

// ---- proc
test('available.a-directory-named-like-the-tool-is-not-an-executable', async () => {
  const dir = scratch();
  mkdirSync(join(dir, 'tool-dir'));
  expect(await proc.available(join(dir, 'tool-dir'), dir)).toBe(false); /* P07 */
  expect(await proc.available(process.execPath, dir)).toBe(true);
  expect(await proc.available(join(dir, 'absent'), dir)).toBe(false);
});
void [utimesSync, serialize, sessionPath];

// ---- metrics
test('metrics.a-human-merge-is-counted-only-for-a-merged-change-under-a-human-merge-gate', async () => {
  const of = (n: number, over: Partial<Session>) =>
    document(session({ key: `t-${n}`, ticket: { ...session().ticket, ref: `t-${n}` }, ...over }));
  const evidence = { ref: 't-2', kind: 'evidence' as const, rev: session().ticket.rev };
  const git = memoryGit(
    [1, 2, 3, 4].map((n) => ticket({ key: `t-${n}` })),
    {
      't-1': of(1, { human: ['merge'] }),
      't-2': of(2, { human: ['merge'], ticket: evidence, state: 'done' }),
      't-3': of(3, { human: [] }),
      't-4': of(4, { human: ['merge'] }),
    },
    ['t-1', 't-2', 't-3'],
  );
  const r = await run(statuses, 'status', {
    git,
    config: config({ human: [] }),
    values: { metrics: true },
  });
  const merged = Object.fromEntries(
    (r.data.facts as { key: string; merge_policy_human: boolean }[]).map((f) => [
      f.key,
      f.merge_policy_human,
    ]),
  );
  expect(merged).toEqual({
    't-1': true,
    't-2': false /* ST42: evidence lands without a merge */,
    't-3': false /* ST43: the agent merged */,
    't-4': false /* not done */,
  });
});

test('proc.timeout-returns-although-an-orphaned-descendant-holds-the-pipes', async () => {
  // child -> a middle process that exits at once -> an orphan that inherited stdout and stderr.
  // Killing the child's tree cannot reach the orphan, so the pipes stay open until it exits.
  const spawnOf = (script: string) =>
    `require('child_process').spawn(process.execPath, ['-e', ${JSON.stringify(script)}], { stdio: 'inherit', detached: true })`;
  const orphan = 'setTimeout(() => {}, 9000)';
  const child = `${spawnOf(`${spawnOf(orphan)}.unref()`)}; setInterval(() => {}, 1000)`;
  const began = Date.now();
  const result = await proc([process.execPath, '-e', child], { timeoutMs: 500 });
  expect(result.timedOut).toBe(true);
  expect(Date.now() - began).toBeLessThan(6_000); /* P04 */
}, 20_000);

test('card.role-names-are-own-keys-of-the-config', async () => {
  const git = memoryGit([ticket()]);
  const card = (role: string) =>
    refusal(() =>
      run(statuses, 'next', {
        git,
        config: config(),
        doc: document(session()),
        key: 't-1',
        stale: true,
        values: { card: true, role },
      }),
    );
  for (const role of ['toString', 'constructor', '__proto__', 'orchestrator'])
    expect(await card(role), role).toBe('2 role.unknown'); /* ST24 */
  expect(await card('reviewer')).toBe('no refusal');
});
test('metrics.lists-the-five-most-frequent-regress-reasons', async () => {
  const reasons = ['a', 'b', 'c', 'd', 'e', 'f'].map((r) => `Regression (narrow): reason ${r}`);
  const text = `## Plan\n${[...reasons, reasons[5]].join('\n')}\n`;
  const doc = document(session({ state: 'done' }), text);
  const git = memoryGit([ticket()], { 't-1': doc }, ['t-1']);
  const r = await run(statuses, 'status', { git, config: config(), values: { metrics: true } });
  const lines = (r.data.metrics as string[]).filter((l) => l.startsWith('regress '));
  expect(lines).toHaveLength(5); /* ST37 */
  expect(lines[0]).toBe('regress 2x: reason f'); /* ST38 */
});
test('guides.a-broad-context-does-not-select-a-narrower-guide', async () => {
  const { guideList } = await import('../src/contracts.js');
  const guides = { api: { summary: 'API rules', when: { paths: ['src/api/**'] } } };
  const match = (paths: string[]) => guideList(guides, { paths })[0]!.match;
  expect(match(['src/api/users.ts'])).toBe(true);
  expect(match(['src/api/**'])).toBe(true);
  expect(match(['src/api/v2/**'])).toBe(true);
  // The work may touch anything under src/: that is not a reason to load the API guide.
  expect(match(['src/**'])).toBe(false); /* C19 C11 */
  expect(match(['**'])).toBe(false); /* C19 */
  expect(match(['docs/**'])).toBe(false);
  expect(match([])).toBe(false);
});

test('write-atomic.replaces-the-name-not-the-linked-file-and-exclusive-never-overwrites', async () => {
  const { writeAtomic } = await import('../src/git.js');
  const { linkSync, readdirSync } = await import('node:fs');
  const dir = scratch();
  const shared = join(dir, 'shared.txt'),
    name = join(dir, 'name.txt');
  writeFileSync(shared, 'theirs');
  linkSync(shared, name);
  await writeAtomic(name, 'mine');
  // Another name for the old file keeps its content: the write went to a new file.
  expect([readFileSync(name, 'utf8'), readFileSync(shared, 'utf8')]).toEqual([
    'mine',
    'theirs',
  ]); /* W01 */
  await expect(writeAtomic(name, 'again', true)).rejects.toMatchObject({
    code: 'EEXIST',
  }); /* W02 */
  expect(readFileSync(name, 'utf8')).toBe('mine');
  await writeAtomic(join(dir, 'new/hook'), 'first', true);
  expect(readFileSync(join(dir, 'new/hook'), 'utf8')).toBe('first');
  // No temporary file is left behind, whether the write succeeded or was refused.
  expect(readdirSync(dir).sort()).toEqual(['name.txt', 'new', 'shared.txt']);
});

test('tracker.kind-names-a-registered-adapter-not-an-object-property', async () => {
  for (const kind of ['constructor', 'toString', 'jira'])
    expect(
      await refusal(() => createTracker(memoryGit([]), config({ 'tracker.kind': kind }))),
      kind,
    ).toBe('2 tracker.unsupported'); /* T01 */
});

test('status.running-sessions-are-ordered-by-their-latest-progress', async () => {
  const stamp = (day: string) => ({
    at: `2026-01-0${day}T00:00:00.000Z`,
    sha,
    by: 'cli' as const,
    skill: 'builtin@abcdef12',
  });
  const of = (n: number, gates: Session['gates']) =>
    document(session({ key: `t-${n}`, ticket: { ...session().ticket, ref: `t-${n}` }, gates }));
  // t-1 started first but moved last; t-2 has been idle since the 3rd.
  const git = memoryGit(
    [1, 2].map((n) => t(n)),
    {
      't-1': of(1, { 'office-hours': stamp('1'), gather: stamp('5') }),
      't-2': of(2, { 'office-hours': stamp('3') }),
    },
  );
  const r = await run(statuses, 'status', { git, config: config(), values: {} });
  expect(
    r.data.rows.map((row: { key: string; state: string }) => `${row.key} ${row.state}`),
  ).toEqual(['t-2 running', 't-1 running']); /* ST22 */
});

test.each<[string, Record<string, unknown>]>([
  ['a summary with a control character', { summary: 'API\trules' } /* V01 */],
  ['a summary over 80 characters', { summary: 'x'.repeat(81) } /* V02 */],
  ['an empty when list', { when: { labels: [] } } /* V04 */],
  ['a skill name with path characters', { skill: '../api' } /* V05 */],
  ['a file outside the repository', { skill: undefined, file: '../rules.md' } /* V18 */],
])('config.guides-refuse %s', (_name, over) => {
  const guide = { summary: 'API rules', when: { paths: ['src/api/**'] }, skill: 'api', ...over };
  expect(() => config({ guides: { api: guide } })).toThrow();
});
test('config.guide-names-axes-and-protected-commands-are-bounded', () => {
  const guide = { summary: 'API rules', when: { paths: ['src/api/**'] }, skill: 'api' };
  expect(() => config({ guides: { api: guide } })).not.toThrow();
  expect(() => config({ guides: { API_rules: guide } })).toThrow(); /* V10 */
  expect(() => config({ review: { axes: ['spec', 'Security!'] } })).toThrow(); /* V12 */
  const axes = Array.from({ length: 13 }, (_, i) => `axis-${i}`);
  expect(() => config({ review: { axes: axes.slice(0, 12) } })).not.toThrow();
  expect(() => config({ review: { axes } })).toThrow(); /* V13 */
  const commands = (list: string[]) => () => config({ 'protect.commands': list });
  expect(commands(['terraform * apply'])).not.toThrow();
  expect(commands(['x'])).toThrow(); /* V14 */
  expect(commands(['**'])).toThrow(); /* V15 */
  expect(commands(Array.from({ length: 33 }, (_, i) => `tool-${i} run`))).toThrow(); /* V16 */
  expect(commands(['x'.repeat(201)])).toThrow(); /* V17 */
});

test('cite.only-a-web-link-stands-without-a-file-line', async () => {
  const git = memoryGit([ticket()]);
  expect(await validCite(git, 'https://example.com/spec')).toBe(true);
  for (const cite of ['ftp://example.com/spec', 'file:///etc/passwd', 'javascript://x'])
    expect(await validCite(git, cite), cite).toBe(false); /* N01 */
});
test('verify-gate.re-runs-the-build-gate-before-the-proofs', async () => {
  // No plan in this fixture: the build gate refuses before any proof is looked at.
  const doc = document(session({ stage: 'verify' }), brief());
  expect(
    await refusal(() =>
      verifyGate({ git: fake(), config: config(), doc, input: null }, () => Promise.resolve()),
    ),
  ).toBe('3 plan.tasks'); /* S38 */
});
