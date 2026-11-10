import { z } from 'zod';
import { matchesGlob } from 'node:path';

export const stages = [
  'office-hours',
  'gather',
  'grill',
  'plan',
  'build',
  'verify',
  'land',
] as const;
export const keySchema = z.string().regex(/^t-[1-9]\d*$/);
export const sizeSchema = z.enum(['xs', 's', 'm', 'l']);
export const reasons = [
  'approve-brief',
  'scope-change',
  'stuck',
  'policy',
  'reserved',
  'irreversible',
  'credentials',
  'external',
  'deferred',
] as const;
export class Refusal extends Error {
  code: number;
  id: string;
  cmd: string;
  fix: string;
  constructor(code: number, id: string, msg: string, cmd: string, fix = cmd) {
    super(msg);
    this.code = code;
    this.id = id;
    this.cmd = cmd;
    this.fix = fix;
  }
}
export function requireThat(
  ok: unknown,
  id: string,
  msg: string,
  cmd: string,
  code = 3,
): asserts ok {
  if (!ok) throw new Refusal(code, id, msg, cmd);
}
const sectionNames = [
  'Brief',
  'Evidence',
  'Decisions',
  'Answers',
  'Plan',
  'Handoff',
  'Result',
] as const;
export function section(body: string, name: string): string {
  return (
    body
      .match(new RegExp(`^## ${name}[^\\n]*\\n([\\s\\S]*?)(?=^## |$(?![\\s\\S]))`, 'm'))?.[1]
      .trim() ?? ''
  );
}
export function putSection(body: string, name: string, value: string): string {
  return sectionNames
    .map((n) => `## ${n}\n${n === name ? value.trim() : section(body, n)}\n`)
    .join('\n');
}
export function brief(text: string) {
  const ac = [...text.matchAll(/^\s*AC(\d+)\s*[:.)-]\s*(.+)$/gm)];
  const size = sizeSchema.parse(text.match(/^Size:\s*(\S+)\s*$/m)?.[1]);
  const disposition = z
    .enum(['proceed', 'defer', 'cancel'])
    .parse(text.match(/^Disposition:\s*(\S+)\s*$/m)?.[1]);
  if (
    !['Problem', 'Outcome', 'Non-goals'].every((n) =>
      new RegExp(`^${n}:\\s*\\S`, 'm').test(text),
    ) ||
    !ac.length ||
    ac.some((m) => !(/Given.+When.+Then/i.test(m[2]!) || /`[^`]+`/.test(m[2]!)))
  )
    throw new Error('Brief needs Problem, Outcome, Non-goals and checkable AC1..n');
  if (new Set(ac.map((m) => m[1])).size !== ac.length) throw new Error('Duplicate AC');
  return { ac: ac.map((m) => `AC${m[1]}`), size, disposition };
}
export function evidence(text: string) {
  const rows = text
    .split('\n')
    .map((l) =>
      l
        .trim()
        .replace(/^\|\s*|\s*\|$/g, '')
        .split('|')
        .map((v) => v.trim()),
    )
    .filter((r) => /^E\d+$/.test(r[0] ?? ''));
  if (
    !rows.length ||
    rows.some(
      (r) => r.length !== 4 || !r[1] || !r[2] || !['verified', 'contradicts-brief'].includes(r[3]!),
    ) ||
    new Set(rows.map((r) => r[0])).size !== rows.length
  )
    throw new Error('Evidence needs E1 | claim | path:line or URL | verified');
  return rows.map((r) => ({ id: r[0]!, claim: r[1]!, cite: r[2]!, status: r[3]! }));
}
export function decisions(text: string, evidenceIds: string[], answers: string[]) {
  const rows = text.split('\n').filter((l) => l.trim());
  if (!rows.length) throw new Error('Decisions cannot be empty');
  for (const row of rows) {
    const m = row.match(
      /^-?\s*D\d+ \((fact|intent)\) Q:\s*(.+?) A:\s*(.+?) by:\s*(agent|human) cite:\s*(\S+)\s*$/,
    );
    if (!m || /^(open|pending|unanswered|\?)$/i.test(m[3]!))
      throw new Error('Decision needs kind, Q, A, by and cite');
    if (
      m[1] === 'intent'
        ? m[4] !== 'human' || !answers.includes(m[5]!)
        : m[4] !== 'agent' || !(evidenceIds.includes(m[5]!) || cite(m[5]!))
    )
      throw new Error('Fact needs evidence; intent needs a recorded human H<n> answer');
  }
  return rows;
}
export function cite(value: string) {
  const m = value.match(/^([^:\n]+):(\d+)$/);
  return m &&
    Number(m[2]) > 0 &&
    !m[1]!.includes('..') &&
    !m[1]!.startsWith('/') &&
    !m[1]!.includes('\\')
    ? { path: m[1]!, line: Number(m[2]) }
    : null;
}
export function scope(globs: string[]) {
  if (
    !globs.length ||
    globs.some(
      (g) =>
        g.startsWith('/') ||
        g.includes('\\') ||
        g.split('/').includes('..') ||
        !g.split('/').some((s) => /^[a-zA-Z0-9_.-]+$/.test(s) && s !== '.'),
    )
  )
    throw new Error('Scope needs globs with a literal segment');
  return globs;
}
export function tasks(text: string, ac: string[], checks: string[], size: string) {
  const rows = text.split('\n').filter((l) => /^- \[[ x]\]/.test(l));
  if (!rows.length || (['xs', 's'].includes(size) && rows.length > 5))
    throw new Error('Plan needs 1–5 tasks for xs/s');
  const names = new Set<string>();
  for (const row of rows) {
    if (!/^- \[[ x]\] T\d+\s+/.test(row) || !/\[AC\d+\]/.test(row))
      throw new Error('Task needs T<n> and [AC<n>]');
    const selected =
      row
        .match(/\(check:\s*([^)]+)\)/)?.[1]
        .split(/[ ,]+/)
        .filter(Boolean) ?? [];
    if (!selected.length || selected.some((n) => !checks.includes(n)))
      throw new Error('Task needs configured checks');
    selected.forEach((n) => names.add(n));
  }
  if (ac.some((id) => !rows.some((r) => r.includes(`[${id}]`))))
    throw new Error('Every AC needs a task');
  return { rows, checks: [...names], done: rows.filter((r) => r.startsWith('- [x]')).length };
}
export const onlyBoxFlips = (before: string, after: string) =>
  before.replace(/^- \[[ x]\]/gm, '- [ ]') === after.replace(/^- \[[ x]\]/gm, '- [ ]');
export const product = (paths: string[]) =>
  paths.filter((p) => !p.startsWith('.adlc/') && !p.startsWith('openspec/'));
export const inScope = (path: string, globs: string[]) => globs.some((g) => matchesGlob(path, g));
export const budgets: Record<string, [number, number]> = {
  xs: [3, 150],
  s: [10, 500],
  m: [30, 2000],
  l: [Infinity, Infinity],
};
export const inputSchemas = {
  'office-hours': z.strictObject({ brief: z.string().min(1) }),
  gather: z.strictObject({ evidence: z.string().min(1) }),
  grill: z.strictObject({ decisions: z.string().min(1) }),
  plan: z.strictObject({ scope: z.array(z.string()).min(1) }),
};
export const examples: Record<string, string> = {
  'office-hours':
    'brief: |\n  Problem: Missing greeting\n  Outcome: Print greeting\n  Non-goals: Networking\n  AC1: `src/hello.ts` prints `hello`\n  Size: xs\n  Disposition: proceed',
  gather: 'evidence: |\n  E1 | Entry point exists | src/cli.ts:1 | verified',
  grill: 'decisions: |\n  D1 (fact) Q: Entry? A: CLI. by: agent cite: E1',
  plan: 'scope: ["src/**", "test/**"]',
};

export const commands = {
  ticket: 'new "<title>" | edit <key> [--title --kind --size --priority --blocked-by --body]',
  start: '<key> [--human plan,verify]',
  next: '[key] [--card] [--role explorer|builder|reviewer]',
  advance: '<key> [--input <file|->]',
  regress: '<key> <stage> --kind narrow|material --reason "…"',
  proof: '<key> [check…]',
  wait: '<key> --reason reserved|irreversible|credentials|external -q "…"',
  approve: '<key> [-m "…"] [--no] (human-only)',
  status: '[key] [--ready] [--human]',
};
export const usage =
  'Usage: adlc <command> [--json] [-C <path>]\n\n' +
  Object.entries(commands)
    .map(([name, synopsis]) => `  ${name} ${synopsis}`)
    .join('\n');
export const options = {
  json: { type: 'boolean' },
  C: { type: 'string' },
  help: { type: 'boolean' },
  version: { type: 'boolean' },
  kind: { type: 'string' },
  priority: { type: 'string' },
  size: { type: 'string' },
  title: { type: 'string' },
  'blocked-by': { type: 'string', multiple: true },
  labels: { type: 'string' },
  body: { type: 'string' },
  input: { type: 'string' },
  human: { type: 'string' },
  ready: { type: 'boolean' },
  card: { type: 'boolean' },
  role: { type: 'string' },
  reason: { type: 'string' },
  q: { type: 'string', multiple: true },
  m: { type: 'string', multiple: true },
  no: { type: 'boolean' },
} as const;
