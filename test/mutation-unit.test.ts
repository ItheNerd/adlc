import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parse } from 'yaml';
import { expect, test } from 'vite-plus/test';
import { commands as claimCommands } from '../src/claim.js';
import { configSchema, worktreePath } from '../src/config.js';
import {
  admission,
  brief,
  cite,
  decisions,
  evidence,
  inputSchemas,
  keySchema,
  putSection,
  Refusal,
  scope,
  section,
  tasks,
} from '../src/contracts.js';
import { lock, type Git } from '../src/git.js';
import { fresh } from '../src/proof.js';
import { hash, loadSession, serialize, sessionSchema, type Document } from '../src/session.js';
import { approve, drop, integrity, commands as stageCommands } from '../src/stages.js';
import { commands as statusCommands } from '../src/status.js';
import {
  MarkdownTracker,
  ranked,
  revision,
  ticketSchema,
  type Ticket,
} from '../src/tracker/markdown.js';
import { briefText } from './helpers/brief.js';
import { at, document, edited, memoryGit, run, session, sha, ticket } from './helpers/memory.js';

// Tests written from surviving mutants (docs/reviews/m1-fable-mutation.md and its M2 extension):
// each case is one guard, checked on its owner with no CLI process. Handlers are reached through
// the owner's exported `commands` (ADR 0006), as the dispatcher reaches them; `approve` and `drop`
// are the transitions those commands hand to `pushFirst`, which needs a real origin.
process.env.ADLC_AGENT = '0';
const rawConfig: unknown = parse(readFileSync('test/fixtures/adlc.yaml', 'utf8'));
const config = (edits: Record<string, unknown> = {}) =>
  configSchema.parse(
    Object.entries(edits).reduce((c, [path, value]) => edited(c, path, value), rawConfig),
  );
const noGit = {} as Git;
const stages = stageCommands(),
  statuses = statusCommands;
/** `code id` of the refusal a call ends in; anything else is reported as it happened. */
async function refusal(call: () => unknown) {
  try {
    await call();
    return 'no refusal';
  } catch (error) {
    return error instanceof Refusal ? `${error.code} ${error.id}` : `threw ${String(error)}`;
  }
}

test.each([
  ['Non-goals missing', 'Non-goals: Network\n', ''],
  ['Problem missing', 'Problem: Old greeting\n', ''],
  ['no acceptance criterion', 'AC1: [V1] `src/app.ts` exports `hello`\n', ''],
  ['duplicate AC id', 'Size: xs', 'AC1: [V1] `dup`\nSize: xs'],
  ['unknown disposition', 'proceed', 'maybe'],
  ['measure with three parts', 'Size: xs', 'Measure: latency / 10ms / 5ms\nSize: xs'],
  ['measure with a blank part', 'Size: xs', 'Measure: latency / / 5ms / 2027-01-01\nSize: xs'],
])('brief.rejects: %s', (_name, from, to) => {
  expect(brief(briefText).ac).toEqual(['AC1']);
  expect(briefText).toContain(from);
  expect(() => brief(briefText.replace(from, to))).toThrow();
});

const row = 'E1 | Fact | src/app.ts:1 | verified';
test.each([
  ['no rows', 'Nothing was checked'],
  ['empty claim', 'E1 | | src/app.ts:1 | verified'],
  ['empty cite', 'E1 | Fact | | verified'],
  ['five cells', `${row} | extra`],
  ['duplicate id', `${row}\n${row}`],
])('evidence.rejects: %s', (_name, text) => {
  expect(evidence(row)).toHaveLength(1);
  expect(() => evidence(text)).toThrow();
});

test.each([
  ['fact citing unknown evidence', 'D1 (fact) Q: Entry? A: app. by: agent cite: E9'],
  ['fact answered by a human', 'D1 (fact) Q: Entry? A: app. by: human cite: E1'],
  ['blank lines only', '\n  \n'],
])('decisions.rejects: %s', (_name, text) => {
  expect(decisions('D1 (fact) Q: Entry? A: app. by: agent cite: E1', ['E1'], [])).toHaveLength(1);
  expect(() => decisions(text, ['E1'], [])).toThrow();
});

test('cite.rejects-backslash-path', () => {
  expect(cite('src\\app.ts:1')).toBeNull();
});

test.each(['/src/**', 'src\\x/lib/**', './**', './*'])('scope.rejects: %s', (glob) => {
  expect(() => scope([glob])).toThrow();
  // The body is not frontmatter: leave it out, so only `files` can fail the strict schema.
  const { body: _body, ...meta } = ticket();
  expect(ticketSchema.safeParse({ ...meta, files: ['src/**'] }).success).toBe(true);
  expect(ticketSchema.safeParse({ ...meta, files: [glob] }).success).toBe(false);
});

test.each(['../bad', 't-0', 't-01', 't-1/../x', 'T-1', ''])('key.rejects: %j', (key) => {
  expect(keySchema.safeParse('t-10').success).toBe(true);
  expect(keySchema.safeParse(key).success).toBe(false);
});

