import { readFile, writeFile, chmod } from 'node:fs/promises';
import { join } from 'node:path';
import { expect } from 'vite-plus/test';
import { proc } from '../../src/proc.js';
import { temp } from './local.js';

export async function keypair(passphrase = '') {
  const dir = await temp('human key with spaces'),
    key = join(dir, 'approval');
  const r = await proc(['ssh-keygen', '-q', '-t', 'ed25519', '-N', passphrase, '-f', key], {
    env: { HOME: dir, USERPROFILE: dir, GIT_CONFIG_GLOBAL: join(dir, '.gitconfig') },
  });
  expect(r.code, r.stderr).toBe(0);
  const askpass = join(dir, 'askpass.sh');
  await writeFile(askpass, `#!/bin/sh\nprintf '%s\\n' '${passphrase.replaceAll("'", "'\\''")}'\n`);
  await chmod(askpass, 0o700);
  return {
    key,
    allowed: `human@example.invalid namespaces="git" ${await readFile(key + '.pub', 'utf8')}`,
    env: {
      SSH_ASKPASS: askpass.replaceAll('\\', '/'),
      SSH_ASKPASS_REQUIRE: 'force',
      DISPLAY: ':0',
    },
  };
}
