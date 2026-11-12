import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Help is composed from the owners' Command definitions and the CLI's exit metadata.
const cli = resolve(process.argv[3] ?? 'dist/cli.js');
const help = (...args) =>
  JSON.parse(
    execFileSync(process.execPath, [cli, ...args, '--help', '--json'], { encoding: 'utf8' }),
  ).data;
const names = [...help().matchAll(/^  ([a-z-]+)\s/gm)].map((m) => m[1]);
const cell = (text) => text.replaceAll('|', '\\|').replaceAll('\n', ' ');
const rows = names.map((name) => {
  const [synopsis, purpose, flags, exits] = help(name).split('\n');
  const codes = [...new Set([...exits.match(/\b[0-8](?= )/g), '1'])]
    .sort((a, b) => Number(a) - Number(b))
    .join(',');
  return `| \`${name}\` | \`${cell(synopsis)}\` | ${cell(flags.slice(7))} | ${cell(purpose)} | ${codes} |`;
});
const start = '<!-- BEGIN GENERATED COMMANDS -->',
  end = '<!-- END GENERATED COMMANDS -->';
const table = [
  start,
  '| Command | Synopsis | Flags | Purpose | Exits |',
  '|---|---|---|---|---|',
  ...rows,
  end,
].join('\n');
const path = 'docs/design/DESIGN.md',
  before = readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
const after = before.replace(new RegExp(`${start}[\\s\\S]*?${end}`), table);
if (!before.includes(start)) throw new Error('Missing command table markers');
if (process.argv[2] === '--check') {
  if (after !== before) {
    console.error('DESIGN command table drift: node scripts/command-docs.mjs');
    process.exitCode = 1;
  }
} else writeFileSync(path, after);
