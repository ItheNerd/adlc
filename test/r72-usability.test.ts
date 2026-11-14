import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { repo, toStage } from './helpers/repo.js';
import { green, ready } from './m4-ready.js';

test('R72.handoff-commit: the successor receives the real partial checkpoint', async () => {
  const r = await repo(),
    at = await toStage(r, 'build');
  await writeFile(join(at, 'src/app.ts'), 'export const greeting = "partial-from-A";\n');
  const handoff = await r.run(['handoff', 't-1', '--commit', '-m', 'Finish this checkpoint'], at);
  expect(handoff.code, JSON.stringify(handoff)).toBe(0);
  expect(await r.git(['show', 'origin/adlc/t-1:src/app.ts'], r.cwd)).toContain('partial-from-A');
  expect((await r.session(at)).meta.claim.holder).toBeNull();
  expect((await r.run(['take', 't-1'], r.cwd)).code).toBe(0);
  expect(await readFile(join(at, 'src/app.ts'), 'utf8')).toContain('partial-from-A');
  await r.git(['worktree', 'remove', at], r.cwd);
  const before = await r.git(['rev-parse', 'adlc/t-1'], r.cwd);
  const detached = await r.run(['handoff', 't-1', '--commit', '-m', 'Checkpoint first'], r.cwd);
  expect(detached.problems[0]?.id).toBe('advance.cwd');
  expect(detached.next.cmd).toBe('adlc take t-1');
  expect(await r.git(['rev-parse', 'adlc/t-1'], r.cwd)).toBe(before);
});

test('R72.review-advance: open major findings retain the ordinary repair refusal', async () => {
  const s = await ready(),
    input = join(s.r.dir, 'major.yaml');
  await writeFile(
    input,
    'findings:\n  - sev: major\n    axis: spec\n    title: Still broken\n    impact: Wrong greeting\n    cite: src/app.ts:1\nac_confirmed: [{ ac: AC1, cite: "src/app.ts:1" }]\n',
  );
  const result = await s.run(['review', 't-1', '--stage', 'code', '--input', input, '--advance']);
  expect(result.code).toBe(3);
  expect(result.problems[0]?.id).toBe('review.repair');
  expect((await s.session()).meta.stage).toBe('build');
  expect((await s.session()).meta.gates.verify).toBeUndefined();
});

test('R72.review-advance: the real verify gate and cleanup status complete the workflow', async () => {
  const s = await ready();
  await s.github(green);
  const input = join(s.r.dir, 'review.yaml');
  await writeFile(input, 'findings: []\nac_confirmed: [{ ac: AC1, cite: "src/app.ts:1" }]\n');
  const reviewed = await s.run(['review', 't-1', '--stage', 'code', '--input', input, '--advance']);
  expect(reviewed.code, JSON.stringify(reviewed)).toBe(0);
  expect(reviewed.data.stage).toBe('land');
  expect((await s.session()).meta.gates.verify).toBeTruthy();
  expect((await s.run(['land', 't-1'])).code).toBe(4);
  expect((await s.run(['approve', 't-1'])).code).toBe(0);
  const cleaned = await s.run(['env', 'down', 't-1', '--rm'], { at: s.r.cwd });
  expect(cleaned.code, JSON.stringify(cleaned)).toBe(0);
  expect(cleaned.data.removed).toBe(true);
  expect(cleaned.data.status).toBeTruthy();
});
