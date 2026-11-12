import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { expect, test } from 'vite-plus/test';
import { world } from './helpers/machine.js';
import { repo, toStage, type Repo } from './helpers/repo.js';
import { attest } from './m3fix-attestation.js';

// ADR 0013 B and C through the packed CLI: review axes, protect.commands, the parallel audit row.
type Row = { area: string; state: string; detail: string; fix: string };
const finding = (over: object = {}) => ({
  sev: 'minor',
  title: 'Greeting module does two jobs',
  cite: 'src/app.ts:1',
  ...over,
});
let serial = 0;
async function review(r: Repo, at: string, input: object) {
  const path = join(r.dir, `review-${++serial}.yaml`);
  await writeFile(path, stringify(input));
  return r.run(
    ['review', 't-1', '--stage', 'code', '--attest', await attest(at), '--input', path],
    at,
  );
}
const axes = 'spec, standards, architecture, simplicity, security';

test.concurrent('review.axis-required-new: a new finding without an axis is refused and the fix lists the axes', async () => {
  const r = await repo(),
    at = await toStage(r, 'verify');
  const refused = await review(r, at, { findings: [finding()] });
  expect(refused.code).toBe(2);
  expect(refused.problems[0]).toEqual({
    id: 'review.axis',
    msg: `A new finding needs axis, one of: ${axes}`,
    fix: expect.stringContaining('findings: [{sev: major, axis: spec, title:'), // n4: a pastable line
  });
  expect(refused.next.cmd).toBe('adlc review t-1 --stage code --input -');
  expect(refused.data.findings).toEqual([]);
  // The same finding with an axis is recorded.
  const ok = await review(r, at, { findings: [finding({ axis: 'spec' })] });
  expect(ok.ok, JSON.stringify(ok)).toBe(true);
  expect(ok.data.findings).toMatchObject([{ id: 'R1', axis: 'spec', status: 'open' }]);
});

test.concurrent('review.axis-configured: the axis of a new finding must be one of review.axes', async () => {
  const r = await repo(),
    at = await toStage(r, 'verify');
  const unknown = await review(r, at, { findings: [finding({ axis: 'performance' })] });
  expect(unknown.code).toBe(2);
  expect(unknown.problems[0].id).toBe('review.axis');
  // `architecture` is in the default list; the reviewer packet prints the list.
  const ok = await review(r, at, { findings: [finding({ axis: 'architecture' })] });
  expect(ok.data.findings).toMatchObject([{ axis: 'architecture' }]);
  const card = await r.run(['next', 't-1', '--card'], at, {}, false);
  expect(card.stdout).toContain(`\naxes: ${axes}\n`);
  // A project list replaces the default: its own slug is accepted, a default one no longer is.
  const config = parse(await readFile(join(r.cwd, 'adlc.yaml'), 'utf8'));
  config.review = { axes: ['spec', 'performance'] };
  await writeFile(join(r.cwd, 'adlc.yaml'), stringify(config));
  await r.commit(r.cwd, 'project axes');
  const custom = await review(r, at, {
    findings: [{ id: 'R1', ...finding() }, finding({ axis: 'performance', title: 'Slow start' })],
  });
  expect(custom.ok, JSON.stringify(custom)).toBe(true);
  expect(custom.data.findings.map((f: { axis: string }) => f.axis)).toEqual([
    'architecture',
    'performance',
  ]);
  const gone = await review(r, at, {
    findings: [
      { id: 'R1', ...finding() },
      { id: 'R2', ...finding() },
      finding({ axis: 'security' }),
    ],
  });
  expect(gone.problems[0].msg).toBe('A new finding needs axis, one of: spec, performance');
});

