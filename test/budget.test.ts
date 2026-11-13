import { existsSync, readFileSync } from 'node:fs';
import { globSync } from 'node:fs';
import { expect, test } from 'vite-plus/test';
const lines = (paths: string[]) =>
  paths.reduce(
    (total, path) =>
      total +
      readFileSync(path, 'utf8')
        .split(/\r?\n/)
        .filter((line) => line.trim()).length,
    0,
  );
// R73/R74: signed local integration and command folds after simplification (ADR 0040).
test('budget.src: at most 5,540 non-blank runtime source lines (R73/R74, ADR 0040)', () => {
  expect(lines(globSync('src/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}'))).toBeLessThanOrEqual(5_540);
});
test('budget.prose: at most 900 non-blank shipped agent prose lines', () => {
  const paths = [
    ...globSync('skills/**/*.md'),
    ...globSync('cards/**/*.md'),
    'templates/agent.md',
    'templates/agents-block.md',
    'templates/guides.yaml',
  ].filter(existsSync);
  expect(lines(paths)).toBeLessThanOrEqual(900);
});
// ADR 0037: structural checks paid by data extraction; measured sizes rounded up to ten.
const overrides: Record<string, number> = {
  'approval.ts': 220,
  'claim.ts': 270,
  'cli.ts': 210,
  'config.ts': 210,
  'contracts.ts': 420,
  'env.ts': 330,
  'git.ts': 330,
  'host.ts': 240,
  'land.ts': 390,
  'proc.ts': 120,
  'proof.ts': 230,
  'review.ts': 180,
  'session.ts': 340,
  'setup.ts': 530,
  'stages.ts': 580,
  'status.ts': 390,
  'tracker/github.ts': 320,
  'tracker/index.ts': 70,
  'tracker/markdown.ts': 240,
};

const caps = readFileSync('docs/design/DESIGN.md', 'utf8')
  .split(/\r?\n/)
  .flatMap((row) => {
    const [, name, cap] = row.match(/^\| `([^`]+\.ts)` \|.*\| (\d+) \|$/) ?? [];
    if (!name) return [];
    const [, dir, names] = name.match(/^(.*)\{(.+)\}\.ts$/) ?? [];
    return (names ? names.split(',').map((n) => `${dir}${n}.ts`) : [name]).map((file) => ({
      name: file,
      files: [`src/${file}`],
      cap: overrides[file] ?? Number(cap),
    }));
  });
test('budget.module: every ADR override names a DESIGN §11 file', () => {
  const rows = new Set(caps.map((row) => row.name));
  expect(Object.keys(overrides).filter((name) => !rows.has(name))).toEqual([]);
});
test('budget.module: every src file has a cap in DESIGN §11', () => {
  expect(caps.length).toBeGreaterThanOrEqual(16);
  const capped = new Set(caps.flatMap((row) => row.files));
  expect(
    globSync('src/**/*')
      .map((file) => file.replaceAll('\\', '/'))
      .filter((file) => /\.[cm]?[jt]sx?$/.test(file) && !capped.has(file)),
  ).toEqual([]);
});
test.each(caps)('budget.module: $name at most $cap', ({ files, cap }) => {
  const measured = lines(files.filter(existsSync));
  expect(measured).toBeLessThanOrEqual(cap);
  expect(cap).toBe(Math.ceil(measured / 10) * 10);
});
test('budget.docs: AGENTS.md at most 25 lines, CONTRIBUTING.md at most 80', () => {
  expect(lines(['AGENTS.md'])).toBeLessThanOrEqual(25);
  expect(lines(['CONTRIBUTING.md'])).toBeLessThanOrEqual(80);
});
test('budget.cards-and-skill', () => {
  expect(lines(['skills/adlc/SKILL.md'])).toBeLessThanOrEqual(100);
  for (const path of globSync('cards/*.md')) expect(lines([path])).toBeLessThanOrEqual(40);
});

test('budget.catalogue: refusal data has its own measured ceiling (ADR 0022)', () => {
  expect(lines(['templates/problems.json'])).toBeLessThanOrEqual(303); // ADR 0027: measured 303
});
