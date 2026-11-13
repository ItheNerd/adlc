import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { stringify, parse } from 'yaml';
import { expect, test } from 'vite-plus/test';
import { proc } from '../src/proc.js';
import { repo } from './helpers/repo.js';
import { packedCli } from './helpers/cli.js';
test('wave.two-sessions-stop-only-affected / wave.resume-from-published-state', async () => {
  const r = await repo();
  const file = join(r.cwd, 'adlc.yaml'),
    config = parse(await readFile(file, 'utf8'));
  config.concurrency.gate = [
    process.execPath,
    '-e',
    'process.exit(process.argv[1] === "t-1" ? 10 : 0)',
    '{key}',
  ];
  await writeFile(file, stringify(config));
  await r.commit(r.cwd);
  for (const name of ['a', 'b']) {
    const made = await r.run([
      'ticket',
      'new',
      name,
      '--size',
      'xs',
      '--files',
      `src/${name}/**`,
      '--body',
      '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- Works',
    ]);
    expect(made.code).toBe(0);
  }
  const run = async () =>
    proc([process.execPath, resolve('examples/wave/wave.mjs'), '--cap', '2', '--once'], {
      cwd: r.cwd,
      env: { ADLC_CLI: await packedCli() },
    });
  const first = await run();
  expect(first.code, first.stderr).toBe(0);
  expect(first.stdout).toContain('t-1 parked');
  expect(first.stdout).toContain('t-2 office-hours');
  expect((await r.run(['status', 't-2', '--sync'])).data.rows[0].holder).toBeTruthy();
  config.concurrency.gate = [];
  await writeFile(file, stringify(config));
  await r.commit(r.cwd);
  const resumed = await run();
  expect(resumed.code, resumed.stderr).toBe(0);
  expect(resumed.stdout).toContain('t-1 office-hours');
  expect(
    (await r.run(['status', '--sync'])).data.rows.every((row: { holder: string }) => !!row.holder),
  ).toBe(true);
});