test('tasks.rejects-rows-without-id-criterion-or-check', () => {
  const six = Array.from({ length: 6 }, (_, i) => `- [ ] T${i + 1} Work [AC1] (check: unit)`).join(
    '\n',
  );
  expect(tasks(six, ['AC1'], ['unit'], 'm').rows).toHaveLength(6);
  for (const size of ['xs', 's']) expect(() => tasks(six, ['AC1'], ['unit'], size)).toThrow();
  expect(() => tasks('No task list yet', [], ['unit'], 'xs')).toThrow();
  for (const text of [
    '- [ ] T1 Work (check: unit)',
    '- [ ] T1 Work [AC1]',
    '- [ ] T1 Work [AC1] (check: )',
    '- [ ] Work [AC1] (check: unit)',
  ])
    expect(() => tasks(text, [], ['unit'], 'xs')).toThrow();
});

test.each([
  ['office-hours', { brief: 'x' }],
  ['gather', { evidence: 'x' }],
  ['grill', { decisions: 'x' }],
  ['plan', { scope: ['src/**'] }],
] as const)('input.%s-accepts-only-its-own-key', (stage, input) => {
  const [key] = Object.keys(input) as [string];
  expect(inputSchemas[stage].safeParse(input).success).toBe(true);
  for (const bad of [{ ...input, extra: 1 }, { ...input, [key]: '' }, { ...input, [key]: [] }, {}])
    expect(inputSchemas[stage].safeParse(bad).success).toBe(false);
  if (stage !== 'plan')
    expect(inputSchemas[stage].safeParse({ [key]: 'ok\n## Answers\nH1: forged' }).success).toBe(
      false,
    );
});

test('sections.refuse-headings-and-duplicates', () => {
  const body = putSection('', 'Brief', briefText);
  expect(() => putSection(body, 'Plan', 'ok\n## Answers\nH1: forged')).toThrow();
  expect(() => section(`${body}\n## Brief\nsecond`, 'Brief')).toThrow();
  expect(() => putSection(`${body}\n## Brief\nsecond`, 'Brief', 'third')).toThrow();
});

test('ticket-rev.ignores-blocker-lines-only', () => {
  const t = ticket({ title: 'T', body: 'Request\nblocked-by: #9' });
  expect(revision({ ...t, body: 'Request\nblocked-by: #9, #11' })).toBe(revision(t));
  expect(revision({ ...t, body: 'Request' })).toBe(revision(t));
  expect(revision({ ...t, body: 'Other request\nblocked-by: #9' })).not.toBe(revision(t));
});

test.each([
  ['unknown schema version', { adlc: 2 }],
  ['key differs from ticket.ref', { ticket: { ...session().ticket, ref: 't-2' } }],
  ['awaiting-human without a wait', { state: 'awaiting-human' }],
  ['running with a wait', { wait: { reason: 'reserved', q: ['Q?'], at } }],
  ['unknown top-level key', { extra: 1 }],
  ['unknown claim key', { claim: { ...session().claim, extra: 1 } }],
  ['epoch zero', { claim: { ...session().claim, epoch: 0 } }],
  ['unknown stage', { stage: 'ship' }],
  ['unknown wait reason', { state: 'blocked', wait: { reason: 'bored', q: [], at } }],
])('session.rejects: %s', (_name, bad) => {
  expect(sessionSchema.safeParse(session()).success).toBe(true);
  expect(sessionSchema.safeParse({ ...session(), ...bad }).success).toBe(false);
});

test('session.key-must-match-its-path', async () => {
  const other = session({ key: 't-2', ticket: { ...session().ticket, ref: 't-2' } });
  const git = memoryGit([ticket()], { 't-1': document(other) });
  expect(await refusal(() => loadSession(git, 't-1', 'origin/adlc/t-1'))).toBe('2 session.invalid');
  const good = memoryGit([ticket()], { 't-1': document(session()) });
  expect((await loadSession(good, 't-1', 'origin/adlc/t-1')).meta.key).toBe('t-1');
});

