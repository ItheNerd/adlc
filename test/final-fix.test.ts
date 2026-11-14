import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { expect, test } from 'vite-plus/test';
import { fresh, onboard, put } from './helpers/fresh.js';
import { world, type Machine } from './helpers/machine.js';
import { readEnvFile } from './helpers/net.js';
import { repo, started } from './helpers/repo.js';
import { green, ready } from './m4-ready.js';
import { attest } from './m3fix-attestation.js';

// ADR 0023: the majors of the M6 correctness (F*) and experience (X*) reviews, and the
// parallel-environment receipt and reservation.
type Row = { area: string; state: string; detail: string; fix: string };
const skillRows = async (a: Machine, at: string, env: NodeJS.ProcessEnv) =>
  ((await a.run(['doctor'], { at, env })).json.data.rows as Row[])
    .filter((r) => r.detail.startsWith('skill '))
    .map((r) => `${r.state}: ${r.detail} | ${r.fix}`);

test.concurrent('init.guides-repo-skills-only (F1): a skill in the home folder only is not proposed', async () => {
  const { a, cwd, env } = await fresh();
  await put(env.HOME!, { '.claude/skills/impeccable/SKILL.md': 'design skill\n' });
  const first = await a.run(['init', '--yes'], { at: cwd, env, json: false });
  expect(first.stdout).toContain('guides: none proposed (only skills in this repository count)');
  expect(parse(await readFile(join(cwd, 'adlc.yaml'), 'utf8')).guides).toEqual({});
});

test.concurrent('doctor.guide-skill-missing-warns (F1): a guide whose skill is missing here is a warning with an install hint', async () => {
  const { a, cwd, env } = await fresh();
  await put(cwd, { '.claude/skills/impeccable/SKILL.md': 'design skill\n' });
  const first = await a.run(['init', '--yes'], { at: cwd, env, json: false });
  expect(first.stdout).toContain('guides: ui-direction, ui-build, ui-critique');
  expect((await onboard(a, cwd, env)).code).toBe(0);
  // A teammate's clone without the skill: optional guidance never turns doctor red.
  await rm(join(cwd, '.claude/skills/impeccable'), { recursive: true });
  const r = await a.run(['doctor'], { at: cwd, env });
  expect(r.code, r.stdout).toBe(0);
  expect(await skillRows(a, cwd, env)).toEqual([
    'warning: skill impeccable is not installed: guides ui-direction, ui-build, ui-critique stay unloaded until it is at .claude/skills/impeccable/SKILL.md or .agents/skills/impeccable/SKILL.md (repo or home) | Install impeccable at .claude/skills/impeccable/SKILL.md or .agents/skills/impeccable/SKILL.md (repo or home)',
  ]);
});

test.concurrent('land.not-hosted (X1): without a GitHub origin, human land pushes and repairs still work', async () => {
  const s = await ready();
  const stderr =
    'none of the git remotes configured for this repository point to a known GitHub host. To tell gh about a new GitHub host, please use `gh auth login`\n';
  await s.github({ ...green, rules: [{ match: [], code: 1, stderr }] });
  const land = await s.run(['land', 't-1']);
  expect(land.code, JSON.stringify(land)).toBe(0);
  expect(await s.r.git(['rev-parse', 'main'], s.r.bare)).toBe(
    await s.r.git(['rev-parse', 'HEAD'], s.at),
  );
  // The repair path and other writes are not masked by a GitHub read that cannot succeed.
  const repair = await ready();
  await repair.github({ ...green, rules: [{ match: [], code: 1, stderr }] });
  const regress = await repair.run([
    'regress',
    't-1',
    'build',
    '--kind',
    'narrow',
    '--reason',
    'Fix',
  ]);
  expect([regress.code, regress.data?.stage]).toEqual([0, 'build']);
  // Positive control: a real GitHub failure still blocks writes once a PR may be open.
  const t = await ready();
  await t.github({ ...green, rules: [{ match: [], code: 1, stderr: 'HTTP 502\n' }] });
  const blocked = await t.run(['regress', 't-1', 'build', '--kind', 'narrow', '--reason', 'Fix']);
  expect([blocked.code, blocked.problems[0].id]).toEqual([7, 'gh.failed']);
});

