import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import spawn from 'cross-spawn';
import { parse } from 'yaml';
import { checkPassed } from '../test/helpers/baseline.ts';

// A fresh report belongs to exactly this child run, including filtered invocations.
const dir = mkdtempSync(join(process.env.ADLC_TEST_TMPDIR ?? tmpdir(), 'adlc-report-'));
try {
  const report = join(dir, 'results.json');
  const result = spawn.sync(
    'vp',
    [
      'test',
      'run',
      ...process.argv.slice(2),
      '--reporter=default',
      '--reporter=json',
      `--outputFile.json=${report}`,
    ],
    { stdio: 'inherit' },
  );
  if (result.error) throw result.error;
  const json = JSON.parse(readFileSync(report, 'utf8'));
  checkPassed(parse(readFileSync('docs/baseline/TRACE.yaml', 'utf8')), json);
  process.exitCode = result.status ?? 1;
  console.log(
    `Baseline: every cited test passed in this run (${json.numPassedTests} passed, ${json.numFailedTests} failed)`,
  );
} finally {
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
}
