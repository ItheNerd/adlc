import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse } from 'yaml';
import { expect, test } from 'vite-plus/test';
import pkg from '../package.json' with { type: 'json' };
import { world } from './helpers/machine.js';
import { pathKey, pathWithout } from './helpers/stubs.js';

// Only the CLI surface that every milestone keeps (`--version`, usage errors) is used here, so
// these self-tests do not move when commands change.
test.concurrent('infra.world: clones share one origin, each with its own identity', async () => {
  // `fresh`: this test reads the committed machine paths, which a copied world does not own.
  const w = await world({ machines: ['a', 'b', 'box'], fresh: true });
  const [a, b, box] = w.machines;
  expect(w.machines.map((m) => m.id)).toEqual(['a/0001', 'b/0002', 'box/0003']);
  expect(await b!.git(['config', 'adlc.machine'])).toBe('b');
  expect(await box!.git(['config', 'user.email'])).toBe('box@example.invalid');
  const config = parse(await b!.git(['show', 'origin/main:adlc.yaml']));
  expect(config.machines.box).toEqual({
    labels: ['box'],
    ssh: 'box',
    path: box!.cwd.replaceAll('\\', '/'),
  });
  expect(config.requires).toBe(pkg.version);

  // git is the transport: a commit pushed from one machine arrives on another.
  await writeFile(join(a!.cwd, 'src/app.ts'), 'export const greeting = "hello";\n');
  await a!.commit('greet');
  await b!.git(['pull', '--ff-only']);
  expect(await readFile(join(b!.cwd, 'src/app.ts'), 'utf8')).toContain('hello');
  expect(await box!.git(['rev-parse', 'HEAD'])).not.toBe(await a!.git(['rev-parse', 'HEAD']));
});

test.concurrent('infra.world-run: the built CLI returns code, stdout, stderr and json', async () => {
  const w = await world({ machines: ['a', 'b'] });
  const [a, b] = w.machines;
  const version = await a!.run(['--version']);
  expect(version).toMatchObject({ code: 0, killed: false, json: { ok: true, data: pkg.version } });
  const plain = await a!.run(['--version'], { json: false });
  expect(plain).toMatchObject({ code: 0, stdout: `${pkg.version}\n`, json: null });
  const usage = await b!.run(['no-such-command']);
  expect(usage.code).toBe(2);
  expect(usage.json).toMatchObject({ ok: false, code: 2 });
  expect(usage.json.next.cmd.length).toBeGreaterThan(0);

  // The machine env reaches what the CLI would spawn: stubs first on PATH, human by default.
  await a!.exec(['gh', 'auth', 'status'], { env: { ADLC_KEY: 't-1' } });
  const [call] = await w.stubs.calls('gh');
  expect(call!.env).toMatchObject({ ADLC_AGENT: '0', ADLC_STUB_MACHINE: 'a', ADLC_KEY: 't-1' });
  expect(call!.cwd.toLowerCase()).toBe(a!.cwd.toLowerCase());
  // A host with gh installed can still run the "gh is missing" tests.
  const bare = { [pathKey]: await pathWithout(w.dir, ['gh']) };
  await expect(a!.exec(['gh', '--version'], { env: bare })).rejects.toMatchObject({
    code: 'ENOENT',
  });
  expect((await a!.run(['--version'], { env: bare })).code).toBe(0);
});

test.concurrent('infra.world-remote: ssh reaches another machine and its adlc on PATH', async () => {
  const w = await world({ machines: ['laptop', 'box'] });
  const [laptop, box] = w.machines;
  await writeFile(join(laptop!.cwd, 'note.txt'), 'handoff\n');
  await laptop!.commit('note');
  const path = box!.cwd.replaceAll('\\', '/');
  const remote = `cd '${path}' && git fetch origin && git config adlc.id && adlc --version --json && git rev-parse origin/main`;
  const r = await laptop!.exec(['ssh', 'box', '--', remote], { env: { ADLC_AGENT: '1' } });
  expect(r.code).toBe(0);
  const lines = r.stdout.trim().split('\n');
  expect(lines[0]).toBe('box/0002');
  expect(JSON.parse(lines[1]!)).toMatchObject({ ok: true, data: pkg.version });
  expect(lines[2]).toBe(await laptop!.git(['rev-parse', 'HEAD']));
  const [call] = await w.stubs.calls('ssh');
  expect(call!.env.ADLC_STUB_MACHINE).toBe('laptop');

  // The merged PR is visible to every clone: gh acts on the shared origin.
  await laptop!.git(['switch', '-c', 'adlc/t-1']);
  await writeFile(join(laptop!.cwd, 'note.txt'), 'landed\n');
  await laptop!.commit('land');
  const head = await laptop!.git(['rev-parse', 'HEAD']);
  await laptop!.exec(['gh', 'pr', 'create', '--head', 'adlc/t-1', '--title', 'T-1', '--body', 'b']);
  const merge = await box!.exec([
    'gh',
    'pr',
    'merge',
    '1',
    '--squash',
    '--match-head-commit',
    head,
  ]);
  expect(merge.code).toBe(0);
  await box!.git(['pull', '--ff-only']);
  expect(await readFile(join(box!.cwd, 'note.txt'), 'utf8')).toBe('landed\n');
});

test.concurrent('infra.world-kill: runUntil stops at a named point, or reports none was reached', async () => {
  const w = await world({ wrap: ['git'] });
  const [a] = w.machines;
  // No current command reaches gh, so the point is never hit and the run completes normally.
  await w.stubs.script('gh', { rules: [{ match: ['pr'], hang: 'before-pr' }] });
  const clean = await a!.runUntil('before-pr', ['--version']);
  expect(clean).toMatchObject({ killed: false, code: 0, json: { data: pkg.version } });
  // Every git call of the CLI goes through the wrapper, so any git step can be a kill point.
  await w.stubs.script('git', { rules: [{ match: ['*'], hang: 'first-git' }] });
  const killed = await a!.runUntil('first-git', ['status']);
  expect(killed.killed).toBe(true);
  expect(killed.json).toBeNull();
  expect(w.stubs.hung('first-git')).toBe(false);
  await w.stubs.script('git', {});
  const after = await a!.run(['--version']);
  expect(after.code).toBe(0);
  expect((await w.stubs.calls('git')).length).toBeGreaterThan(0);
});
