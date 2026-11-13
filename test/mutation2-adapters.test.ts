import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { beforeAll, expect, test } from 'vite-plus/test';
import { configSchema } from '../src/config.js';
import { Refusal } from '../src/contracts.js';
import { remote } from '../src/env.js';
import type { Git } from '../src/git.js';
import { commands as statusCommands } from '../src/status.js';
import {
  ciRead,
  GithubTracker,
  openPr,
  required,
  sent,
  unattended,
} from '../src/tracker/github.js';
import { createTracker } from '../src/tracker/index.js';
import { refusal, temp } from './helpers/local.js';
import { at, document, edited, memoryGit, run, session, ticket } from './helpers/memory.js';
import { installStubs, pathKey, type Stubs } from './helpers/stubs.js';

// Second mutation campaign (docs/reviews/mutation2.md): the GitHub adapter and the remote
// handoff on their owners. `gh` and `ssh` are the stubs, first on this file's PATH; each case
// scripts them and reads one answer. Tests run one at a time: they share the stubs' state.
// Trailing ids name the mutants killed.
const rawConfig: unknown = parse(readFileSync('test/fixtures/adlc.yaml', 'utf8'));
let stubs: Stubs, git: Git;
beforeAll(async () => {
  const dir = await temp('github');
  stubs = await installStubs(join(dir, 'stubs'), { tools: ['gh', 'ssh'] });
  process.env[pathKey] = stubs.path();
  process.env.ADLC_STUB_DIR = stubs.dir;
  git = { root: dir, branch: 'main' } as Git;
});
const pr = (number: number, over = {}) => ({
  number,
  state: 'OPEN',
  title: 'Work',
  body: '',
  baseRefName: 'main',
  headRefName: 'adlc/t-1',
  headRefOid: 'a'.repeat(40),
  ...over,
});
const github = (state: Record<string, unknown>) =>
  stubs.script('gh', { repo: 'acme/widgets', ...state });

test('pr.exactly-one-open-pr-into-the-default-branch-from-this-repository', async () => {
  await github({ prs: [] });
  expect(await openPr(git, 't-1')).toBeNull();
  await github({ prs: [pr(1), pr(2, { headRefName: 'adlc/t-2' }), pr(3, { state: 'CLOSED' })] });
  expect((await openPr(git, 't-1'))?.number).toBe(1);
  for (const [prs, id] of [
    [[pr(4, { baseRefName: 'release' })], 'G04'],
    [[pr(5, { isCrossRepository: true })], 'G05'],
    [[pr(6), pr(7)], 'G06'],
  ] as const) {
    await github({ prs });
    expect(await refusal(() => openPr(git, 't-1')), id).toBe('5 land.pr-stray');
  }
});

test.each<[string, object[], 'required' | string[], string, string]>([
  ['required checks passed', [{ name: 'ci', bucket: 'pass' }], 'required', 'passed', ''],
  [
    'a skipped check is not a pass',
    [{ name: 'ci', bucket: 'skipping' }],
    'required',
    'skipped',
    '',
  ],
  ['no checks reported', [], 'required', 'pending', 'G09'],
  ['a pending check', [{ name: 'ci', bucket: 'pending' }], 'required', 'pending', 'G11'],
  [
    'a failed check among passes',
    [
      { name: 'ci', bucket: 'pass' },
      { name: 'lint', bucket: 'fail', run: 78 },
    ],
    'required',
    'failed',
    'G12',
  ],
  [
    'a cancelled check',
    [{ name: 'ci', bucket: 'cancel', run: 77 }],
    'required',
    'cancelled',
    'G13',
  ],
  [
    'a named check that never reported',
    [{ name: 'lint', bucket: 'pass' }],
    ['ci'],
    'pending',
    'G10',
  ],
  [
    'only the named checks count',
    [
      { name: 'ci', bucket: 'pass' },
      { name: 'flaky', bucket: 'fail', required: false },
    ],
    ['ci'],
    'passed',
    '',
  ],
  ['no named checks', [{ name: 'ci', bucket: 'pass' }], [], 'pending', 'G09'],
])('ci.state: %s', async (_name, checks, ci, state, _ids) => {
  const contexts = checks.length ? checks.map((c) => (c as { name: string }).name) : ['ci'];
  await github({ prs: [pr(1)], checks, protection: { required_status_checks: { contexts } } });
  const read = await ciRead(git, 1, ci);
  expect(read.state).toBe(state);
  if (state === 'cancelled') expect(read.wait).toBe('gh run rerun 77 && ');
  if (state === 'failed') expect(read.wait).toBe('gh run rerun 78 && ');
});

