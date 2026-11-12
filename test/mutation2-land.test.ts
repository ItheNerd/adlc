import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { green, ready, rewrite } from './m4-ready.js';

// Second mutation campaign (docs/reviews/mutation2.md): land guards that need the whole path
// (a pushed branch, a pull request, the stubbed GitHub), through the real CLI. Trailing ids
// name the mutants killed.
const node = process.execPath;
type Result = { code: number; problems: { id: string }[] };
const outcome = (r: Result) => [r.code, r.problems[0]?.id ?? null];
const merges = async (s: Awaited<ReturnType<typeof ready>>) =>
  (await s.gh()).filter((argv) => argv[0] === 'pr' && argv[1] === 'merge');

test.concurrent('land.refused-when-the-verify-gate-is-gone-from-the-session', async () => {
  // A hand edit removed the gate after verify; the commit that did it changed no product file.
  const s = await ready({
    session: (doc) => {
      delete doc.meta.gates.verify;
    },
  });
  await s.github(green);
  expect(outcome(await s.run(['land', 't-1']))).toEqual([3, 'land.verify']); /* L01 */
  expect((await s.gh()).filter((argv) => argv[1] === 'create')).toEqual([]);
});

test.concurrent('approve.refuses-a-pull-request-whose-head-does-not-contain-the-base', async () => {
  const s = await ready();
  await s.github(green);
  expect(outcome(await s.run(['land', 't-1']))).toEqual([4, 'land.merge']);
  // The default branch moves on after the PR opened: CI ran on a tree that is not what merges.
  await writeFile(join(s.r.cwd, 'NOTES.md'), 'unrelated\n');
  await s.r.commit(s.r.cwd, 'unrelated change on main');
  const approved = await s.run(['approve', 't-1']);
  expect(outcome(approved)).toEqual([3, 'land.pr-open']); /* L13 L17 */
  expect(await merges(s)).toEqual([]);
});

test.concurrent('approve.refuses-a-pull-request-head-that-is-not-the-session-branch-tip', async () => {
  const s = await ready();
  await s.github(green);
  expect(outcome(await s.run(['land', 't-1']))).toEqual([4, 'land.merge']);
  const state = await s.stubs.read<{ prs: Record<string, unknown>[] }>('gh');
  const stale = { ...state.prs[0], isCrossRepository: false };
  // The branch moved (no product change) and GitHub still reports the head it had.
  await s.r.git(['commit', '-q', '--allow-empty', '-m', 'late commit'], s.at);
  await s.r.git(['push', '-q', 'origin', 'HEAD'], s.at);
  await s.github({ ...green, rules: [{ match: ['pr', 'list'], stdout: JSON.stringify([stale]) }] });
  const approved = await s.run(['approve', 't-1']);
  expect(outcome(approved)).toEqual([3, 'land.head-moved']); /* L15 */
  expect(await merges(s)).toEqual([]);
});

test.concurrent('land.reopens-a-pull-request-whose-branch-still-carries-evidence', async () => {
  const s = await ready();
  await s.github(green);
  expect(outcome(await s.run(['land', 't-1']))).toEqual([4, 'land.merge']);
  await mkdir(join(s.at, '.adlc/evidence/t-1'), { recursive: true });
  await writeFile(join(s.at, '.adlc/evidence/t-1/late.png'), 'late screenshot\n');
  await s.r.commit(s.at, 'evidence after the PR');
  expect(outcome(await s.run(['land', 't-1']))).toEqual([4, 'land.merge']);
  const prs = (await s.stubs.read<{ prs: { state: string }[] }>('gh')).prs;
  expect(prs.map((p) => p.state)).toEqual(['CLOSED', 'OPEN']); /* L32 */
  const tree = await s.r.git(['ls-tree', '-r', '--name-only', 'refs/heads/adlc/t-1'], s.r.bare);
  expect(tree).not.toContain('.adlc/evidence/');
});

test.concurrent.each<[string, string[], string]>([
  ['the archive command fails', [node, '-e', 'process.exit(1)'], 'land.archive' /* L39 */],
  [
    'the archive command changes a product file',
    [node, '-e', "require('fs').writeFileSync('src/extra.ts', 'export {};')"],
    'land.archive-scope' /* L40 */,
  ],
])('land.archive-refused: %s', async (_name, archive, problem) => {
  const s = await ready({
    config: (c) => {
      c.land.archive = archive;
    },
  });
  await s.github(green);
  expect(outcome(await s.run(['land', 't-1']))).toEqual([3, problem]);
  expect((await s.gh()).filter((argv) => argv[1] === 'create')).toEqual([]);
  expect(await s.origin('adlc/t-1')).toBe(s.tip);
});

