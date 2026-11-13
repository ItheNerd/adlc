import { expect, test } from 'vite-plus/test';
import { proc } from '../src/proc.js';
const run = (...args: string[]) =>
  proc([process.execPath, 'examples/payback/payback.mjs', ...args]);
test('payback.edges-at-3-and-12-months', async () => {
  for (const [cost, verdict] of [
    ['300', 'build'],
    ['301', 'smallest-slice'],
    ['1200', 'smallest-slice'],
    ['1201', "don't-build"],
  ]) {
    const r = await run(
      '--build-days',
      '1',
      '--day-rate',
      cost,
      '--revenue-per-month',
      '100',
      '--confidence',
      'measured',
    );
    expect(r.code, r.stderr).toBe(0);
    expect(JSON.parse(r.stdout).verdict).toBe(verdict);
  }
  expect(JSON.parse((await run('--build-days', '1', '--day-rate', '10')).stdout).verdict).toBe(
    "don't-build: no monthly value",
  );
});
test('payback.weights-confidence', async () => {
  for (const [confidence, months] of [
    ['measured', '2'],
    ['estimated', '4'],
    ['guessed', '10'],
  ]) {
    const r = await run(
      '--build-days',
      '1',
      '--day-rate',
      '200',
      '--hours-per-month',
      '2',
      '--people',
      '2',
      '--hourly-rate',
      '25',
      '--confidence',
      confidence,
    );
    expect(JSON.parse(r.stdout).months).toBe(months);
  }
  expect(JSON.parse((await run('--confidence', 'unknown')).stdout).verdict).toBe('find-out-first');
  expect((await run('--day-rate', '-1')).code).toBe(2);
  expect((await run('--help')).stdout).toContain('--build-days');
});
