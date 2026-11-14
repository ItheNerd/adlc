import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse } from 'yaml';
import { expect, test } from 'vite-plus/test';
import { hash } from '../src/session.js';
import { section } from '../src/contracts.js';
import { fresh, onboard, put, unsigned } from './helpers/fresh.js';
import { world } from './helpers/machine.js';
import { repo } from './helpers/repo.js';
import { posixShell } from './helpers/stubs.js';
import { green, ready } from './m4-ready.js';

// ADR 0024 (closing pass): the traceability ledger's defects, each driven through the packed CLI.
const sections = '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n';
const two = `${sections}- unit: \`src/app.ts\` exports \`hello\`\n- docs: \`README.md\` names the greeting`;
const brief = (acs: string, extra = '') =>
  `Problem: Old greeting\nOutcome: New greeting\nNon-goals: Network\n${acs}\n${extra}Size: xs\nDisposition: proceed`;
const id = (r: { problems: { id: string }[] }) => r.problems[0]?.id;

test.concurrent('ticket.criteria-persist-in-verification: repeated prose cannot receive ids or hide a reordered criterion', async () => {
  const r = await repo();
  const make = (lines: string) =>
    `## Problem\n${lines}\n## Outcome\nO\n## Out of scope\nN\n## Verification\n${lines}`;
  const first = '- unit: first\n- docs: second';
  expect(
    (await r.run(['ticket', 'new', 'Repeated', '--size', 'xs', '--body', make(first)])).code,
  ).toBe(0);
  let text = (await r.run(['ticket', 'show', 't-1'])).data.body as string;
  expect(section(text, 'Problem')).toBe(first);
  expect(section(text, 'Verification')).toBe('- V1: unit: first\n- V2: docs: second');
  const reordered = '- docs: second\n- unit: first';
  expect((await r.run(['ticket', 'edit', 't-1', '--body', make(reordered)])).code).toBe(0);
  text = (await r.run(['ticket', 'show', 't-1'])).data.body as string;
  expect(section(text, 'Problem')).toBe(reordered);
  expect(section(text, 'Verification')).toBe('- V2: docs: second\n- V1: unit: first');
});

/** Ticket t-1 with two criteria, started; returns the repo and the session worktree. */
async function twoCriteria() {
  const r = await repo();
  await r.run(['ticket', 'new', 'Greeting', '--size', 'xs', '--body', two]);
  const at = (await r.run(['start', 't-1'])).data.worktree as string;
  return { r, at };
}

test.concurrent('brief.omitted-ticket-criterion-refused: every ticket criterion is cited or dropped by a human answer', async () => {
  const { r, at } = await twoCriteria();
  const omitted = await r.submit(
    't-1',
    { brief: brief('AC1: [V1] `src/app.ts` exports `hello`') },
    at,
  );
  expect([omitted.code, id(omitted)]).toEqual([3, 'brief.criteria']);
  expect(omitted.problems[0].msg).toContain('V2: docs: `README.md` names the greeting');
  expect(omitted.problems[0].msg).not.toContain('V1:');
  expect(omitted.next.cmd).toBe('adlc advance t-1 --input -');
  // A drop needs a recorded human answer: an H<n> nobody gave does not count.
  const dropped = brief('AC1: [V1] `src/app.ts` exports `hello`', 'Dropped: V2 H1\n');
  expect(id(await r.submit('t-1', { brief: dropped }, at))).toBe('brief.criteria');
  expect((await r.run(['wait', 't-1', '--reason', 'reserved', '-q', 'Drop V2?'], at)).code).toBe(4);
  expect((await r.run(['approve', 't-1', '-m', 'Yes, drop the docs criterion'], at)).ok).toBe(true);
  // Positive control: the same Brief passes once H1 exists.
  expect((await r.submit('t-1', { brief: dropped }, at)).code).toBe(4);
  expect((await r.run(['approve', 't-1'], at)).data.stage).toBe('gather');
});

