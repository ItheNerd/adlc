import { globSync, readFileSync } from 'node:fs';
import { posix, relative, resolve } from 'node:path';
import ts from 'typescript';
import { expect, test } from 'vite-plus/test';
import { strict } from './helpers/strict.js';

// Mechanical review rules enforce CODING_STANDARDS; strict adds future-milestone diagnostics.
const glob = (pattern: string) =>
  globSync(pattern)
    .map((file) => file.replaceAll('\\', '/'))
    .sort();
const parse = (file: string) =>
  ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
const sources = glob('src/**/*.ts').map(parse);
const line = (node: ts.Node) =>
  `${node.getSourceFile().fileName}:${node.getSourceFile().getLineAndCharacterOfPosition(node.getStart()).line + 1}`;
/** `file:line what` for every node `match` names, outside the `allowed` files. */
function find(match: (node: ts.Node) => string | false | undefined, allowed: RegExp = /^$/) {
  const hits: string[] = [];
  const visit = (node: ts.Node) => {
    const hit = match(node);
    if (hit) hits.push(`${line(node)} ${hit}`);
    ts.forEachChild(node, visit);
  };
  for (const tree of sources) if (!allowed.test(tree.fileName)) visit(tree);
  return hits;
}
const called = (node: ts.Node, name: string): node is ts.CallExpression | ts.NewExpression =>
  (ts.isCallExpression(node) || ts.isNewExpression(node)) && node.expression.getText() === name;
/** Text of every string or template literal under `node`. */
function strings(node: ts.Node | undefined): string[] {
  if (!node) return [];
  if (ts.isStringLiteralLike(node)) return [node.text];
  if (ts.isTemplateExpression(node)) return [node.getText().slice(1, -1)];
  const found: string[] = [];
  ts.forEachChild(node, (child) => void found.push(...strings(child)));
  return found;
}

test('guardrail.no-shell (W1): nothing in src spawns through a shell', () => {
  expect(
    find(
      (node) =>
        ts.isPropertyAssignment(node) &&
        node.name.getText() === 'shell' &&
        node.initializer.kind !== ts.SyntaxKind.FalseKeyword &&
        'shell must be false',
    ),
  ).toEqual([]);
});

test('guardrail.no-error-assign (M4): a refusal is a Refusal, not Object.assign(new Error)', () => {
  expect(
    find(
      (node) =>
        called(node, 'Object.assign') &&
        node.arguments?.[0] !== undefined &&
        ts.isNewExpression(node.arguments[0]) &&
        node.arguments[0].expression.getText().endsWith('Error') &&
        'use Refusal',
    ),
  ).toEqual([]);
});

test('guardrail.schemas-at-boundaries (T1): zod object schemas live in the boundary modules', () => {
  expect(
    find(
      (node) =>
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        /^(object|strictObject|looseObject)$/.test(node.expression.name.text) &&
        'declare schemas in contracts, config, session, review, host, setup or a tracker',
      /^src\/(contracts|config|session|review|host|setup|tracker\/[^/]+)\.ts$/,
    ),
  ).toEqual([]);
});

test('guardrail.plain-error (M4): `throw new Error` only in pure parsers whose callers wrap it', () => {
  expect(
    find(
      (node) =>
        ts.isThrowStatement(node) &&
        called(node.expression, 'Error') &&
        'throw a Refusal with an id and a next command',
      /^src\/(contracts|session)\.ts$/,
    ),
  ).toEqual([]);
});

const diffArgv = (node: ts.Node): node is ts.ArrayLiteralExpression =>
  ts.isArrayLiteralExpression(node) &&
  node.elements[0] !== undefined &&
  ts.isStringLiteralLike(node.elements[0]) &&
  node.elements[0].text === 'diff';
const twoDot = /(?<!\.)\.\.(?!\.)/;

test('guardrail.diff-no-renames (G1): every git diff argv passes --no-renames', () => {
  expect(sources.flatMap((tree) => (tree.getText().includes("'diff'") ? [1] : []))).not.toEqual([]);
  expect(
    find(
      (node) =>
        diffArgv(node) && !strings(node).includes('--no-renames') && 'diff without --no-renames',
    ),
  ).toEqual([]);
});

test('guardrail.diff-three-dot (G1): no git diff uses a two-dot range', () => {
  expect(
    find((node) =>
      (diffArgv(node) && strings(node).some((text) => twoDot.test(text))) ||
      // The range also travels as an argument: git.diff(from, to, '..').
      (ts.isCallExpression(node) &&
        /\bdiff$/.test(node.expression.getText()) &&
        node.arguments.some((a) => ts.isStringLiteralLike(a) && a.text === '..'))
        ? 'two-dot range'
        : false,
    ),
  ).toEqual([]);
});

