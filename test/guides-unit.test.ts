import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { expect, test } from 'vite-plus/test';
import { configSchema } from '../src/config.js';
import { admission, commandMatches, guideList, human, overlaps } from '../src/contracts.js';
import { commands as statusCommands } from '../src/status.js';
import { revision, type Ticket } from '../src/tracker/markdown.js';
import { briefText } from './helpers/brief.js';
import { document, edited, memoryGit, run, session, sha, ticket } from './helpers/memory.js';

// ADR 0013 A (guides) on its owners, with no CLI process: the matcher, the schema and the text
// `next` prints. test/guides-load.test.ts drives the packed CLI for what needs a repository.
process.env.ADLC_AGENT = '0';
const rawConfig: unknown = parse(readFileSync('test/fixtures/adlc.yaml', 'utf8'));
// The file proposal (project-map, ADR 0024) is kept apart: A8 is the four skill proposals.
const { 'project-map': projectMap, ...proposals }: Record<string, unknown> = parse(
  readFileSync('templates/guides.yaml', 'utf8'),
);
test('guide.project-map-proposal: a file guide for where things live, at the working stages', () => {
  const guides = configSchema.parse(edited(rawConfig, 'guides', { 'project-map': projectMap }));
  expect(guides.guides['project-map']).toMatchObject({
    file: 'docs/agents/project-map.md',
    when: { stages: ['gather', 'grill', 'plan', 'build'] },
  });
});
/** The ADR 0013 A8 worked example: the four shipped proposals and three file guides. */
const a8 = {
  ...proposals,
  'ui-verify': {
    file: 'docs/agents/ui-verify.md',
    summary: 'Test login, the key flows and what correct looks like in this app',
    when: { labels: ['ui'], stages: ['verify'] },
  },
  'api-conventions': {
    file: 'docs/agents/api.md',
    summary: 'API shape, versioning and error envelope for services',
    when: { paths: ['src/api/**'], stages: ['plan', 'build', 'verify'] },
  },
  'orchestrator-rules': {
    file: 'docs/agents/orchestrator.md',
    summary: 'Dispatch rules - what may run in parallel and what waits',
    when: { roles: ['orchestrator'] },
  },
};
const config = (guides: unknown = a8) => configSchema.parse(edited(rawConfig, 'guides', guides));
const next = statusCommands;
const at = { at: '2026-01-01T00:00:00.000Z', sha, by: 'cli' as const, skill: 'builtin@00000000' };
/** `adlc next` as the CLI prints it: the data as text, then NEXT. */
async function printed(
  tickets: Ticket[],
  key: string,
  values: Record<string, string | boolean>,
  over: Parameters<typeof session>[0] = {},
  body = '',
  guides: unknown = a8,
) {
  const t = tickets.find((x) => x.key === key);
  const doc = over.stage
    ? document(
        session({
          key,
          ticket: { ref: key, kind: 'change', rev: revision(t!) },
          gates: { 'office-hours': at },
          ...over,
        }),
        body,
      )
    : undefined;
  const git = memoryGit(tickets, doc ? { [key]: doc } : {});
  if (doc) git.refs.set(`adlc/${key}`, sha); // This packet describes an attached session.
  const r = await run(next, 'next', { git, config: config(guides), key, doc, values });
  return `${human(r.data)}\nNEXT: ${r.next.cmd}  # ${(r.next as { why?: string }).why}`;
}
const flagged = (text: string) =>
  text
    .split('\n')
    .filter((line) => line.startsWith('> '))
    .map((line) => line.slice(2, line.indexOf(':')));
const body =
  '## Problem\nP\n\n## Outcome\nO\n\n## Out of scope\nN\n\n## Verification\n- unit: it works';
const ui = ticket({ key: 't-12', labels: ['ui'], files: ['src/ui/settings/**'], body }),
  backend = ticket({ key: 't-13', files: ['src/api/**'], body }),
  medium = ticket({ key: 't-14', labels: ['ui'], files: ['src/ui/forms/**'], size: 'm', body });