test.concurrent('brief.merged-criteria-need-both-ids: one AC covering two criteria cites both', async () => {
  const { r, at } = await twoCriteria();
  const merged = 'Given the build When it runs Then `src/app.ts` and `README.md` say hello';
  const one = await r.submit('t-1', { brief: brief(`AC1: [V1] ${merged}`) }, at);
  expect([one.code, id(one)]).toEqual([3, 'brief.criteria']);
  // An id in prose outside an AC line covers nothing.
  const prose = brief(`AC1: [V1] ${merged}`).replace('Network', 'Network (see V2)');
  expect(id(await r.submit('t-1', { brief: prose }, at))).toBe('brief.criteria');
  const both = await r.submit('t-1', { brief: brief(`AC1: [V1, V2] ${merged}`) }, at);
  expect([both.code, id(both)]).toEqual([4, 'brief.approval']);
});

test.concurrent('brief.criteria-rechecked-on-ticket-change: a new ticket criterion sends the session back to office hours', async () => {
  const { r, at } = await twoCriteria();
  const covered = brief('AC1: [V1, V2] `src/app.ts` exports `hello`');
  await r.submit('t-1', { brief: covered }, at);
  expect((await r.run(['approve', 't-1'], at)).data.stage).toBe('gather');
  // Control: a ticket edit that keeps the criteria is accepted where the session stands.
  const reworded = two.replace('\nP\n', '\nThe greeting is old\n');
  await r.run(['ticket', 'edit', 't-1', '--body', reworded]);
  const evidence = { evidence: 'E1 | Greeting source | src/app.ts:1 | verified' };
  expect((await r.submit('t-1', evidence, at)).code).toBe(4);
  expect((await r.run(['approve', 't-1'], at)).data.stage).toBe('gather');
  // A third criterion the approved Brief does not cite.
  await r.run(['ticket', 'edit', 't-1', '--body', `${reworded}\n- e2e: the page loads`]);
  expect((await r.submit('t-1', evidence, at)).code).toBe(4);
  const back = await r.run(['approve', 't-1'], at);
  expect([back.data.stage, back.data.state, back.data.brief_hash]).toEqual([
    'office-hours',
    'running',
    null,
  ]);
  const stale = await r.submit('t-1', { brief: covered }, at);
  expect([id(stale), stale.problems[0].msg]).toEqual([
    'brief.criteria',
    expect.stringContaining('V3: e2e: the page loads'),
  ]);
  const full = brief('AC1: [V1, V2] `src/app.ts` exports `hello`\nAC2: [V3] `e2e` shows the page');
  expect((await r.submit('t-1', { brief: full }, at)).code).toBe(4);
});

test.concurrent('land.skipped-required-check-refused: only pass passes', async () => {
  const s = await ready();
  for (const [bucket, problem] of [
    ['skipping', 'land.ci-skipped'], // gh's bucket for skipped and neutral conclusions
    ['cancel', 'land.ci-cancelled'],
  ]) {
    await s.github({ ...green, checks: [{ name: 'ci', bucket, run: 77 }] });
    const refused = await s.run(['land', 't-1']);
    expect([refused.code, id(refused)]).toEqual([3, problem]);
    expect(refused.next.cmd).toBe('gh run rerun 77 && adlc land t-1');
  }
  // No merge was attempted, and the human queue does not offer the merge.
  expect((await s.gh()).some((argv) => argv[1] === 'merge')).toBe(false);
  expect((await s.run(['status', '--human'])).data.rows).toEqual([]);
  // A required check that is missing is pending, never a pass.
  await s.github({ ...green, checks: [] });
  expect(id(await s.run(['land', 't-1']))).toBe('land.ci-pending');
  await s.github({
    ...green,
    checks: [{ name: 'ci', bucket: 'pass' }],
    protection: {
      required_status_checks: { strict: true, contexts: ['ci', 'missing'] },
    },
  });
  expect(id(await s.run(['land', 't-1']))).toBe('land.ci-pending');
  await s.github(green);
  expect(id(await s.run(['land', 't-1']))).toBe('land.merge');
});

test.concurrent('land.pr-body-unverified-line: a checked non-UI AC retains both witnesses without a false no-check label', async () => {
  const s = await ready({
    review: { findings: [], ac_confirmed: [{ ac: 'AC1', cite: 'src/app.ts:1' }] },
  });
  await s.github(green);
  expect(id(await s.run(['land', 't-1']))).toBe('land.merge');
  const { prs } = await s.stubs.read<{ prs: { body: string }[] }>('gh');
  expect(prs[0]!.body).toContain('T1 Change greeting [AC1] (check: unit); src/app.ts:1');
  expect(prs[0]!.body).toContain('\nUnverified: none\n');
});

