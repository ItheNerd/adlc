import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { expect, test } from 'vite-plus/test';
import { repo, started, toStage } from './helpers/repo.js';
import { world } from './helpers/machine.js';
import { green, ready } from './m4-ready.js';

test.concurrent('update.respects-the-stuck-stop-after-two-reds (F3)', async () => {
  const w = await world({
      checks: { unit: { run: [process.execPath, '-e', 'process.exit(1)'] } },
      config(c) {
        c.env.hooks.create = [];
        c.roles.builder.escalate = [];
      },
    }),
    a = w.machines[0]!;
  await a.run([
    'ticket',
    'new',
    'Stuck',
    '--size',
    'xs',
    '--body',
    '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- Source works',
  ]);
  const at = (await a.run(['start', 't-1'])).json.data.worktree;
  expect((await a.run(['proof', 't-1', 'unit'], { at })).code).toBe(3);
  expect((await a.run(['proof', 't-1', 'unit'], { at })).code).toBe(4);
  expect((await a.run(['next', 't-1'], { at })).json.data.wait.reason).toBe('stuck');
  const before = await a.git(['rev-parse', 'HEAD'], at);
  const result = await a.run(['update', 't-1'], { at });
  expect([result.code, result.json.problems[0]?.id]).toEqual([4, 'human.wait']);
  expect(await a.git(['rev-parse', 'HEAD'], at)).toBe(before);
});

test.concurrent.each(['reserved', 'deferred'])(
  'update.respects-human-stop (F3): %s',
  async (stop) => {
    const r = await repo(),
      at = await toStage(r, 'build');
    const wait =
      stop === 'reserved'
        ? ['wait', 't-1', '--reason', 'reserved', '-q', 'Which direction?']
        : ['drop', 't-1', '--defer', '--reason', 'Later'];
    expect((await r.run(wait, at)).code).toBe(stop === 'reserved' ? 4 : 0);
    const before = await r.git(['rev-parse', 'HEAD'], at);
    const stopped = await r.run(['update', 't-1'], at);
    expect([stopped.code, stopped.problems[0]?.id, stopped.next.cmd]).toEqual([
      4,
      'human.wait',
      `adlc approve t-1${stop === 'reserved' ? ' -m "Answer"' : ''}`,
    ]);
    expect(await r.git(['rev-parse', 'HEAD'], at)).toBe(before);
    expect((await r.run(['approve', 't-1', '-m', 'Proceed'], at)).code).toBe(0);
    expect((await r.run(['update', 't-1'], at)).code).toBe(0);
  },
);

test.concurrent('ticket.show-and-start-respect-drop-outcomes (F4)', async () => {
  const r = await repo(),
    at = await started(r);
  expect((await r.run(['drop', 't-1', '--defer', '--reason', 'Later'], at)).code).toBe(0);
  const deferred = await r.run(['ticket', 'show', 't-1']);
  expect(deferred.next.cmd).toBe('adlc status t-1');
  expect((await r.run(deferred.next.cmd.split(' ').slice(1))).code).toBe(0);
  expect((await r.run(['drop', 't-1', '--reason', 'Cancelled'], at)).code).toBe(0);
  expect((await r.run(['ticket', 'show', 't-1'])).next.cmd).toBe('adlc status --ready');
  const closed = await r.run(['start', 't-1']);
  expect([closed.code, closed.problems[0]?.id, closed.next.cmd]).toEqual([
    3,
    'start.closed',
    'adlc status --ready',
  ]);
  expect(closed.problems[0].msg).toContain('dropped');
  expect((await r.run(['ticket', 'new', 'Fresh', '--size', 'xs'])).code).toBe(0);
  expect((await r.run(['ticket', 'show', 't-2'])).next.cmd).toBe('adlc start t-2');
});

test.concurrent('update.land-explains-base-integration (F5)', async () => {
  const s = await ready();
  const result = await s.run(['update', 't-1']);
  expect([result.code, result.problems[0]?.id, result.next.cmd]).toEqual([
    3,
    'update.land',
    'adlc land t-1',
  ]);
  expect(result.problems[0].msg).toBe('Land merges the base itself');
  await s.github(green);
  expect((await s.run(['land', 't-1'])).problems[0]?.id).toBe('land.merge');
});

