import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
const scratch = process.env.ADLC_TEST_TMPDIR ?? tmpdir();
import { join } from 'node:path';
import { parse } from 'yaml';
import { expect, test } from 'vite-plus/test';
import { configSchema } from '../src/config.js';
import { admission, criteria, readiness } from '../src/contracts.js';
import type { Git } from '../src/git.js';
import { fresh } from '../src/proof.js';
import { hash, realImage } from '../src/session.js';
import { commands as statusCommands } from '../src/status.js';
import { approve } from '../src/stages.js';
import { revision, ticketSchema } from '../src/tracker/markdown.js';
import { png } from './helpers/image.js';
import { encode } from 'jpeg-js';
import { randomBytes } from 'node:crypto';
import { posixShell } from './helpers/stubs.js';
import { at, document, edited, memoryGit, run, session, sha, ticket } from './helpers/memory.js';

// ADR 0024 (closing pass) on the owners, with no CLI process. test/closing.test.ts drives the
// packed CLI for what needs a repository.
process.env.ADLC_AGENT = '0';
const rawConfig: unknown = parse(readFileSync('test/fixtures/adlc.yaml', 'utf8'));
const body = (verification: string) =>
  `## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n${verification}`;

test('ticket.criteria-ids: each non-blank Verification line is V<n>, in order', () => {
  expect(criteria(body('- unit: it works\n\n* GUI check: the page loads\nplain line'))).toEqual([
    'V1: unit: it works',
    'V2: GUI check: the page loads',
    'V3: plain line',
  ]);
  expect(criteria('## Problem\nP')).toEqual([]);
  expect(criteria(body('- V2: second\n- V1: first\n- new'), body('- first\n- second'))).toEqual([
    'V2: second',
    'V1: first',
    'V3: new',
  ]);
  expect(criteria(body('- second\n- new'), body('- first\n- second'))).toEqual([
    'V2: second',
    'V3: new',
  ]);
});

test('ticket.incomplete-body-not-ready: every required heading must be filled', () => {
  const t = (text: string) => ticket({ body: text });
  expect(readiness(t(body('- unit')))).toEqual([]);
  expect(
    readiness(t('## Problem\nP\n## Outcome\n\n## Out of scope\nN\n## Verification\n- unit')),
  ).toEqual(['missing Outcome']);
  expect(readiness(t('## Verification\n- unit'))).toEqual([
    'missing Problem',
    'missing Outcome',
    'missing Out of scope',
  ]);
});

test('admission.solo-labels-from-config: a configured label runs alone without the solo flag', () => {
  const config = configSchema.parse(rawConfig),
    live = [{ meta: { key: 't-2', scope: [] as string[] } }],
    other = ticket({ key: 't-2', files: ['docs/**'] }),
    tickets = new Map([[other.key, other]]);
  expect(config.admission.solo_labels).toEqual(['migration', 'upgrade', 'refactor']);
  const mine = (labels: string[]) => ticket({ key: 't-3', files: ['src/**'], labels });
  // Positive control: disjoint files run together.
  expect(admission(config, mine([]), live, tickets)).toBeUndefined();
  expect(admission(config, mine(['migration']), live, tickets)).toBe('t-2');
  // Both directions: the live session's ticket carries the label.
  tickets.set('t-2', { ...other, labels: ['refactor'] });
  expect(admission(config, mine([]), live, tickets)).toBe('t-2');
  const none = configSchema.parse(edited(config, 'admission.solo_labels', []));
  expect(admission(none, mine([]), live, tickets)).toBeUndefined();
});

test('ticket.x-scalar-only: x-* keys keep scalars and refuse lists and maps (R58)', () => {
  const { body: _, ...meta } = ticket();
  expect(ticketSchema.parse({ ...meta, 'x-team': 'core', 'x-points': 3 })['x-team']).toBe('core');
  for (const value of [['a'], { a: 1 }])
    expect(ticketSchema.safeParse({ ...meta, 'x-team': value }).success).toBe(false);
});