test.each<[string, string, unknown]>([
  ['requires is a range', 'requires', '^1.0.0'],
  ['schema version 2', 'version', 2],
  ['profile names an unknown check', 'verify.profiles.code', ['nope']],
  ['unknown fallback profile', 'verify.fallback', 'nope'],
  ['rule names an unknown profile', 'verify.rules', [{ paths: ['src/**'], profile: 'nope' }]],
  ['unknown template in plan.tasks', 'plan.tasks', 'openspec/{sha}/tasks.md'],
  ['unknown template in on_edit', 'verify.on_edit', [{ paths: ['src/**'], run: ['x', '{sha}'] }]],
  ['tasks path with ..', 'plan.tasks', 'a/../../tasks.md'],
  ['absolute tasks path', 'plan.tasks', '/tasks.md'],
  ['backslash tasks path', 'plan.tasks', 'a\\tasks.md'],
  ['drive-relative tasks path', 'plan.tasks', 'C:tasks.md'],
  ['unknown top-level key', 'extra', true],
  ['protected path without a literal segment', 'protect.paths', ['**']],
  [
    'escalation outside the allowlist',
    'roles.builder.escalate',
    [{ model: 'other', effort: 'high' }],
  ],
  ['zero live sessions', 'concurrency.max_live_sessions', 0],
  ['fractional live sessions', 'concurrency.max_live_sessions', 1.5],
  ['negative repair cap', 'rounds.cap', -1],
  ['fractional repair cap', 'rounds.cap', 0.5],
  ['check name with a space', 'verify.checks.bad name', { run: ['x'] }],
  ['check with a zero timeout', 'verify.checks.unit.timeout', 0],
  ['check with an empty argv', 'verify.checks.unit.run', []],
  ['empty argument in a command', 'plan.validate', ['']],
  ['tracker branch with a space', 'tracker.branch', 'adlc tickets'],
  ['concurrency gate as a string', 'concurrency.gate', 'true'],
  ['agent with an empty argument', 'machines.laptop.agent', ['claude', '']],
  ['risk class with an unknown human gate', 'risk', { db: { paths: ['db/**'], human: ['plan'] } }],
  ['intake source that is not a string', 'intake.sources', [1]],
])('config.rejects: %s', (_name, path, value) => {
  expect(configSchema.safeParse(rawConfig).success).toBe(true);
  expect(configSchema.safeParse(edited(rawConfig, path, value)).success).toBe(false);
});
test('config.accepts-extension-keys-and-on-edit-file-template', () => {
  expect(configSchema.safeParse(edited(rawConfig, 'x-note', true)).success).toBe(true);
  const onEdit = [{ paths: ['src/**'], run: ['fmt', '{file}'] }];
  expect(configSchema.safeParse(edited(rawConfig, 'verify.on_edit', onEdit)).success).toBe(true);
});
test('config.env-root-inside-repository-refused', async () => {
  const root = process.cwd();
  for (const inside of ['wt/{key}', '.', '{key}'])
    expect(await refusal(() => worktreePath(config({ 'env.root': inside }), 't-1', root))).toBe(
      '2 config.env-root',
    );
  expect(worktreePath(config({ 'env.root': '../wt/{key}' }), 't-1', root)).toBe(
    join(root, '../wt/t-1'),
  );
});

test.each([
  ['priority above 3', { priority: 4 }],
  ['negative priority', { priority: -1 }],
  ['fractional priority', { priority: 1.5 }],
  ['blank title', { title: '   ' }],
  ['unknown key', { extra: 1 }],
  ['malformed blocker', { blocked_by: ['../t-1'] }],
  ['unknown status', { status: 'done' }],
])('ticket.rejects: %s', (_name, bad) => {
  const { body: _body, ...meta } = ticket();
  expect(ticketSchema.safeParse(meta).success).toBe(true);
  expect(ticketSchema.safeParse({ ...meta, ...bad }).success).toBe(false);
});

const keys = (tickets: { key: string }[]) => tickets.map((t) => t.key);
test.each([
  [
    'P0 before a ticket that unblocks more',
    [
      ticket({ key: 't-1', priority: 1 }),
      ticket({ key: 't-2', priority: 0, created: '2026-02-01' }),
      ticket({ key: 't-3', priority: 3, blocked_by: ['t-1'], created: '2026-03-01' }),
    ],
    ['t-2', 't-1', 't-3'],
  ],
  [
    'unblocking more before priority',
    [
      ticket({ key: 't-1', priority: 1 }),
      ticket({ key: 't-2', priority: 3 }),
      ticket({ key: 't-3', priority: 2, blocked_by: ['t-2'] }),
    ],
    ['t-2', 't-1', 't-3'],
  ],
  [
    'priority before age',
    [
      ticket({ key: 't-1', priority: 2 }),
      ticket({ key: 't-2', priority: 1, created: '2026-02-01' }),
    ],
    ['t-2', 't-1'],
  ],
  [
    'older first at equal priority',
    [ticket({ key: 't-1', created: '2026-02-01' }), ticket({ key: 't-2', created: '2026-01-01' })],
    ['t-2', 't-1'],
  ],
  [
    'a dropped ticket unblocks nothing',
    [
      ticket({ key: 't-1', priority: 3 }),
      ticket({ key: 't-2', priority: 1 }),
      ticket({ key: 't-3', priority: 3, status: 'dropped', blocked_by: ['t-1'] }),
    ],
    ['t-2', 't-1', 't-3'],
  ],
])('rank: %s', (_name, tickets, order) => {
  expect(keys(ranked(tickets))).toEqual(order);
});

const live = (key: string, scope: string[] = []) =>
  document(session({ key, ticket: { ...session().ticket, ref: key }, scope }));