const all = [ui, backend, medium];
const list = [
  '  ui-direction: UX and visual direction for user-facing screens before tasks',
  '  ui-build: Layout, type, colour and states while building user-facing screens',
  '  ui-motion: Motion, interaction feedback and finish details for UI components',
  '  ui-critique: Design critique of the finished screens; report as review findings',
  '  ui-verify: Test login, the key flows and what correct looks like in this app',
  '  api-conventions: API shape, versioning and error envelope for services',
  '  orchestrator-rules: Dispatch rules - what may run in parallel and what waits',
];
/** The block with `names` flagged and first, the rest in config order. */
const block = (key: string, names: string[]) =>
  [
    `guides (> = this step; load: adlc next ${key}--guide <name>):`,
    ...names.map((name) => list.find((l) => l.startsWith(`  ${name}:`))!.replace(' ', '>')),
    ...list.filter((l) => !names.some((name) => l.startsWith(`  ${name}:`))),
  ].join('\n');

test('guide.worked-example: a UI ticket at plan, build and verify (ADR 0013 A8)', async () => {
  const plan = await printed(all, 't-12', { card: true }, { stage: 'plan' });
  expect(plan.slice(plan.indexOf('answers:'))).toBe(
    `answers: .adlc/sessions/t-12.md#answers\n${block('t-12 ', ['ui-direction'])}\n` +
      'NEXT: adlc next t-12 --card  # plan: submit with adlc advance t-12',
  );
  const scope = ['src/ui/settings/**', 'test/ui/settings/**'];
  const build = await printed(all, 't-12', { card: true }, { stage: 'build', scope });
  expect(build.slice(build.indexOf('answers:'))).toBe(
    `answers: .adlc/sessions/t-12.md#answers\n${block('t-12 ', ['ui-build', 'ui-motion'])}\n` +
      'NEXT: adlc proof t-12  # build: submit with adlc advance t-12',
  );
  expect(build).toContain('role: builder;');
  const verify = await printed(all, 't-12', { card: true }, { stage: 'verify', scope });
  expect(verify.slice(verify.indexOf('answers:'))).toBe(
    'answers: .adlc/sessions/t-12.md#answers\n' +
      'axes: spec, standards, architecture, simplicity, security\n' +
      `${block('t-12 ', ['ui-critique', 'ui-verify'])}\n` +
      'NEXT: adlc advance t-12  # Evaluate stage gate',
  );
  expect(verify).toContain('role: reviewer;');
});

test('guide.worked-example: a backend ticket at build flags only its path guide', async () => {
  const build = await printed(
    all,
    't-13',
    { card: true },
    { stage: 'build', scope: ['src/api/billing/**'] },
  );
  expect(build.slice(build.indexOf('guides ('))).toBe(
    `${block('t-13 ', ['api-conventions'])}\nNEXT: adlc proof t-13  # build: submit with adlc advance t-13`,
  );
  expect(build).not.toContain('axes:');
});

test('guide.reviewer-role-card: a plan cold read flags plan guides, verify the review guides', async () => {
  const cold = await printed(all, 't-14', { card: true, role: 'reviewer' }, { stage: 'plan' });
  expect(cold).toContain('role: reviewer;');
  expect(cold).toContain('\naxes: spec, standards, architecture, simplicity, security\n');
  expect(flagged(cold)).toEqual(['ui-direction']);
  // The builder's own card at the same stage has no axes line: it reviews nothing.
  expect(await printed(all, 't-14', { card: true }, { stage: 'plan' })).not.toContain('axes:');
  const verify = await printed(all, 't-14', { card: true, role: 'reviewer' }, { stage: 'verify' });
  expect(flagged(verify)).toEqual(['ui-critique', 'ui-verify']);
  // A guide for reviewers only stays unflagged for the builder repairing at verify.
  const builder = await printed(all, 't-14', { card: true, role: 'builder' }, { stage: 'verify' });
  expect(flagged(builder)).toEqual(['ui-verify']);
});

test('guide.role-card-orchestrator: outside a session the card and plain next end with the list', async () => {
  const card = await printed(all, '', { card: true, role: 'orchestrator' });
  expect(card.slice(card.indexOf('intake sources:'))).toBe(
    `intake sources: \n${block('', ['orchestrator-rules'])}\nNEXT: adlc status --ready  # Choose work`,
  );
  expect(card).toMatch(/^Dispatch ready work/);
  const plain = await printed(all, '', {});
  expect(plain.split('\n').slice(0, 3)).toEqual([
    't-12 triage open Work',
    't-13 triage open Work',
    't-14 triage open Work',
  ]);
  expect(plain.slice(plain.indexOf('guides ('))).toBe(
    `${block('', ['orchestrator-rules'])}\nNEXT: adlc status --ready  # Choose work`,
  );
  // Another ticket-level role is not the orchestrator.
  expect(flagged(await printed(all, '', { card: true, role: 'intake' }))).toEqual([]);
});