test.concurrent('tracker.github.list-overflow-warns: a list at the 1,000-item limit says so on stderr', async () => {
  const w = await world({
      config: (c) => {
        c.tracker = { kind: 'github' };
      },
    }),
    a = w.machines[0]!;
  const issue = (number: number) => ({
    number,
    title: `Issue ${number}`,
    body: `${sections}- unit`,
    state: 'OPEN',
    createdAt: '2026-01-01T00:00:00Z',
    labels: [],
  });
  const list = (count: number) => ({
    match: ['issue', 'list'],
    stdout: JSON.stringify(Array.from({ length: count }, (_, i) => issue(i + 1))),
  });
  const state = await w.stubs.read('gh');
  await w.stubs.script('gh', { ...state, rules: [list(999)] });
  const under = await a.run(['ticket', 'list']);
  expect(
    under.json?.data?.rows,
    JSON.stringify(under.json?.problems) + under.stderr.slice(0, 600),
  ).toHaveLength(999);
  expect(under.stderr).not.toContain('1,000-item limit');
  await w.stubs.script('gh', { ...state, rules: [list(1000)] });
  const full = await a.run(['ticket', 'list']);
  expect(full.json.data.rows).toHaveLength(1000);
  expect(full.stderr).toContain('warning: a GitHub list hit the 1,000-item limit');
  await w.stubs.script('gh', {
    ...state,
    rules: [
      list(999),
      {
        match: ['pr', 'list'],
        stdout: JSON.stringify(
          Array.from({ length: 1000 }, (_, i) => ({ number: i + 1, headRefName: `other/${i}` })),
        ),
      },
    ],
  });
  expect((await a.run(['status', '--metrics'])).stderr).toContain('1,000-item limit');
});

test.concurrent('init.yes-then-printed-next-ends-green: one literal script from init to a green doctor', async () => {
  const { a, cwd, env } = await fresh();
  // The README's precondition: a clone with an origin and one pushed commit.
  for (const args of [
    ['add', '-A'],
    ['commit', '-qm', 'First'],
    ['push', '-qu', 'origin', 'main'],
  ])
    await a.git(args, cwd);
  await a.run(['init', '--yes'], { at: cwd, env });
  await unsigned(cwd);
  const script = [
    'out=$(adlc init --yes) || true',
    'for step in 1 2 3 4 5 6; do',
    "  next=$(printf '%s\\n' \"$out\" | sed -n 's/^NEXT: \\(.*\\)  # .*$/\\1/p' | tail -n 1)",
    '  case "$next" in "adlc ticket new"*) break ;; esac',
    '  eval "$next" || true',
    '  out=$(adlc doctor) || true',
    'done',
    'adlc doctor',
  ].join('\n');
  const ran = await a.exec([await posixShell(), '-c', script], { at: cwd, env });
  expect(ran.code, ran.stdout + ran.stderr).toBe(0);
  expect(ran.stdout).toContain('NEXT: adlc ticket new "First change"');
  expect(ran.stdout).not.toMatch(/ (gap|unknown) /);
  // Both workflows are drafted: the base-run witness and the project's own checks.
  const checks = parse(await readFile(join(cwd, '.github/workflows/adlc-checks.yml'), 'utf8'));
  expect(Object.keys(checks.on)).toEqual(['pull_request']);
  expect(JSON.stringify(checks.jobs.checks.steps)).toContain('hook ci');
  expect(existsSync(join(cwd, '.github/workflows/adlc.yml'))).toBe(true);
});

test.concurrent('init.tracker-bogus-refused: an unregistered tracker is refused, fresh or configured', async () => {
  const { a, cwd, env } = await fresh();
  const bogus = await a.run(['init', '--yes', '--tracker', 'jira'], { at: cwd, env });
  expect([bogus.code, id(bogus.json)]).toEqual([2, 'init.tracker']);
  expect(existsSync(join(cwd, 'adlc.yaml'))).toBe(false);
  expect((await onboard(a, cwd, env)).code).toBe(0);
  const again = await a.run(['init', '--yes', '--tracker', 'jira'], { at: cwd, env });
  expect([again.code, id(again.json)]).toEqual([2, 'init.tracker']);
});

