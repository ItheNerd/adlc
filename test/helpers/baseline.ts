import { readFileSync } from 'node:fs';
import ts from 'typescript';

export const matchesTitle = (title: string, citation: string) => title === citation;

export function declarations(source: string) {
  const titles: { title: string; skipped: boolean }[] = [];
  const visit = (node: ts.Node, parentSkipped = false) => {
    let skipped = parentSkipped;
    if (ts.isCallExpression(node)) {
      const expression = node.expression.getText();
      if (/^(?:test|it|describe|xtest|xit|xdescribe)\b/.test(expression)) {
        skipped ||= /^(?:xtest|xit|xdescribe)\b|\.(?:skip|todo|skipIf|runIf)\b/.test(expression);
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
        if (
          !/^(?:describe|xdescribe)\b/.test(expression) &&
          title &&
          ts.isStringLiteralLike(title)
        ) {
          const input =
            ts.isCallExpression(node.expression) &&
            node.expression.expression.getText().endsWith('.each') &&
            node.expression.arguments[0];
          const table = input && ts.isAsExpression(input) ? input.expression : input;
          if (table && ts.isArrayLiteralExpression(table)) {
            for (const row of table.elements) {
              const cells = ts.isArrayLiteralExpression(row) ? row.elements : [row];
              let i = 0;
              titles.push({
                title: title.text.replace(/%[sdi]/g, () => {
                  const cell = cells[i++];
                  return cell && ts.isStringLiteralLike(cell) ? cell.text : (cell?.getText() ?? '');
                }),
                skipped,
              });
            }
          } else titles.push({ title: title.text, skipped });
        }
      }
    }
    ts.forEachChild(node, (child) => visit(child, skipped));
  };
  visit(ts.createSourceFile('tests.ts', source, ts.ScriptTarget.Latest, true));
  return titles;
}

type Entry = { id: string; status: string; evidence: { tests?: string[] } };
type Report = {
  testResults: { name: string; assertionResults: { title: string; status: string }[] }[];
};

export function checkPassed(entries: Entry[], report: Report) {
  const results = report.testResults.flatMap((file) => {
    const declared = declarations(readFileSync(file.name, 'utf8'));
    return file.assertionResults.map((result) => ({
      ...result,
      skipped: declared.some((test) => test.skipped && matchesTitle(test.title, result.title)),
    }));
  });
  for (const entry of entries.filter((row) => row.status === 'met')) {
    for (const citation of entry.evidence.tests ?? []) {
      const matches = results.filter((result) => matchesTitle(result.title, citation));
      if (!matches.length || matches.some((result) => result.status !== 'passed' || result.skipped))
        throw new Error(`${entry.id}: cited test did not pass in this run: ${citation}`);
    }
  }
}