test('guide.plain-next: data.guides carries name, summary and match; text renders the block', async () => {
  const doc = document(
    session({
      key: 't-13',
      ticket: { ref: 't-13', kind: 'change', rev: revision(backend) },
      stage: 'build',
      scope: ['src/api/**'],
    }),
  );
  const r = await run(next, 'next', {
    git: memoryGit(all, { 't-13': doc }),
    config: config(),
    key: 't-13',
    doc,
  });
  expect(r.data.guides).toHaveLength(7);
  expect(r.data.guides[0]).toEqual({
    name: 'api-conventions',
    summary: 'API shape, versioning and error envelope for services',
    match: true,
  });
  expect(human(r.data)).toBe(`t-13 build running\n${block('t-13 ', ['api-conventions'])}`);
  // No guides configured: nothing is added to the data or the text.
  const none = await run(next, 'next', {
    git: memoryGit(all, { 't-13': doc }),
    config: config({}),
    key: 't-13',
    doc,
  });
  expect(none.data).not.toHaveProperty('guides');
  expect(await printed(all, 't-13', { card: true }, { stage: 'build' }, '', {})).not.toContain(
    'guides',
  );
});

test('guide.list-all-flagged-first: 16 guides all print, matches first, each group in config order', async () => {
  const many = Object.fromEntries(
    Array.from({ length: 16 }, (_, i) => [
      `g${i}`,
      {
        file: `docs/g${i}.md`,
        summary: `Guide ${i}`,
        when: { stages: [i % 3 ? 'build' : 'plan'] },
      },
    ]),
  );
  const text = await printed(all, 't-13', { card: true }, { stage: 'plan' }, '', many);
  const lines = text.split('\n').filter((line) => /^[> ] g\d+:/.test(line));
  const order = [0, 3, 6, 9, 12, 15, 1, 2, 4, 5, 7, 8, 10, 11, 13, 14];
  expect(lines).toEqual(order.map((i) => `${i % 3 ? ' ' : '>'} g${i}: Guide ${i}`));
});

test('guide.match-and-across-keys: every key in `when` must hold; values within a key are alternatives', () => {
  const guides = {
    both: { summary: 's', when: { labels: ['ui', 'web'], stages: ['build', 'verify'] } },
    paths: { summary: 's', when: { labels: ['ui'], paths: ['apps/web/**'] } },
    role: { summary: 's', when: { roles: ['reviewer'] } },
  };
  const matches = (ctx: Parameters<typeof guideList>[1]) =>
    guideList(guides, ctx)
      .filter((g) => g.match)
      .map((g) => g.name);
  expect(matches({ labels: ['web'], stages: ['verify'], roles: ['builder'] })).toEqual(['both']);
  expect(matches({ labels: ['ui'], stages: ['plan'], roles: ['builder'] })).toEqual([]);
  expect(matches({ labels: ['api'], stages: ['build'], roles: ['builder'] })).toEqual([]);
  const web = { labels: ['ui'], paths: ['apps/web/src/**'], stages: ['build'] };
  expect(matches({ ...web, roles: ['reviewer'] })).toEqual(['both', 'paths', 'role']);
  expect(matches({ ...web, paths: ['services/billing/**'], roles: ['builder'] })).toEqual(['both']);
  // A context value that does not exist fails the key that needs it: no stage, no labels and
  // no paths outside a session.
  expect(matches({ roles: ['orchestrator'] })).toEqual([]);
  expect(matches({ roles: ['reviewer'] })).toEqual(['role']);
  expect(matches({ labels: ['ui'], stages: [], roles: ['triage'] })).toEqual([]);
  expect(matches({ labels: ['ui'], paths: [], stages: ['build'], roles: ['builder'] })).toEqual([
    'both',
  ]);
});

test('guide.match-preplan-labels-and-files: before a scope is set the ticket files stand in; at triage there is no stage', async () => {
  const api = ticket({ key: 't-13', files: ['src/api/billing/**'] });
  expect(flagged(await printed([api], 't-13', { card: true }, { stage: 'plan' }))).toEqual([
    'api-conventions',
  ]);
  // Once planned, the scope replaces the files.
  const moved = await printed(
    [api],
    't-13',
    { card: true },
    { stage: 'build', scope: ['src/web/**'] },
  );
  expect(flagged(moved)).toEqual([]);
  // No session: role triage, no stage, so a stage-bound guide cannot match.
  const triage = await printed([ui], 't-12', { card: true }, {}, '', {
    ...a8,
    'ui-intake': {
      file: 'docs/ui.md',
      summary: 'UI ticket rules',
      when: { labels: ['ui'], roles: ['triage'] },
    },
  });
  expect(flagged(triage)).toEqual(['ui-intake']);
  expect(triage).toContain('stage: triage');
  expect(triage).toContain('load: adlc next t-12 --guide <name>');
});

