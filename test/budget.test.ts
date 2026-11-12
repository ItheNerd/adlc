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
// R58 and ADR 0018: v1 hard cap supersedes the temporary integration ceilings.
test('budget.src: at most 5,100 non-blank runtime source lines (R58, ADR 0018, ADR 0023)', () => {
  expect(lines(globSync('src/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}'))).toBeLessThanOrEqual(5_100);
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
// R58 / ADR 0022 / ADR 0023: every built module is measured and rounded up to the next ten; ADR 0021
// raises config, contracts, host, setup, stages and status for guides, round 5 and M6.
const overrides: Record<string, number> = {
  'claim.ts': 290,
  'cli.ts': 200,
  'config.ts': 200,
  'contracts.ts': 410,
  'env.ts': 310,
  'git.ts': 320,
  'host.ts': 310,
  'land.ts': 330,
  'proc.ts': 120,
  'proof.ts': 210,
  'review.ts': 220,
  'session.ts': 310,
  'setup.ts': 510,
  'stages.ts': 520,
  'status.ts': 380,
  'tracker/github.ts': 230,
  'tracker/index.ts': 90,
  'tracker/markdown.ts': 230,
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
  expect(lines(['templates/problems.json'])).toBeLessThanOrEqual(290);
});
