// `openspec` stub: `validate <change> [--strict] [--json]` and `archive <change> --yes`, acting on
// openspec/changes/ in cwd. JSON shape and exit codes follow the 1.17.0 run recorded in ADR 0001.
// openspec.json may hold { invalid: { <change>: "<issue message>" } } to make a change fail.
import fs from 'node:fs';
import path from 'node:path';
import { fail, load, run } from './core.mjs';

await run((argv) => {
  const [verb, ...rest] = argv;
  const id = rest.find((a) => !a.startsWith('-'));
  const has = (...names) => rest.some((a) => names.includes(a));
  const changes = path.resolve('openspec/changes');
  if (verb === '--version' || verb === 'version') return { stdout: '1.17.0\n' };
  if (verb === 'validate' && id) {
    if (!fs.existsSync(path.join(changes, id)))
      throw fail(`Unknown item '${id}'. Run 'openspec list' to see changes and specs.`);
    const message = load().invalid?.[id];
    const valid = message === undefined;
    const issues = valid ? [] : [{ level: 'ERROR', path: 'proposal.md', message }];
    const totals = { items: 1, passed: Number(valid), failed: Number(!valid) };
    const report = {
      items: [{ id, type: 'change', valid, issues, durationMs: 1 }],
      summary: { totals, byType: { change: totals } },
      version: '1.0',
      root: { path: process.cwd(), source: 'nearest' },
    };
    return {
      stdout: has('--json')
        ? JSON.stringify(report, null, 2) + '\n'
        : `Change '${id}' is ${valid ? 'valid' : `invalid: ${message}`}\n`,
      code: valid ? 0 : 1,
    };
  }
  if (verb === 'archive' && id) {
    if (!has('-y', '--yes')) throw fail('stub openspec: archive needs --yes when not interactive');
    const from = path.join(changes, id);
    const to = path.join(changes, 'archive', `${new Date().toISOString().slice(0, 10)}-${id}`);
    if (!fs.existsSync(from)) throw fail(`Change '${id}' not found.`);
    if (fs.existsSync(to)) throw fail(`Archive '${path.basename(to)}' already exists.`);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.renameSync(from, to);
    return { stdout: `Change '${id}' archived as '${path.basename(to)}'.\n` };
  }
  return undefined;
});
