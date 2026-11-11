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

test.each(
  Object.entries({
    proc: 100,
    contracts: 300,
    git: 270,
    config: 190,
    session: 250,
    claim: 360,
    proof: 190,
    stages: 530,
    status: 200,
    cli: 210,
    'tracker/markdown': 300,
  }),
)('budget.module: %s', (name, cap) => {
  expect(lines([`src/${name}.ts`])).toBeLessThanOrEqual(cap);
});
test('budget.cards-and-skill', () => {
  expect(lines(['skills/adlc/SKILL.md'])).toBeLessThanOrEqual(100);
  for (const path of globSync('cards/*.md')) expect(lines([path])).toBeLessThanOrEqual(40);
});