/** The problem id of `new Refusal(code, id, msg, cmd)`, `refuse(ok, id, cmd)`, `refusal(id, cmd)`. */
const problemId = (node: ts.Node) =>
  called(node, 'Refusal') || called(node, 'refuse')
    ? node.arguments?.[1]
    : called(node, 'refusal')
      ? node.arguments?.[0]
      : undefined;
const catalogue: Record<string, [number, string?, Record<string, string>?]> = JSON.parse(
  readFileSync('templates/problems.json', 'utf8'),
);

test('guardrail.problem-id (N1): literal problem ids are <area>.<name>', () => {
  expect(Object.keys(catalogue).filter((id) => !/^[a-z-]+\.[a-z-]+$/.test(id))).toEqual([]);
  expect(
    find((node) => {
      const id = problemId(node);
      const literals = !id
        ? []
        : ts.isConditionalExpression(id)
          ? [id.whenTrue, id.whenFalse]
          : [id];
      const bad = literals
        .filter(ts.isStringLiteralLike)
        .map((literal) => literal.text)
        .filter((text) => !/^[a-z-]+\.[a-z-]+$/.test(text));
      return bad.length > 0 && `problem id ${bad.join(', ')}`;
    }),
  ).toEqual([]);
});

test('guardrail.problem-catalogue (O2, M3): catalogued exit classes and no unused entry', () => {
  const classes = [2, 3, 4, 5, 7, 8];
  const text = sources.map((tree) => tree.text).join('\n');
  // An id is used as a literal, or built from a template such as `env.${name}-failed`.
  const used = (id: string) =>
    text.includes(`'${id}'`) ||
    [...text.matchAll(/`([a-z.-]*)\$\{[\w.]+\}([a-z.-]*)`/g)].some(
      ([, head, tail]) => id.startsWith(head!) && id.endsWith(tail!) && head + tail !== '',
    );
  expect(Object.entries(catalogue).filter(([, [code]]) => !classes.includes(code))).toEqual([]);
  expect(Object.keys(catalogue).filter((id) => !used(id))).toEqual([]);
  expect(
    Object.values(catalogue)
      .flatMap(([, , codes]) => Object.keys(codes ?? {}).map(Number))
      .filter((code) => !classes.includes(code)),
  ).toEqual([]);
  expect(
    sources
      .filter((tree) => !tree.fileName.endsWith('/contracts.ts'))
      .flatMap((tree) => tree.text.match(/new Refusal\(/g) ?? []),
  ).toEqual([]);
});

test('guardrail.next-not-help (O1): no next command is `adlc --help`', () => {
  expect(
    find((node) => ts.isStringLiteralLike(node) && node.text === 'adlc --help' && 'adlc --help'),
  ).toEqual([]);
});

test('guardrail.next-no-placeholder (O1): no next command has a <placeholder>', () => {
  expect(
    find(
      (node) =>
        (ts.isStringLiteralLike(node) || ts.isTemplateExpression(node)) &&
        !ts.isStringLiteralLike(node.parent) &&
        strings(node).some((text) => /^(adlc|git|npm|cd) .*<[a-z-]+>/.test(text)) &&
        'placeholder in a printed command',
    ),
  ).toEqual([]);
});

/** Exported names per src file, and the names every src and test file imports from it. */
function exportsAndImports(fixture?: Record<string, string>) {
  const paths = fixture
    ? Object.keys(fixture)
    : [...sources.map((s) => s.fileName), ...glob('test/**/*.ts')];
  const options = {
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    skipLibCheck: true,
    types: [],
  };
  const host = ts.createCompilerHost(options);
  if (fixture) {
    const files = new Map(
      Object.entries(fixture).map(([file, text]) => [resolve(file).replaceAll('\\', '/'), text]),
    );
    const exists = host.fileExists.bind(host),
      read = host.readFile.bind(host);
    host.fileExists = (file) => files.has(resolve(file).replaceAll('\\', '/')) || exists(file);
    host.readFile = (file) => files.get(resolve(file).replaceAll('\\', '/')) ?? read(file);
  }
  const program = ts.createProgram(paths, options, host),
    checker = program.getTypeChecker();
  const local = (file: string) => relative(resolve('.'), file).replaceAll('\\', '/');
  const roots = new Set(paths.map(local));
  const exported = new Map<string, Map<string, ts.Node>>();
  const used = new Map<string, Set<string>>();
  const use = (file: string, name: string) =>
    used.set(file, (used.get(file) ?? new Set()).add(name));
  for (const tree of program.getSourceFiles()) {
    const file = local(tree.fileName);
    if (!roots.has(file)) continue;
    const members = (node: ts.Node) => {
      let symbol: ts.Symbol | undefined;
      if (ts.isPropertyAccessExpression(node)) symbol = checker.getSymbolAtLocation(node.name);
      else if (
        ts.isBindingElement(node) &&
        ts.isObjectBindingPattern(node.parent) &&
        ts.isVariableDeclaration(node.parent.parent) &&
        node.parent.parent.initializer
      ) {
        const name = node.propertyName ?? node.name;
        if (ts.isIdentifier(name))
          symbol = checker.getTypeAtLocation(node.parent.parent.initializer).getProperty(name.text);
      }
      for (const decl of symbol?.declarations ?? []) {
        const target = local(decl.getSourceFile().fileName);
        if (target !== file && target.startsWith('src/')) use(target, symbol!.name);
      }
      ts.forEachChild(node, members);
    };
    members(tree);
    const names = new Map<string, ts.Node>();
    for (const statement of tree.statements) {
      const specifier =
        (ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement)) &&
        statement.moduleSpecifier &&
        ts.isStringLiteralLike(statement.moduleSpecifier)
          ? statement.moduleSpecifier.text
          : undefined;
      if (specifier?.startsWith('.')) {
        const target = posix
          .normalize(posix.join(posix.dirname(file), specifier))
          .replace(/\.js$/, '.ts');
        const bindings = ts.isImportDeclaration(statement)
          ? statement.importClause?.namedBindings
          : (statement as ts.ExportDeclaration).exportClause;
        if (bindings && (ts.isNamedImports(bindings) || ts.isNamedExports(bindings)))
          for (const element of bindings.elements)
            use(target, (element.propertyName ?? element.name).text);
      }
      if (ts.isExportDeclaration(statement)) {
        if (statement.exportClause && ts.isNamedExports(statement.exportClause))
          for (const element of statement.exportClause.elements)
            names.set(element.name.text, element);
        continue;
      }
      if (
        !ts.canHaveModifiers(statement) ||
        !ts.getModifiers(statement)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
      )
        continue;
      if (ts.isVariableStatement(statement)) {
        for (const declaration of statement.declarationList.declarations)
          if (ts.isIdentifier(declaration.name)) names.set(declaration.name.text, declaration);
      } else {
        const name = (statement as ts.FunctionDeclaration).name;
        if (name) names.set(name.text, statement);
      }
    }
    if (file.startsWith('src/')) exported.set(file, names);
  }
  return { exported, used };
}