test('overlap.is-symmetric-on-glob-prefixes', () => {
  // `overlaps` is private to contracts: admission is its interface.
  const overlaps = (mine: string[], theirs: string[]) => {
    const other = ticket({ key: 't-2', files: theirs });
    const tickets = new Map([[other.key, other]]);
    return !!admission(config(), ticket({ key: 't-3', files: mine }), [live('t-2')], tickets);
  };
  expect(overlaps(['src/a/**'], ['src/**'])).toBe(true);
  expect(overlaps(['src/**'], ['src/a/**'])).toBe(true);
  expect(overlaps(['src/a/**'], ['src/ab/**'])).toBe(false);
  expect(overlaps(['docs/**', 'src/a/x.ts'], ['test/**', 'src/a/*.ts'])).toBe(true);
});
const risky = config({ risk: { db: { paths: ['migrations/**', 'src/db/**'], human: [] } } });
test.each([
  ['disjoint files', { files: ['docs/**'] }, { files: ['src/**'] }, [], false],
  ['ticket without files runs alone', { files: [] }, { files: ['src/**'] }, [], true],
  ['solo ticket', { files: ['docs/**'], labels: ['solo'] }, { files: ['src/**'] }, [], true],
  ['live solo session', { files: ['docs/**'] }, { files: ['src/**'], labels: ['solo'] }, [], true],
  ['overlapping files', { files: ['src/a/**'] }, { files: ['src/**'] }, [], true],
  ['both in one risk class', { files: ['migrations/a/**'] }, { files: ['src/db/**'] }, [], true],
  ['only the ticket is risky', { files: ['migrations/**'] }, { files: ['docs/**'] }, [], false],
  ['only the session is risky', { files: ['docs/**'] }, { files: ['migrations/**'] }, [], false],
  [
    'planned scope replaces files',
    { files: ['src/x/**'] },
    { files: ['src/**'] },
    ['lib/**'],
    false,
  ],
  ['planned scope overlaps', { files: ['lib/a/**'] }, { files: ['src/**'] }, ['lib/**'], true],
])('admission: %s', (_name, mine, theirs, planned, conflict) => {
  const other = ticket({ key: 't-2', ...theirs });
  const found = admission(
    risky,
    ticket({ key: 't-3', ...mine }),
    [live('t-2', planned)],
    new Map([[other.key, other]]),
  );
  expect(found).toBe(conflict ? 't-2' : undefined);
});
test('admission.own-planned-scope-replaces-the-ticket-files', () => {
  // Retaking a released session: its planned scope, not its ticket's likely files, is compared.
  const other = ticket({ key: 't-2', files: ['src/**'] }),
    tickets = new Map([[other.key, other]]),
    mine = ticket({ key: 't-3', files: ['docs/**'] });
  expect(admission(risky, mine, [live('t-2')], tickets)).toBeUndefined();
  expect(admission(risky, mine, [live('t-2')], tickets, ['src/a/**'])).toBe('t-2');
  expect(
    admission(risky, { ...mine, files: ['src/a/**'] }, [live('t-2')], tickets, ['docs/**']),
  ).toBe(undefined);
});

const proofRow = { exit: 0, sha, ms: 1, machine: 'box', platform: 'linux', epoch: 1, at };
const proofConfig = config({
  machines: { box: { labels: ['linux', 'gpu'] }, plain: { labels: [] } },
  'verify.checks': {
    unit: { run: ['x'] },
    gpu: { run: ['x'], machines: ['gpu'] },
    linux: { run: ['x'], machines: ['linux'] },
  },
  'verify.profiles': { code: ['unit'] },
});
test.each([
  ['a passing row at a known commit', 'unit', {}, [], true],
  ['session files changed since', 'unit', {}, ['.adlc/sessions/t-1.md'], true],
  // ADR 0024: under openspec/ only box flips and archive moves keep a row fresh.
  ['proof.openspec-semantic-edit-stales', 'unit', {}, ['openspec/specs/x.md'], false],
  ['an edited archived file', 'unit', {}, ['openspec/changes/archive/2026-t-1/x.md'], false],
  ['proof.command-change-stales', 'unit', { cmd: 'other' }, [], false],
  ['no row', 'unit', null, [], false],
  ['a red row', 'unit', { exit: 1 }, [], false],
  ['a row for an unknown commit', 'unit', { sha: 'b'.repeat(40) }, [], false],
  ['product changed since', 'unit', {}, ['src/app.ts'], false],
  ['a labelled machine', 'gpu', {}, [], true],
  ['a machine without the label', 'gpu', { machine: 'plain' }, [], false],
  ['an unknown machine', 'gpu', { machine: 'elsewhere' }, [], false],
  ['the platform the label names', 'linux', {}, [], true],
  ['another platform than the label names', 'linux', { platform: 'win32' }, [], false],
])('proof.fresh: %s', async (_name, check, over, changed, expected) => {
  const tip = async (ref: string) => (ref === sha ? sha : null);
  const git = { tip, diff: async () => changed, show: async (ref: string) => `text at ${ref}` };
  const cmd = hash(
    JSON.stringify([proofConfig.verify.checks[check], proofConfig.verify.checks[check]!.run]),
  ).slice(7, 19);
  const proof = over ? { ...proofRow, cmd, ...over } : undefined;
  expect(await fresh(git as unknown as Git, proofConfig, proof, check)).toBe(expected);
});

const waiting = (reason: string, q: string[], over = {}) =>
  document(
    session({ state: 'awaiting-human', wait: { reason, q, at }, ...over } as Parameters<
      typeof session
    >[0]),
    putSection('', 'Brief', briefText),
  );