test('guide.match-gui-check-adds-ui: a GUI check line in ticket Verification makes the session a UI one', async () => {
  const body = (line: string) =>
    `## Problem\nP\n\n## Outcome\nO\n\n## Out of scope\nN\n\n## Verification\n${line}\n`;
  const gui = ticket({ key: 't-13', body: body('- GUI check: open settings and save') });
  expect(flagged(await printed([gui], 't-13', { card: true }, { stage: 'build' }))).toEqual([
    'ui-build',
    'ui-motion',
  ]);
  const plain = ticket({ key: 't-13', body: body('- unit: saves settings') });
  expect(flagged(await printed([plain], 't-13', { card: true }, { stage: 'build' }))).toEqual([]);
});

test('guide.match-ui-ac-adds-ui: a [ui] AC in the Brief makes the session a UI one', async () => {
  const bare = ticket({ key: 't-13' });
  const brief = (ac: string) => `## Brief\n${briefText.replace(/^AC1:.*$/m, ac)}\n`;
  const tagged = brief('AC1: [ui] Given settings When saved Then a toast shows');
  expect(
    flagged(await printed([bare], 't-13', { card: true }, { stage: 'build' }, tagged)),
  ).toEqual(['ui-build', 'ui-motion']);
  const untagged = brief('AC1: [V1] Given settings When saved Then `src/app.ts` stores them');
  expect(
    flagged(await printed([bare], 't-13', { card: true }, { stage: 'build' }, untagged)),
  ).toEqual([]);
});

test.each([
  ['src/ui/**', 'src/**', false],
  ['**/ui/**', 'src/api/billing/**', false],
  ['**/ui/**', 'apps/web/src/ui/**', true],
  ['packages/*/src/ui/**', 'packages/api/**', false],
  ['packages/*/src/ui/**', 'packages/web/src/ui/**', true],
  ['src/api/**', 'src/api/billing/**', true],
  ['**/*.sql', 'migrations/**', true],
  ['src/ui/**', 'src/ui/settings/panel.tsx', true],
  ['src/ui/**', '**', false],
  ['packages/*/**', 'packages/**', true],
])('guide.glob-directional: guide %s against context %s is %s', (guide, context, expected) => {
  expect(overlaps([guide], [context], true)).toBe(expected);
});

test.each([
  // The prefix test called these overlaps: a shared literal prefix, or a leading wildcard.
  ['packages/*/src/ui/**', 'packages/docs.md', false],
  ['packages/web/src/**', 'packages/api/src/**', false],
  ['**/ui/**', 'src/api/server.ts', false],
  ['src/app.ts', 'src/app.tsx', false],
  ['src/*.ts', 'src/app.md', false],
  // Real overlaps stay, in both directions, and two wild segments are assumed to meet.
  ['src/**', 'src/api/**', true],
  ['src/ui/**', 'src/**', true],
  ['src/app.ts', 'src/*.ts', true],
  ['**/*.sql', 'migrations/**', true],
  ['packages/*/src/**', 'packages/web/**', true],
  ['src/a*/x.ts', 'src/*b/x.ts', true],
  ['docs/**', 'docs/**', true],
])('admission.glob-segments: %s and %s overlap is %s', (a, b, expected) => {
  expect(overlaps([a], [b])).toBe(expected);
  expect(overlaps([b], [a])).toBe(expected);
  const live = [{ meta: { key: 't-2', scope: [b] } }];
  const mine = { key: 't-1', parent: null, files: [a], labels: [] };
  const tickets = new Map([['t-2', { parent: null, files: [], labels: [] }]]);
  expect(admission({ risk: {} }, mine, live, tickets)).toBe(expected ? 't-2' : undefined);
});

test('admission.glob-segments: a risk tag sequences two tickets only when both can touch it', () => {
  const risk = { schema: { paths: ['migrations/**', '**/*.sql'] } };
  const live = [{ meta: { key: 't-2', scope: ['db/seed.sql'] } }];
  const tickets = new Map([['t-2', { parent: null, files: [], labels: [] }]]);
  const mine = (files: string[]) => ({ key: 't-1', parent: null, files, labels: [] });
  expect(admission({ risk }, mine(['migrations/**']), live, tickets)).toBe('t-2');
  expect(admission({ risk }, mine(['src/migrations.ts']), live, tickets)).toBeUndefined();
});

