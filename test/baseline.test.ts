import { globSync, readFileSync } from 'node:fs';
import ts from 'typescript';
import { expect, test } from 'vite-plus/test';
import { parse } from 'yaml';
import { z } from 'zod';

const read = (file: string) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const nonempty = z.string().trim().min(1);
const common = { id: z.string().regex(/^B\d+$/), requirement: nonempty, source: nonempty };
const trace = z
  .array(
    z.discriminatedUnion('status', [
      z.strictObject({
        ...common,
        status: z.literal('met'),
        evidence: z.strictObject({ tests: z.array(nonempty).min(1) }),
      }),
      z.strictObject({
        ...common,
        status: z.literal('recipe'),
        evidence: z.strictObject({ readme_heading: nonempty }),
      }),
      z.strictObject({
        ...common,
        status: z.literal('judgement'),
        evidence: z.strictObject({
          design_line: nonempty,
          card: z.string().regex(/^cards\/[\w-]+\.md$/),
          card_line: nonempty,
        }),
      }),
    ]),
  )
  .parse(parse(read('docs/baseline/TRACE.yaml')));

// Like spec-sync, read literal titles and the first cell of inline test.each tables via TS AST.
function testTitles() {
  const titles: { title: string; skipped: boolean }[] = [];
  const visit = (node: ts.Node, parentSkipped = false) => {
    let skipped = parentSkipped;
    if (ts.isCallExpression(node)) {
      const expression = node.expression.getText();
      const declaration = /^(?:test|it|describe|xtest|xit|xdescribe)\b/.test(expression);
      if (declaration) {
        skipped ||= /^(?:xtest|xit|xdescribe)\b|\.(?:skip|todo|skipIf)\b/.test(expression);
        skipped ||= node.arguments.some(
          (arg) =>
            ts.isObjectLiteralExpression(arg) &&
            arg.properties.some(
              (p) =>
                ts.isPropertyAssignment(p) &&
                p.name.getText() === 'skip' &&
                p.initializer.kind !== ts.SyntaxKind.FalseKeyword,
            ),
        );
        const title = node.arguments[0];
        if (!/^(?:describe|xdescribe)\b/.test(expression) && title) {
          if (ts.isStringLiteralLike(title)) titles.push({ title: title.text, skipped });
          if (ts.isTemplateExpression(title))
            titles.push({ title: title.getText().slice(1, -1), skipped });
          const table =
            ts.isCallExpression(node.expression) &&
            node.expression.expression.getText().endsWith('.each') &&
            node.expression.arguments[0];
          if (table && ts.isArrayLiteralExpression(table))
            for (const row of table.elements) {
              const cell = ts.isArrayLiteralExpression(row) ? row.elements[0] : row;
              if (cell && ts.isStringLiteralLike(cell)) titles.push({ title: cell.text, skipped });
            }
        }
      }
    }
    ts.forEachChild(node, (child) => visit(child, skipped));
  };
  for (const file of globSync('test/**/*.ts'))
    visit(ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true));
  return titles;
}
const titles = testTitles();
const design = read('docs/design/DESIGN.md').match(
  /^## 15\..*\n([\s\S]*?)(?=^## |$(?![\s\S]))/m,
)![1]!;
// Recipes in README use bold paragraph headings as well as ATX headings.
const headings = read('README.md')
  .split('\n')
  .filter((line) => /^(?:#{1,6} |\*\*[^*]+\.\*\*)/.test(line));

test('baseline.coverage: every factory and owner requirement has exactly one disposition', () => {
  const requirements = [
    'docs/research/software-factory-baseline.md',
    'docs/research/software-factory-baseline-addendum.md',
  ].flatMap((file) =>
    read(file)
      .split('\n')
      .flatMap((line) => {
        const cells = line.split(/(?<!\\)\|/).map((cell) => cell.trim());
        return /^B\d+$/.test(cells[1] ?? '') && cells.some((cell) => /^(FC|OWNER)$/.test(cell))
          ? [{ id: cells[1]!, requirement: cells[2]! }]
          : [];
      }),
  );
  const ordered = (rows: { id: string; requirement: string }[]) =>
    rows
      .map(({ id, requirement }) => ({ id, requirement }))
      .sort((a, b) => a.id.localeCompare(b.id));
  expect(requirements.length).toBeGreaterThan(0);
  expect(ordered(trace)).toEqual(ordered(requirements));
});

test.each(trace)('baseline.$id: $status evidence still exists', (entry) => {
  if (entry.status === 'met') {
    for (const name of entry.evidence.tests) {
      const matches = titles.filter(({ title }) => title.includes(name));
      expect(matches.length, `${entry.id}: missing test ${name}`).toBeGreaterThan(0);
      expect(
        matches.filter(({ skipped }) => skipped),
        `${entry.id}: skipped test ${name}`,
      ).toEqual([]);
    }
  } else if (entry.status === 'recipe') {
    expect(
      headings.some((line) => line.startsWith(entry.evidence.readme_heading)),
      entry.id,
    ).toBe(true);
  } else {
    expect(design.split('\n'), `${entry.id}: DESIGN §15`).toContain(entry.evidence.design_line);
    expect(read(entry.evidence.card).split('\n'), entry.id).toContain(entry.evidence.card_line);
  }
});