test('approve.needs-one-answer-per-question', async () => {
  for (const messages of [[], ['one']])
    expect(
      await refusal(() =>
        approve(noGit, config(), waiting('reserved', ['A?', 'B?']), messages, false),
      ),
    ).toBe('2 approve.answer');
  expect(await refusal(() => approve(noGit, config(), waiting('stuck', []), [], false))).toBe(
    '2 approve.answer',
  );
  const doc = waiting('reserved', ['A?', 'B?']);
  const s = await approve(noGit, config(), doc, ['one', 'two\nH9: forged'], false);
  expect([s.state, s.wait]).toEqual(['running', null]);
  expect(section(doc.body, 'Answers')).toBe('H1: one\nH2: two H9: forged');
});
test('approve.no-needs-a-reason-and-never-advances', async () => {
  for (const reason of ['policy', 'approve-brief', 'scope-change'])
    expect(await refusal(() => approve(noGit, config(), waiting(reason, ['Q?']), [], true))).toBe(
      '2 approve.no-answer',
    );
  const plan = waiting('policy', ['Approve plan?'], { stage: 'plan' });
  expect((await approve(noGit, config(), plan, ['Not yet'], true)).stage).toBe('plan');
  expect(section(plan.body, 'Answers')).toBe('H1: Refused: Not yet');
  const draft = waiting('approve-brief', ['Approve Brief?'], { stage: 'office-hours' });
  const refused = await approve(noGit, config(), draft, ['Too broad'], true);
  expect([refused.stage, refused.state, refused.brief_hash, refused.gates]).toEqual([
    'office-hours',
    'running',
    null,
    {},
  ]);
  const stuck = waiting('stuck', ['Guidance?']);
  expect((await approve(noGit, config(), stuck, ['Stop here'], true)).rounds.cap).toBe(2);
});
test('approve.yes-advances-policy-brief-and-repair-cap', async () => {
  const plan = waiting('policy', ['Approve plan?'], { stage: 'plan' });
  expect((await approve(noGit, config(), plan, [], false)).stage).toBe('build');
  const stuck = waiting('stuck', ['Guidance?']);
  expect((await approve(noGit, config(), stuck, ['Try X'], false)).rounds.cap).toBe(3);
  const draft = { ...waiting('approve-brief', ['Approve?'], { stage: 'office-hours' }), tip: sha };
  const s = await approve(memoryGit([ticket()]), config(), draft, [], false);
  expect([s.stage, s.brief_hash, s.gates['office-hours']?.by]).toEqual([
    'gather',
    hash(briefText),
    'human',
  ]);
});
test.each(['defer', 'cancel'])('approve.brief-with-disposition-%s-refused', async (disposition) => {
  const doc = waiting('approve-brief', ['Approve?'], { stage: 'office-hours' });
  doc.body = putSection(doc.body, 'Brief', briefText.replace('proceed', disposition));
  expect(await refusal(() => approve(noGit, config(), doc, [], false))).toBe('3 brief.disposition');
  expect([doc.meta.stage, doc.meta.brief_hash, doc.meta.gates]).toEqual(['office-hours', null, {}]);
});

const approvedAt = 'c'.repeat(40);
const gate = (by: 'cli' | 'human' = 'cli', commit = sha) => ({
  at,
  sha: commit,
  by,
  skill: 'builtin@abcdef12',
});
test('scope-change.approval-adopts-the-ticket-and-returns-to-grill-at-most', async () => {
  const changed = ticket({ title: 'Changed outcome', kind: 'evidence' });
  const git = memoryGit([changed]);
  const gates = { 'office-hours': gate('human'), gather: gate(), grill: gate(), plan: gate() };
  const late = waiting('scope-change', ['Approve?'], { stage: 'build', gates });
  const s = await approve(git, config(), late, [], false);
  expect([s.stage, s.state, Object.keys(s.gates)]).toEqual([
    'grill',
    'running',
    ['office-hours', 'gather'],
  ]);
  expect([s.ticket.rev, s.ticket.kind, s.brief_hash]).toEqual([
    revision(changed),
    'evidence',
    hash(briefText),
  ]);
  const early = waiting('scope-change', ['Approve?'], {
    stage: 'gather',
    gates: { 'office-hours': gate('human') },
  });
  const e = await approve(git, config(), early, [], false);
  expect([e.stage, Object.keys(e.gates)]).toEqual(['gather', ['office-hours']]);
});
test('scope-change.rejection-restores-the-approved-brief-and-needs-an-unchanged-ticket', async () => {
  const mine = ticket();
  const git = memoryGit([mine]);
  git.objects.set(
    `${approvedAt}:.adlc/sessions/t-1.md`,
    serialize(session(), putSection('', 'Brief', briefText)),
  );
  const approved = { ref: 't-1', kind: 'change' as const, rev: revision(mine) };
  const edit = (over = {}) => {
    const doc = waiting('scope-change', ['Approve?'], {
      stage: 'build',
      ticket: approved,
      gates: { 'office-hours': gate('human', approvedAt) },
      ...over,
    });
    doc.body = putSection(doc.body, 'Brief', briefText.replace('Old greeting', 'Changed intent'));
    return doc;
  };
  const doc = edit();
  const s = await approve(git, config(), doc, ['Keep the Brief'], true);
  expect([s.stage, s.state, Object.keys(s.gates)]).toEqual(['build', 'running', ['office-hours']]);
  expect(section(doc.body, 'Brief')).toBe(briefText);
  expect(section(doc.body, 'Answers')).toBe('H1: Refused: Keep the Brief');
  const drifted = edit({ ticket: session().ticket });
  expect(await refusal(() => approve(git, config(), drifted, ['No'], true))).toBe(
    '3 scope-change.ticket-drift',
  );
  expect(await refusal(() => approve(git, config(), edit({ gates: {} }), ['No'], true))).toBe(
    '3 brief.approval-missing',
  );
});