test.concurrent('help.per-command (X2): adlc <cmd> --help prints synopsis, flags, exits and an example', async () => {
  const r = await repo();
  const help = async (name: string) => (await r.run([name, '--help'], r.cwd, {}, false)).stdout;
  const advance = await help('advance');
  expect(advance).toContain('adlc advance key [--input file|-]');
  expect(advance).toContain('Flags: --input <value>');
  expect(advance).toMatch(/Exits: 0 ok.*3 gate refused.*4 human stop/);
  expect(advance).toContain('Example: adlc advance t-1');
  expect(await help('regress')).toContain(
    'Example: adlc regress t-1 build --kind narrow --reason "reason"',
  );
  expect(await help('ticket')).toContain('--label <value>');
  expect(await help('approve')).toContain('Human-only.');
  // The whole table stays the answer to plain --help.
  expect(await help('--help')).toContain('Usage: adlc <command>');
});

test.concurrent('triage.ticket-reader (X3): the triage packet names a runnable ticket reader', async () => {
  const r = await repo();
  const body = '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- unit: works';
  expect((await r.run(['ticket', 'new', 'Triage me', '--body', body])).code).toBe(0);
  const card = (await r.run(['next', 't-1', '--card'], r.cwd, {}, false)).stdout;
  const line = card.split('\n').find((l: string) => l.startsWith('ticket: '))!;
  expect(line).toBe('ticket: adlc ticket show t-1 --json');
  const shown = await r.run(['ticket', 'show', 't-1']);
  expect(shown.data.body).toContain('unit: works');
  // F13: --role is checked on every path; triage has one role, and --role needs --card.
  for (const args of [
    ['t-1', '--card', '--role', 'reviewer'],
    ['--role', 'bogus'],
  ])
    expect((await r.run(['next', ...args])).problems[0].id).toBe('role.unknown');
  expect((await r.run(['next', 't-1', '--card', '--role', 'triage'])).code).toBe(0);
});

