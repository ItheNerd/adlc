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

test('budget.src: at most 4,000 non-blank runtime source lines', () => {
  expect(lines(globSync('src/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}'))).toBeLessThanOrEqual(4_000);
});

test('budget.prose: at most 900 non-blank shipped agent prose lines', () => {
  const paths = [
    ...globSync('skills/**/*.md'),
    ...globSync('cards/**/*.md'),
    'templates/agent.md',
    'templates/agents-block.md',
  ].filter(existsSync);
  expect(lines(paths)).toBeLessThanOrEqual(900);
});

// DESIGN §11 names every module and its estimate: | `name.ts` | purpose | lines |.
// A row like `tracker/{index,markdown,github}.ts` caps those files together.
// ADR 0004 (docs/adr/0004-m2-module-budgets.md) re-measured the modules M2 touched and set
// their caps; a row listed here uses the ADR's number, not DESIGN's. Change one only by ADR.
const adr0004: Record<string, number> = {
  'proc.ts': 100,
  'contracts.ts': 300,
  'git.ts': 270,
  'config.ts': 190,
  'session.ts': 250,
  'claim.ts': 360,
  'proof.ts': 190,
  'stages.ts': 530,
  'status.ts': 200,
  'cli.ts': 210,
  // The ADR's `tracker/markdown` cap; markdown is the only tracker file until M3.
  'tracker/{index,markdown,github}.ts': 300,
};
const caps = readFileSync('docs/design/DESIGN.md', 'utf8')
  .split(/\r?\n/)
  .flatMap((row) => {
    const [, name, cap] = row.match(/^\| `([^`]+\.ts)` \|.*\| (\d+) \|$/) ?? [];
    if (!name) return [];
    const [, dir, names] = name.match(/^(.*)\{(.+)\}\.ts$/) ?? [];
    const files = names ? names.split(',').map((n) => `src/${dir}${n}.ts`) : [`src/${name}`];
    return [{ name, files, cap: adr0004[name] ?? Number(cap) }];
  });
test('budget.module: every ADR 0004 cap overrides a DESIGN §11 row', () => {
  const rows = new Set(caps.map((row) => row.name));
  expect(Object.keys(adr0004).filter((name) => !rows.has(name))).toEqual([]);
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
  expect(lines(files.filter(existsSync))).toBeLessThanOrEqual(cap);
});
test('budget.docs: AGENTS.md at most 25 lines, CONTRIBUTING.md at most 80', () => {
  expect(lines(['AGENTS.md'])).toBeLessThanOrEqual(25);
  expect(lines(['CONTRIBUTING.md'])).toBeLessThanOrEqual(80);
});
test('budget.cards-and-skill', () => {
  expect(lines(['skills/adlc/SKILL.md'])).toBeLessThanOrEqual(100);
  for (const path of globSync('cards/*.md')) expect(lines([path])).toBeLessThanOrEqual(40);
});