test.each([
  ['name', { Bad_Name: { file: 'a.md', summary: 's', when: { labels: ['ui'] } } }],
  ['name length', { ['a'.repeat(33)]: { file: 'a.md', summary: 's', when: { labels: ['ui'] } } }],
  ['empty summary', { g: { file: 'a.md', summary: '', when: { labels: ['ui'] } } }],
  ['long summary', { g: { file: 'a.md', summary: 'x'.repeat(81), when: { labels: ['ui'] } } }],
  ['two-line summary', { g: { file: 'a.md', summary: 'one\ntwo', when: { labels: ['ui'] } } }],
  [
    'long use',
    { g: { file: 'a.md', summary: 's', use: 'x'.repeat(81), when: { labels: ['ui'] } } },
  ],
  ['skill ../x', { g: { skill: '../x', summary: 's', when: { labels: ['ui'] } } }],
  ['skill C:x', { g: { skill: 'C:x', summary: 's', when: { labels: ['ui'] } } }],
  ['skill and file', { g: { skill: 'x', file: 'a.md', summary: 's', when: { labels: ['ui'] } } }],
  ['neither skill nor file', { g: { summary: 's', when: { labels: ['ui'] } } }],
  ['absolute file', { g: { file: '/etc/passwd', summary: 's', when: { labels: ['ui'] } } }],
  ['file with ..', { g: { file: 'docs/../../x.md', summary: 's', when: { labels: ['ui'] } } }],
  ['file on a drive', { g: { file: 'C:/x.md', summary: 's', when: { labels: ['ui'] } } }],
  ['empty when', { g: { file: 'a.md', summary: 's', when: {} } }],
  ['empty array', { g: { file: 'a.md', summary: 's', when: { labels: [] } } }],
  ['duplicate values', { g: { file: 'a.md', summary: 's', when: { stages: ['plan', 'plan'] } } }],
  ['unknown stage', { g: { file: 'a.md', summary: 's', when: { stages: ['triage'] } } }],
  ['unknown role', { g: { file: 'a.md', summary: 's', when: { roles: ['author'] } } }],
  ['root glob', { g: { file: 'a.md', summary: 's', when: { paths: ['**'] } } }],
  ['slash in braces', { g: { file: 'a.md', summary: 's', when: { paths: ['src/{a/b,c}/**'] } } }],
  ['unknown key', { g: { file: 'a.md', summary: 's', when: { labels: ['ui'] }, required: true } }],
  ['unknown selector', { g: { file: 'a.md', summary: 's', when: { except: ['ui'] } } }],
  [
    '17 guides',
    Object.fromEntries(
      Array.from({ length: 17 }, (_, i) => [
        `g${i}`,
        { file: 'a.md', summary: 's', when: { labels: ['ui'] } },
      ]),
    ),
  ],
])('config.guide-schema: %s is refused', (_name, guides) => {
  expect(() => config(guides)).toThrow();
});

test('config.guide-schema: the shipped proposals, the worked example and the limits are valid', () => {
  expect(Object.keys(config().guides)).toHaveLength(7);
  expect(configSchema.parse(rawConfig).guides).toEqual({});
  const widest = {
    file: 'docs/agents/x.md',
    summary: 'x'.repeat(80),
    use: 'y'.repeat(80),
    when: {
      labels: ['ui'],
      paths: ['src/{ui,web}/**'],
      stages: ['office-hours', 'land'],
      roles: ['intake'],
    },
  };
  const sixteen = Object.fromEntries(Array.from({ length: 15 }, (_, i) => [`g${i}`, widest]));
  expect(Object.keys(config({ ...sixteen, ['a'.repeat(32)]: widest }).guides)).toHaveLength(16);
  // One skill may be several guides, each with its own stage and `use`.
  const twice = config({
    one: { skill: 'impeccable', summary: 's', use: 'shape', when: { stages: ['plan'] } },
    two: { skill: 'impeccable', summary: 's', use: 'critique', when: { stages: ['verify'] } },
  });
  expect(twice.guides.two!.use).toBe('critique');
});

