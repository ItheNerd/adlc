import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import spawn from 'cross-spawn';

const root = resolve(import.meta.dirname, '..');
const temp = mkdtempSync(join(process.env.ADLC_TEST_TMPDIR ?? tmpdir(), 'adlc-packed-'));
try {
  writeFileSync(join(temp, 'package.json'), '{"private":true}\n');
  const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  // As after `npm i -g`: the installed bin is on PATH, where the git pre-commit fallback finds it.
  const pathKey = Object.keys(process.env).find((key) => key.toUpperCase() === 'PATH') ?? 'PATH';
  const env = {
    ...process.env,
    [pathKey]: join(temp, 'node_modules', '.bin') + delimiter + process.env[pathKey],
  };
  function run(argv, cwd, codes = [0]) {
    console.log(`> ${argv.join(' ')}`);
    const result = spawn.sync(argv[0], argv.slice(1), { cwd, encoding: 'utf8', env });
    assert.ifError(result.error);
    process.stdout.write(result.stdout);
    process.stderr.write(result.stderr);
    assert.ok(codes.includes(result.status), `exit ${result.status}`);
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
  const bin = join(
    temp,
    'node_modules',
    '.bin',
    process.platform === 'win32' ? 'adlc.cmd' : 'adlc',
  );
  assert.ok(
    readFileSync(join(installed, packed.bin.adlc), 'utf8').startsWith('#!/usr/bin/env node\n'),
  );
  assert.equal(run([bin, '--version'], temp).trim(), manifest.version);
  assert.match(run([bin, '--help'], temp), /Usage: adlc/);
  console.log('PASS packed-bin: installed bin, LF shebang, zero install-time dependencies');

  // DESIGN §12 smoke.packed-bin: the installed CLI on a repository it has never seen.
  const origin = join(temp, 'origin.git'),
    app = join(temp, 'app'),
    git = (...args) => run(['git', ...args], app);
  mkdirSync(app);
  run(['git', 'init', '--bare', '--initial-branch=main', origin], temp);
  git('init', '--initial-branch=main');
  git('remote', 'add', 'origin', origin);
  git('config', 'user.name', 'Smoke');
  git('config', 'user.email', 'smoke@example.invalid');
  writeFileSync(join(app, 'package.json'), '{ "scripts": { "test": "node -e \\"\\"" } }\n');
  // The first init drafts the config and asks for it to be published (exit 3).
  run([bin, 'init', '--yes'], app, [3]);
  git('add', '-A');
  git('commit', '-m', 'Configure ADLC');
  git('push', '-u', 'origin', 'HEAD');
  // Hosted checks skip for this local origin; other readiness checks can need host tools.
  run([bin, 'doctor', '--fix'], app, [0, 3, 7]);
  const stopped = JSON.parse(run([bin, 'start', 't-1', '--json'], app, [3]));
  assert.equal(stopped.problems[0].id, 'ci.approval');
  assert.match(stopped.next.cmd, /ssh-keygen -t ed25519/);
  // Installation smoke uses explicit accident mode; the README test exercises signing.
  const config = join(app, 'adlc.yaml');
  assert.match(readFileSync(config, 'utf8'), /unsigned: false/);
  writeFileSync(config, readFileSync(config, 'utf8').replace('unsigned: false', 'unsigned: true'));
  git('add', 'adlc.yaml');
  git('commit', '-m', 'Explicit unsigned smoke fixture');
  git('push', 'origin', 'HEAD');
  const body =
    '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- unit: it works\n';
  assert.match(
    // Through node: a .cmd shim cuts an argument at its first newline.
    run(
      [
        process.execPath,
        join(installed, packed.bin.adlc),
        'ticket',
        'new',
        'First change',
        '--size',
        'xs',
        '--body',
        body,
      ],
      app,
    ),
    /^t-1\n/,
  );
  run([bin, 'start', 't-1'], app);
  const next = run([bin, 'next'], join(temp, 'app.wt', 't-1'));
  assert.equal(
    next,
    't-1 office-hours running\nNEXT: adlc next t-1 --card  # office-hours: submit with adlc advance t-1\n',
  );
  console.log('PASS smoke: init --yes, ticket new, start, next on a fresh repository');
} finally {
  rmSync(temp, { recursive: true, force: true, maxRetries: 5 });
}