test.concurrent('review.axis-removed-open-finding: a finding whose axis left the config can be repeated, withdrawn and closed', async () => {
  const r = await repo(),
    at = await toStage(r, 'verify');
  const three = ['One', 'Two', 'Three'].map((title) => finding({ axis: 'architecture', title }));
  expect((await review(r, at, { findings: three })).ok).toBe(true);
  const config = parse(await readFile(join(r.cwd, 'adlc.yaml'), 'utf8'));
  config.review = { axes: ['spec'] };
  await writeFile(join(r.cwd, 'adlc.yaml'), stringify(config));
  await r.commit(r.cwd, 'drop the architecture axis');
  // Repeat keeps the stored axis and ignores the input one; a withdrawal needs no axis at all.
  const second = await review(r, at, {
    findings: [
      { id: 'R1', ...finding({ axis: 'spec' }) },
      { id: 'R3', ...finding() },
    ],
    withdrawn: [{ id: 'R2', why: 'Covered by R1', cite: 'src/app.ts:1' }],
  });
  expect(second.ok, JSON.stringify(second)).toBe(true);
  expect(
    second.data.findings.map((f: { axis: string; status: string }) => [f.axis, f.status]),
  ).toEqual([
    ['architecture', 'open'],
    ['architecture', 'withdrawn'],
    ['architecture', 'open'],
  ]);
  // Close: the cited path changed since the finding.
  await writeFile(join(at, 'src/app.ts'), 'export const greeting = "hello";\n// split\n');
  await r.commit(at, 'split the module');
  const third = await review(r, at, { findings: [{ id: 'R3', ...finding() }], closed: ['R1'] });
  expect(third.ok, JSON.stringify(third)).toBe(true);
  expect(third.data.findings[0]).toMatchObject({ axis: 'architecture', status: 'closed' });
  // A new finding on the removed axis is refused.
  const fresh = await review(r, at, {
    findings: [{ id: 'R3', ...finding() }, finding({ axis: 'architecture' })],
  });
  expect(fresh.problems[0]).toMatchObject({
    id: 'review.axis',
    fix: expect.stringContaining('axis: spec,'),
  });
});

test.concurrent('doctor.parallel-areas-from-risk: the audit reports what the risk tags sequence, or warns that nothing is declared', async () => {
  const w = await world(),
    a = w.machines[0]!;
  const parallel = async () =>
    ((await a.run(['doctor'])).json.data.rows as Row[]).filter((r) => r.detail.includes('risk'));
  // None: only file overlap sequences work.
  expect(await parallel()).toEqual([
    {
      area: 'parallel',
      state: 'warning',
      detail:
        'no risk tags: shared contracts (schema, API types, config) are undeclared; only file overlap sequences work',
      fix: 'git diff -- adlc.yaml',
      effort: 'hours',
    },
  ]);
  const tail =
    'solo tickets and tickets with no files or scope run alone; other work is admitted when its scope (else files) does not overlap; shared contracts not tagged here are unknown, not parallel-safe';
  const publish = async (risk: object) => {
    const config = parse(await readFile(join(a.cwd, 'adlc.yaml'), 'utf8'));
    config.risk = risk;
    await writeFile(join(a.cwd, 'adlc.yaml'), stringify(config));
    await a.commit('risk tags');
  };
  // Partial: one tag.
  await publish({ auth: { paths: ['src/auth/**'], human: ['verify'] } });
  expect(await parallel()).toMatchObject([
    { state: 'ok', detail: `sequenced by risk: auth (src/auth/**); ${tail}` },
  ]);
  // Full: the DESIGN §6 example.
  await publish({
    auth: { paths: ['src/auth/**'], human: ['verify'] },
    schema: { paths: ['migrations/**', '**/*.sql'], human: ['verify'] },
  });
  expect(await parallel()).toMatchObject([
    {
      area: 'parallel',
      state: 'ok',
      detail: `sequenced by risk: auth (src/auth/**), schema (migrations/**, **/*.sql); ${tail}`,
    },
  ]);
});

test.concurrent('config.protect-commands-shape: doctor refuses an entry that can never match or that blocks the loop', async () => {
  const w = await world({
      config: (c) => {
        c.protect.commands = [
          'migrate deploy',
          'adlc',
          "it's",
          'git * origin',
          'adlc review',
          'adlc land',
          'git  push',
          './x',
        ];
      },
    }),
    a = w.machines[0]!;
  const r = await a.run(['doctor']);
  expect(r.code).toBe(3);
  expect(
    (r.json.data.rows as Row[]).filter((row) => row.detail.includes('protect.commands')),
  ).toEqual([
    {
      area: 'hooks',
      state: 'gap',
      detail:
        "protect.commands entries never match (quote, backslash, extra space or ./ path) or block the loop: adlc, it's, git * origin, adlc review, adlc land, git  push, ./x",
      fix: 'Edit protect.commands in adlc.yaml; commit and publish',
      effort: 'minutes',
    },
  ]);
});

