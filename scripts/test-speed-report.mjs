import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';

const [prefix] = process.argv.slice(2);
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
const lines = (file) =>
  readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
const report = json(`${prefix}.json`),
  trace = lines(`${prefix}-trace.jsonl`);
const spawns = lines(`${prefix}-spawns.jsonl`);
const classify = (row) => {
  const [command, args] = row.argv;
  if (/^git(?:\.exe)?$/i.test(basename(command))) return 'git';
  if (/gh(?:\.cmd|\.exe)?(?:"|\s|$)/i.test([command, ...args].join(' '))) return 'gh';
  return 'other';
};
const calls = [];
for (let i = 0; i < spawns.length; i++) {
  const node = spawns[i];
  if (node.event !== 'node' || basename(node.argv[1] ?? '') !== 'cli.js') continue;
  const parentIndex = spawns.findLastIndex(
    (x, j) =>
      j < i &&
      x.event === 'spawn' &&
      x.child === node.pid &&
      x.argv[0] === node.argv[0] &&
      x.argv[1]?.includes(node.argv[1]),
  );
  if (parentIndex < 0) continue;
  const parent = spawns[parentIndex];
  const end = spawns.findIndex(
    (x, j) => j > i && x.event === 'close' && x.child === node.pid && x.pid === parent.pid,
  );
  if (end < 0) continue;
  const children = spawns.slice(i, end).filter((x) => x.pid === node.pid && x.event === 'spawn');
  const intervals = children
    .filter((x) => classify(x) === 'git')
    .map((child) => {
      const index = spawns.indexOf(child);
      const close = spawns
        .slice(index + 1, end)
        .find((x) => x.event === 'close' && x.pid === node.pid && x.child === child.child);
      return [child.at, child.at + (close?.ms ?? 0)];
    })
    .sort((a, b) => a[0] - b[0]);
  let gitMs = 0,
    lastEnd = 0;
  for (const [start, finish] of intervals) {
    gitMs += Math.max(0, finish - Math.max(start, lastEnd));
    lastEnd = Math.max(lastEnd, finish);
  }
  calls.push({
    pid: node.pid,
    trace: parent.trace,
    beganAt: parent.at,
    endedAt: parent.at + spawns[end].ms,
    argv: node.argv.slice(2),
    ms: spawns[end].ms,
    gitMs,
    startupMs: children.length ? children[0].at - parent.at : spawns[end].ms,
    git: children.filter((x) => classify(x) === 'git').length,
    gh: children.filter((x) => classify(x) === 'gh').length,
  });
}
const cli = trace.filter((r) => r.kind === 'cli');
const callFor = (row) => {
  const first = row.events?.find((e) => e.event === 'start' && !e.sid.includes('/'));
  const child = Number.parseInt(first?.sid.match(/-P([a-f0-9]+)$/i)?.[1] ?? '', 16);
  const at = Date.parse(first?.time ?? '');
  const parent = spawns
    .filter((e) => e.event === 'spawn' && e.child === child)
    .sort((a, b) => Math.abs(a.at - at) - Math.abs(b.at - at))[0];
  return first
    ? calls.find((c) => c.pid === parent?.pid && c.beganAt <= at && c.endedAt >= at)
    : calls.find((c) => c.trace && c.trace === row.trace);
};
const primaryCalls = cli.map(callFor).filter(Boolean);
const flow = (row) => {
  const call = callFor(row);
  return {
    test: row.test,
    argv: call?.argv ?? row.argv,
    ms: row.ms,
    git: call?.git,
    gh: call?.gh,
    gitAll: row.git,
    gitIncludingStubs: row.events?.filter((e) => e.event === 'start' && !e.sid.includes('/'))
      .length,
    cwd: row.events?.find((e) => e.event === 'def_repo')?.worktree,
  };
};
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const summary = {
  files: report.testResults.map((f) => ({
    file: basename(f.name),
    seconds: (f.endTime - f.startTime) / 1000,
    tests: f.assertionResults.filter((t) => t.status !== 'skipped').length,
  })),
  passed: report.numPassedTests,
  failed: report.numFailedTests,
  startupFraction:
    primaryCalls.reduce((s, x) => s + x.startupMs, 0) / primaryCalls.reduce((s, x) => s + x.ms, 0),
  gitFraction:
    primaryCalls.reduce((s, x) => s + x.gitMs, 0) / primaryCalls.reduce((s, x) => s + x.ms, 0),
  startupMedianMs: median(primaryCalls.map((r) => r.startupMs)),
  nativePrimaryCalls: primaryCalls.length,
  commands: Object.fromEntries(
    Object.entries(Object.groupBy(primaryCalls, (r) => r.argv[0])).map(([name, rows]) => [
      name,
      {
        calls: rows.length,
        gitMedian: median(rows.map((r) => r.git)),
        ghMedian: median(rows.map((r) => r.gh)),
        msMedian: median(rows.map((r) => r.ms)),
      },
    ]),
  ),
  cliCalls: cli.length,
  cliMs: cli.reduce((s, x) => s + x.ms, 0),
  flows: report.testResults.flatMap((f) =>
    f.assertionResults
      .filter((t) => t.fullName.startsWith('flow.'))
      .map((t) => ({ name: t.fullName, ms: t.duration })),
  ),
  flowSteps: cli.filter((r) => r.file === 'flow.test.ts').map(flow),
};
writeFileSync(`${prefix}-summary.json`, JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify({ ...summary, flowSteps: undefined }, null, 2));
