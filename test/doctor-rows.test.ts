import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parse, stringify } from 'yaml';
import { expect, test } from 'vite-plus/test';
import { world, scratch } from './helpers/machine.js';
import { fresh, onboard } from './helpers/fresh.js';

type Row = { area: string; state: string; detail: string; fix: string };
const audit = 'a required status check runs a dependency/security audit (name heuristic)';
const endpoint = 'repos/{owner}/{repo}';

test('doctor.audit: required names and non-environment checks warn without selecting a scanner', async () => {
  const w = await world({
    config: (c) => {
      c.land.ci = ['checks'];
    },
  });
  const a = w.machines[0]!;
  const path = join(a.cwd, 'adlc.yaml');
  const original = parse(await readFile(path, 'utf8'));
  for (const [name, ci, env, state] of [
    ['unit', ['checks'], undefined, 'warning'],
    ['deps-audit', ['checks'], undefined, 'ok'],
    ['deps-audit', ['checks'], 'ready', 'warning'],
    ['deps-audit', ['unrelated'], undefined, 'warning'],
    ['unit', ['PIP-AUDIT'], undefined, 'ok'],
    ['unit', ['deps'], undefined, 'ok'],
    ['unit', ['dependabot'], undefined, 'ok'],
  ] as const) {
    const config = structuredClone(original);
    config.land.ci = [...ci];
    config.verify.checks = {
      [name]: { run: [process.execPath, '-e', 'process.exit(0)'], ...(env && { env }) },
    };
    config.verify.profiles.code = [name];
    await writeFile(path, stringify(config));
    await a.git(['add', 'adlc.yaml']);
    await a.git(['commit', '--allow-empty', '-m', 'audit configuration']);
    await a.git(['push', 'origin', 'HEAD']);
    const before = await a.git(['rev-parse', 'HEAD']);
    const r = await a.run(['doctor']);
    expect(r.json, r.stderr + r.stdout).not.toBeNull();
    expect(r.json.data, r.stdout).not.toBeNull();
    const row = (r.json.data.rows as Row[]).find((row) => row.detail === audit);
    expect(row, r.stdout).toMatchObject({ state });
    expect(row!.fix).toMatch(/npm audit.*pip-audit.*cargo audit/);
    expect(await a.git(['rev-parse', 'HEAD'])).toBe(before);
    expect(await readFile(path, 'utf8')).toBe(stringify(config));
  }
});

test('doctor.protection: GitHub reports both switches, unreadable is unknown, and advice never blocks or writes', async () => {
  const { w, a, cwd, env } = await fresh();
  const fixed = await onboard(a, cwd, env);
  expect(fixed.code, fixed.stderr + fixed.stdout).toBe(0);
  const path = join(cwd, 'adlc.yaml');
  const config = parse(await readFile(path, 'utf8'));
  config.tracker.kind = 'github';
  await writeFile(path, stringify(config));
  await a.commit('GitHub tracker', cwd);
  const scenarios = [
    [
      {
        security_and_analysis: {
          secret_scanning: { status: 'enabled' },
          secret_scanning_push_protection: { status: 'enabled' },
        },
      },
      0,
      'ok',
      'secret scanning: enabled; push protection: enabled',
    ],
    [
      {
        security_and_analysis: {
          secret_scanning: { status: 'disabled' },
          secret_scanning_push_protection: { status: 'enabled' },
        },
      },
      0,
      'warning',
      'secret scanning: disabled; push protection: enabled',
    ],
    [
      {
        security_and_analysis: {
          secret_scanning: { status: 'enabled' },
          secret_scanning_push_protection: { status: 'disabled' },
        },
      },
      0,
      'warning',
      'secret scanning: enabled; push protection: disabled',
    ],
    [{}, 0, 'unknown', 'secret scanning: unknown; push protection: unknown'],
    [
      { security_and_analysis: { secret_scanning: { status: 'enabled' } } },
      0,
      'unknown',
      'secret scanning: enabled; push protection: unknown',
    ],
    ['{bad json', 0, 'unknown', 'secret scanning: unknown; push protection: unknown'],
    [
      {
        security_and_analysis: {
          secret_scanning: { status: true },
          secret_scanning_push_protection: { status: 'enabled' },
        },
      },
      0,
      'unknown',
      'secret scanning: unknown; push protection: enabled',
    ],
    [{}, 1, 'unknown', 'secret scanning: unknown; push protection: unknown'],
  ] as const;
  const before = await a.git(['status', '--porcelain'], cwd);
  for (const [body, code, state, detail] of scenarios) {
    await w.stubs.script('gh', {
      ...(await w.stubs.read('gh')),
      rules: [
        {
          match: ['api', endpoint],
          stdout: typeof body === 'string' ? body : JSON.stringify(body),
          code,
          stderr: code ? 'offline or HTTP 403' : '',
        },
      ],
    });
    const r = await a.run(['doctor'], { at: cwd, env });
    expect(r.code, r.stdout).toBe(0);
    expect((r.json.data.rows as Row[]).find((row) => row.area === 'security')).toMatchObject({
      state,
      detail,
    });
    expect(r.json.data.areas).toContainEqual({
      area: 'security',
      state,
      fix: state === 'ok' ? 'none' : 'manual',
      effort: state === 'ok' ? 'none' : 'minutes',
    });
    expect(await a.git(['status', '--porcelain'], cwd)).toBe(before);
  }
  // An advisory unknown must not mask an unrelated real doctor gap.
  await a.git(['config', '--unset', 'adlc.id'], cwd);
  expect((await a.run(['doctor'], { at: cwd, env })).code).toBe(3);
  const calls = (await w.stubs.calls('gh')).filter(
    (call) => call.argv[0] === 'api' && call.argv[1] === endpoint,
  );
  expect(calls.length).toBeGreaterThanOrEqual(scenarios.length);
  expect(calls.every((call) => call.argv.length === 2)).toBe(true);
});

