import { readFile } from 'node:fs/promises';
import { parse } from 'yaml';
import { expect, test } from 'vite-plus/test';
import { configSchema } from '../src/config.js';
import { packedCli } from './helpers/cli.js';
import { exec } from './helpers/stubs.js';

test('docs.command-table-generated: DESIGN flags and exits match the command definitions', async () => {
  const cli = await packedCli();
  const result = await exec([process.execPath, 'scripts/command-docs.mjs', '--check', cli]);
  expect(result.code, result.stdout + result.stderr).toBe(0);
});

test('docs.config-yaml-parses: every config example in DESIGN and README passes configSchema', async () => {
  const base = parse(await readFile('adlc.yaml', 'utf8'));
  let checked = 0;
  for (const path of ['docs/design/DESIGN.md', 'README.md']) {
    const text = (await readFile(path, 'utf8')).replaceAll('\r\n', '\n');
    for (const [, yaml] of text.matchAll(/```yaml\n([\s\S]*?)\n```/g)) {
      // DESIGN also shows a session and a ticket with YAML frontmatter, not adlc.yaml.
      if (yaml!.startsWith('---\n')) continue;
      const raw = parse(yaml!);
      const full = raw.version === undefined ? { ...base, ...raw } : raw;
      expect(configSchema.safeParse(full).success, `${path}: ${yaml}`).toBe(true);
      checked++;
    }
  }
  expect(checked).toBeGreaterThanOrEqual(3);
});
