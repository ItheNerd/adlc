import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
const scratch = process.env.ADLC_TEST_TMPDIR ?? tmpdir();
import { join, resolve } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { proc } from '../src/proc.js';
import { pathKey } from './helpers/stubs.js';
test('latency.derives-verify-to-ci-from-facts', async () => {
  const dir = await mkdtemp(join(scratch, 'adlc-latency-'));
  const facts = {
    data: {
      facts: [
        {
          key: 't-1',
          pr: 1,
          gates: { gather: { at: '2026-01-01T00:00:00Z' }, verify: { at: '2026-01-01T00:01:00Z' } },
        },
        { key: 't-2', pr: null, gates: {} },
        { key: 't-3', pr: 3, gates: { verify: { at: '2026-01-01T00:01:00Z' } } },
        { key: 't-4', pr: 4, gates: { verify: { at: '2026-01-01T00:01:00Z' } } },
      ],
    },
  };
  await writeFile(join(dir, 'facts.json'), JSON.stringify(facts));
  await writeFile(
    join(dir, 'checks.json'),
    JSON.stringify({
      1: [
        {
          state: 'IN_PROGRESS',
          startedAt: '2026-01-01T00:00:00Z',
          completedAt: '0001-01-01T00:00:00Z',
        },
        { startedAt: '2026-01-01T00:01:10Z', completedAt: '2026-01-01T00:01:30Z' },
        { startedAt: '', completedAt: '' },
      ],
      3: [{ startedAt: '2026-01-01T00:00:50Z', completedAt: '2026-01-01T00:01:20Z' }],
    }),
  );
  const r = await proc(
    [
      process.execPath,
      resolve('examples/latency/latency.mjs'),
      '--facts',
      join(dir, 'facts.json'),
      '--checks',
      join(dir, 'checks.json'),
    ],
    { env: { [pathKey]: '' } },
  );
  expect(r.code, r.stderr).toBe(0);
  expect(JSON.parse(r.stdout)).toEqual([
    {
      key: 't-1',
      verify_to_ci_ms: 10000,
      ci_runtime_ms: 20000,
      skew: false,
      stage_ms: { verify: 60000 },
    },
    { key: 't-3', verify_to_ci_ms: 0, ci_runtime_ms: 30000, skew: true, stage_ms: {} },
  ]);
});
