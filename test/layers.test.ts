import { globSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
import ts from 'typescript';
import { expect, test } from 'vite-plus/test';

// Same-layer edges are only legal where §11 explicitly draws them.
const layers: Record<string, number> = {
  proc: 0,
  contracts: 0,
  git: 1,
  config: 1,
  session: 2,
  tracker: 2,
  approval: 3,
  claim: 3,
  proof: 3,
  review: 3,
  env: 3,
  stages: 4,
  land: 5,
  status: 5,
  host: 5,
  setup: 5,
  cli: 6,
};
const sameLayer: Record<string, string[]> = {
  config: ['git'],
  setup: ['host'],
  claim: ['env', 'approval'],
  env: ['approval'],
  proof: ['env'],
  review: ['proof', 'approval'],
};
const ioModules = new Set([
  'fs',
  'child_process',
  'cluster',
  'worker_threads',
  'net',
  'tls',
  'http',
  'https',
  'http2',
  'dns',
  'dgram',
  'readline',
  'process',
]);

function violations(file: string, source: string): string[] {
  const module = file.split('/')[1]!.replace(/\.[^.]+$/, '');
  const layer = layers[module];
  if (layer === undefined) return [`Unknown module: ${file}`];
  const errors: string[] = [];
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  function visit(node: ts.Node) {
    let specifier: ts.Node | undefined;
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      specifier = node.moduleSpecifier;
    } else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === 'require'))
    ) {
      specifier = node.arguments[0];
      if (!specifier || !ts.isStringLiteralLike(specifier)) errors.push(`${file}: computed import`);
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference)
    ) {
      specifier = node.moduleReference.expression;
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      specifier = node.argument.literal;
    }
    if (specifier && ts.isStringLiteralLike(specifier)) {
      const name = specifier.text;
      if (!name.startsWith('.')) {
        // Every process goes through proc (argv, no shell, tree kill): CODING_STANDARDS W1.
        if (module !== 'proc' && /^(node:)?child_process$|^cross-spawn$/.test(name))
          errors.push(`${file}: spawns outside src/proc.ts (${name})`);
        if (module === 'contracts' && ioModules.has(name.replace(/^node:/, '').split('/')[0]!))
          errors.push(`${file}: impure import ${name}`);
        if (name.startsWith('#') || name.startsWith('/') || name.startsWith('src/'))
          errors.push(`${file}: unclassified import ${name}`);
      } else {
        const target = posix.normalize(posix.join(posix.dirname(file), name));
        const dependency = target.split('/')[1]?.replace(/\.[^.]+$/, '') ?? '';
        const targetLayer = target.startsWith('src/') ? layers[dependency] : undefined;
        const data =
          target.startsWith('templates/') &&
          target.endsWith('.json') &&
          ts.isImportDeclaration(node) &&
          node.attributes?.elements.some(
            (a) => a.name.text === 'type' && ts.isStringLiteral(a.value) && a.value.text === 'json',
          );
        const allowed =
          data ||
          (module !== 'contracts' &&
            targetLayer !== undefined &&
            (target === file ||
              targetLayer < layer ||
              (module === 'tracker' && dependency === 'tracker') ||
              sameLayer[module]?.includes(dependency)));
        if (!allowed && !(['cli', 'host', 'setup'].includes(module) && target === 'package.json'))
          errors.push(`${file} → ${name}`);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  return errors;
}

test('layers.imports: modules import lower layers only', () => {
  expect(
    globSync('src/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}').flatMap((file) => {
      const path = file.replaceAll('\\', '/');
      return violations(path, readFileSync(file, 'utf8'));
    }),
  ).toEqual([]);
});

test.each([
  ['src/config.ts', "import './git.js'", true],
  ['src/setup.ts', "import './host.js'", true],
  ['src/setup.ts', "import data from '../templates/doctor.json' with { type: 'json' }", true],
  ['src/setup.ts', "import data from '../templates/doctor.json'", false],
  ['src/contracts.ts', "import '../templates/logic.ts'", false],
  ['src/tracker/github.ts', "export * from './index.js'", true],
  ['src/proc.ts', "import './cli.js'", false],
  ['src/git.ts', "export * from './config.js'", false],
  ['src/host.ts', "import('./setup.js')", false],
  ['src/claim.ts', "require('./proof.js')", false],
  ['src/contracts.ts', "import { readFile } from 'node:fs'", false],
  ['src/contracts.ts', "import path from 'node:path'", true],
  ['src/contracts.ts', "import './proc.js'", false],
  ['src/cli.ts', 'import(variable)', false],
  ['src/proc.ts', "import spawn from 'cross-spawn'", true],
  ['src/proc.ts', "import { spawn } from 'node:child_process'", true],
  ['src/git.ts', "import { execFile } from 'node:child_process'", false],
  ['src/env.ts', "import spawn from 'cross-spawn'", false],
  ['src/cli.ts', "require('child_process')", false],
  ['src/new.ts', '', false],
])('layer guard: %s %s', (file, source, allowed) => {
  expect(violations(file, source).length === 0).toBe(allowed);
});
