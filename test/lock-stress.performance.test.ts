import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { expect, test } from 'vite-plus/test';
import { lock, type Git } from '../src/git.js';

// Moved unchanged from mutation-unit.test.ts (ADR 0017). The file name puts it in the `timed`
// project: once, alone, after the parallel files, where 1,600 lock waiters compete only with
// each other.
// docs/reviews/mutation-defects.md D2: waiters that evicted the same stale lock could both hold it
// (two holders in 27 of 260 rounds). A stress test: one round proves nothing, 200 do.
test('lock.stale-eviction-keeps-one-holder', async () => {
  const rounds = 200;
  let broken = 0;
  for (let round = 0; round < rounds; round++) {
    const common = mkdtempSync(join(process.env.ADLC_TEST_TMPDIR ?? tmpdir(), 'adlc-race-'));
    await lock({ common } as Git, 'warm', async () => {});
    // A holder that crashed: a complete token whose process is gone.
    writeFileSync(join(common, 'adlc/lock/k'), '4999999 0123456789abcdef');
    let live = 0,
      peak = 0,
      ran = 0;
    const hold = async () => {
      peak = Math.max(peak, ++live);
      await sleep(2);
      live--;
      ran++;
    };
    await Promise.all(Array.from({ length: 8 }, () => lock({ common } as Git, 'k', hold)));
    // Every waiter ran, one at a time, and nothing is left behind: no lock, grave or candidate.
    if (peak !== 1 || ran !== 8 || readdirSync(join(common, 'adlc/lock')).length) broken++;
  }
  expect(`${broken} of ${rounds} rounds broken`).toBe(`0 of ${rounds} rounds broken`);
}, 300_000);