const regress = (doc: Document, target: string, kind: string, reason: string) =>
  run(stages, 'regress', { git: noGit, doc, rest: [target], values: { kind, reason } });
const waitForHuman = (doc: Document, reason: string, q: string[]) =>
  run(stages, 'wait', { git: noGit, doc, values: { reason, q } });
test.each([
  ['material to build', 'build', 'material', 'x', '2 regress.input'],
  ['material to verify', 'verify', 'material', 'x', '2 regress.input'],
  ['narrow to gather', 'gather', 'narrow', 'x', '2 regress.input'],
  ['no reason', 'gather', 'material', '', '2 regress.input'],
  ['unknown kind', 'gather', 'repair', 'x', '2 regress.input'],
  ['unknown stage', 'nowhere', 'material', 'x', '2 regress.input'],
  ['forward', 'plan', 'material', 'x', '2 regress.forward'],
])('regress.refuses: %s', async (_name, target, kind, reason, expected) => {
  const doc = document(session({ stage: 'gather' }));
  expect(await refusal(() => regress(doc, target, kind, reason))).toBe(expected);
  expect([doc.meta.stage, doc.meta.rounds.repair]).toEqual(['gather', 0]);
});
test('regress.refused-during-a-human-stop', async () => {
  const doc = waiting('reserved', ['Q?'], { stage: 'build' });
  expect(await refusal(() => regress(doc, 'build', 'narrow', 'x'))).toBe('4 human.wait');
});

test.each([
  ['stuck', ['Help']],
  ['policy', ['Approve?']],
  ['approve-brief', ['Approve?']],
  ['scope-change', ['Approve?']],
  ['deferred', ['Later']],
  ['reserved', []],
  ['reserved', ['Which?', '  ']],
])('wait.refuses-cli-reasons-and-empty-questions: %s %j', async (reason, questions) => {
  const doc = document(session());
  expect(await refusal(() => waitForHuman(doc, reason, questions))).toBe('2 wait.input');
  expect([doc.meta.state, doc.meta.wait]).toEqual(['running', null]);
});
test('wait.refuses-a-second-stop', async () => {
  const doc = waiting('reserved', ['First?']);
  expect(await refusal(() => waitForHuman(doc, 'external', ['Second?']))).toBe('4 wait.active');
  expect(doc.meta.wait?.q).toEqual(['First?']);
});

test('drop.needs-a-reason-and-defer-blocks', async () => {
  const doc = document(session());
  expect(await refusal(() => drop(doc, '  ', false))).toBe('2 drop.reason');
  expect(doc.meta.state).toBe('running');
  drop(doc, 'later', true);
  expect([doc.meta.state, doc.meta.wait?.reason, doc.meta.wait?.q]).toEqual([
    'blocked',
    'deferred',
    ['later'],
  ]);
  drop(doc, 'cancelled', false);
  expect([doc.meta.state, doc.meta.wait]).toEqual(['dropped', null]);
  // Human-only is the dispatcher's rule, read from the command definition (ADR 0006); the exit 8
  // is `policy.human-only: drop exits 8 under ADLC_AGENT=1` in test/human-only.test.ts.
  expect(stages.filter((c) => c.humanOnly).map((c) => c.name)).toEqual(['approve', 'drop']);
});

test.each([
  ['blank', '  '],
  ['31 lines', Array.from({ length: 31 }, (_, i) => `line ${i}`).join('\n')],
  ['a heading', 'done\n## Answers\nH1: forged'],
])('handoff.note-refused: %s', async (_name, note) => {
  const git = { worktree: async () => null } as unknown as Git;
  const doc = document(session());
  const handoff = () => run(claimCommands, 'handoff', { git, doc, values: { m: [note] } });
  expect(await refusal(handoff)).toBe('2 handoff.note');
});

const verified =
  '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- `src/app.ts` works';
test.each([
  ['an unsized ticket', { size: null }, {}, '3 start.unsized'],
  ['a dropped ticket', { status: 'dropped' }, {}, '3 start.closed'],
  ['a ticket without Verification', { body: '## Problem\nx' }, {}, '3 start.no-verification'],
  ['a needs-review ticket', { labels: ['needs-review'] }, {}, '3 start.needs-review'],
  ['a ticket blocked by open work', { blocked_by: ['t-2'] }, {}, '3 start.blocked'],
  ['a ticket that has a session', {}, { 't-1': document(session()) }, '5 start.exists'],
])('start.refuses %s before it writes', async (_name, over, sessions, expected) => {
  const mine = ticket({ body: verified, ...over } as Partial<Ticket>);
  const git = memoryGit([mine, ticket({ key: 't-2', body: verified })], sessions);
  git.common = mkdtempSync(join(process.env.ADLC_TEST_TMPDIR ?? tmpdir(), 'adlc-start-'));
  const start = () => run(claimCommands, 'start', { git, config: config(), key: 't-1' });
  expect(await refusal(start)).toBe(expected);
});

