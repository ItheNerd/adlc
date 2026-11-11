import { expect, test } from 'vite-plus/test';
import { world } from './helpers/machine.js';
import { packedCli } from './helpers/cli.js';
import { exec } from './helpers/stubs.js';
import pkg from '../package.json' with { type: 'json' };

test('spike.packed-bin: installed tarball runs with its bundled dependencies', async () => {
  const bin = await packedCli();
  expect(bin.replaceAll('\\', '/')).toContain('/node_modules/adlc-loop/dist/cli.js');
  const r = await exec([process.execPath, bin, '--version']);
  expect(r.code).toBe(0);
  expect(r.stdout.trim()).toBe(pkg.version);
});

test('spike.expect-absent-push: existing ref rejects even a fast-forward creation', async () => {
  const w = await world(),
    a = w.machines[0]!;
  const args = [
    'push',
    'origin',
    'HEAD:refs/heads/adlc/t-12',
    '--force-with-lease=refs/heads/adlc/t-12:',
  ];
  const before = await a.git(['rev-parse', 'HEAD']);
  expect((await a.exec(['git', ...args])).code).toBe(0);
  await a.git(['commit', '--allow-empty', '-m', 'new head']);
  expect((await a.exec(['git', ...args])).code).toBe(1);
  expect(await a.git(['ls-remote', 'origin', 'adlc/t-12'])).toContain(before);
});
