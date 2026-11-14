import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { adlc, createTickets } from '../import/tickets.mjs';

try {
  const { values: v } = parseArgs({
    options: {
      file: { type: 'string' },
      'minor-only': { type: 'boolean' },
      help: { type: 'boolean' },
    },
  });
  if (v.help)
    process.stdout.write(
      'node examples/maintenance/outdated.mjs --file outdated.json [--minor-only]\nReads npm outdated --json objects or workspace arrays. Minor-only accepts stable same-major updates; 0.x stays within the same minor.\n',
    );
  else {
    if (!v.file) throw new Error('Supply --file outdated.json');
    const raw = JSON.parse(readFileSync(v.file, 'utf8').replace(/^\uFEFF/, ''));
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.error)
      throw new Error('Expected npm outdated JSON object, not an npm error');
    const rows = Object.entries(raw).flatMap(([pkg, entries]) =>
      (Array.isArray(entries) ? entries : [entries]).map((info) => {
        if (
          !/^(?:@[\w.-]+\/)?[\w.-]+$/.test(pkg) ||
          !info ||
          typeof info !== 'object' ||
          (info.current !== undefined && (typeof info.current !== 'string' || !info.current)) ||
          typeof info.latest !== 'string' ||
          !info.latest
        )
          throw new Error(`Invalid dependency: ${pkg}`);
        const installed = info.current ?? 'missing',
          current = installed.match(/^(0|[1-9]\d*)\.(\d+)\.\d+$/),
          latest = info.latest.match(/^(0|[1-9]\d*)\.(\d+)\.\d+$/);
        return {
          title: `Update ${pkg} from ${installed} to ${info.latest}`,
          source: `adlc:outdated:${pkg}:${info.latest}`,
          body: `## Problem\n${pkg}: installed ${installed}; latest ${info.latest}.\n## Outcome\nReview compatibility and update the dependency.\n## Out of scope\nUnrelated upgrades.\n## Verification\nRun the project's dependency audit and configured checks.\n`,
          include:
            installed !== info.latest &&
            (!v['minor-only'] ||
              (current &&
                latest &&
                current[1] === latest[1] &&
                (current[1] !== '0' || current[2] === latest[2]))),
        };
      }),
    );
    const selected = rows.filter((r) => r.include);
    createTickets(selected);
    if (selected.length) {
      const tickets = adlc(['ticket', 'list'], undefined, false).rows;
      const done = new Set(
        adlc(['status'], undefined, false)
          .rows.filter((r) => ['done', 'dropped'].includes(r.state))
          .map((r) => r.key),
      );
      for (const row of selected) {
        const current = tickets.find(
          (t) => t.status !== 'dropped' && t.sources.includes(row.source),
        );
        // A replay of an already superseded export must not reactivate old work.
        if (!current || current.labels.includes('superseded')) continue;
        const prefix = row.source.slice(0, row.source.lastIndexOf(':') + 1);
        const note = `Maintenance intake superseded: ${current.key} (${row.source}). Review that ticket instead.`;
        for (const old of tickets.filter(
          (t) =>
            t.key !== current.key &&
            t.status !== 'dropped' &&
            !done.has(t.key) &&
            t.sources.some((s) => s.startsWith(prefix)),
        )) {
          const labels = [...new Set([...old.labels, 'needs-review', 'superseded'])];
          const body = /^Maintenance intake superseded: .*$/m.test(old.body)
            ? old.body.replace(/^Maintenance intake superseded: .*$/m, note)
            : `${old.body.trimEnd()}\n\n## Maintenance intake\n${note}\n`;
          if (body === old.body && labels.length === old.labels.length) continue;
          adlc(
            ['ticket', 'edit', old.key, ...labels.map((l) => `--label=${l}`), '--body', '-'],
            body,
          );
          old.body = body;
          old.labels = labels;
        }
      }
    }
  }
} catch (e) {
  if (!e.status)
    process.stderr.write(`${e.message}\nNEXT: node examples/maintenance/outdated.mjs --help\n`);
  process.exitCode = e.status || 2;
}
