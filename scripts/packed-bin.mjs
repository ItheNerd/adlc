import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import spawn from 'cross-spawn';

const root = resolve(import.meta.dirname, '..');
const temp = mkdtempSync(join(process.env.ADLC_TEST_TMPDIR ?? tmpdir(), 'adlc-packed-'));
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
function run(argv, cwd) {
  console.log(`> ${argv.join(' ')}`);
  const result = spawn.sync(argv[0], argv.slice(1), { cwd, encoding: 'utf8' });
  assert.ifError(result.error);
  process.stdout.write(result.stdout);
  process.stderr.write(result.stderr);
  assert.equal(result.status, 0);
  return result.stdout;
}

run(['npm', 'pack', '--pack-destination', temp], root);
const tarball = join(
  temp,
  readdirSync(temp).find((file) => file.endsWith('.tgz')),
);
run(
  [
    'npm',
    'install',
    '--offline',
    '--omit=dev',
    '--ignore-scripts',
    '--no-audit',
    '--no-fund',
    tarball,
  ],
  temp,
);
const installed = join(temp, 'node_modules', manifest.name);
const packed = JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8'));
for (const key of ['dependencies', 'optionalDependencies', 'peerDependencies']) {
  assert.equal(Object.keys(packed[key] ?? {}).length, 0, key);
}
assert.deepEqual(
  readdirSync(join(temp, 'node_modules')).filter((name) => !name.startsWith('.')),
  [manifest.name],
);
const bin = join(temp, 'node_modules', '.bin', process.platform === 'win32' ? 'adlc.cmd' : 'adlc');
assert.ok(
  readFileSync(join(installed, packed.bin.adlc), 'utf8').startsWith('#!/usr/bin/env node\n'),
);
assert.equal(run([bin, '--version'], temp).trim(), manifest.version);
assert.match(run([bin, '--help'], temp), /Usage: adlc/);
console.log('PASS packed-bin: installed bin, LF shebang, zero install-time dependencies');
console.log(`Retained smoke directory: ${temp}`);