test.concurrent('review.before-brief (X4): review before an approved Brief names the card, not a raw schema error', async () => {
  const r = await repo();
  const at = await started(r);
  const input = join(r.dir, 'review.yaml');
  await writeFile(
    input,
    stringify({ findings: [], ac_confirmed: [{ ac: 'AC1', cite: 'src/app.ts:1' }] }),
  );
  const review = ['review', 't-1', '--stage', 'code', '--input', input, '--attest'];
  const refused = await r.run([...review, await attest(at)], at);
  expect([refused.code, refused.problems[0].id, refused.next.cmd]).toEqual([
    3,
    'review.brief',
    'adlc next t-1 --card',
  ]);
  expect(refused.problems[0].msg).not.toMatch(/[{}[\]"]|\n/);
});

test.concurrent('refusal.readable-input (m2): a schema refusal is one line naming the field', async () => {
  const r = await repo();
  const at = await started(r);
  const refused = await r.submit('t-1', { brief: 'Problem: x', extra: 1 }, at);
  expect(refused.problems[0].id).toBe('office-hours.input');
  expect(refused.problems[0].msg).not.toMatch(/\n|\[\{/);
  expect(refused.problems[0].msg).toMatch(/extra/);
  expect(refused.problems[0].fix).toContain('brief: |'); // the full shape stays in fix
});

test.concurrent('start.needs-review-next-pastes (X5): the NEXT clears the label without an empty quoted argument', async () => {
  const r = await repo();
  const body = '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- unit: works';
  const label = (labels: string[]) => labels.flatMap((l) => ['--label', l]);
  for (const [key, labels, expected] of [
    ['t-1', ['needs-review'], 'adlc ticket edit t-1 --label='],
    ['t-2', ['needs-review', 'ui'], 'adlc ticket edit t-2 --label=ui'],
  ] as const) {
    const made = await r.run([
      'ticket',
      'new',
      key,
      '--size',
      'xs',
      '--body',
      body,
      ...label([...labels]),
    ]);
    expect(made.code, JSON.stringify(made)).toBe(0);
    const refused = await r.run(['start', key]);
    expect([refused.problems[0].id, refused.next.cmd]).toEqual(['start.needs-review', expected]);
    // The printed command, split as any shell splits it, clears the label.
    expect((await r.run(expected.split(' ').slice(1))).code).toBe(0);
    expect((await r.run(['ticket', 'show', key])).data.labels).toEqual(labels.slice(1));
  }
});

test.concurrent('env.ready-receipt-required-by-check: env up records the ready hook result; a check that needs the environment requires it', async () => {
  const node = process.execPath;
  const w = await world({
      config: (c) => {
        c.env.hooks.ready = [node, '-e', 'process.exit(0)'];
        c.verify.checks.e2e = { run: [node, '-e', 'process.exit(0)'], env: 'ready' };
      },
    }),
    a = w.machines[0]!;
  await writeFile(join(a.cwd, '.gitignore'), '.adlc.env\n');
  await a.commit('ignore');
  expect(
    (
      await a.run([
        'ticket',
        'new',
        'w',
        '--size',
        'xs',
        '--body',
        '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- e2e',
      ])
    ).code,
  ).toBe(0);
  const at = (await a.run(['start', 't-1'])).json.data.worktree as string;
  const before = await a.run(['proof', 't-1', 'e2e'], { at });
  expect([before.code, before.json.problems[0].id, before.json.next.cmd]).toEqual([
    3,
    'env.not-up',
    'adlc env up t-1',
  ]);
  const up = await a.run(['env', 'up', 't-1']);
  expect(up.code, up.stdout).toBe(0);
  const head = await a.git(['rev-parse', 'HEAD'], at);
  const env = await readEnvFile(join(at, '.adlc.env'));
  expect(env.ADLC_READY_HEAD).toBe(head);
  expect(Date.parse(env.ADLC_READY_AT!)).toBeGreaterThan(Date.now() - 600_000);
  const after = await a.run(['proof', 't-1', 'e2e'], { at });
  expect(after.code, after.stdout).toBe(0);
  // A ready hook that fails leaves no receipt: the check stays refused.
  const failing = await world({
      config: (c) => {
        c.env.hooks.ready = [node, '-e', 'process.exit(1)'];
      },
    }),
    b = failing.machines[0]!;
  await writeFile(join(b.cwd, '.gitignore'), '.adlc.env\n');
  await b.commit('ignore');
  await b.run([
    'ticket',
    'new',
    'w',
    '--size',
    'xs',
    '--body',
    '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- e2e',
  ]);
  const there = (await b.run(['start', 't-1'])).json.data.worktree as string;
  const refused = await b.run(['env', 'up', 't-1']);
  expect([refused.code, refused.json.problems[0].id]).toEqual([3, 'env.ready-failed']);
  expect((await readEnvFile(join(there, '.adlc.env'))).ADLC_READY_AT).toBeUndefined();
});

test.concurrent('env.port-block-reserved-before-bind: two sessions on one machine never get the same block', async () => {
  // Two repositories with the same name and key hash to the same block; nothing binds it.
  const session = async () => {
    const w = await world({ machines: ['reserved-twin'] }),
      a = w.machines[0]!;
    await writeFile(join(a.cwd, '.gitignore'), '.adlc.env\n');
    await a.commit('ignore');
    await a.run([
      'ticket',
      'new',
      'w',
      '--size',
      'xs',
      '--body',
      '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- unit',
    ]);
    expect((await a.run(['start', 't-1'])).code).toBe(0);
    return a;
  };
  const [one, two] = [await session(), await session()];
  const base = async (m: Machine) => {
    const r = await m.run(['env', 'up', 't-1']);
    expect(r.code, r.stdout).toBe(0);
    return r.json.data.ADLC_PORT_BASE as string;
  };
  const first = await base(one);
  const second = await base(two);
  expect(second).not.toBe(first);
  expect(await base(one)).toBe(first); // a rerun keeps its own reservation
});
