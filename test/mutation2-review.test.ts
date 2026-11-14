import { mkdir, readFile, rename, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { expect, test } from 'vite-plus/test';
import { putSection } from '../src/contracts.js';
import { commands as reviewCommands } from '../src/review.js';
import { hash, loadSession, type Session } from '../src/session.js';
import { git as gitRun, refusal, sessionRepo } from './helpers/local.js';
import { png } from './helpers/image.js';
import { at, run, session, sha } from './helpers/memory.js';

// Second mutation campaign (docs/reviews/mutation2.md): `adlc review` on its owner, against a
// real repository with a committed session and no CLI process. Trailing ids name the mutants.
process.env.ADLC_AGENT = '0';
const briefText =
  'Problem: Old greeting\nOutcome: New greeting\nNon-goals: Network\nAC1: `src/app.ts` exports `hello`\nAC2: `home` shows the greeting [ui]\nAC3: `about` shows the greeting [ui]\nSize: xs\nDisposition: proceed';
const gate = { at, sha, by: 'cli' as const, skill: 'builtin@abcdef12' };
const verifying = (over: Partial<Session> = {}) =>
  session({
    stage: 'verify',
    scope: ['src/**'],
    gates: { 'office-hours': { ...gate, by: 'human' }, gather: gate, grill: gate, plan: gate },
    brief_hash: hash(briefText),
    ...over,
  });
const self = (c: { roles: { reviewer: { attest?: string } } }) => {
  c.roles.reviewer.attest = 'self';
};
type Repo = Awaited<ReturnType<typeof sessionRepo>>;
const finding = {
  sev: 'major',
  axis: 'spec',
  title: 'Greeting unchanged',
  impact: 'Users see the old greeting',
  cite: 'src/app.ts:1',
};
let serial = 0;
/** `adlc review t-1 --stage <stage> --input <file>` as the dispatcher runs it. */
async function review(r: Repo, input: unknown, values: Record<string, string> = {}, at?: string) {
  const git = await r.open(at),
    file = join(r.dir, `review-${++serial}.yaml`);
  await writeFile(
    file,
    typeof input === 'string'
      ? input
      : stringify({
          ac_confirmed: [{ ac: 'AC1', cite: 'src/app.ts:1' }],
          ...(input as object),
        }),
  );
  const doc = await loadSession(git, 't-1');
  return run(reviewCommands, 'review', {
    git,
    config: r.config,
    doc,
    key: 't-1',
    values: { stage: 'code', input: file, ...values },
  });
}
const state = async (r: Repo) => (await loadSession(await r.open(), 't-1')).meta;
const commit = async (r: Repo, file: string, text: string) => {
  await writeFile(join(r.worktree, file), text);
  await r.commit('work', r.worktree);
};

test.concurrent('review.refuses-before-it-reads-the-input: stage, stop, worktree, dirty tree', async () => {
  const r = await sessionRepo(
    verifying(),
    putSection('', 'Brief', briefText.replace(/^AC[23]:.*\n/gm, '')),
    self,
  );
  const ok = { findings: [] };
  expect(await refusal(() => review(r, ok, { stage: 'ship' }))).toBe('2 review.stage'); /* R18 */
  // From the main checkout: the reviewer reads the tree it reviews.
  expect(await refusal(() => review(r, ok, {}, r.root))).toBe('3 review.cwd'); /* R20 */
  await writeFile(join(r.worktree, 'src/wip.ts'), 'export {};\n');
  expect(await refusal(() => review(r, ok))).toBe('3 review.dirty'); /* R21 */
  await r.commit('wip', r.worktree);
  expect(await state(r)).toMatchObject({ review: null, findings: [] });
  const done = await review(r, ok);
  expect(done.data.review).toMatchObject({
    round: 1,
    stage: 'code',
    attested: 'self',
    agent: 'self',
  }); /* R40 */
  expect(done.next.cmd).toBe('adlc advance t-1');
});

test.concurrent('review.stopped-session-and-missing-attestation-refused', async () => {
  const stopped = await sessionRepo(
    verifying({ state: 'awaiting-human', wait: { reason: 'reserved', q: ['Ship?'], at } }),
    putSection('', 'Brief', briefText.replace(/^AC[23]:.*\n/gm, '')),
    self,
  );
  expect(await refusal(() => review(stopped, { findings: [] }))).toBe('4 review.wait'); /* R19 */
  const hooked = await sessionRepo(
    verifying(),
    putSection('', 'Brief', briefText.replace(/^AC[23]:.*\n/gm, '')),
  );
  const done = await review(hooked, { findings: [] });
  expect(done.data.review).toMatchObject({ attested: 'self', agent: 'self' });
});

test.concurrent('review.findings: title, impact, cite and axis are validated', async () => {
  const r = await sessionRepo(
    verifying(),
    putSection('', 'Brief', briefText.replace(/^AC[23]:.*\n/gm, '')),
    self,
  );
  const bad = (over: object) => refusal(() => review(r, { findings: [{ ...finding, ...over }] }));
  expect(await bad({ title: '   ' })).toBe('2 review.impact'); /* R28 */
  expect(await bad({ impact: '  ' })).toBe('2 review.impact'); /* R29 */
  expect(await bad({ impact: undefined })).toBe('2 review.impact'); /* R29 */
  expect(await bad({ cite: 'src/missing.ts:1' })).toBe('2 review.cite'); /* R30 */
  expect(await bad({ cite: 'src/app.ts:99' })).toBe('2 review.cite'); /* R30 N02 */
  expect(await bad({ axis: 'vibes' })).toBe('2 review.axis'); /* R31 */
  expect(await bad({ axis: undefined })).toBe('2 review.axis');
  expect(await bad({ id: 'R7' })).toBe('2 review.id'); /* R26 */
  expect(await bad({ extra: 1 })).toBe('2 review.input');
  expect(await refusal(() => review(r, 'findings: nope'))).toBe('2 review.input');
  expect(await state(r)).toMatchObject({ review: null, findings: [] });
  // A minor finding needs no impact; it is recorded, and does not block.
  const minor = await review(r, { findings: [{ ...finding, sev: 'minor', impact: undefined }] });
  expect(minor.data.findings).toMatchObject([{ id: 'R1', sev: 'minor', status: 'open', round: 1 }]);
});

test.concurrent('review.prior-findings: each open id is addressed once; close and withdraw are checked', async () => {
  const r = await sessionRepo(
    verifying(),
    putSection('', 'Brief', briefText.replace(/^AC[23]:.*\n/gm, '')),
    self,
  );
  const first = await review(r, { findings: [finding, { ...finding, title: 'Second' }] });
  expect(first.data.findings.map((f: { id: string }) => f.id)).toEqual(['R1', 'R2']);
  const again = (input: object) => refusal(() => review(r, input));
  const keep = { ...finding, id: 'R1' },
    keep2 = { ...finding, id: 'R2' };
  expect(await again({ findings: [] })).toBe('2 review.omitted'); /* R27 */
  expect(await again({ findings: [keep] })).toBe('2 review.omitted'); /* R27 */
  expect(await again({ findings: [keep, keep2], closed: ['R1'] })).toBe(
    '2 review.duplicate',
  ); /* R24 */
  expect(await again({ findings: [keep2], closed: ['R1', 'R9'] })).toBe('2 review.id'); /* R26 */
  // Closing needs the cited file to have changed since the finding was raised.
  expect(await again({ findings: [keep2], closed: ['R1'] })).toBe('2 review.unchanged'); /* R32 */
  const withdrawn = (why: string, cite: string) =>
    again({ findings: [keep2], withdrawn: [{ id: 'R1', why, cite }] });
  expect(await withdrawn('   ', 'src/app.ts:1')).toBe('2 review.withdraw'); /* R33 */
  expect(await withdrawn('Misread', 'https://example.com/spec')).toBe(
    '2 review.withdraw',
  ); /* R34 */
  expect(await withdrawn('Misread', 'src/missing.ts:1')).toBe('2 review.withdraw'); /* R35 */
  expect((await state(r)).findings.map((f) => f.status)).toEqual(['open', 'open']);
  await commit(r, 'src/app.ts', 'export const greeting = "hello";\n');
  const second = await review(r, {
    findings: [],
    closed: ['R1'],
    withdrawn: [{ id: 'R2', why: 'Misread the Brief', cite: 'src/app.ts:1' }],
  });
  expect(second.data.findings).toMatchObject([
    { id: 'R1', status: 'closed' },
    {
      id: 'R2',
      status: 'withdrawn',
      resolution: { why: 'Misread the Brief', cite: 'src/app.ts:1' },
    },
  ]);
  expect(second.data.review.round).toBe(2);
  // A resolved id cannot be reopened, closed or withdrawn again: new ids only.
  expect(await again({ findings: [keep] })).toBe('2 review.id'); /* R25 */
  expect(await again({ findings: [], closed: ['R2'] })).toBe('2 review.id'); /* R25 */
  const third = await review(r, { findings: [finding] });
  expect(third.data.findings.at(-1)).toMatchObject({ id: 'R3', status: 'open', round: 3 });
});

test.concurrent('review.ac-evidence: known ACs, resolving cites, one real image per [ui] AC', async () => {
  const r = await sessionRepo(verifying(), putSection('', 'Brief', briefText), self);
  const dir = join(r.worktree, '.adlc/evidence/t-1');
  await mkdir(dir, { recursive: true });
  const confirm = (...rows: [string, string][]) =>
    refusal(() =>
      review(r, {
        findings: [],
        ac_confirmed: [
          ...rows.map(([ac, cite]) => ({ ac, cite })),
          ...[
            { ac: 'AC1', cite: 'src/app.ts:1' },
            { ac: 'AC2', cite: '.adlc/evidence/t-1/control-home.png' },
            { ac: 'AC3', cite: '.adlc/evidence/t-1/control-about.png' },
          ].filter((p) => !rows.some(([ac]) => ac === p.ac)),
        ],
      }),
    );
  await writeFile(join(dir, 'control-home.png'), png());
  await writeFile(join(dir, 'control-about.png'), png());
  const shot = (name: string) => `.adlc/evidence/t-1/${name}`;
  expect(await confirm(['AC9', 'src/app.ts:1'])).toBe('2 review.ac'); /* R37 */
  expect(await confirm(['AC1', 'src/missing.ts:1'])).toBe('2 review.ui'); /* R39 */
  expect(await confirm(['AC2', 'src/app.ts:1'])).toBe('2 review.ui'); /* R38 */
  await writeFile(join(dir, 'home.png'), png());
  expect(await confirm(['AC2', shot('home.png')], ['AC3', shot('home.png')])).toBe(
    '2 review.ui',
  ); /* R36 */
  // The file must be a regular image inside the evidence directory.
  expect(await confirm(['AC2', shot('absent.png')])).toBe('2 review.evidence');
  await writeFile(join(dir, 'text.png'), 'not an image, although it is long enough to be one\n');
  expect(await confirm(['AC2', shot('text.png')])).toBe('2 review.evidence'); /* N18 */
  // A valid PNG under the 1,024-byte minimum, and a truncated one.
  await writeFile(join(dir, 'tiny.png'), png(64, 64, false));
  expect(await confirm(['AC2', shot('tiny.png')])).toBe('2 review.evidence'); /* N17 */
  await writeFile(join(dir, 'cut.png'), png().subarray(0, 1100));
  expect(await confirm(['AC2', shot('cut.png')])).toBe('2 review.evidence');
  await mkdir(join(dir, 'folder.png'));
  expect(await confirm(['AC2', shot('folder.png')])).toBe(
    '2 review.evidence',
  ); /* N16: equivalent (N17) */
  expect(await confirm(['AC2', '.adlc/evidence/t-1/../t-1/home.png'])).toBe(
    '2 review.ui',
  ); /* C24 */
  expect(await confirm(['AC2', '.adlc/evidence/t-2/home.png'])).toBe('2 review.ui'); /* C23 */
  expect(await confirm(['AC2', shot('home.txt')])).toBe('2 review.ui'); /* C25 */
  expect((await state(r)).review).toBeNull();
  await writeFile(join(dir, 'about.png'), png());
  const done = await review(r, {
    findings: [],
    ac_confirmed: [
      { ac: 'AC1', cite: 'src/app.ts:1' },
      { ac: 'AC2', cite: shot('home.png') },
      { ac: 'AC3', cite: shot('about.png') },
    ],
  });
  // The screenshots are committed, and the review row names the commit that holds them.
  const reviewed = done.data.review.sha;
  expect(
    (await gitRun(r.worktree, 'ls-tree', '-r', '--name-only', reviewed, '.adlc/evidence/')).split(
      '\n',
    ),
  ).toEqual([shot('about.png'), shot('home.png')]);
  expect(await gitRun(r.worktree, 'rev-parse', 'adlc/t-1~1')).toBe(reviewed);
});

test.concurrent('review.evidence-through-a-linked-directory-refused', async () => {
  const r = await sessionRepo(verifying(), putSection('', 'Brief', briefText), self);
  const real = join(r.dir, 'elsewhere'),
    dir = join(r.worktree, '.adlc/evidence/t-1');
  await mkdir(real);
  await writeFile(join(real, 'home.png'), png());
  await mkdir(join(r.worktree, '.adlc/evidence'), { recursive: true });
  await symlink(real, dir, 'junction');
  const input = {
    findings: [],
    ac_confirmed: [
      { ac: 'AC1', cite: 'src/app.ts:1' },
      { ac: 'AC2', cite: '.adlc/evidence/t-1/home.png' },
      { ac: 'AC3', cite: '.adlc/evidence/t-1/about.png' },
    ],
  };
  expect(await refusal(() => review(r, input))).toBe('2 review.evidence'); /* N15 */
  expect((await state(r)).review).toBeNull();
});
void [readFile, rename];
