import { expect } from 'vite-plus/test';
import { proc } from '../../src/proc.js';
import { packedCli } from './cli.js';
import type { Machine } from './machine.js';

// Measure child close directly: the kill-point runner adds a 15 ms polling tail.
export async function hookTimings(machine: Machine, event: string, payload: object) {
  const bin = await packedCli(),
    run = () =>
      proc([process.execPath, bin, 'hook', event], {
        cwd: machine.cwd,
        env: machine.env,
        input: JSON.stringify(payload),
      });
  expect((await run()).code).toBe(0);
  const timings = [];
  for (let i = 0; i < 20; i++) {
    const start = performance.now(),
      result = await run();
    expect(result.code, result.stderr).toBe(0);
    timings.push(performance.now() - start);
  }
  process.stdout.write(`${event} warm no-match ms: ${JSON.stringify(timings.map(Math.round))}\n`);
  return timings.sort((a, b) => a - b)[10]!;
}