test('config.protect-commands-shape: plain strings of 2 to 200 characters, at most 32, never only stars', () => {
  const commands = (value: unknown) => () =>
    configSchema.parse(
      edited(rawConfig, 'protect', { paths: [], main_checkout: true, commands: value }),
    );
  expect(configSchema.parse(rawConfig).protect.commands).toEqual([]);
  expect(commands(['migrate deploy', 'terraform * apply', 'x'.repeat(200)])).not.toThrow();
  expect(commands(Array.from({ length: 32 }, (_, i) => `cmd ${i}`))).not.toThrow();
  for (const bad of [['x'], ['x'.repeat(201)], ['**'], [7], 'migrate deploy'])
    expect(commands(bad)).toThrow();
  expect(commands(Array.from({ length: 33 }, (_, i) => `cmd ${i}`))).toThrow();
});

test('hook.deny.protected-command: an entry is a case-folded substring or a `*` glob, matched in linear time', () => {
  expect(commandMatches('npx prisma migrate deploy --schema db', 'migrate deploy')).toBe(true);
  expect(commandMatches('npx prisma MIGRATE Deploy', 'Migrate deploy')).toBe(true);
  expect(commandMatches('npx prisma migrate status', 'migrate deploy')).toBe(false);
  expect(commandMatches('terraform -chdir=infra apply -auto-approve', 'terraform * apply')).toBe(
    true,
  );
  expect(commandMatches('apply then terraform plan', 'terraform * apply')).toBe(false);
  expect(commandMatches('kubectl delete ns prod', 'kubectl*delete*prod')).toBe(true);
  expect(commandMatches('kubectl delete ns staging', 'kubectl*delete*prod')).toBe(false);
  // Regex characters are literal: an entry is never a pattern.
  expect(commandMatches('rm -rf build', 'rm .* build')).toBe(false);
  expect(commandMatches('echo a.b', 'a.b')).toBe(true);
  // A long near-miss: many `a*` pieces against text with no final piece.
  const started = performance.now();
  expect(commandMatches('a'.repeat(200_000), `${'a*'.repeat(99)}b`)).toBe(false);
  expect(performance.now() - started).toBeLessThan(500);
});

test('cards.r56-lines: the cards, skill and agent template carry the ADR 0013 lines', () => {
  const lines: Record<string, string[]> = {
    'cards/verify.md': [
      'Before reading ## Handoff or commit messages, write 3-5 failure hypotheses from the Brief and diff; test each.',
      "Findings use sev, axis (one of the packet's axes), title, cite; blocker/major also need impact.",
      'Disputed blocker/major: the coordinator dispatches a fresh adlc-reviewer given only Brief, diff, standards and the finding.',
      'It submits adlc review: repeats the ID if it stands, else withdraws it with why and a resolving cite; other open IDs repeat unchanged.',
      'Accepted risk stays a human waiver. A problem this change introduced is a finding wherever its path is.',
      '--source adlc:<key>#spotted-<cite path:line> --label needs-review --body -',
    ],
    'cards/land.md': [
      '--source adlc:<key>#friction-<slug of title> --label factory-repair --label needs-review --body -',
    ],
    'cards/orchestrate.md': [
      'Before dispatch send awaiting-human rows to the human;',
      'may be stranded or quietly working: ask the human; never steal.',
    ],
    'cards/gather.md': ['Prototype in scratch space outside the worktree;'],
    'cards/build.md': [
      'Place tests at the lowest level proving each AC: unit, integration, then e2e.',
      'Before each checkpoint, inspect the diff for scope and secrets; run the narrowest relevant check.',
    ],
    'cards/grill.md': [
      'Use everyday words, one small question at a time, with the recommended option first.',
      'After each answer, state the choice settled and the next gap; accept ordinary replies.',
      'Have a fresh challenger check Brief and Decisions: pass or one cited mismatch; resolve and repeat until pass.',
      'For material calls, separate questioner, evidence-backed answerer and challenger roles.',
      'Record the assumption; break ties with the simplest reversible choice.',
    ],
    'cards/office-hours.md': [
      'A `ui` label or each `GUI check:` line in ticket Verification becomes a `[ui]` AC.',
      'Use everyday words, one small question at a time, with the recommended option first.',
    ],
    'skills/adlc/SKILL.md': [
      'load each `>` guide with `adlc next <key> --guide <name>` before acting',
    ],
    'templates/agent.md': ['guides add guidance, never change the contract.'],
  };
  for (const [file, wanted] of Object.entries(lines)) {
    const text = readFileSync(file, 'utf8');
    for (const line of wanted) expect(text, file).toContain(line);
  }
});