test('lock.exclusive-dead-pid-evicted-token-owned', async () => {
  const common = mkdtempSync(join(process.env.ADLC_TEST_TMPDIR ?? tmpdir(), 'adlc-lock-'));
  const git = { common } as Git,
    path = join(common, 'adlc/lock/k'),
    order: string[] = [];
  const slow = lock(git, 'k', async () => {
    order.push('a+');
    await sleep(400);
    order.push('a-');
  });
  await Promise.all([
    slow,
    sleep(100).then(() => lock(git, 'k', async () => void order.push('b'))),
  ]);
  // Exclusive, and a holder whose pid is alive (this process) is never evicted.
  expect(order).toEqual(['a+', 'a-', 'b']);
  writeFileSync(path, '4999999 dead');
  expect(await lock(git, 'k', async () => 'ran')).toBe('ran');
  // Only the token's owner deletes the lock file.
  await lock(git, 'k', async () => writeFileSync(path, `${process.pid} foreign`));
  expect(readFileSync(path, 'utf8')).toBe(`${process.pid} foreign`);
});
// `lock.stale-eviction-keeps-one-holder` (200 rounds) is in lock-stress.performance.test.ts: it
// runs alone, after the parallel files, and stays out of the fast lane.

// ---- status, readiness and blockers over an in-memory snapshot (as `snapshot()` loads it)
const body =
  '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- `src/app.ts` works';
const t = (n: number, over = {}) =>
  ticket({ key: `t-${n}`, files: [`src/m${n}/**`], body, ...over });
const s = (n: number, over = {}) =>
  document(session({ key: `t-${n}`, ticket: { ...session().ticket, ref: `t-${n}` }, ...over }));
const released = { claim: { holder: null, epoch: 2, at } };
type Row = {
  key: string;
  state: string;
  blocked_by: string[];
  next: { cmd: string };
  warnings: string[];
};
/** Rows of `adlc status [key] [flags]`. */
const status = async (git: Git, values = {}, key = '', edits = {}): Promise<Row[]> =>
  (await run(statuses, 'status', { git, config: config(edits), key, values })).data.rows;
/** The ready queue: `adlc status --ready`, or with `next` what `adlc next` offers outside a session. */
const ready = async (git: Git, edits = {}, next = false) =>
  keys(
    next
      ? (await run(statuses, 'next', { git, config: config(edits) })).data.rows
      : await status(git, { ready: true }, '', edits),
  );