test.concurrent('hook.protect-commands-denied / hook.deny.protected-command: configured commands extend built-in denies', async () => {
  const w = await world({
      config: (c) => {
        c.protect.commands = ['migrate deploy', 'terraform * apply'];
      },
    }),
    a = w.machines[0]!;
  const hook = (command: string) =>
    a.run(['hook', 'PreToolUse'], {
      json: false,
      input: JSON.stringify({ tool_name: 'Bash', tool_input: { command } }),
    });
  for (const command of [
    'npx prisma migrate deploy',
    'npx prisma MIGRATE "deploy"',
    'terraform -chdir=infra apply',
    'git push --force origin adlc/t-1',
  ]) {
    const denied = await hook(command);
    expect(denied.code, command).toBe(2);
    expect(denied.stderr).toContain(
      command.startsWith('git') ? 'NEXT: adlc next' : 'protected command: ask a human',
    );
  }
  for (const command of ['npx prisma migrate status', 'terraform plan', 'git status'])
    expect((await hook(command)).code, command).toBe(0);
});

test.concurrent('status.metrics-json-raw-facts: pr is the session PR from one gh pr list, null when gh fails', async () => {
  const w = await world(),
    a = w.machines[0]!;
  const body =
    '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- unit: it works';
  await a.run(['ticket', 'new', 'First', '--size', 'xs', '--body', body]);
  await a.run(['start', 't-1']);
  const list = [
    { number: 3, headRefName: 'feature/x' },
    { number: 7, headRefName: 'adlc/t-1' },
  ];
  await w.stubs.script('gh', {
    ...(await w.stubs.read('gh')),
    rules: [{ match: ['pr', 'list'], stdout: JSON.stringify(list) }],
  });
  const metrics = await a.run(['status', '--metrics']);
  expect(metrics.json.data.facts).toMatchObject([
    { key: 't-1', pr: 7, state: 'running', done: false, answers: 0, human_gates: 0 },
  ]);
  const calls = (await w.stubs.calls('gh')).filter((c) => c.argv[0] === 'pr');
  expect(calls.map((c) => c.argv)).toEqual([
    ['pr', 'list', '--state', 'all', '--limit', '1000', '--json', 'number,headRefName'],
  ]);
  await w.stubs.script('gh', { rules: [{ match: ['pr', 'list'], code: 1, stderr: 'HTTP 401' }] });
  const failed = await a.run(['status', '--metrics'], { json: false });
  expect(failed.code).toBe(0);
  expect(failed.stdout).toBe(
    'sessions: 1, done 0; factory-repair 0%\nhuman touches: no done sessions\nNEXT: adlc status  # Nothing to promote yet\n',
  );
  expect((await a.run(['status', '--metrics'])).json.data.facts[0].pr).toBeNull();
});

test.concurrent('status.metrics-rejects-malformed-pr-data: invalid shapes and nonzero replies cannot become raw facts', async () => {
  const w = await world(),
    a = w.machines[0]!;
  await a.run([
    'ticket',
    'new',
    'Fact',
    '--size',
    'xs',
    '--body',
    '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- works',
  ]);
  await a.run(['start', 't-1']);
  for (const rule of [
    { code: 0, stdout: JSON.stringify([{ number: 'bad', headRefName: 'adlc/t-1' }]) },
    {
      code: 1,
      stdout: JSON.stringify([{ number: 7, headRefName: 'adlc/t-1' }]),
      stderr: 'HTTP 401',
    },
  ]) {
    await w.stubs.script('gh', { rules: [{ match: ['pr', 'list'], ...rule }] });
    const r = await a.run(['status', '--metrics']);
    expect(r.code).toBe(0);
    expect(r.json.data.facts[0].pr).toBeNull();
  }
});