test('ui.signature-only-image-refused: an image decodes, at 32–16,384 px and at least 1,024 bytes', () => {
  const real = png();
  expect(real.length).toBeGreaterThanOrEqual(1024);
  expect(realImage(real)).toBe(true);
  expect(
    realImage(encode({ width: 64, height: 64, data: randomBytes(64 * 64 * 4) }, 90).data),
  ).toBe(true);
  // The 24-byte file the audit's H74 passed: a PNG signature and an IHDR start, no pixels.
  expect(realImage(real.subarray(0, 24))).toBe(false);
  expect(realImage(Buffer.concat([real.subarray(0, 24), Buffer.alloc(2000)]))).toBe(false);
  expect(realImage(real.subarray(0, real.length - 40))).toBe(false); // truncated pixel data
  expect(realImage(png(16, 64))).toBe(false); // too narrow to be a screenshot
  expect(realImage(png(8, 8))).toBe(false);
  expect(realImage(Buffer.from('GIF89a'.padEnd(2000, 'x')))).toBe(false);
  // A JPEG: start mark, an APP0 segment, a baseline frame header (64×48), end mark.
  const app = Buffer.from([0xff, 0xe0, 0, 4, 0, 0]),
    frame = Buffer.from([0xff, 0xc0, 0, 11, 8, 0, 48, 0, 64, 1, 1, 0x11, 0]),
    jpeg = (...parts: Buffer[]) =>
      Buffer.concat([
        Buffer.from([0xff, 0xd8]),
        ...parts,
        Buffer.alloc(1100),
        Buffer.from([0xff, 0xd9]),
      ]);
  expect(realImage(jpeg(app, frame))).toBe(false); // headers without a decodable scan
  const badCrc = Buffer.from(real);
  badCrc[29] ^= 1;
  expect(realImage(badCrc)).toBe(false);
  expect(realImage(jpeg(app))).toBe(false); // no frame header
  expect(realImage(jpeg(app, frame).subarray(0, 1000))).toBe(false); // no end mark
});

const row = { exit: 0, sha, ms: 1, machine: 'box', platform: 'linux', epoch: 1, at };
const proofConfig = (run: string[]) =>
  configSchema.parse(
    edited(
      edited(rawConfig, 'verify', {
        checks: { unit: { run } },
        profiles: { code: ['unit'] },
        rules: [],
        fallback: 'code',
      }),
      'machines',
      { box: { labels: [] } },
    ),
  );
const stamp = (config: ReturnType<typeof proofConfig>) =>
  hash(JSON.stringify([config.verify.checks.unit, config.verify.checks.unit!.run])).slice(7, 19);
const tasks = 'openspec/changes/t-1/tasks.md';
function gitWith(changed: string[], files: Record<string, [string | null, string | null]> = {}) {
  const show = async (ref: string, path: string) => files[path]?.[ref === 'HEAD' ? 1 : 0] ?? null;
  const tip = async (ref: string) => (ref === sha ? sha : null);
  return { root: '/repo', tip, diff: async () => changed, show } as unknown as Git;
}

test('proof.command-change-stales: a row recorded under another command or setting is stale', async () => {
  const config = proofConfig(['node', 'a.mjs']),
    proof = { ...row, cmd: stamp(config) };
  expect(await fresh(gitWith([]), config, proof, 'unit')).toBe(true);
  expect(await fresh(gitWith([]), proofConfig(['node', 'b.mjs']), proof, 'unit')).toBe(false);
  const slower = configSchema.parse(edited(config, 'verify.checks.unit.timeout', 5));
  expect(await fresh(gitWith([]), slower, proof, 'unit')).toBe(false);
  // A row from before rows carried the hash is stale too.
  expect(await fresh(gitWith([]), config, row, 'unit')).toBe(false);
  const bound = proofConfig(['echo', '{key}', '{base}']),
    cmd = hash(JSON.stringify([bound.verify.checks.unit, ['echo', 't-1', 'base-a']])).slice(7, 19);
  expect(await fresh(gitWith([]), bound, { ...row, cmd }, 'unit', tasks, 't-1', 'base-a')).toBe(
    true,
  );
  expect(await fresh(gitWith([]), bound, { ...row, cmd }, 'unit', tasks, 't-1', 'base-b')).toBe(
    false,
  );
});