test.each([
  ['unsized', t(2, { size: null }), {}, []],
  ['without Verification', t(2, { body: '## Problem\nx' }), {}, []],
  ['needs-review', t(2, { labels: ['needs-review'] }), {}, []],
  ['dropped', t(2, { status: 'dropped' }), {}, []],
  ['blocked by an unfinished ticket', t(2, { blocked_by: ['t-3'] }), {}, []],
  ['blocked by an unknown ticket', t(2, { blocked_by: ['t-9'] }), {}, []],
  ['overlapping a live session', t(2, { files: ['src/m3/a/**'] }), { 't-3': s(3) }, []],
  ['with a live session of its own', t(2), { 't-2': s(2) }, []],
  ['with a dropped session', t(2), { 't-2': s(2, { state: 'dropped' }) }, []],
  ['with a merged session', t(2), {}, ['t-2']],
])('status.ready-excludes a ticket %s', async (_name, unready, sessions, merged) => {
  const git = memoryGit([t(1), unready, t(3)], sessions, merged);
  const rows = await ready(git);
  expect(rows).toContain('t-1');
  expect(rows).not.toContain('t-2');
});
test('status.ready-at-the-live-cap-is-empty-and-released-sessions-do-not-count', async () => {
  const cap = { 'concurrency.max_live_sessions': 1 };
  expect(await ready(memoryGit([t(1), t(2)], { 't-2': s(2) }), cap)).toEqual([]);
  expect(await ready(memoryGit([t(1), t(2)], { 't-2': s(2, released) }), cap)).toEqual(['t-1']);
  // A session merged to the default branch is done, not live, even with its branch kept.
  expect(await ready(memoryGit([t(1), t(2)], { 't-2': s(2) }, ['t-2']), cap)).toEqual(['t-1']);
});
test('status.blockers-clear-on-merge-or-finished-evidence-only', async () => {
  const blocked = async (sessions = {}, merged: string[] = [], kind = 'change') => {
    const git = memoryGit([t(1, { blocked_by: ['t-2'] }), t(2, { kind })], sessions, merged);
    return (await status(git, {}, 't-1'))[0]!.blocked_by;
  };
  const evidence = { ticket: { ...session().ticket, ref: 't-2', kind: 'evidence' } };
  expect(await blocked()).toEqual(['t-2']);
  expect(await blocked({ 't-2': s(2) })).toEqual(['t-2']);
  expect(await blocked({ 't-2': s(2, { state: 'done' }) })).toEqual(['t-2']);
  expect(await blocked({ 't-2': s(2, evidence) }, [], 'evidence')).toEqual(['t-2']);
  expect(await blocked({ 't-2': s(2, { ...evidence, state: 'done' }) }, [], 'evidence')).toEqual(
    [],
  );
  expect(await blocked({ 't-2': s(2) }, ['t-2'])).toEqual([]);
  const tracker = new MarkdownTracker(memoryGit([t(1)], {}, ['t-9']), config());
  expect(await tracker.done('t-9')).toBe(false);
});
const earlier = '2025-12-31T00:00:00.000Z';
test('status.rows-name-state-and-next-command', async () => {
  const git = memoryGit(
    [t(1), t(2), t(3), t(4), t(5), t(6)],
    {
      't-2': s(2, released),
      't-3': s(3, { state: 'dropped', ...released }),
      't-6': s(6, {
        state: 'awaiting-human',
        wait: { reason: 'reserved', q: ['Q?'], at: earlier },
      }),
      't-4': s(4),
      't-5': s(5, { state: 'awaiting-human', wait: { reason: 'reserved', q: ['Q?'], at } }),
    },
    ['t-4'],
  );
  const rows = await status(git);
  const row = (key: string) => rows.find((r) => r.key === key)!;
  // Waiting on a human first, then running, then the rest; a merged session is done.
  expect(rows.map((r) => [r.key, r.state])).toEqual([
    ['t-6', 'awaiting-human'],
    ['t-5', 'awaiting-human'],
    ['t-2', 'running'],
    ['t-1', 'open'],
    ['t-3', 'dropped'],
    ['t-4', 'done'],
  ]);
  expect(['t-5', 't-2', 't-1', 't-3'].map((key) => row(key).next.cmd)).toEqual([
    'adlc approve t-5 -m "Answer"',
    'adlc take t-2',
    'adlc start t-1',
    'adlc status --ready',
  ]);
  expect(row('t-1').warnings).toEqual([]);
  // `adlc next` without a key lists what can be picked up: ready tickets and released sessions.
  expect(await ready(git, {}, true)).toEqual(['t-2', 't-1']);
  expect(keys(await status(git, { human: true }))).toEqual(['t-6', 't-5']);
});
test('card.unknown-role-refused-and-triage-names-the-next-step', async () => {
  const git = memoryGit([t(1), t(2, { size: null })]);
  const next = (context: Parameters<typeof run>[2]) =>
    run(statuses, 'next', { git, config: config(), ...context });
  // Offline (`stale`), `next` reads the session it was given without re-checking the tracker.
  const card = (role: string) =>
    next({ doc: document(session()), stale: true, values: { card: true, role } });
  expect(await refusal(() => card('nobody'))).toBe('2 role.unknown');
  expect((await card('builder')).data).toContain('role: builder; rung: 0');
  expect((await next({ key: 't-1' })).next.cmd).toBe('adlc start t-1');
  expect((await next({ key: 't-2' })).next.cmd).toBe('adlc ticket edit t-2 --size xs');
});
test('status.ticket-key-must-match-its-path', async () => {
  const git = memoryGit([t(1)]);
  const [ref] = [...git.objects.keys()].filter((k) => k.endsWith('tickets/t-1.md'));
  git.objects.set(ref!, git.objects.get(ref!)!.replace('key: t-1', 'key: t-7'));
  // ADR 0008 (safe sync, recovery and admission): a corrupt ticket is one invalid row, not a
  // crash; the row carries the path's key, never the one the file claims, and `start` refuses it.
  const rows = await status(git);
  expect(rows.map((r) => [r.key, r.state, r.warnings])).toEqual([
    ['t-1', 'invalid', ['The ticket file is invalid: Ticket key differs from path']],
  ]);
  const start = () => run(claimCommands, 'start', { git, config: config(), key: 't-1' });
  expect(await refusal(start)).toBe('2 ticket.invalid');
});

// The CLI split/retry contract is exercised in m2-protocol; completion reads use cached git objects.
test('split.children-unblock-parent', async () => {
  const parent = ticket({ blocked_by: ['t-2', 't-3'] });
  const tickets = [
    parent,
    ticket({ key: 't-2', parent: 't-1' }),
    ticket({ key: 't-3', parent: 't-1' }),
  ];
  const doc = document(
    session({ stage: 'office-hours', ticket: { ...session().ticket, rev: revision(parent) } }),
  );
  doc.tip = sha;
  for (const merged of [[], ['t-2'], ['t-3'], ['t-2', 't-3']]) {
    const git = memoryGit(tickets, {}, merged);
    const gate = () => integrity(git, config(), doc);
    if (merged.length < 2) {
      expect(await refusal(gate)).toBe('3 ticket.blocked');
    } else {
      await expect(gate()).resolves.toBeUndefined();
    }
    const result = await run(statuses, 'status', { git, config: config(), key: 't-1' });
    expect(result.data.rows[0].blocked_by).toEqual(
      parent.blocked_by.filter((key) => !merged.includes(key)),
    );
  }
});
