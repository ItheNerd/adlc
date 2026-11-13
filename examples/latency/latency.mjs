import { parseArgs } from 'node:util';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
try {
  const { values: v } = parseArgs({
    options: { facts: { type: 'string' }, checks: { type: 'string' }, help: { type: 'boolean' } },
  });
  if (v.help)
    process.stdout.write(
      'node examples/latency/latency.mjs [--facts metrics.json] [--checks checks-by-pr.json]\nOtherwise reads adlc status --metrics --json and gh pr checks.\n',
    );
  else {
    const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
    const raw = v.facts
      ? json(v.facts)
      : JSON.parse(
          execFileSync(
            process.execPath,
            [
              process.env.ADLC_CLI ?? fileURLToPath(new URL('../../dist/cli.js', import.meta.url)),
              'status',
              '--metrics',
              '--json',
            ],
            { encoding: 'utf8' },
          ),
        );
    const checks = v.checks ? json(v.checks) : null,
      rows = [];
    for (const f of (raw.data ?? raw).facts) {
      if (!f.pr || !f.gates?.verify) continue;
      const jobs = checks
        ? (checks[f.pr] ?? [])
        : JSON.parse(
            execFileSync(
              'gh',
              ['pr', 'checks', String(f.pr), '--json', 'name,state,startedAt,completedAt'],
              { encoding: 'utf8' },
            ),
          );
      const finished = jobs
        .map((j) => [Date.parse(j.startedAt), Date.parse(j.completedAt)])
        .filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && a > 0 && b > 0);
      if (!finished.length) continue;
      const start = Math.min(...finished.map((j) => j[0])),
        end = Math.max(...finished.map((j) => j[1])),
        verify = Date.parse(f.gates.verify.at);
      if (!Number.isFinite(verify)) continue;
      const stages = Object.entries(f.gates)
        .map(([name, g]) => [name, Date.parse(g.at)])
        .filter(([, at]) => Number.isFinite(at))
        .sort((a, b) => a[1] - b[1]);
      rows.push({
        key: f.key,
        verify_to_ci_ms: Math.max(0, start - verify),
        ci_runtime_ms: Math.max(0, end - start),
        skew: start < verify || end < start,
        stage_ms: Object.fromEntries(
          stages.slice(1).map(([name, at], i) => [name, at - stages[i][1]]),
        ),
      });
    }
    process.stdout.write(JSON.stringify(rows, null, 2) + '\n');
  }
} catch (e) {
  process.stderr.write(`${e.message}\nNEXT: node examples/latency/latency.mjs --help\n`);
  process.exitCode = 2;
}