test.concurrent('doctor.rows-carry-effort and doctor.audit-required-scan-and-preview: effort is data; missing witnesses warn', async () => {
  const { w, a, cwd, env } = await fresh();
  expect((await onboard(a, cwd, env)).code).toBe(0);
  type Row = { area: string; state: string; detail: string; fix: string; effort: string };
  const doctor = async () => (await a.run(['doctor'], { at: cwd, env })).json.data;
  const first = await doctor(),
    rows: Row[] = first.rows;
  expect(rows.length).toBeGreaterThan(20);
  for (const row of rows) expect(['minutes', 'hours', 'days'], row.detail).toContain(row.effort);
  for (const area of first.areas)
    expect(['minutes', 'hours', 'days', 'none']).toContain(area.effort);
  const audit = (list: Row[]) =>
    list
      .filter((r) => /secret scan|deploys a preview/.test(r.detail))
      .map((r) => [r.state, r.effort]);
  // `green` requires `adlc` and `ci`: neither names a secret scan or a preview.
  expect(audit(rows)).toEqual([
    ['warning', 'hours'],
    ['warning', 'days'],
  ]);
  const text = await a.run(['doctor'], { at: cwd, env, json: false });
  expect(text.stdout).toMatch(
    /tests warning a required status check runs a secret scan \| .* \(hours\)/,
  );
  expect(text.stdout).toContain('tests / warning / manual / hours');
  const contexts = ['adlc', 'ci', 'gitleaks', 'preview'];
  await w.stubs.script('gh', {
    ...(await w.stubs.read('gh')),
    protection: { required_status_checks: { strict: true, contexts } },
  });
  expect(audit((await doctor()).rows).map(([state]) => state)).toEqual(['ok', 'ok']);
});

test.concurrent('ci.hook-runs-configured-checks: the pull-request job runs every base-config check through adlc', async () => {
  const node = (code: string) => [process.execPath, '-e', code];
  const w = await world({
      checks: {
        unit: { run: node('console.log("unit ran")') },
        lint: { run: node('process.exit(3)') },
      },
    }),
    a = w.machines[0]!;
  const failed = await a.run(['hook', 'ci'], { json: false });
  expect(failed.code).toBe(2);
  expect(failed.stdout).toBe(''); // the hook protocol: no envelope
  expect(failed.stderr).toContain('unit ran');
  expect(failed.stderr).toContain('Check failed: lint\nNEXT: adlc hook ci');
  const passing = await world({ checks: { unit: { run: node('console.log("unit ran")') } } });
  const ok = await passing.machines[0]!.run(['hook', 'ci'], { json: false });
  expect([ok.code, ok.stderr.includes('unit ran')]).toEqual([0, true]);
});

test.concurrent('doctor.scan-env-ready-needs-own-job: the generic checks job cannot witness a skipped environment check', async () => {
  for (const [env, expected] of [
    ['ready', 'warning'],
    [undefined, 'ok'],
  ] as const) {
    const w = await world({
      checks: {
        secrets: { run: [process.execPath, '-e', 'process.exit(0)'], ...(env && { env }) },
      },
      config: (c) => {
        c.land.ci = ['checks'];
      },
    });
    const result = await w.machines[0]!.run(['doctor']);
    expect(result.json.data, JSON.stringify(result.json.problems)).not.toBeNull();
    const rows = result.json.data.rows as { state: string; detail: string }[];
    expect(rows.find((r) => r.detail === 'a required status check runs a secret scan')?.state).toBe(
      expected,
    );
  }
});

test.concurrent('gate.skill-stamp-current-host: the stamp hashes the skill the running host loads', async () => {
  const w = await world({
      config: (c) => {
        c.slots = { ...c.slots, 'office-hours': 'probe', gather: 'probe' };
      },
    }),
    a = w.machines[0]!;
  const text = { '.claude': 'Claude copy of the skill\n', '.agents': 'Codex copy of the skill\n' };
  for (const [host, skill] of Object.entries(text))
    await put(a.cwd, { [`${host}/skills/probe/SKILL.md`]: skill });
  await a.commit('skills');
  const stamp = (host: keyof typeof text) => `probe@${hash(text[host]).slice(7, 15)}`;
  expect(stamp('.claude')).not.toBe(stamp('.agents'));
  await a.run(['ticket', 'new', 'Probe', '--size', 'xs', '--body', `${sections}- unit: \`x\``]);
  const at = (await a.run(['start', 't-1'])).json.data.worktree;
  const input = (value: unknown) => ({ at, input: JSON.stringify(value) });
  const ac = 'AC1: [V1] `src/app.ts` exports `hello`';
  await a.run(['advance', 't-1', '--input', '-'], input({ brief: brief(ac) }));
  // The human approves from a Codex shell, then the gather gate is stamped under Claude Code.
  const approved = await a.run(['approve', 't-1'], { env: { CLAUDECODE: '' } });
  expect(approved.json.data.gates['office-hours'].skill).toBe(stamp('.agents'));
  const gathered = await a.run(['advance', 't-1', '--input', '-'], {
    ...input({ evidence: 'E1 | app | src/app.ts:1 | verified' }),
    env: { CLAUDECODE: '1' },
  });
  expect(gathered.json.data.gates.gather.skill).toBe(stamp('.claude'));
});