test('proof.openspec-semantic-edit-stales: only task-box flips and archive moves are exempt', async () => {
  const config = proofConfig(['node', 'a.mjs']),
    proof = { ...row, cmd: stamp(config) },
    stale = (changed: string[], files: Parameters<typeof gitWith>[1]) =>
      fresh(gitWith(changed, files), config, proof, 'unit', tasks).then((ok) => !ok);
  const open = '- [ ] T1 Do it [AC1] (check: unit)\n',
    done = '- [x] T1 Do it [AC1] (check: unit)\n';
  expect(await stale([tasks], { [tasks]: [open, done] })).toBe(false);
  expect(await stale([tasks], { [tasks]: [open, done.replace('Do it', 'Do less')] })).toBe(true);
  const spec = 'openspec/specs/auth/spec.md';
  expect(await stale([spec], { [spec]: ['must limit', 'may limit'] })).toBe(true);
  expect(await stale([spec], { [spec]: ['must limit', null] })).toBe(true); // a deleted main spec
  const proposal = 'openspec/changes/t-1/proposal.md';
  expect(await stale([proposal], { [proposal]: ['a', 'b'] })).toBe(true);
  // The land archive: the change directory moves under archive/.
  const moved = 'openspec/changes/archive/2026-11-12-t-1/tasks.md';
  expect(await stale([tasks, moved], { [tasks]: [done, null], [moved]: [null, done] })).toBe(false);
  expect(await stale([tasks], { [tasks]: [done, null] })).toBe(true); // deletion is not an archive
  expect(await stale([moved], { [moved]: [done, done.replace('Do it', 'Do less')] })).toBe(true);
  expect(await stale([tasks, moved], { [tasks]: [done, null], [moved]: [null, 'different'] })).toBe(
    true,
  );
});

test('brief.approval-rechecks-criteria: a changed draft cannot omit a ticket criterion', async () => {
  const t = ticket({ body: body('- unit: first\n- e2e: second') }),
    doc = document(
      session({
        stage: 'office-hours',
        state: 'awaiting-human',
        wait: {
          reason: 'approve-brief',
          q: ['Approve?'],
          at,
        },
      }),
      '## Brief\nProblem: P\nOutcome: O\nNon-goals: N\nAC1: [V1] `first`\nSize: xs\nDisposition: proceed\n',
    ),
    git = memoryGit([t], { 't-1': doc }),
    config = configSchema.parse(rawConfig);
  await expect(approve(git, config, doc, [], false)).rejects.toMatchObject({
    id: 'brief.criteria',
  });
});

const next = statusCommands;
async function packet(size: 'xs' | 'l', roles: unknown, verification = '- unit: it works') {
  const t = ticket({ size, body: body(verification) }),
    rev = { ref: 't-1' as const, kind: 'change' as const, rev: revision(t) },
    doc = document(session({ stage: 'build', scope: ['src/**'], ticket: rev }), '## Brief\n\n'),
    git = memoryGit([t], { 't-1': doc });
  git.refs.set('adlc/t-1', sha);
  const config = configSchema.parse(edited(rawConfig, 'roles.builder', roles));
  const values = { card: true };
  return (await run(next, 'next', { git, config, key: 't-1', doc, values })).data as string;
}
const builder = {
  models: ['sonnet', 'opus'],
  effort: 'medium',
  escalate: [{ model: 'opus', effort: 'high' }],
};

