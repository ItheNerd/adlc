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
// ADR 0012/0016: TEMPORARY ceiling, pending the director's simplification ruling.
test('budget.src: at most 5,100 non-blank runtime source lines (temporary ADR 0016)', () => {
  expect(lines(globSync('src/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}'))).toBeLessThanOrEqual(5_100);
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
// ADR 0007: a built module's cap is its measured size rounded up to ten. A module no milestone
// has built yet (review, env, land, host, setup, tracker/github) keeps its DESIGN §11 budget.
const overrides: Record<string, number> = {
  'proc.ts': 120, // ADR 0016: hidden-console detached launcher on Windows.
  'contracts.ts': 330,
  'git.ts': 320,
  'config.ts': 180,
  'session.ts': 360, // ADR 0009: review schema and atomic evidence publication.

  'review.ts': 280, // ADR 0009: complete findings/review gate, separate from host generation.
  'claim.ts': 400, // ADR 0016: shared admission; remote-failure reclaim.
  'proof.ts': 220, // ADR 0012: escalation, ready environment and archived/frozen tasks.
  'stages.ts': 670,
  'status.ts': 260, // ADR 0012: derived human merge stop.
  'env.ts': 310, // ADR 0016: never touch data outside the worktree; remote protocol.
  'cli.ts': 170,
  'tracker/index.ts': 80,
  'tracker/markdown.ts': 290,
  // ADR 0010: M4 as built; the two rows hold 518 of the 520 lines DESIGN §11 gave them.
  'land.ts': 320,
  'tracker/github.ts': 210,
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
