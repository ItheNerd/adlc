import { readFile } from 'node:fs/promises';
import { parse } from 'yaml';
import { expect, test } from 'vite-plus/test';
import { configSchema } from '../src/config.js';
import { archivePath, imageExtensions, taskBox } from '../src/contracts.js';
import { packedCli } from './helpers/cli.js';
import { exec } from './helpers/stubs.js';

test('docs.command-table-generated: DESIGN flags and exits match the command definitions', async () => {
  const cli = await packedCli();
  const result = await exec([process.execPath, 'scripts/command-docs.mjs', '--check', cli]);
  expect(result.code, result.stdout + result.stderr).toBe(0);
});

test('docs.config-yaml-parses: every config example in DESIGN and README passes configSchema', async () => {
  const base = parse(await readFile('test/fixtures/adlc.yaml', 'utf8'));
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

test('docs.verification-contracts: image formats and narrowed OpenSpec exemptions follow runtime constants', async () => {
  const design = (await readFile('docs/design/DESIGN.md', 'utf8')).replaceAll('\r\n', '\n'),
    verify = await readFile('cards/verify.md', 'utf8'),
    section = (n: number) => design.split(`## ${n}.`)[1]!.split(/\n## /)[0]!,
    formats = `Accepted image extensions: ${imageExtensions.map((ext) => `\`.${ext}\``).join(', ')}.`;
  for (const text of [section(9), verify]) {
    expect(text).toContain(formats);
    expect(text).not.toMatch(/GIF|WebP|24-byte|unseen step has no/i);
  }
  const boxes = ['- [ ]', '- [x]'].filter((box) => new RegExp(taskBox.source).test(box));
  expect(boxes).toHaveLength(2);
  expect(section(9)).toContain(
    `\`plan.tasks\` box flips (${boxes.map((box) => `\`${box}\``).join(' ↔ ')})`,
  );
  expect(verify).toContain(
    `\`plan.tasks\` box flips (${boxes.map((box) => `\`${box}\``).join(' ↔ ')}) under \`openspec/**\``,
  );
  expect(verify).toContain(`byte-identical moves to \`${archivePath}<archive>-<key>/**\``);
  expect(verify).toContain('semantic edits need fresh proof and review');
  expect(section(9)).toContain(
    `byte-identical moves from \`openspec/changes/<key>/**\`\nto \`${archivePath}<archive>-<key>/**\``,
  );
  expect(section(9)).toContain(
    'including semantic edits anywhere under\n`openspec/**`, stale proof and review',
  );
  expect(section(9)).not.toMatch(
    /`openspec\/\*\*` is exempt|container signature|cannot pass unseen/i,
  );
  expect(section(9)).toContain('epoch, at, cmd}');
  expect(section(9)).toContain('never\nthat a GUI step was seen');
  expect(section(7)).toContain('warns only; the card still dispatches the configured role');
  expect(section(7)).toContain('not content hashes');
  expect(section(7)).not.toContain('routes the step to the human');
  expect(section(7)).not.toContain('disagrees with the installed content');
  expect(section(13)).toContain('no own `adlc doctor --ci` PR workflow');
});
