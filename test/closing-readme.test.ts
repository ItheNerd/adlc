import { chmod, readFile, rename, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from 'vite-plus/test';
import { fresh, put } from './helpers/fresh.js';
import { packedCli } from './helpers/cli.js';
import { terminalArgs } from './helpers/terminal.js';
import { posixShell, launcher } from './helpers/stubs.js';
import { green } from './m4-ready.js';

test(
  'readme.quickstart-literal-windows: the published shell blocks end with successful cleanup',
  { timeout: 360_000 },
  async () => {
    const { a, w, cwd, env } = await fresh({ test: 'node --test' }),
      app = join(dirname(cwd), 'app');
    await rename(cwd, app);
    await put(app, {
      'src/greeting.mjs': 'export const greeting = "hi";\n',
      'test/greeting.test.mjs':
        'import test from "node:test"; import assert from "node:assert/strict"; import {greeting} from "../src/greeting.mjs"; test("greeting",()=>assert.equal(greeting,"hi"));\n',
    });
    for (const args of [
      ['add', '-A'],
      ['commit', '-qm', 'First'],
      ['push', '-u', 'origin', 'main'],
    ])
      await a.git(args, app);
    await w.stubs.script('gh', {
      ...(await w.stubs.read('gh')),
      ...green,
      origin: `${cwd}.git`.replaceAll('\\', '/'),
    });
    await launcher(w.stubs.bin, 'adlc', [
      process.execPath,
      ...terminalArgs(['approve']),
      await packedCli(),
    ]);
    const readme = await readFile('README.md', 'utf8'),
      quickstart = readme.split('### 2. Set up a repository')[1]!.split('## Adoption order')[0]!,
      blocks = [...quickstart.matchAll(/```sh\n([\s\S]*?)\n```/g)].map((m) => m[1]);
    expect(blocks.length).toBe(6);
    // Expected publish/approval stops retain their real exit codes; all other shell failures stop.
    // A Brief now signs both the authority record and the Brief; supply each real SSH prompt.
    const askpass = join(w.dir, 'readme-askpass.sh');
    await writeFile(askpass, "#!/bin/sh\nprintf '%s\\n' readme-test-passphrase\n");
    await chmod(askpass, 0o700);
    const script = `set -e
adlc() {
  command adlc "$@" && code=0 || code=$?
  case "$code" in 0|4) return 0 ;; 3) test "$1" = init ;; *) return "$code" ;; esac
}
${blocks.join('\n').replace('ssh-keygen -t', 'ssh-keygen -N readme-test-passphrase -t')}
adlc status --json
`;
    const file = join(w.dir, 'readme.sh');
    await writeFile(file, script);
    const ran = await a.exec([await posixShell(), file], {
      at: app,
      env: {
        ...env,
        SSH_ASKPASS: askpass.replaceAll('\\', '/'),
        SSH_ASKPASS_REQUIRE: 'force',
        DISPLAY: ':0',
      },
      timeoutMs: 300_000,
    });
    expect(ran.killed, ran.stdout + ran.stderr).toBe(false);
    expect(ran.code, ran.stdout + ran.stderr).toBe(0);
    expect(existsSync(join(w.dir, 'app.wt/t-1'))).toBe(false);
    expect(ran.stdout).toContain('"state":"done"');
  },
);

test('json.internal-error-envelope: an unexpected handler error retains JSON and NEXT', async () => {
  const { a, w, cwd, env } = await fresh(),
    preload = join(w.dir, 'throw.mjs');
  await writeFile(
    preload,
    `import fs from 'node:fs'; import {syncBuiltinESMExports} from 'node:module';
const write = fs.promises.writeFile;
fs.promises.writeFile = (...args) => { if (String(args[0]).endsWith('adlc.yaml')) throw new Error('injected handler error'); return write(...args); };
syncBuiltinESMExports();`,
  );
  const r = await a.run(['init', '--yes'], {
    at: cwd,
    env: { ...env, NODE_OPTIONS: `--import=${pathToFileURL(preload).href}` },
  });
  expect(r.code, r.stdout + r.stderr).toBe(1);
  expect(r.json).toMatchObject({
    ok: false,
    code: 1,
    next: { cmd: 'adlc status' },
    problems: [{ msg: 'injected handler error' }],
  });
});
