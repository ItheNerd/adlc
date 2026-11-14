#!/usr/bin/env node
import { readFileSync, realpathSync } from 'node:fs';

// One report is one run; duplicate attempts in a run count once, with failure winning.
const list = (value) => (value === undefined ? [] : Array.isArray(value) ? value : [value]);
const outcomes = new Map();
try {
  const files = process.argv.slice(2);
  if (!files.length)
    throw new Error('Usage: node examples/flakes/flakes.mjs run-1.json run-2.json ...');
  if (new Set(files.map((file) => realpathSync(file))).size !== files.length)
    throw new Error('Each report must represent a distinct run');
  for (const file of files) {
    const report = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    const run = new Map();
    const add = (suite, test, state) => {
      if (
        typeof suite !== 'string' ||
        !suite ||
        typeof test !== 'string' ||
        !test ||
        !['passed', 'failed', 'skipped'].includes(state)
      )
        throw new Error(`Invalid test in ${file}`);
      const key = JSON.stringify([suite.replaceAll('\\', '/'), test]);
      const old = run.get(key);
      if (old !== 'failed' && (state !== 'skipped' || !old)) run.set(key, state);
    };
    if (Array.isArray(report.testResults)) {
      for (const suite of report.testResults) {
        if (!Array.isArray(suite.assertionResults))
          throw new Error(`Missing assertionResults in ${file}`);
        for (const test of suite.assertionResults) {
          const state = ['pending', 'todo', 'disabled', 'skipped'].includes(test.status)
            ? 'skipped'
            : test.status;
          add(suite.name, test.fullName, state);
        }
      }
    } else if (report.testsuites || report.testsuite) {
      const suites = (nodes) => {
        for (const suite of list(nodes)) {
          if (!suite || typeof suite !== 'object') throw new Error(`Invalid suite in ${file}`);
          const attrs = suite.$ ?? suite;
          for (const item of list(suite.testcase)) {
            const test = item.$ ?? item;
            const state =
              Object.hasOwn(item, 'failure') || Object.hasOwn(item, 'error')
                ? 'failed'
                : Object.hasOwn(item, 'skipped')
                  ? 'skipped'
                  : 'passed';
            add(test.file ?? test.classname ?? attrs.name, test.name, state);
          }
          suites(suite.testsuite);
        }
      };
      suites(report.testsuites ?? report.testsuite);
    } else throw new Error(`Unsupported report in ${file}`);
    for (const [key, state] of run) {
      if (!outcomes.has(key)) outcomes.set(key, { passed: 0, failed: 0, skipped: 0 });
      outcomes.get(key)[state]++;
    }
  }
  const tests = [...outcomes]
    .map(([key, counts]) => {
      const [suite, test] = JSON.parse(key);
      const { passed, failed, skipped } = counts;
      const status =
        passed && failed ? 'intermittent' : failed ? 'failing' : passed ? 'passing' : 'skipped';
      const flakeRate =
        passed + failed ? (passed && failed ? failed / (passed + failed) : 0) : null;
      return {
        suite,
        test,
        ...counts,
        missing: files.length - passed - failed - skipped,
        flakeRate,
        status,
      };
    })
    .sort(
      (a, b) =>
        (b.flakeRate ?? -1) - (a.flakeRate ?? -1) ||
        b.failed - a.failed ||
        a.suite.localeCompare(b.suite) ||
        a.test.localeCompare(b.test),
    );
  process.stdout.write(JSON.stringify({ runs: files.length, tests }, null, 2) + '\n');
} catch (error) {
  process.stderr.write(error.message + '\n');
  process.exitCode = 2;
}
