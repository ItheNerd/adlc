import { readFileSync, writeFileSync, appendFileSync, mkdirSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { resolve, join } from 'node:path';

// Serial first-order campaign. A missing anchor, build failure or timeout is never a kill.
const [phase = 'after', ...ids] = process.argv.slice(2);
const catalog = JSON.parse(readFileSync('docs/reviews/r68-mutants.json', 'utf8'));
const converted = new Set([
  'test/m1.test.ts',
  'test/m1-review.test.ts',
  'test/m2-fixes.test.ts',
  'test/m2-admission.test.ts',
  'test/m3-review.test.ts',
]);
const selected = catalog.filter((m) => !ids.length || ids.includes(m.id));
const directory = resolve('.spike', `mutations-${phase}`);
mkdirSync(directory, { recursive: true });
const originals = Object.fromEntries(
  [...new Set(catalog.map((m) => m.file))].map((file) => [file, readFileSync(file)]),
);
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const invoke = (args, env = {}) => {
  const profile = join(process.env.ADLC_SPIKE_HOME, randomUUID());
  mkdirSync(profile, { recursive: true });
  return spawnSync(process.execPath, ['node_modules/vite-plus/bin/vp', ...args], {
    encoding: 'utf8',
    windowsHide: true,
    maxBuffer: 16 * 1024 * 1024,
    timeout: 900_000,
    env: {
      ...process.env,
      HOME: profile,
      USERPROFILE: profile,
      GIT_CONFIG_GLOBAL: join(profile, '.gitconfig'),
      ADLC_TEST_HOME: profile,
      ...env,
    },
  });
};
for (const m of selected) {
  const before = originals[m.file],
    text = before.toString('utf8'),
    from = m.currentFrom ?? m.from,
    to = m.currentTo ?? m.to;
  const focused = phase === 'before' || phase.startsWith('converted');
  const files = focused ? m.files.filter((f) => converted.has(f)) : m.files;
  if (!files.length) continue;
  if (text.split(from).length !== 2) {
    appendFileSync(
      join(directory, 'results.jsonl'),
      JSON.stringify({ id: m.id, status: 'obsolete-anchor' }) + '\n',
    );
    console.log(`${m.id} obsolete anchor`);
    continue;
  }
  let row;
  const began = Date.now();
  try {
    writeFileSync(m.file, text.replace(from, to));
    if (m.packed) {
      const build = invoke(['pack']);
      writeFileSync(join(directory, `${m.id}-build.log`), build.stdout + build.stderr);
      if (build.status !== 0) throw new Error(`Build failed: ${m.id}`);
    }
    const reportPath = join(directory, `${m.id}.json`);
    writeFileSync(reportPath, 'null\n');
    const run = invoke(
      [
        'test',
        'run',
        ...files,
        '--maxWorkers=1',
        '--maxConcurrency=1',
        '--bail=1',
        '--reporter=json',
        `--outputFile=${reportPath}`,
        ...(m.pattern ? ['-t', m.pattern] : []),
      ],
      m.packed ? { ADLC_TEST_CLI: resolve('dist/cli.js') } : {},
    );
    writeFileSync(join(directory, `${m.id}.log`), run.stdout + run.stderr);
    const report = existsSync(reportPath) ? JSON.parse(readFileSync(reportPath, 'utf8')) : null;
    const failed =
      report?.testResults.flatMap((f) =>
        f.assertionResults
          .filter((t) => t.status === 'failed')
          .map((t) => ({ name: t.fullName, errors: t.failureMessages })),
      ) ?? [];
    const timedOut = failed.some((t) => t.errors.some((e) => /timed out|timeout of/i.test(e)));
    const completed = !run.error && !run.signal;
    row = {
      id: m.id,
      status:
        completed && run.status === 0 && report?.numPassedTests > 0 && !report.numFailedTests
          ? 'survived'
          : completed && run.status === 1 && failed.length && !timedOut
            ? 'killed'
            : 'infrastructure',
      processExit: run.status,
      signal: run.signal,
      runnerError: run.error ? String(run.error) : undefined,
      failed,
      passed: report?.numPassedTests,
      ms: Date.now() - began,
    };
  } catch (error) {
    row = {
      id: m.id,
      status: 'infrastructure',
      failed: [],
      error: String(error),
      ms: Date.now() - began,
    };
  } finally {
    writeFileSync(m.file, before);
  }
  if (hash(readFileSync(m.file)) !== hash(before)) throw new Error(`Restoration failed: ${m.id}`);
  row.beforeSha = hash(before);
  row.restoredSha = hash(readFileSync(m.file));
  appendFileSync(join(directory, 'results.jsonl'), JSON.stringify(row) + '\n');
  console.log(`${m.id} ${row.status}: ${row.failed[0]?.name ?? ''}`);
}
for (const [file, bytes] of Object.entries(originals))
  if (hash(readFileSync(file)) !== hash(bytes))
    throw new Error(`Final restoration failed: ${file}`);