test('guardrail.unused-export (L1): every src export is imported by another src or test file', () => {
  const { exported, used } = exportsAndImports();
  expect([...exported.values()].reduce((total, names) => total + names.size, 0)).toBeGreaterThan(
    20,
  );
  const unused = [...exported].flatMap(([file, names]) =>
    [...names]
      .filter(([name]) => !used.get(file)?.has(name))
      .map(([name, node]) => `${line(node)} ${name}`),
  );
  expect(unused).toEqual([]);
});

test('guardrail.namespace-imports-do-not-hide-unused-exports', () => {
  const { exported, used } = exportsAndImports({
    'src/guard-fixture.ts':
      'export const used = 1; export const dynamic = 2; export const unusedForGuard = 3;',
    'test/guard-fixture.ts':
      "import * as C from '../src/guard-fixture.js'; const { used } = C; void used; void (await import('../src/guard-fixture.js')).dynamic;",
  });
  const unused = [...exported].flatMap(([file, names]) =>
    [...names.keys()].filter((name) => !used.get(file)?.has(name)).map((name) => `${file} ${name}`),
  );
  expect(unused).toEqual(['src/guard-fixture.ts unusedForGuard']);
});

// DESIGN §12: one table row per milestone; the acceptance ids are the backticked `area.name` cells.
const built = ['M0', 'M1', 'M2·0', 'M2', 'M3', 'M4', 'M5', 'M6', 'Parity (R64)'];
const acceptanceId = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\.[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*)+$/;
const milestones = new Map(
  readFileSync('docs/design/DESIGN.md', 'utf8')
    .split(/\r?\n/)
    .flatMap((row) => {
      const cells = row.split(/(?<!\\)\|/);
      const name = cells[1]?.match(/^\s*\*\*(M\d+(?:·\d+)?|Parity \(R64\))\*\*/)?.[1];
      if (!name || cells.length < 5) return [];
      const ids = [
        ...cells
          .slice(3)
          .join('|')
          .matchAll(/`([^`]+)`/g),
      ]
        .map((m) => m[1]!)
        .filter((id) => acceptanceId.test(id) && !/\.(ts|md|ya?ml|json)$/.test(id));
      return [[name, [...new Set(ids)]] as const];
    }),
);
/**
 * Titles of every test in test/. For `test.each(table)('%s', …)` the id is the first cell of
 * each row, so those cells count as titles too.
 */
function testTitles() {
  const titles: string[] = [];
  const visit = (node: ts.Node) => {
    if (
      ts.isCallExpression(node) &&
      /^(test|it|describe)\b/.test(node.expression.getText()) &&
      node.arguments[0] &&
      (ts.isStringLiteralLike(node.arguments[0]) || ts.isTemplateExpression(node.arguments[0]))
    )
      titles.push(...strings(node.arguments[0]));
    const table =
      ts.isCallExpression(node) &&
      ts.isCallExpression(node.expression) &&
      /^(test|it|describe)\b.*\.each$/.test(node.expression.expression.getText()) &&
      node.expression.arguments[0];
    if (table && ts.isArrayLiteralExpression(table))
      for (const row of table.elements) {
        const cell = ts.isArrayLiteralExpression(row) ? row.elements[0] : row;
        if (cell && ts.isStringLiteralLike(cell)) titles.push(cell.text);
      }
    ts.forEachChild(node, visit);
  };
  for (const file of glob('test/**/*.test.ts')) visit(parse(file));
  return titles;
}
const titles = testTitles();
test.each(['m3fix-', 'm4fix-', 'm5fix-', 'integration-fix'])(
  'guardrail.spec-sync: %s regression files are included in the acceptance scan',
  (prefix) => {
    const files = glob(`test/${prefix}*.test.ts`);
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const tree = parse(file);
      expect(
        tree.statements.some(
          (s) =>
            ts.isExpressionStatement(s) &&
            ts.isCallExpression(s.expression) &&
            /^(test|it)\b/.test(s.expression.expression.getText()),
        ),
      ).toBe(true);
      expect(titles.some((title) => readFileSync(file, 'utf8').includes(title))).toBe(true);
    }
  },
);
// ADR 0001 toolchain/host probes need external binaries or a real host; stubs cannot prove them.
const manualSpikes: Record<string, string> = {
  'spike.gh-flags':
    'ADR 0001: installed gh help and live GitHub semantics; no network-dependent CI probe',
  'spike.openspec-json':
    'ADR 0001: pinned real OpenSpec CLI toolchain probe; stub JSON is not conformance',
  'spike.hook-agent-type':
    'ADR 0001: requires a live Claude subagent hook payload; documentation only so far',
  'spike.hook-missing-binary-blocks':
    'ADR 0001: requires a live host on Windows/Linux; end-to-end result remains unverified',
  'spike.powershell-tool-payload':
    'ADR 0001: requires a real PowerShell tool hook payload; documentation only so far',
};
test('guardrail.manual-spikes: only named M0 probes have an ADR 0001 rationale', () => {
  for (const [id, reason] of Object.entries(manualSpikes)) {
    expect(milestones.get('M0')).toContain(id);
    expect(reason).toMatch(/^ADR 0001: .+/);
  }
});
const missing = (milestone: string) =>
  (milestones.get(milestone) ?? []).filter(
    (id) =>
      !titles.some((title) => title.includes(id)) &&
      !(milestone === 'M0' && Object.hasOwn(manualSpikes, id)),
  );

test('guardrail.spec-sync: DESIGN §12 lists milestones M0 to M6 with acceptance ids', () => {
  expect([...milestones.keys()]).toEqual([
    'M0',
    'M1',
    'M2·0',
    'M2',
    'M3',
    'M4',
    'M5',
    'M6',
    'Parity (R64)',
  ]);
  for (const ids of milestones.values()) expect(ids.length).toBeGreaterThan(5);
  const later = [...milestones.keys()].filter((name) => !built.includes(name));
  // Reported, not failed: milestones that are not built yet.
  process.stdout.write(
    `spec-sync: ${later.map((name) => `${name} ${milestones.get(name)!.length - missing(name).length}/${milestones.get(name)!.length}`).join(', ')} acceptance ids have a test\n` +
      (strict
        ? later.map((name) => `  ${name} missing: ${missing(name).join(' ')}\n`).join('')
        : ''),
  );
});

test.each(built)(
  'guardrail.spec-sync: every %s acceptance id in DESIGN §12 names a test (Q1)',
  (name) => {
    expect(milestones.get(name)!.length).toBeGreaterThan(5);
    expect(missing(name)).toEqual([]);
  },
);
