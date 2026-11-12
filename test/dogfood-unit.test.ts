import { globSync, readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { configSchema } from '../src/config.js';
import { cite } from '../src/contracts.js';
import { expect, test } from 'vite-plus/test';

// Dogfood RUN F1: this repo's own adlc.yaml is real config, so no test may read it as a fixture.
test('fixture.own-config: tests read test/fixtures/adlc.yaml, never the root adlc.yaml (F1)', () => {
  const root = /readFile(?:Sync)?\((?:'adlc\.yaml'|join\((?:root|repoRoot), 'adlc\.yaml'\))/;
  const readers = globSync('test/**/*.ts')
    .filter((f) => !f.includes('dogfood-unit')) // config.dogfood below reads it as config
    .filter((f) => root.test(readFileSync(f, 'utf8')));
  expect(readers).toEqual([]);
  expect(readFileSync('test/fixtures/adlc.yaml', 'utf8')).toContain('version: 1');
});
test('config.dogfood: the repo runs ADLC on itself with the fast lane and guardrail tests as proof', () => {
  const config = configSchema.parse(parse(readFileSync('adlc.yaml', 'utf8')));
  const code = config.verify.profiles.code!.map((n) => config.verify.checks[n]!.run.join(' '));
  expect(code).toEqual(['npm run check', 'npm run test:fast']);
  const fast = JSON.parse(readFileSync('package.json', 'utf8')).scripts['test:fast'];
  for (const guard of config.protect.paths.filter((p) => p.startsWith('test/')))
    expect(fast).toContain(guard);
  expect(config.env.hooks.create.length).toBeGreaterThan(0);
});
test('cite.line-range (F7): path:first-last cites its last line; a dangling range is refused', () => {
  expect(cite('src/contracts.ts:70-73')).toEqual({ path: 'src/contracts.ts', line: 73 });
  expect(cite('src/contracts.ts:70')).toEqual({ path: 'src/contracts.ts', line: 70 });
  expect(cite('src/contracts.ts:70-')).toBeNull();
});