test('card.size-starts-rung: an l ticket starts at the rung its role configures, an xs one at rung 0', async () => {
  const routed = { ...builder, start: { l: 1 } };
  expect(await packet('xs', routed)).toContain(
    'role: builder; rung: 0; model: sonnet; effort: medium',
  );
  expect(await packet('l', routed)).toContain('role: builder; rung: 1; model: opus; effort: high');
  // Without `start` (the default) size does not route.
  expect(await packet('l', builder)).toContain('rung: 0; model: sonnet');
  // A start rung past the last escalate entry is a config error, not a silent fallback.
  const bad = edited(rawConfig, 'roles.builder', { ...builder, start: { l: 2 } });
  expect(configSchema.safeParse(bad).success).toBe(false);
});

test('card.ticket-criteria-shown-first: the packet opens with the ticket criteria by id', async () => {
  const text = await packet('xs', builder, '- unit: it works\n- e2e: the page loads'),
    lines = text.split('\n'),
    first = lines.indexOf('criterion V1: unit: it works');
  expect(first).toBeGreaterThan(0);
  expect(lines[first + 1]).toBe('criterion V2: e2e: the page loads');
  expect(lines[first + 2]).toBe('key: t-1');
  expect(lines.slice(0, first).some((line) => /^(key|stage|slot|role): /.test(line))).toBe(false);
});

// Ledger 19: the release workflow's own guard, run as the workflow runs it, against bad inputs.
test('release.guard-refuses-bad-tag-version-ancestry: only a main-branch commit tagged with its version passes', async () => {
  const flow = parse(readFileSync('.github/workflows/release.yml', 'utf8')),
    steps: { name?: string; run?: string }[] = flow.jobs.publish.steps,
    guard = steps.findIndex((step) => step.name?.startsWith('Verify tag')),
    publish = steps.findIndex((step) => step.run?.startsWith('npm publish'));
  expect(flow.on.push.tags).toEqual(['v*']);
  expect(guard).toBeGreaterThan(-1);
  // Every later step runs only if the ones before passed: the guard and the tests precede publish.
  expect(steps.findIndex((step) => step.run === 'npm test')).toBeGreaterThan(guard);
  expect(publish).toBe(steps.length - 1);
  const dir = mkdtempSync(join(scratch, 'adlc-release-')),
    git = (...args: string[]) =>
      execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...args], {
        cwd: dir,
        encoding: 'utf8',
      });
  git('init', '-q', '--initial-branch=main');
  writeFileSync(join(dir, 'package.json'), '{"version":"1.2.3"}');
  git('add', '.');
  git('commit', '-qm', 'release');
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  const shell = await posixShell();
  const passes = (tag: string) => {
    try {
      // GitHub runs a `run:` block with `bash -e`.
      execFileSync(shell, ['-e', '-c', steps[guard]!.run!], {
        cwd: dir,
        env: { ...process.env, GITHUB_REF_NAME: tag },
        stdio: 'ignore',
      });
      return true;
    } catch {
      return false;
    }
  };
  expect(passes('v1.2.3')).toBe(true);
  expect(passes('v1.2.4')).toBe(false); // the tag is not the package version
  expect(passes('1.2.3')).toBe(false);
  git('commit', '-qm', 'not on main', '--allow-empty');
  expect(passes('v1.2.3')).toBe(false); // the tagged commit is not on main
});

test('guide.project-map-template: navigation is a proposed file guide, without a new core mechanism', () => {
  const guides = parse(readFileSync('templates/guides.yaml', 'utf8'));
  expect(guides['project-map']).toEqual({
    file: 'docs/agents/project-map.md',
    summary: 'Where code, tests, docs, glossary and decisions live in this repository',
    when: { stages: ['gather', 'grill', 'plan', 'build'] },
  });
  expect(configSchema.safeParse({ ...configSchema.parse(rawConfig), guides }).success).toBe(true);
});