test('protection.required-checks-and-the-agent-merge-policy', async () => {
  const strict = (value: boolean, contexts = ['adlc', 'ci']) => ({
    protection: { required_status_checks: { strict: value, contexts } },
  });
  const agent = (witness = ['adlc']) =>
    refusal(async () => unattended(git, await required(git), witness));
  await github({});
  expect(await refusal(() => required(git))).toBe('3 land.unprotected'); /* G14 */
  await github(strict(true, []));
  expect(await refusal(() => required(git))).toBe('3 land.unprotected'); /* G14 */
  await github(strict(true));
  expect(await required(git)).toEqual(['adlc', 'ci']);
  expect(await agent()).toBe('no refusal');
  // The witness job must itself be a required check.
  expect(await agent(['doctor'])).toBe('8 land.agent-merge'); /* G15 */
  expect(await agent([])).toBe('8 land.agent-merge'); /* G15 */
  // Checks that need not be up to date, and no merge queue either.
  await github(strict(false));
  expect(await agent()).toBe('8 land.agent-merge'); /* G16 G17 */
  const rules = (type: string) => ({
    api: { 'repos/acme/widgets/rules/branches/main': [{ type }] },
  });
  await github({ ...strict(false), ...rules('pull_request') });
  expect(await agent()).toBe('8 land.agent-merge'); /* G18 */
  await github({ ...strict(false), ...rules('merge_queue') });
  expect(await agent()).toBe('no refusal');
  // A token that cannot read the strict flag: unknown (retry), not a policy refusal.
  await github({
    ...strict(true),
    rules: [
      {
        match: ['api', 'repos/{owner}/{repo}/branches/main/protection/required_status_checks'],
        code: 1,
        stderr: 'gh: Resource not accessible (HTTP 403)\n',
      },
      {
        match: ['api', 'repos/{owner}/{repo}/rules/branches/main'],
        code: 1,
        stderr: 'gh: Not Found (HTTP 404)\n',
      },
    ],
  });
  expect(await agent()).toBe('7 land.protection-unreadable'); /* G19 */
});

test('gh.failed-replies-are-classified-and-never-read-as-sent', async () => {
  const reply = (stderr: string, code = 1) => ({ code, stdout: '', stderr, timedOut: false });
  const failed = (stderr: string) => refusal(() => sent(reply(stderr), 'adlc land t-1'));
  expect(await failed('GraphQL: Head branch was modified. Review and try the merge again.')).toBe(
    '5 gh.head-moved',
  ); /* GR0 G03 */
  expect(
    await failed('Pull request is not mergeable: the base branch policy prohibits the merge.'),
  ).toBe('3 gh.refused'); /* GR1 */
  expect(await failed('To get started with GitHub CLI, please run:  gh auth login')).toBe(
    '7 gh.failed',
  ); /* GR2 */
  expect(await failed('')).toBe('7 gh.failed');
  expect(
    sent({
      code: 0,
      stdout: ' https://github.com/acme/widgets/pull/1\n',
      stderr: '',
      timedOut: false,
    }),
  ).toBe('https://github.com/acme/widgets/pull/1');
  // The auth refusal names the command that repairs it, not the retry.
  try {
    sent(reply('HTTP 401: Bad credentials'), 'adlc land t-1');
  } catch (error) {
    expect((error as { cmd: string }).cmd).toBe('gh auth status'); /* GR2 */
  }
  try {
    sent(reply('X is not allowed'), 'adlc land t-1');
  } catch (error) {
    expect((error as { cmd: string }).cmd).toBe('adlc status --human'); /* GR1 */
  }
});

const issue = (number: number, over = {}) => ({
  number,
  title: `Issue ${number}`,
  body: '## Verification\n- `src/app.ts` works\n',
  state: 'OPEN',
  createdAt: '2026-01-01T00:00:00Z',
  labels: [],
  ...over,
});
test('github-tracker.issues-map-to-tickets-and-one-bad-issue-is-isolated', async () => {
  const config = configSchema.parse(edited(rawConfig, 'tracker', { kind: 'github' }));
  await github({
    issues: [
      issue(1, {
        labels: [{ name: 'kind:evidence' }, { name: 'p0' }, { name: 'size:s' }, { name: 'ui' }],
      }),
      issue(2, { state: 'CLOSED' }),
      issue(3, {
        body: 'Body\n\nblocked-by: #1, #2\nparent: #1\nfiles: src/**, docs/**\nsource: https://example.com/a\nx-team: core\n',
      }),
      issue(4, { labels: [{ name: '-rf' }] }),
      issue(5, { body: 'blocked-by: nonsense\n' }),
    ],
  });
  const tracker = createTracker(memoryGit([]), config) as GithubTracker;
  (tracker.git as { root: string }).root = git.root;
  const tickets = Object.fromEntries((await tracker.list()).map((t) => [t.key, t]));
  expect(Object.keys(tickets).sort()).toEqual(['t-1', 't-2', 't-3']); /* G23 */
  expect(tickets['t-1']).toMatchObject({
    kind: 'evidence',
    priority: 0,
    size: 's',
    labels: ['ui'],
    status: 'open',
  }); /* G21 */
  expect(tickets['t-2']).toMatchObject({
    kind: 'change',
    priority: 2,
    size: null,
    status: 'dropped',
  }); /* G20 */
  expect(tickets['t-3']).toMatchObject({
    blocked_by: ['t-1', 't-2'],
    parent: 't-1',
    files: ['src/**', 'docs/**'],
    sources: ['https://example.com/a'],
    'x-team': 'core',
    body: 'Body',
  });
  // An unreadable issue is a refusal on its own key, with the command that shows it.
  expect([...tracker.invalid.keys()].sort()).toEqual(['t-4', 't-5']); /* K11 */
  expect(await refusal(() => tracker.get('t-4'))).toBe('2 ticket.invalid');
  expect(tracker.invalid.get('t-5')?.cmd).toBe('gh issue view 5');
  expect(tracker.closing('t-3')).toBe('Closes #3');
});