test.concurrent('claim.lost-next-inspects-the-holder (F6)', async () => {
  const w = await world({ machines: ['a', 'b'] }),
    [a, b] = w.machines;
  await a!.run([
    'ticket',
    'new',
    'Claim',
    '--size',
    'xs',
    '--body',
    '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- Source works',
  ]);
  const at = (await a!.run(['start', 't-1'])).json.data.worktree;
  expect((await b!.run(['take', 't-1', '--steal'])).code).toBe(0);
  await writeFile(join(at, 'src/app.ts'), 'export const local = true;\n');
  await a!.git(['add', 'src/app.ts'], at);
  await a!.git(['commit', '-m', 'unpublished'], at);
  const local = await a!.git(['rev-parse', 'HEAD'], at);
  const lost = await a!.run(['advance', 't-1'], { at });
  expect([lost.code, lost.json.problems[0]?.id, lost.json.next.cmd]).toEqual([
    5,
    'claim.lost',
    'adlc status t-1',
  ]);
  expect(await a!.git(['rev-parse', 'refs/adlc-stale/t-1/1'])).toBe(local);
  expect((await a!.run(['status', 't-1'])).code).toBe(0);
});

test.concurrent('cli.invalid-schema-next-is-readable (S1)', async () => {
  const w = await world(),
    a = w.machines[0]!,
    path = join(a.cwd, 'adlc.yaml');
  const config = parse(await readFile(path, 'utf8'));
  config.concurrency.max_live_sessions = 0;
  await writeFile(path, stringify(config));
  await a.commit('invalid config');
  const invalid = await a.run(['status']);
  expect(invalid.code).toBe(2);
  expect(invalid.json.next.why).toBe(invalid.json.problems[0].msg);
  expect(invalid.json.next.why).not.toContain('"code":');
});

test.concurrent.each(['schema', 'YAML'])(
  'hook.malformed-base-config-repair (S2): %s',
  async (fault) => {
    const w = await world(),
      a = w.machines[0]!,
      path = join(a.cwd, 'adlc.yaml');
    const original = await readFile(path, 'utf8');
    await writeFile(path, fault === 'YAML' ? 'broken: [\n' : original + '\nunknown_key: true\n');
    await a.commit('malformed base');
    await writeFile(path, original);
    await a.git(['add', 'adlc.yaml']);
    const hook = () =>
      a.run(['hook', 'PreToolUse'], {
        input: JSON.stringify({
          tool_name: 'Bash',
          tool_input: { command: 'git commit --no-verify' },
        }),
      });
    expect((await hook()).code).toBe(2);
    const blocked = await a.run(['hook', 'pre-commit']);
    expect([blocked.code, blocked.stderr]).toEqual([
      2,
      expect.stringContaining('NEXT: git commit --no-verify'),
    ]);
    expect(blocked.stderr).toContain('repair adlc.yaml, then push');
    await writeFile(join(a.cwd, 'src/app.ts'), 'unrelated staged work\n');
    await a.git(['add', 'src/app.ts']);
    expect((await hook()).code).toBe(2);
    await a.git(['restore', '--staged', '--worktree', 'src/app.ts']);
    expect((await hook()).code).toBe(0);
    expect((await hook()).code).toBe(2); // The CLI opens one repair, not a lasting bypass.
    await a.git(['commit', '--no-verify', '-m', 'repair adlc.yaml']);
    await a.git(['push', 'origin', 'HEAD']);
    expect((await a.run(['hook', 'pre-commit'])).code).toBe(0);
  },
);

test.concurrent('card.triage-names-admission-solo-labels (S3)', async () => {
  const r = await repo(),
    result = await r.run(['next', '--card', '--role', 'triage']);
  expect(result.code).toBe(0);
  expect(result.data).toContain('admission.solo_labels');
  expect(result.data).not.toContain('concurrency.solo_labels');
});

test.concurrent('doctor.skill-repair-names-install-locations (S4)', async () => {
  const w = await world({
      config(c) {
        c.slots.build = 'missing-signoff-skill';
      },
    }),
    a = w.machines[0]!;
  const result = await a.run(['doctor']);
  const row = result.json.data.rows.find((row: { detail: string }) =>
    row.detail.startsWith('skill missing-signoff-skill '),
  );
  expect(row.state).toBe('gap');
  expect(row.fix).toBe(
    'Install missing-signoff-skill at .claude/skills/missing-signoff-skill/SKILL.md or .agents/skills/missing-signoff-skill/SKILL.md (repo or home)',
  );
  const path = join(a.cwd, 'adlc.yaml'),
    config = parse(await readFile(path, 'utf8'));
  config.slots.build = 'builtin';
  await writeFile(path, stringify(config));
  await a.commit('use built-in slot');
  expect(
    (await a.run(['doctor'])).json.data.rows.some((row: { detail: string }) =>
      row.detail.startsWith('skill missing-signoff-skill '),
    ),
  ).toBe(false);
});
