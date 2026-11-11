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
const sectionNames = ['Brief', 'Evidence', 'Decisions', 'Answers', 'Plan', 'Handoff', 'Result'];
export function splitDoc(text: string) {
  const m = text.replaceAll('\r\n', '\n').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  return { header: m?.[1] ?? '', body: m?.[2] ?? '' };
}
export function section(body: string, name: string): string {
  const matches = [
    ...body.matchAll(new RegExp(`^## ${name}\\n([\\s\\S]*?)(?=^## |$(?![\\s\\S]))`, 'gm')),
  ];
  if (matches.length > 1) throw new Error(`Duplicate ${name} section`);
  return matches[0]?.[1]?.trim() ?? '';
}
export function putSection(body: string, name: string, value: string): string {
  if (/^#{1,6}(?:\s|$)/m.test(value)) throw new Error('Section text cannot contain headings');
  if (!body.trim()) body = sectionNames.map((n) => `## ${n}\n\n`).join('');
  section(body, name);
  const pattern = new RegExp(`^## ${name}\\n[\\s\\S]*?(?=^## |$(?![\\s\\S]))`, 'm');
  if (!pattern.test(body)) return `${body.trimEnd()}\n\n## ${name}\n${value.trim()}\n`;
  return body.replace(pattern, () => `## ${name}\n${value.trim()}\n\n`);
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
  const measure = text.match(/^Measure:\s*(.+)$/m)?.[1];
  if (measure && (measure.split('/').length !== 4 || measure.split('/').some((s) => !s.trim())))
    throw new Error('Measure needs metric / baseline / target / check-back date');
  return {
    ac: ac.map((m) => `AC${m[1]}`),
    ui: ac.filter((m) => /\[ui\]/.test(m[2]!)).map((m) => `AC${m[1]}`),
    size,
    disposition,
    measure,
  };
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
export const verification = (body: string) =>
  section(body.replaceAll('\r\n', '\n'), 'Verification');
export const ticketSkeleton = '## Problem\n\n## Outcome\n\n## Out of scope\n\n## Verification\n';
export function overlaps(a: string[], b: string[]) {
  const prefix = (g: string) => g.split(/[?*[{]/)[0]!;
  return a.some((x) =>
    b.some((y) => prefix(x).startsWith(prefix(y)) || prefix(y).startsWith(prefix(x))),
  );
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
const sectionText = z
  .string()
  .min(1)
  .refine((s) => !/^#{1,6}(?:\s|$)/m.test(s), 'Section text cannot contain headings');
export const inputSchemas = {
  'office-hours': z.strictObject({ brief: sectionText }),
  gather: z.strictObject({ evidence: sectionText }),
  grill: z.strictObject({ decisions: sectionText }),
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
  ticket: [
    'new "<title>" | edit <key> [--title --kind --size --priority --blocked-by --label --files --source --add-source --body]',
    'Create or edit a ticket',
  ],
  start: [
    '<key> [--human plan,verify] [--spawn] [--allow-overlap]',
    'Claim a ticket and create its worktree',
  ],
  take: ['<key> [--steal]', 'Take a released claim or resume'],
  handoff: ['<key> -m "<note>"', 'Release the claim'],
  split: ['<key> --into "<title>"… [--kind evidence]', 'Split into child tickets'],
  drop: ['<key> --reason "<reason>" [--defer] (human-only)', 'Drop or defer a session'],
  next: [
    '[key] [--card] [--role orchestrator|intake|triage|explorer|builder|reviewer]',
    'Show the next action or stage card',
  ],
  advance: ['<key> [--input <file|->]', 'Validate the current gate and advance'],
  regress: [
    '<key> <stage> --kind narrow|material --reason "…"',
    'Return to an earlier stage for repair',
  ],
  proof: ['<key> [check…]', 'Run configured checks and record proof'],
  wait: [
    '<key> --reason reserved|irreversible|credentials|external -q "…"',
    'Stop for human answers',
  ],
  approve: ['<key> [-m "…"] [--no] (human-only)', 'Answer or approve a human stop'],
  status: ['[key] [--ready] [--human]', 'List tickets and session state'],
};
export const usage =
  'Usage: adlc <command> [--json] [-C <path>]\n\n  Command / arguments                                            Purpose\n' +
  Object.entries(commands)
    .map(([name, [synopsis, purpose]]) => `  ${`${name} ${synopsis}`.padEnd(100)} ${purpose}`)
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
  label: { type: 'string', multiple: true },
  files: { type: 'string', multiple: true },
  source: { type: 'string' },
  'add-source': { type: 'string', multiple: true },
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
  spawn: { type: 'boolean' },
  steal: { type: 'boolean' },
  'allow-overlap': { type: 'boolean' },
  into: { type: 'string', multiple: true },
  defer: { type: 'boolean' },
} as const;

export function human(value: unknown): string {
  if (typeof value === 'string') return value;
  if (!value || typeof value !== 'object') return usage;
  const d = value as Record<string, unknown>;
  if (Array.isArray(d.rows)) return d.rows.map(human).join('\n') || 'No matching tickets';
  if (d.rows && typeof d.rows === 'object')
    return Object.entries(d.rows)
      .map(
        ([name, row]) => `${name}: ${(row as { exit: number }).exit === 0 ? 'passed' : 'failed'}`,
      )
      .join('\n');
  const wait = d.wait as { reason: string } | undefined;
  const summary = [d.key, d.stage, d.state, wait?.reason, d.title].filter(Boolean).join(' ');
  return d.state === 'invalid' ? `${summary}\n  NEXT: ${(d.next as { cmd: string }).cmd}` : summary;
}