// ---- status: the merge prompt is for a human merge gate, an open PR and green CI only
const body = '## Verification\n- `src/app.ts` works';
test('status.merge-prompt-needs-a-human-merge-gate-and-passed-ci', async () => {
  const row = async (human: ('merge' | 'verify')[], configured: string[], bucket: string) => {
    const doc = document(session({ stage: 'land', human }));
    const repo = memoryGit([ticket({ body })], { 't-1': doc });
    repo.root = git.root;
    const protection = { required_status_checks: { contexts: ['ci'] } };
    await github({ prs: [pr(1)], checks: [{ name: 'ci', bucket }], protection });
    const config = configSchema.parse(edited(rawConfig, 'human.gates', configured));
    const rows = (await run(statusCommands, 'status', { git: repo, config, values: {} })).data.rows;
    return [rows[0].state, rows[0].wait?.reason ?? null, rows[0].next.cmd];
  };
  expect(await row(['merge'], ['merge'], 'pass')).toEqual([
    'awaiting-human',
    'merge',
    'adlc approve t-1',
  ]);
  expect(await row(['merge'], [], 'pass')).toEqual(['awaiting-human', 'merge', 'adlc approve t-1']);
  // The agent merges under this policy: nothing waits on a human.
  expect(await row([], [], 'pass')).toEqual(['running', null, 'adlc land t-1']); /* ST13 */
  // CI still running, or failed: the human is not asked to merge yet.
  expect(await row(['merge'], ['merge'], 'pending')).toEqual([
    'running',
    null,
    'adlc land t-1',
  ]); /* ST14 */
  expect(await row(['merge'], ['merge'], 'fail')).toEqual([
    'running',
    null,
    'adlc land t-1',
  ]); /* ST14 */
});

