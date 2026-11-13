import { expect, test } from 'vite-plus/test';
import { packedCli } from './helpers/cli.js';
import { main } from './helpers/in-process.js';
import pkg from '../package.json' with { type: 'json' };
import { localRepo, temp } from './helpers/local.js';
import { exec } from './helpers/stubs.js';

test('infra.in-process: serial and concurrent calls isolate module state, output, env and exit', async () => {
  const bin = await packedCli();
  const before = {
    argv: process.argv,
    env: { ...process.env },
    cwd: process.cwd(),
    exit: process.exitCode,
  };
  const run = (args: string[], env = {}) => main(args, env, before.cwd, bin);
  const bad = await run(['unknown', '--json']);
  expect([bad.code, JSON.parse(bad.stdout).problems[0].id]).toEqual([2, 'usage.command']);
  const good = await run(['--version']);
  expect(good).toEqual({ code: 0, stdout: `${pkg.version}\n`, stderr: '', killed: false });
  const flags = ['status', '--unknown-flag', '--json'];
  const native = await exec([process.execPath, bin, ...flags], { cwd: before.cwd });
  expect(await run(flags)).toEqual(native);
  const results = await Promise.all([
    run(['--version', '--json'], { ADLC_AGENT: '1' }),
    run(['--version'], { ADLC_AGENT: '0' }),
    run(['unknown', '--json']),
  ]);
  expect(results.map((r) => r.code)).toEqual([0, 0, 2]);
  expect(JSON.parse(results[0]!.stdout).data).toBe(pkg.version);
  expect(results[1]!.stdout).toBe(`${pkg.version}\n`);
  expect(JSON.parse(results[2]!.stdout).data).toBeNull();
  expect({
    argv: process.argv,
    env: { ...process.env },
    cwd: process.cwd(),
    exit: process.exitCode,
  }).toEqual(before);
});

test('infra.in-process: overlapping calls use their own cwd and agent authority', async () => {
  const before = process.cwd();
  const bin = await packedCli(),
    r = await localRepo((config) => {
      config.verify = {
        checks: {
          unit: {
            run: [process.execPath, '-e', 'process.stderr.write(process.cwd())'],
            timeout: 10,
            machines: [],
          },
        },
        profiles: { code: ['unit'] },
        rules: [],
        fallback: 'code',
        on_edit: [],
      };
    }),
    outside = await temp('outside');
  const results = await Promise.all([
    main(['drop', 't-1', '--json'], { ADLC_AGENT: '1' }, r.root, bin),
    main(['status', '--json'], { ADLC_AGENT: '0' }, r.root, bin),
    main(['status', '--json'], { ADLC_AGENT: '0' }, outside, bin),
  ]);
  expect(results.map((r) => r.code)).toEqual([8, 0, 3]);
  expect(JSON.parse(results[0]!.stdout).problems[0].id).toBe('drop.human');
  expect(JSON.parse(results[1]!.stdout).data.rows).toEqual([]);
  expect(JSON.parse(results[2]!.stdout).problems[0].id).toBe('git.repository');
  expect(process.cwd()).toBe(before);
  const native = await exec([process.execPath, bin, 'hook', 'ci'], { cwd: r.root });
  expect(native).toEqual({ code: 0, stdout: '', stderr: r.root, killed: false });
  const checked = await main(['hook', 'ci'], {}, r.root, bin);
  expect(checked).toEqual({ code: 0, stdout: '', stderr: r.root, killed: false });
  expect(process.cwd()).toBe(before);
});
