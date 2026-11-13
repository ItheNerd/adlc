import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { writeFileSync } from 'node:fs';
import { main } from '../test/helpers/in-process.ts';

// node --experimental-vm-modules --expose-gc scripts/test-speed-startup.mjs <cli.js> <output.json>
const [file, output = '.spike/startup.json'] = process.argv.slice(2);
const bin = resolve(file),
  cwd = process.cwd(),
  samples = [];
const run = async (mode) => {
  const began = performance.now();
  const result =
    mode === 'packed'
      ? spawnSync(process.execPath, [bin, '--version'], {
          cwd,
          env: process.env,
          encoding: 'utf8',
          windowsHide: true,
        })
      : await main(['--version'], {}, cwd, bin);
  const code = mode === 'packed' ? result.status : result.code;
  if (code !== 0 || !result.stdout.trim()) throw new Error(`${mode}: ${result.stderr}`);
  return { mode, ms: performance.now() - began };
};
for (let i = 0; i < 4; i++) {
  await run('packed');
  await run('vm');
}
global.gc?.();
const before = process.memoryUsage();
for (let i = 0; i < 20; i++)
  for (const mode of i % 2 ? ['vm', 'packed'] : ['packed', 'vm']) samples.push(await run(mode));
const peak = process.memoryUsage();
global.gc?.();
await new Promise((done) => setImmediate(done));
global.gc?.();
const after = process.memoryUsage();
const medians = Object.fromEntries(
  ['packed', 'vm'].map((mode) => [
    mode,
    samples
      .filter((s) => s.mode === mode)
      .map((s) => s.ms)
      .sort((a, b) => a - b)[10],
  ]),
);
const result = { samples, medians, memory: { before, peak, after } };
writeFileSync(output, JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ medians, memory: { before, peak, after } }, null, 2));