// ---- remote handoff: the machine's own replies decide; nothing is assumed from an exit code
const envelope = (value: object) => JSON.stringify({ ok: true, code: 0, ...value });
test('handoff.remote-reply: take and env up must both succeed and name the worktree', async () => {
  const config = configSchema.parse(
    edited(rawConfig, 'machines', { box: { labels: [], ssh: 'box', path: '/srv/repo' } }),
  );
  const go = await remote(git, config, 't-1', 'box');
  const retry = 'adlc handoff t-1 -m note --to box';
  const reply = async (lines: string[], code = 0, stderr = '') => {
    await stubs.script('ssh', {
      rules: [{ match: ['box'], stdout: lines.join('\n') + '\n', stderr, code }],
    });
    try {
      return await go(retry);
    } catch (error) {
      if (!(error instanceof Refusal)) throw error;
      return `${error.code} ${error.id} | ${error.message} | ${error.cmd}`;
    }
  };
  const taken = envelope({ data: { worktree: '/srv/repo.wt/t-1' } }),
    ready = envelope({ data: { key: 't-1' } });
  expect(await reply([taken, ready])).toEqual({
    machine: 'box',
    worktree: '/srv/repo.wt/t-1',
    spawned: false,
  });
  // `env up` refused on the machine: its problem, its exit code and its NEXT come back.
  const failed = envelope({
    ok: false,
    code: 3,
    problems: [{ id: 'env.create-failed', msg: 'hooks.create: no docker' }],
    next: { cmd: 'adlc env up t-1' },
  });
  expect(await reply([taken, failed])).toBe(
    "3 handoff.remote | Remote handoff refused: box env up: env.create-failed: hooks.create: no docker | ssh -- box 'cd '\\''/srv/repo'\\'' && adlc env up t-1'",
  ); /* E58 E59 */
  // ssh itself failed after a reply that looked complete.
  expect(await reply([taken, ready], 255, 'Connection reset\n')).toMatch(
    /^7 handoff\.remote \| Remote handoff failed: box env up: /,
  ); /* E57 */
  expect(await reply([], 255, 'ssh: connect to host box: timed out\n')).toBe(
    `7 handoff.remote | Remote handoff failed: box ssh, cd or git fetch: ssh: connect to host box: timed out\n | ${retry}`,
  );
  // A reply without the worktree cannot be acted on.
  expect(await reply([envelope({ data: {} }), ready])).toMatch(
    /^7 handoff\.remote \| Remote handoff failed: No worktree in reply \| ssh -- box /,
  ); /* E60 */
});
test('handoff.machine-needs-a-plain-ssh-alias-and-a-path', async () => {
  const to = (machine: object) =>
    refusal(() =>
      remote(
        git,
        configSchema.parse(edited(rawConfig, 'machines', { box: { labels: [], ...machine } })),
        't-1',
        'box',
      ),
    );
  expect(await to({ ssh: 'box', path: '/srv/repo' })).toBe('no refusal');
  expect(await to({ ssh: '-oProxyCommand=evil', path: '/srv/repo' })).toBe(
    '3 handoff.machine',
  ); /* E50 */
  expect(await to({ ssh: 'box evil', path: '/srv/repo' })).toBe('3 handoff.machine'); /* E50 */
  expect(await to({ ssh: 'box', path: '/srv/re\npo' })).toBe('3 handoff.machine'); /* E49 */
  expect(await to({ ssh: 'box' })).toBe('3 handoff.machine'); /* E51 */
  expect(await to({ path: '/srv/repo' })).toBe('3 handoff.machine');
  expect(await refusal(() => remote(git, configSchema.parse(rawConfig), 't-1', 'nowhere'))).toBe(
    '3 handoff.machine',
  );
});
void at;

// ---- land: the CI witness on the default branch
test('witness.needs-a-protected-pull_request_target-workflow-that-runs-doctor-ci', async () => {
  const { doctorChecks } = await import('../src/land.js');
  await github({
    protection: {
      required_status_checks: { contexts: ['adlc', 'ci'] },
      enforce_admins: { enabled: true },
      required_pull_request_reviews: {},
    },
  });
  const flow = (on: string, run: string, name = 'adlc') =>
    `on: ${on}\njobs:\n  ${name}:\n    runs-on: ubuntu-latest\n    steps:\n      - run: ${run}\n`;
  const check = async (files: Record<string, string>, edits: Record<string, unknown> = {}) => {
    const repo = memoryGit([ticket()]);
    repo.root = git.root;
    const tip = repo.refs.get('origin/main')!;
    repo.trees.set('origin/main:.github/workflows/', Object.keys(files));
    for (const [path, text] of Object.entries(files)) repo.objects.set(`${tip}:${path}`, text);
    const base = edited(rawConfig, 'protect.paths', ['.github/workflows/**']);
    const config = configSchema.parse(
      Object.entries(edits).reduce((c, [path, value]) => edited(c, path, value), base),
    );
    return refusal(() => doctorChecks.local[0]!(repo, config));
  };
  const doctor = 'npx adlc doctor --ci';
  const witness = { '.github/workflows/adlc.yml': flow('pull_request_target', doctor) };
  expect(await check(witness)).toBe('no refusal');
  expect(await check({})).toBe('3 doctor.pr-workflow'); /* L11 */
  expect(
    await check({ '.github/workflows/adlc.yml': flow('pull_request_target', './deploy.sh') }),
  ).toBe('3 doctor.pr-workflow'); /* L10 */
  expect(await check({ '.github/workflows/adlc.yml': flow('pull_request', doctor) })).toBe(
    '3 doctor.pr-workflow',
  ); /* L08 */
  // The workflow must itself be a protected path, or a PR could rewrite its own witness.
  expect(await check(witness, { 'protect.paths': ['private/**'] })).toBe(
    '3 doctor.pr-workflow',
  ); /* L09 */
  // Named land.ci jobs must run on pull requests.
  expect(await check(witness, { 'land.ci': ['ci'] })).toBe('3 doctor.pr-workflow'); /* L12 */
  const ci = {
    ...witness,
    '.github/workflows/ci.yml': flow('[push, pull_request]', 'npm test', 'ci'),
  };
  expect(await check(ci, { 'land.ci': ['ci'] })).toBe('no refusal');
  const pushOnly = { ...witness, '.github/workflows/ci.yml': flow('push', 'npm test', 'ci') };
  expect(await check(pushOnly, { 'land.ci': ['ci'] })).toBe('3 doctor.pr-workflow'); /* L12 */
});
