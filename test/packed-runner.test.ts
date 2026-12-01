import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import pkg from '../package.json' with { type: 'json' };
import { packedCli, scratch } from './helpers/cli.js';

test('packed-runner.owns-install: npm cannot select an enclosing project', async () => {
  const cli = await packedCli();
  const dir = join(scratch, 'packed');
  expect(JSON.parse(await readFile(join(dir, 'package.json'), 'utf8')).private).toBe(true);
  expect(cli).toBe(join(dir, 'node_modules', pkg.name, 'dist/cli.js'));
  expect(existsSync(cli)).toBe(true);
});
