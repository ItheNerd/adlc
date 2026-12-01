import { readFileSync } from 'node:fs';
import { expect, test } from 'vite-plus/test';
import { parse } from 'yaml';
import { checkPassed, declarations, matchesTitle } from './helpers/baseline.js';
import { checkTempEntries } from './helpers/temp.js';

test('baseline.whole-titles: longer names cannot satisfy a citation', () => {
  expect(
    matchesTitle('start.no-verification-refused (vacuous)', 'start.no-verification-refused'),
  ).toBe(false);
  expect(matchesTitle('start.no-verification-refused', 'start.no-verification-refused')).toBe(true);
});

test.each(['runIf(true)', 'runIf(false)', 'skipIf(false)', 'skipIf(true)', 'todo', 'skip'])(
  'baseline.conditional-evidence: %s is not proof',
  (modifier) => {
    expect(declarations(`test.${modifier}('cited', () => expect(true).toBe(true))`)).toContainEqual(
      { title: 'cited', skipped: true },
    );
  },
);

test.each(['skipped', 'pending', 'todo', 'failed', 'absent'])(
  'baseline.same-run: %s cited result refuses',
  (status) => {
    const title = 'start.no-verification-refused';
    expect(() =>
      checkPassed([{ id: 'B5', status: 'met', evidence: { tests: [title] } }], {
        testResults: [
          {
            name: 'test/m2-followups.test.ts',
            assertionResults: status === 'absent' ? [] : [{ title, status }],
          },
        ],
      }),
    ).toThrow(/B5/);
  },
);

test('baseline.expanded-titles: each case is cited by its entire rendered title', () => {
  expect(declarations("test.each(['a', 'b'] as const)('whole %s', () => {})")).toEqual([
    { title: 'whole a', skipped: false },
    { title: 'whole b', skipped: false },
  ]);
});

test('baseline.dispositions: B8/B9/B18 cite the mechanisms and judgements have specific evidence', () => {
  const trace = parse(readFileSync('docs/baseline/TRACE.yaml', 'utf8'));
  const row = (id: string) => trace.find((entry: { id: string }) => entry.id === id);
  expect(row('B8').evidence.tests).toContain('rank: unblocking more before priority');
  expect(row('B9').evidence.tests).toContain(
    'start.refuses a ticket blocked by open work before it writes',
  );
  expect(row('B18').status).toBe('met');
  const judgements = trace.filter((entry: { status: string }) => entry.status === 'judgement');
  expect(
    new Set(
      judgements.map((entry: { evidence: { design_line: string } }) => entry.evidence.design_line),
    ).size,
  ).toBe(judgements.length);
});

test('scratch.examples-and-tests: direct OS temp allocations are absent', () => {
  for (const file of [
    'test/browser-verify.test.ts',
    'test/closing-unit.test.ts',
    'test/latency.test.ts',
    'test/usage.test.ts',
  ])
    expect(readFileSync(file, 'utf8'), file).not.toMatch(/join\(tmpdir\(\),/);
});

test('scratch.guard: a new adlc entry fails even beside old leftovers', () => {
  expect(() => checkTempEntries(['adlc-old'], ['adlc-old', 'unrelated'])).not.toThrow();
  expect(() => checkTempEntries(['adlc-old'], ['adlc-old', 'adlc-leaked'])).toThrow(
    'OS temp leaks: adlc-leaked',
  );
});
