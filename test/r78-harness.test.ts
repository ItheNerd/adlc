import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from 'vite-plus/test';
import config from '../vite.config.js';
import { proc } from '../src/proc.js';
import { checkPassed } from './helpers/baseline.js';

test('baseline.real-report: deliberately skipped and empty cited tests fail', async () => {
  const dir = join(process.env.ADLC_TEST_TMPDIR!, 'baseline-reproduction');
  await mkdir(dir);
  const file = join(dir, 'evidence.test.mjs');
  const api = pathToFileURL(resolve('node_modules/vitest/dist/index.js')).href;
  await writeFile(
    file,
    `import { test, expect } from ${JSON.stringify(api)};
    test.runIf(false)('deliberately skipped', () => expect(true).toBe(true));
    test.runIf(true)('conditional run', () => expect(true).toBe(true));
    test.skipIf(false)('conditional skip', () => expect(true).toBe(true));
    test.todo('declared todo');
    test('empty cited test', () => {});
    test('positive control', () => expect(true).toBe(true));
  `,
  );
  const childConfig = join(dir, 'vite.config.mjs');
  await writeFile(
    childConfig,
    `export default { test: {
    include: ['evidence.test.mjs'], maxWorkers: 1,
    expect: ${JSON.stringify(config.test!.expect)}
  } };`,
  );
  const report = join(dir, 'report.json');
  const result = await proc([
    process.execPath,
    resolve('node_modules/vite-plus/bin/vp'),
    'test',
    'run',
    '--root',
    dir,
    '--config',
    childConfig,
    '--reporter=json',
    `--outputFile=${report}`,
  ]);
  expect(result.code, result.stdout + result.stderr).toBe(1);
  const json = JSON.parse(await readFile(report, 'utf8'));
  for (const title of [
    'deliberately skipped',
    'conditional run',
    'conditional skip',
    'declared todo',
    'empty cited test',
  ])
    expect(() =>
      checkPassed([{ id: 'B5', status: 'met', evidence: { tests: [title] } }], json),
    ).toThrow(/B5: cited test did not pass/);
  expect(() =>
    checkPassed([{ id: 'B5', status: 'met', evidence: { tests: ['positive control'] } }], json),
  ).not.toThrow();
});

test('scratch.teardown-guard: a child run cannot leave a new adlc entry', async () => {
  const dir = join(process.env.ADLC_TEST_TMPDIR!, 'leak-reproduction');
  const osTemp = join(dir, 'os-temp');
  await mkdir(osTemp, { recursive: true });
  const api = pathToFileURL(resolve('node_modules/vitest/dist/index.js')).href;
  await writeFile(
    join(dir, 'leak.test.mjs'),
    `
    import { test, expect } from ${JSON.stringify(api)};
    import { mkdirSync } from 'node:fs';
    import { join } from 'node:path';
    test('leaks after passing', () => {
      mkdirSync(join(process.env.ADLC_TEST_OS_TMPDIR, 'adlc-leaked'));
      expect(true).toBe(true);
    });
  `,
  );
  const childConfig = join(dir, 'vite.config.mjs');
  await writeFile(
    childConfig,
    `export default { test: {
    include: ['leak.test.mjs'], maxWorkers: 1,
    globalSetup: [${JSON.stringify(resolve('test/helpers/global.ts'))}]
  } };`,
  );
  const result = await proc(
    [
      process.execPath,
      resolve('node_modules/vite-plus/bin/vp'),
      'test',
      'run',
      '--root',
      dir,
      '--config',
      childConfig,
    ],
    {
      env: { ADLC_TEST_TMPDIR: dir, ADLC_TEST_OS_TMPDIR: osTemp },
    },
  );
  expect(result.code).toBe(1);
  expect(result.stdout + result.stderr).toContain('OS temp leaks: adlc-leaked');
});