test.concurrent('intake.source-defaults-needs-review and ticket.incomplete-body-not-ready', async () => {
  const w = await world(),
    a = w.machines[0]!;
  const complete = ['--size', 'xs', '--files', 'src/**', '--body', `${sections}- unit: \`x\``];
  const labels = async (key: string) => (await a.run(['ticket', 'show', key])).json.data.labels;
  await a.run(['ticket', 'new', 'From intake', '--source', 'https://example.test/1', ...complete]);
  expect(await labels('t-1')).toEqual(['needs-review']);
  const held = await a.run(['start', 't-1']);
  expect([held.code, id(held.json)]).toEqual([3, 'start.needs-review']);
  await a.run(['ticket', 'new', 'Tagged', '--source', 'https://example.test/2', '--label', 'bug']);
  expect(await labels('t-2')).toEqual(['bug', 'needs-review']);
  // Control: a hand-written ticket has no label, and a rerun of the same source writes nothing.
  await a.run(['ticket', 'new', 'By hand', ...complete]);
  expect(await labels('t-3')).toEqual([]);
  const again = await a.run(['ticket', 'new', 'Again', '--source', 'https://example.test/1']);
  expect(again.json.data).toEqual({ key: 't-1', merged_into: 't-1' });
  // An empty required section keeps a ticket out of the ready queue and refuses start.
  const partial = '## Problem\nP\n## Outcome\n\n## Out of scope\nN\n## Verification\n- unit: `x`';
  await a.run([
    'ticket',
    'new',
    'Partial',
    '--size',
    'xs',
    '--files',
    'docs/**',
    '--body',
    partial,
  ]);
  const ready = (await a.run(['status', '--ready'])).json.data.rows.map(
    (r: { key: string }) => r.key,
  );
  expect(ready).toEqual(['t-3']);
  const refused = await a.run(['start', 't-4']);
  expect([refused.code, id(refused.json)]).toEqual([3, 'start.no-verification']);
  expect(refused.json.problems[0].msg).toContain('missing Outcome');
  expect(refused.json.next.cmd).toBe('adlc ticket edit t-4 --body -');
});

test.concurrent('env.rm-finishes-unregistered-residue: the recovery is the same command, and it exits 0', async () => {
  const w = await world(),
    a = w.machines[0]!;
  await a.run(['ticket', 'new', 'Work', '--size', 'xs', '--body', `${sections}- unit: \`x\``]);
  const at: string = (await a.run(['start', 't-1'])).json.data.worktree;
  // What a failed `git worktree remove` leaves on Windows: git forgot the worktree, files remain.
  await rm(join(a.cwd, '.git/worktrees/t-1'), { recursive: true, force: true });
  await a.git(['worktree', 'prune']);
  expect(existsSync(join(at, 'src/app.ts'))).toBe(true);
  // Control: without the recovery record adlc does not know the directory was its own.
  const unknown = await a.run(['env', 'down', 't-1', '--rm']);
  expect([unknown.code, id(unknown.json)]).toEqual([3, 'env.no-worktree']);
  expect(existsSync(at)).toBe(true);
  await mkdir(join(a.cwd, '.git/adlc/env'), { recursive: true });
  await writeFile(join(a.cwd, '.git/adlc/env/t-1'), `ADLC_WORKTREE='${at}'\n`);
  const done = await a.run(['env', 'down', 't-1', '--rm']);
  expect([done.code, done.json.data.removed]).toEqual([0, true]);
  expect(existsSync(at)).toBe(false);
  expect(existsSync(join(a.cwd, '.git/adlc/env/t-1'))).toBe(false);
});
