import { readFile } from 'node:fs/promises';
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
  return {
    key,
    allowed: `human@example.invalid namespaces="git" ${await readFile(key + '.pub', 'utf8')}`,
  };
}
