import { mkdir, mkdtemp, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
const scratch = process.env.ADLC_TEST_TMPDIR ?? tmpdir();
import { join, resolve } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { proc } from '../src/proc.js';
test('usage.provider-record-check: pause, healthy and stale snapshots', async () => {
  const dir = await mkdtemp(join(scratch, 'adlc-usage-')),
    file = join(dir, 'usage.json');
  const run = (args: string[], input?: string) =>
    proc([process.execPath, resolve('examples/usage/usage.mjs'), ...args, '--file', file], {
      input,
    });
  expect((await run(['check'])).code).toBe(3);
  expect((await run(['record'], '{"used_percent":95,"resets_at":1794528000}')).code).toBe(0);
  const pause = await run(['check', '--threshold', '90']);
  expect(pause.code).toBe(10);
  expect(JSON.parse(pause.stdout)).toEqual({ state: 'pause', resets_at: 1794528000 });
  expect((await run(['check', '--threshold', '99'])).code).toBe(0);
  await writeFile(file, '{"used_percent":5,"recorded_at":0}');
  expect((await run(['check', '--max-age', '1'])).code).toBe(3);
  expect((await run(['record'], '{"used_percent":101}')).code).toBe(3);
});

test('usage.failed-rename-cleans-scratch: a failed publication removes its temporary file', async () => {
  const dir = await mkdtemp(join(scratch, 'usage-failure-'));
  const file = join(dir, 'usage.json');
  await mkdir(file);
  const result = await proc(
    [process.execPath, resolve('examples/usage/usage.mjs'), 'record', '--file', file],
    {
      input: '{"used_percent":5}',
    },
  );
  expect(result.code).toBe(3);
  expect(await readdir(dir)).toEqual(['usage.json']);
});
