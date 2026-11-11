// Where a test run spent its time.
//
//   npx vp test run --reporter=default --reporter=json --outputFile=run.json
//   node scripts/test-times.mjs run.json [before.json]     files by wall time (and the change)
//   node scripts/test-times.mjs --tests 30 run.json        the slowest tests
//   ADLC_TEST_TRACE=<abs path>/trace.jsonl npx vp test run …
//   node scripts/test-times.mjs --trace trace.jsonl        processes started, by test file
import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const flag = (name) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : undefined);
const trace = flag('--trace');
const slowest = Number(flag('--tests') ?? 0);
const short = (path) => path.replace(/.*[\\/]test[\\/]/, '');
const pad = (value, width) => String(value).padStart(width);

function report(path) {
  const run = JSON.parse(readFileSync(path, 'utf8'));
  const files = run.testResults.map((file) => ({
    name: short(file.name),
    wall: (file.endTime - file.startTime) / 1000,
    tests: file.assertionResults,
  }));
  const end = Math.max(...run.testResults.map((file) => file.endTime));
  return { files, total: (end - run.startTime) / 1000 };
}

if (trace) {
  const rows = readFileSync(trace, 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
  const by = new Map();
  for (const row of rows) {
    const file = by.get(row.file) ?? { cli: 0, cliMs: 0, inside: 0, git: 0, other: 0, ms: 0 };
    if (row.kind === 'cli') {
      file.cli++;
      file.cliMs += row.ms;
      file.inside += row.git ?? 0;
    } else file[row.kind === 'git' ? 'git' : 'other']++;
    file.ms += row.ms;
    by.set(row.file, file);
  }
  console.log('| File | CLI steps | git inside them | helper git | other | processes | seconds |');
  console.log('| --- | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const [name, f] of [...by].sort((a, b) => b[1].ms - a[1].ms))
    console.log(
      `| ${name} | ${f.cli} | ${f.inside} | ${f.git} | ${f.other} | ${f.cli + f.inside + f.git + f.other} | ${Math.round(f.ms / 1000)} |`,
    );
} else if (args[0]) {
  const now = report(args[0]);
  const before = args[1] ? report(args[1]) : undefined;
  if (slowest) {
    const tests = now.files
      .flatMap((file) => file.tests.map((t) => ({ file: file.name, ...t })))
      .sort((a, b) => (b.duration ?? 0) - (a.duration ?? 0));
    for (const t of tests.slice(0, slowest))
      console.log(`${pad(((t.duration ?? 0) / 1000).toFixed(1), 7)} s  ${t.file}  ${t.title}`);
  } else {
    console.log(before ? '| File | Before s | After s |' : '| File | Tests | Seconds |');
    console.log(before ? '| --- | ---: | ---: |' : '| --- | ---: | ---: |');
    const was = new Map(before?.files.map((file) => [file.name, file.wall]));
    for (const file of now.files.sort(
      (a, b) => (was.get(b.name) ?? b.wall) - (was.get(a.name) ?? a.wall),
    ))
      console.log(
        before
          ? `| ${file.name} | ${was.has(file.name) ? Math.round(was.get(file.name)) : '-'} | ${Math.round(file.wall)} |`
          : `| ${file.name} | ${file.tests.length} | ${Math.round(file.wall)} |`,
      );
    console.log(
      before
        ? `| **run** | **${Math.round(before.total)}** | **${Math.round(now.total)}** |`
        : `| **run** | | **${Math.round(now.total)}** |`,
    );
  }
} else {
  console.error(
    'usage: node scripts/test-times.mjs [--tests N] <run.json> [before.json] | --trace <file>',
  );
  process.exitCode = 2;
}