test('doctor.protection: markdown skips the GitHub security API', async () => {
  const w = await world({
    config: (c) => {
      c.land.ci = ['checks'];
    },
  });
  const r = await w.machines[0]!.run(['doctor']);
  expect(r.json, r.stderr + r.stdout).not.toBeNull();
  expect((r.json.data.rows as Row[]).some((row) => row.area === 'security')).toBe(false);
  expect((await w.stubs.calls('gh')).some((call) => call.argv[1] === endpoint)).toBe(false);
});

test('flakes.rates: rank per-test outcomes across Vitest and JUnit JSON without treating skipped/missing as passes', async () => {
  const dir = await mkdtemp(join(scratch, 'flakes-'));
  try {
    const files = ['vitest.json', 'junit.json', 'vitest-2.json'].map((name) => join(dir, name));
    const vitest = (tests: [string, string][]) => ({
      testResults: [
        {
          name: 'math.test.ts',
          assertionResults: tests.map(([fullName, status]) => ({ fullName, status })),
        },
      ],
    });
    const fixtures = [
      vitest([
        ['mostly red', 'failed'],
        ['sometimes red', 'passed'],
        ['always red', 'failed'],
        ['green', 'passed'],
        ['skipped', 'pending'],
        ['absent later', 'passed'],
      ]),
      {
        testsuites: [
          {
            name: 'math.test.ts',
            testcase: [
              { name: 'mostly red', failure: [{ message: 'no' }] },
              { name: 'sometimes red', error: [{ message: 'no' }] },
              { name: 'always red', failure: [] },
              { name: 'green' },
              { name: 'skipped', skipped: [] },
            ],
          },
        ],
      },
      vitest([
        ['mostly red', 'passed'],
        ['sometimes red', 'passed'],
        ['always red', 'failed'],
        ['green', 'passed'],
        ['skipped', 'skipped'],
      ]),
    ];
    for (let i = 0; i < files.length; i++) await writeFile(files[i]!, JSON.stringify(fixtures[i]));
    const before = await Promise.all(files.map((file) => readFile(file, 'utf8')));
    const invoke = (...args: string[]) =>
      spawnSync(process.execPath, [resolve('examples/flakes/flakes.mjs'), ...args], {
        encoding: 'utf8',
        windowsHide: true,
      });
    const r = invoke(...files);
    expect(r.status, r.stderr).toBe(0);
    const rows = JSON.parse(r.stdout);
    expect(rows.runs).toBe(3);
    expect(rows.tests.map((row: { test: string }) => row.test)).toEqual([
      'mostly red',
      'sometimes red',
      'always red',
      'absent later',
      'green',
      'skipped',
    ]);
    expect(rows.tests[0]).toMatchObject({
      suite: 'math.test.ts',
      passed: 1,
      failed: 2,
      skipped: 0,
      missing: 0,
      flakeRate: 2 / 3,
    });
    expect(rows.tests[1].flakeRate).toBe(1 / 3);
    expect(rows.tests[2]).toMatchObject({ failed: 3, flakeRate: 0, status: 'failing' });
    expect(rows.tests[3]).toMatchObject({ passed: 1, missing: 2, flakeRate: 0 });
    expect(rows.tests[5]).toMatchObject({ passed: 0, failed: 0, skipped: 3, flakeRate: null });
    expect(await Promise.all(files.map((file) => readFile(file, 'utf8')))).toEqual(before);
    expect(invoke().status).toBe(2);
    await writeFile(
      files[0]!,
      JSON.stringify({
        testResults: [{ name: 'x', assertionResults: [{ fullName: 'x', status: 'invented' }] }],
      }),
    );
    const bad = invoke(files[0]!);
    expect([bad.status, bad.stdout]).toEqual([2, '']);
    await writeFile(files[0]!, '{}');
    expect(invoke(files[0]!).status).toBe(2);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
