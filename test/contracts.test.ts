import { expect, test } from 'vite-plus/test';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import {
  brief,
  evidence,
  decisions,
  cite,
  scope,
  tasks,
  onlyBoxFlips,
  section,
  putSection,
  product,
  inScope,
  evidenceImage,
  reason,
  usage,
  fillReport,
} from '../src/contracts.js';
import { z } from 'zod';
import { configSchema } from '../src/config.js';
import { sessionSchema, readSession } from '../src/session.js';
import { ticketSchema } from '../src/tracker/markdown.js';

test('status.html-no-tokens-left: an unknown template token is an internal error', () => {
  expect(fillReport('<body>{{content}}</body>', '<table></table>')).toBe(
    '<body><table></table></body>',
  );
  expect(() => fillReport('{{content}} {{missing}}', '')).toThrow('Unfilled HTML token');
});

test('usage.malformed-gate-queues: legacy success, pause protocol and invalid payloads', () => {
  expect(usage(0, '')).toBe('ok');
  expect(usage(10, '')).toBe('pause');
  expect(usage(10, 'quota reached')).toBe('pause');
  expect(usage(0, '{"state":"pause","resets_at":1794528000}')).toBe(
    'pause until 2026-11-13T00:00:00.000Z',
  );
  for (const text of [
    'oops',
    '{}',
    '{"state":"pause","resets_at":"tomorrow"}',
    '{"state":"ok","x":1}',
  ])
    expect(usage(0, text)).toBe('unknown');
  expect(usage(1, '')).toBe('unknown');
});

test('config.env-required: only uppercase environment names, names only', () => {
  const raw = parse(readFileSync('test/fixtures/adlc.yaml', 'utf8'));
  expect(configSchema.parse(raw).env.required).toEqual([]);
  expect(
    configSchema.parse({ ...raw, env: { ...raw.env, required: ['API_KEY'] } }).env.required,
  ).toEqual(['API_KEY']);
  for (const name of ['x', 'KEY=value', 'A-B', '1KEY'])
    expect(configSchema.safeParse({ ...raw, env: { ...raw.env, required: [name] } }).success).toBe(
      false,
    );
});
import { briefText } from './helpers/brief.js';

test('contracts.brief', () => {
  expect(brief(briefText).ac).toEqual(['AC1']);
  expect(() => brief(briefText.replace('`src/app.ts` exports `hello`', 'works'))).toThrow();
  expect(() => brief(briefText.replace('Outcome:', 'Else:'))).toThrow();
  expect(() => brief(briefText.replace('xs', 'giant'))).toThrow();
});
test('contracts.evidence', () => {
  expect(evidence('| E1 | Fact | src/app.ts:1 | verified |')[0]!.cite).toBe('src/app.ts:1');
  expect(() => evidence('E1 | fact | src/app.ts:1 | unknown')).toThrow();
});
test('contracts.decisions', () => {
  expect(decisions('D1 (intent) Q: Goal? A: Yes. by: human cite: H1', [], ['H1'])).toHaveLength(1);
  expect(() => decisions('D1 (fact) Q: Entry? A: open by: agent cite: E1', ['E1'], [])).toThrow();
  expect(() => decisions('D1 (intent) Q: Goal? A: Yes. by: agent cite: H1', [], ['H1'])).toThrow();
});
test('contracts.cites', () => {
  expect(cite('src/app.ts:1')).toEqual({ path: 'src/app.ts', line: 1 });
  for (const c of ['../secret:1', '/root:1', 'src/app.ts:0', 'C:\\secret:1'])
    expect(cite(c)).toBeNull();
});
test.each([
  ['.adlc/evidence/t-1/screen.png', true],
  ['.adlc/evidence/t-2/screen.png', false],
  ['.adlc/evidence/t-1/../screen.png', false],
  ['.adlc/evidence/t-1/./screen.png', false],
  ['.adlc/evidence/t-1/screen.txt', false],
  ['.adlc/evidence/t-1/sub\\screen.png', false],
])('contracts.review-image-path %s', (path, valid) => {
  expect(evidenceImage('t-1', path)).toBe(valid);
});
test('contracts.scope', () => {
  expect(scope(['src/**'])).toEqual(['src/**']);
  expect(inScope('src/a.ts', ['src/**'])).toBe(true);
  for (const s of [[], ['**'], ['**/*'], ['../src/**']]) expect(() => scope(s)).toThrow();
  expect(product(['.adlc/x', 'openspec/x', 'src/x'])).toEqual(['src/x']);
});
test('contracts.tasks-and-box-flips', () => {
  const t = '- [ ] T1 Add greeting [AC1] (check: unit)\n';
  expect(tasks(t, ['AC1'], ['unit'], 'xs').checks).toEqual(['unit']);
  expect(onlyBoxFlips(t, t.replace('[ ]', '[x]'))).toBe(true);
  expect(onlyBoxFlips(t, t.replace('greeting', 'something'))).toBe(false);
  expect(() => tasks(t, ['AC1', 'AC2'], ['unit'], 'xs')).toThrow();
  expect(() => tasks(t, ['AC1'], ['lint'], 'xs')).toThrow();
});
test('contracts.sections', () => {
  const body = putSection('', 'Brief', briefText);
  expect(section(body, 'Brief')).toBe(briefText);
  expect(section(putSection(body, 'Evidence', 'fact'), 'Brief')).toBe(briefText);
});
test('contracts.reason-first-issue', () => {
  const two = z.object({ a: z.string(), b: z.number() }).safeParse({}).error;
  expect(reason(two)).toBe(
    'a: Invalid input: expected string, received undefined; see fix for the full shape',
  );
  expect(reason(z.object({ a: z.string() }).safeParse({}).error)).not.toContain('see fix');
  expect(reason(new Error('first\nsecond'))).toBe('first');
});
test('contracts.reason-one-parameter: a caller cannot override the issue (R1)', () => {
  const two = z.object({ a: z.string(), b: z.number() }).safeParse({}).error;
  expect(reason.length).toBe(1);
  expect([two].map(reason)[0]).toBe(reason(two));
});
test('trust-boundaries.reject-unknown-schema', () => {
  expect(() => readSession('not frontmatter')).toThrow();
  expect(sessionSchema.safeParse({ adlc: 99 }).success).toBe(false);
  expect(ticketSchema.safeParse({ key: '../bad' }).success).toBe(false);
  expect(configSchema.safeParse({ requires: '^1.0.0' }).success).toBe(false);
});
