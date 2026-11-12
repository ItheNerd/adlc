import { existsSync } from 'node:fs';
import { readFile, symlink, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { expect, test } from 'vite-plus/test';
import { reviewExample } from '../src/contracts.js';
import { world } from './helpers/machine.js';
import { launcher } from './helpers/stubs.js';
import { attest } from './m3fix-attestation.js';

test('S9 proof.machine-is-the-fenced-holder-before-any-check-runs', async () => {
  const w = await world({ machines: ['a', 'b'] }),
    a = w.machines[0]!;
  await a.run([
    'ticket',
    'new',
    'Proof identity',
    '--size',
    'xs',
    '--body',
    '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- Check identity',
  ]);
  const at = (await a.run(['start', 't-1'])).json.data.worktree as string,
    before = await a.git(['rev-parse', 'HEAD'], at);
  await a.git(['config', 'adlc.machine', 'b']);
  const bad = await a.run(['proof', 't-1', 'unit'], { at });
  expect([bad.code, bad.json.problems[0].id, bad.json.next.cmd]).toEqual([
    5,
    'proof.machine',
    'git config adlc.machine "a"',
  ]);
  expect(await a.git(['rev-parse', 'HEAD'], at)).toBe(before);
  expect(bad.json.data.proof).toEqual({});
  await a.git(['config', 'adlc.machine', 'a']);
  const good = await a.run(['proof', 't-1', 'unit'], { at });
  expect(good.code, good.stdout).toBe(0);
  expect(good.json.data.rows.unit.machine).toBe('a');
});

test.each(['missing-file', 'missing-hook', 'linked-file'])(
  'D2 D3 D6 proof.ready-environment-refuses-%s-and-recovers',
  async (fault) => {
    const w = await world({
        config(c) {
          c.verify.checks.unit.env = 'ready';
          c.env.hooks.ready =
            fault === 'missing-hook'
              ? ['adlc-ready-check']
              : [process.execPath, '-e', 'process.exit(process.env.ADLC_KEY === "t-1" ? 0 : 1)'];
        },
      }),
      a = w.machines[0]!;
    await writeFile(join(a.cwd, '.gitignore'), '.adlc.env\n');
    await a.commit('ignore environment');
    await a.run([
      'ticket',
      'new',
      'Readiness',
      '--size',
      'xs',
      '--body',
      '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- Check readiness',
    ]);
    const at = (await a.run(['start', 't-1'])).json.data.worktree as string,
      file = join(at, '.adlc.env'),
      outside = join(w.dir, 'retained.env');
    // ADR 0023: env up runs the ready hook, so a missing hook binary refuses there (exit 7).
    if (fault !== 'missing-file') {
      const up = await a.run(['env', 'up', 't-1']);
      expect([up.code, up.json.problems[0]?.id]).toEqual(
        fault === 'missing-hook' ? [7, 'env.hook-missing'] : [0, undefined],
      );
    }
    if (fault === 'linked-file') {
      await unlink(file);
      await writeFile(outside, 'RETAINED DATA');
      await symlink(outside, file);
    }
    const tip = await a.git(['rev-parse', 'HEAD'], at),
      bad = await a.run(['proof', 't-1', 'unit'], { at });
    // Without a readiness receipt the check refuses; a linked file is refused outright.
    const expected = [3, fault === 'linked-file' ? 'env.linked' : 'env.not-up'];
    expect([bad.code, bad.json.problems[0].id], bad.stdout).toEqual(expected);
    expect(await a.git(['rev-parse', 'HEAD'], at)).toBe(tip);
    if (fault === 'linked-file') {
      expect(await readFile(outside, 'utf8')).toBe('RETAINED DATA');
      await unlink(file);
    } else expect(bad.json.next.cmd).toBe('adlc env up t-1');
    if (fault === 'missing-hook')
      await launcher(w.stubs.bin, 'adlc-ready-check', [process.execPath, '-e', 'process.exit(0)']);
    expect((await a.run(['env', 'up', 't-1'])).code).toBe(0);
    expect((await a.run(['proof', 't-1', 'unit'], { at })).code).toBe(0);
  },
);

test('F15 init.refuses-tracker-switch-before-generating-files', async () => {
  const w = await world(),
    a = w.machines[0]!,
    path = join(a.cwd, 'adlc.yaml'),
    original = await readFile(path, 'utf8'),
    config = parse(original);
  config.tracker.kind = 'github';
  const changed = stringify(config);
  await writeFile(path, changed);
  const refused = await a.run(['init', '--yes']);
  expect([refused.code, refused.json.problems[0].id, refused.json.next.cmd]).toEqual([
    2,
    'init.tracker-switch',
    'git restore -- adlc.yaml',
  ]);
  expect(await readFile(path, 'utf8')).toBe(changed);
  expect(existsSync(join(a.cwd, '.claude'))).toBe(false);
  await a.git(['restore', '--', 'adlc.yaml']);
  const normal = await a.run(['init', '--yes']);
  expect(normal.json.problems).toEqual([]);
  expect(existsSync(join(a.cwd, '.claude/settings.json'))).toBe(true);
});

test('S10 land.help-explains-freeze-repair-human-merge-and-exits', async () => {
  const a = (await world()).machines[0]!;
  const help = await a.run(['land', '--help'], { json: false });
  expect(help.code).toBe(0);
  for (const word of ['frozen', 'regress', 'approve', 'Exits:', '7 retry', '--card'])
    expect(help.stdout).toContain(word);
});

test('D5 review.invalid-input-prints-the-canonical-contract-example', async () => {
  const a = (await world()).machines[0]!;
  await a.run([
    'ticket',
    'new',
    'Review contract',
    '--size',
    'xs',
    '--body',
    '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- Check contract',
  ]);
  const at = (await a.run(['start', 't-1'])).json.data.worktree as string;
  const bad = await a.run(
    ['review', 't-1', '--stage', 'code', '--input', '-', '--attest', await attest(at)],
    { at, input: 'unknown: true' },
  );
  expect([bad.code, bad.json.problems[0].id]).toEqual([2, 'review.input']);
  expect(bad.json.problems[0].fix).toBe(reviewExample);
});
