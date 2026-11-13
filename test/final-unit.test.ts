import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { z } from 'zod';
import { expect, test } from 'vite-plus/test';
import { configSchema } from '../src/config.js';
import { guideBlock, literalGlobs, overlaps, reason } from '../src/contracts.js';
import { badInput } from '../src/session.js';
import { commands as statusCommands } from '../src/status.js';
import { document, memoryGit, run, session, sha, ticket } from './helpers/memory.js';

// ADR 0023: pure parts of the final fix pass.
process.env.ADLC_AGENT = '0';
const catalogue: Record<string, [number, string?, Record<string, string>?]> = JSON.parse(
  readFileSync('templates/problems.json', 'utf8'),
);

test('refusal.plain-words: every catalogued refusal states what happened in words', () => {
  const words = (msg = '') => /[a-z]{3}/i.test(msg.replaceAll('{}', ''));
  expect(Object.entries(catalogue).filter(([, [, msg]]) => !words(msg))).toEqual([]);
  expect(Object.values(catalogue).filter(([, msg]) => /[\u0080-ÿ]/.test(msg ?? ''))).toEqual([]);
});

test('refusal.readable-schema: a schema error becomes one line naming the field', () => {
  const error = z.strictObject({ scope: z.array(z.string()) }).safeParse({ scope: 'src' }).error;
  expect(reason(error)).toBe('scope: Invalid input: expected array, received string');
  const refused = badInput('plan', 't-1', error);
  expect(refused.message).toBe(
    'Plan input is invalid: scope: Invalid input: expected array, received string',
  );
  expect(refused.fix).toContain('scope: ['); // the expected shape, complete
  expect(reason(new Error('first\nsecond'))).toBe('first');
});

test('glob.no-dot-or-empty-segments (F7) and extglob is wild', () => {
  for (const glob of ['./src/a/**', 'src/a/', 'src//a'])
    expect(literalGlobs([glob]), glob).toBe(false);
  expect(literalGlobs(['src/a/**'])).toBe(true);
  expect(overlaps(['src/@(ui|web)/**'], ['src/ui/**'])).toBe(true);
  expect(overlaps(['src/@(ui|web)/**'], ['src/api/**'])).toBe(false);
  expect(overlaps(['src/@(ui|web)/**'], ['src/*/**'])).toBe(true); // two wild segments meet
  expect(overlaps(['src/+(ui)/**'], ['lib/ui/**'])).toBe(false);
});

test('glob.case-consistent (F8): a literal compares like a wild segment, by platform rule', () => {
  // One rule: paths fold case where the file system does (Windows, macOS), as the hooks do.
  const folds = process.platform === 'win32' || process.platform === 'darwin';
  expect(overlaps(['src/UI/**'], ['src/ui/**'])).toBe(folds);
  expect(overlaps(['src/U*/**'], ['src/ui/x/**'], true)).toBe(folds);
});

test('guide.list-collapses-when-none-match (m1)', () => {
  const list = [{ name: 'ui', summary: 'UI rules', match: false }];
  expect(guideBlock(list, 't-1')).toBe(
    'guides: none match this step (1 configured; all in --json)',
  );
  expect(guideBlock([{ ...list[0]!, match: true }], 't-1')).toContain('> ui: UI rules');
});

test('config.guide-summary-format-controls (F9): bidi controls are refused in a guide summary', () => {
  const raw = parse(readFileSync('test/fixtures/adlc.yaml', 'utf8'));
  raw.guides = { x: { summary: 'a‮b', when: { stages: ['plan'] }, file: 'x.md' } };
  expect(configSchema.safeParse(raw).success).toBe(false);
  raw.guides.x.summary = 'plain';
  expect(configSchema.safeParse(raw).success).toBe(true);
});

test('status.metrics-ignores-withdrawn (F2): a withdrawn finding is not tallied or promoted', async () => {
  const config = configSchema.parse(parse(readFileSync('test/fixtures/adlc.yaml', 'utf8')));
  const finding = {
    id: 'R1',
    sev: 'major' as const,
    axis: 'spec',
    title: 'Not real',
    cite: 'src/app.ts:1',
    impact: 'x',
    sha,
    round: 1,
  };
  const doc = (status: 'withdrawn' | 'closed') =>
    document(session({ key: 't-1', state: 'done', findings: [{ ...finding, status }] }), '');
  for (const [status, line] of [
    ['withdrawn', undefined],
    ['closed', 'finding 1x: [spec] Not real'],
  ] as const) {
    const git = memoryGit([ticket({ key: 't-1' })], { 't-1': doc(status) }, ['t-1']);
    const r = await run(statusCommands, 'status', { git, config, values: { metrics: true } });
    expect(r.data.metrics.find((m: string) => m.startsWith('finding'))).toBe(line);
  }
});

test('R67.git.known-absent-ref-has-no-files', async () => {
  const git = memoryGit([ticket()]);
  expect(await git.files('origin/missing', '.adlc/sessions/')).toEqual([]);
  expect(await git.files('origin/adlc/tickets', 'tickets/')).toEqual(['tickets/t-1.md']);
});
