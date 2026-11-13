// Test-only process accounting; inherited by the CLI and its Node stubs when explicitly enabled.
import cp from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { appendFileSync } from 'node:fs';

if (process.env.ADLC_SPIKE_SPAWNS) {
  const file = process.env.ADLC_SPIKE_SPAWNS;
  const record = (row) => appendFileSync(file, JSON.stringify({ pid: process.pid, ...row }) + '\n');
  record({ event: 'node', argv: process.argv, at: Date.now() });
  const original = cp.spawn;
  cp.spawn = function (...args) {
    const began = performance.now();
    const child = original.apply(this, args);
    record({
      event: 'spawn',
      child: child.pid,
      argv: args.slice(0, 2),
      at: Date.now(),
      trace: args[2]?.env?.GIT_TRACE2_EVENT,
    });
    child.once('close', (code) =>
      record({ event: 'close', child: child.pid, code, ms: performance.now() - began }),
    );
    return child;
  };
  syncBuiltinESMExports();
}