test.concurrent('land.refuses-a-dirty-worktree-and-commits-nothing', async () => {
  const s = await ready();
  await s.github(green);
  await writeFile(join(s.at, 'src/unreviewed.ts'), 'export const unreviewed = true;\n');
  const refused = await s.run(['land', 't-1']);
  expect([...outcome(refused), (refused as unknown as { next: { cmd: string } }).next.cmd]).toEqual(
    [3, 'land.verify', 'git status'],
  ); /* L34 */
  expect(await s.origin('adlc/t-1')).toBe(s.tip);
  expect(await s.r.git(['status', '--porcelain'], s.at)).toBe('?? src/unreviewed.ts');
  expect((await s.gh()).filter((argv) => argv[1] === 'create')).toEqual([]);
});

test.concurrent('land.a-merge-gate-the-session-carries-holds-after-the-config-drops-it', async () => {
  // The session started under `human: [merge]`; a later config without it does not release it.
  const s = await ready({
    config: (c) => {
      c.human = [];
    },
  });
  expect((await s.session()).meta.human).toEqual(['merge']);
  await s.github(green);
  expect(outcome(await s.run(['land', 't-1']))).toEqual([4, 'land.merge']); /* L22 */
  expect(await merges(s)).toEqual([]);
});

test.concurrent('land.re-runs-the-verify-gate: a review row edited to self-attested is refused', async () => {
  // The edit touches neither the gate line nor the round line, and no product file.
  const s = await ready({
    session: (doc) => {
      doc.meta.review!.attested = 'self';
    },
  });
  await s.github(green);
  expect(outcome(await s.run(['land', 't-1']))).toEqual([3, 'review.attestation']); /* L36 */
  expect((await s.gh()).filter((argv) => argv[1] === 'create')).toEqual([]);
});

test.concurrent.each<[string, 'verify' | 'review']>([
  ['the verify gate re-written after a product change', 'verify' /* L06 */],
  ['the review round re-written after a product change', 'review' /* L07 */],
])(
  'land.verified-binds-the-commits-that-wrote-the-gate-and-the-round: %s',
  async (_name, moved) => {
    const s = await ready();
    const gate = (await s.session()).meta.gates.verify!;
    if (moved === 'verify')
      await rewrite(s.r, s.at, 'test: drop the gate', (doc) => {
        delete doc.meta.gates.verify;
      });
    await writeFile(join(s.at, 'src/late.ts'), 'export const late = true;\n');
    await s.r.commit(s.at, 'unreviewed product change');
    const late = await s.r.git(['rev-parse', 'HEAD'], s.at);
    // Every sha field now names the late commit: only the history shows what the review saw.
    await rewrite(s.r, s.at, 'test: forge the fields', (doc) => {
      doc.meta.review!.sha = late;
      if (moved === 'verify') doc.meta.gates.verify = { ...gate, sha: late };
      else doc.meta.review!.round += 1;
    });
    await s.github(green);
    expect(outcome(await s.run(['land', 't-1']))).toEqual([3, 'land.verify']);
    expect((await s.gh()).filter((argv) => argv[1] === 'create')).toEqual([]);
  },
);

test.concurrent('land.no-session-write-while-the-pull-request-is-open', async () => {
  const s = await ready();
  await s.github(green);
  expect(outcome(await s.run(['land', 't-1']))).toEqual([4, 'land.merge']);
  const tip = await s.origin('adlc/t-1');
  for (const argv of [
    ['advance', 't-1'] /* LW-advance X05 */,
    ['proof', 't-1', 'unit'] /* LW-proof */,
    ['review', 't-1', '--stage', 'code', '--input', 'review.yaml'] /* LW-review */,
    ['wait', 't-1', '--reason', 'external', '-q', 'Ship?'] /* LW-wait */,
    ['handoff', 't-1', '-m', 'over to you'] /* LW-handoff */,
    ['take', 't-1'] /* LW-take */,
  ])
    expect(outcome(await s.run(argv)), argv[0]).toEqual([3, 'land.pr-open']);
  expect(await s.origin('adlc/t-1')).toBe(tip);
});

test.concurrent('claim.an-agent-command-on-a-session-held-elsewhere-is-refused', async () => {
  const s = await ready({
    session: (doc) => {
      doc.meta.claim.holder = 'other/0001';
    },
  });
  const tip = await s.origin('adlc/t-1');
  // Only human commands sync without the claim; `land` is the holder's.
  expect(outcome(await s.run(['land', 't-1']))).toEqual([5, 'claim.held']); /* X06 */
  expect(await s.origin('adlc/t-1')).toBe(tip);
});

test.concurrent('advance.out-of-verify-needs-proof-of-every-profile-check-not-only-the-tasks', async () => {
  // The tasks name `unit` only; the profile also selects `lint`, which was never proved.
  const advanced = ready({
    config: (c) => {
      c.verify.checks.lint = { run: [node, '-e', 'process.exit(0)'] };
      c.verify.profiles.code.push('lint');
    },
  });
  await expect(advanced).rejects.toThrow(
    /"id":"proof\.stale".*lint needs fresh passing proof/,
  ); /* S39 */
});
