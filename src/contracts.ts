import type { ParseArgsConfig } from 'node:util';
import { z } from 'zod';
import { isAbsolute, matchesGlob, relative } from 'node:path';
import exampleInputs from '../templates/examples.json' with { type: 'json' };
import problems from '../templates/problems.json' with { type: 'json' };

export const stages = [
  'office-hours',
  'gather',
  'grill',
  'plan',
  'build',
  'verify',
  'land',
] as const;
export type Stage = (typeof stages)[number];
export const keySchema = z.string().regex(/^t-[1-9]\d*$/);
export const kindSchema = z.enum(['change', 'evidence']);
/** The stops an agent may raise with `wait`; these and `stuck` are cleared by a human answer. */
export const agentReasons = ['reserved', 'irreversible', 'credentials', 'external'];
export const answerReasons = [...agentReasons, 'stuck'];
export const humanGates = z.enum(['plan', 'verify', 'merge']);
export function parseKey(key: unknown) {
  const parsed = keySchema.safeParse(key);
  refuse(parsed.success, 'key.invalid', 'adlc status');
  return parsed.data;
}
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
export type ProblemId = keyof typeof problems;
/**
 * A catalogued refusal: templates/problems.json is the one home of each problem's exit code and
 * message. `detail` fills the `{}` in that message, or is the whole message where it has none.
 */
export function refusal(id: ProblemId, cmd: string, detail = '', fix = cmd) {
  const [code, msg = '{}'] = problems[id] as [number, string?];
  return new Refusal(
    code,
    id,
    msg.replace('{}', () => detail),
    cmd,
    fix,
  );
}
export function refuse(ok: unknown, id: ProblemId, cmd: string, detail?: string): asserts ok {
  if (!ok) throw refusal(id, cmd, detail);
}
/** Agent text is data (T2): a heading in it would read as structure to a later parser. */
export const hasHeading = (text: string) => /^#{1,6}(?:\s|$)/m.test(text);
/** Whether `path` is `root` or lies under it; both resolved. */
export function within(root: string, path: string) {
  const rest = relative(root, path);
  return !isAbsolute(rest) && !/^\.\.(?:[/\\]|$)/.test(rest);
}
/** The human-only fence (DESIGN §5): `init` sets ADLC_AGENT=1 in every agent shell. */
export const isAgent = () => process.env.ADLC_AGENT === '1';
/** Done or dropped: a session no command writes again. */
export const terminal = (s: { state: string }) => s.state === 'done' || s.state === 'dropped';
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
  if (hasHeading(value)) throw new Error('Section text cannot contain headings');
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
/** Repository-relative globs that each name a literal segment, so none covers the root; no `/` in braces. */
export const literalGlobs = (globs: string[]) =>
  globs.every(
    (g) =>
      !g.startsWith('/') &&
      !g.includes('\\') &&
      !g.split('/').includes('..') &&
      !/\{[^}]*\//.test(g) &&
      g.split('/').some((s) => /^[a-zA-Z0-9_.-]+$/.test(s) && s !== '.'),
  );
export function scope(globs: string[]) {
  if (!globs.length || !literalGlobs(globs))
    throw new Error('Scope needs globs with a literal segment');
  return globs;
}
const ticketSections = ['Problem', 'Outcome', 'Out of scope', 'Verification'];
export const ticketSkeleton = ticketSections.map((n) => `## ${n}\n\n`).join('');
export function ticketBody(text: string) {
  const body = text.replaceAll('\r\n', '\n');
  for (const name of ticketSections) section(body, name);
  return body;
}
const wild = (segment: string) => /[?*[{]/.test(segment);
/**
 * Whether globs A and B, split on `/`, can match one path (ADR 0013 A2). Two wild segments are
 * assumed to meet. `dir`: B is a context whose `**` may not absorb a segment A names literally.
 */
function meet(a: string[], b: string[], dir: boolean): boolean {
  const [x, y] = [a[0], b[0]],
    rest = a.slice(1);
  if (x === '**') return meet(rest, b, dir) || (y !== undefined && meet(a, b.slice(1), dir));
  if (y === '**')
    return meet(a, b.slice(1), dir) || (!!x && (!dir || wild(x)) && meet(rest, b, dir));
  if (x === undefined || y === undefined) return x === y;
  const same = x === y || (wild(x) ? wild(y) || matchesGlob(y, x) : wild(y) && matchesGlob(x, y));
  return same && meet(rest, b.slice(1), dir);
}
export const overlaps = (a: string[], b: string[], dir = false) =>
  a.some((x) => b.some((y) => meet(x.split('/'), y.split('/'), dir)));
/** A UI ticket (B42): labelled `ui`, or its Verification names a GUI check. */
export const uiTicket = (t: { labels: string[]; body: string }) =>
  t.labels.includes('ui') ||
  /^\W*GUI check:/im.test(section(t.body.replaceAll('\r\n', '\n'), 'Verification'));
type When = { labels?: string[]; paths?: string[]; stages?: string[]; roles?: string[] };
type GuideRow = { name: string; summary: string; match: boolean };
/** Every guide, matches first, each group in config order; a match holds every `when` key. */
export const guideList = (guides: Record<string, { summary: string; when: When }>, ctx: When) =>
  Object.entries(guides)
    .map(([name, { summary, when }]): GuideRow => {
      const holds = ([k, wanted]: [string, string[]]) =>
        k === 'paths'
          ? overlaps(wanted, ctx.paths ?? [], true)
          : wanted.some((w) => ctx[k as keyof When]?.includes(w));
      return { name, summary, match: Object.entries(when).every(holds) };
    })
    .sort((a, b) => Number(b.match) - Number(a.match));
/** The block `next` ends with when guides are configured. */
export const guideBlock = (list: GuideRow[], key: unknown) =>
  [`guides (> = this step; load: adlc next ${key ? `${key as string} ` : ''}--guide <name>):`]
    .concat(list.map((g) => `${g.match ? '>' : ' '} ${g.name}: ${g.summary}`))
    .join('\n');
/** A `protect.commands` entry against command text: its `*`-separated pieces occur in order. */
export const commandMatches = (text: string, entry: string, at = 0) =>
  entry
    .toLowerCase()
    .split('*')
    .every((p) => (at = text.toLowerCase().indexOf(p, at) + p.length) >= p.length);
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
  .refine((s) => !hasHeading(s), 'Section text cannot contain headings');
export const inputSchemas = {
  'office-hours': z.strictObject({ brief: sectionText }),
  gather: z.strictObject({ evidence: sectionText }),
  grill: z.strictObject({ decisions: sectionText }),
  plan: z.strictObject({ scope: z.array(z.string()).min(1) }),
};
/** A complete, valid input per stage and for `review`: the `fix` of an exit-2 input refusal. */
export const examples: Record<string, string> = exampleInputs;
export const reviewExample = exampleInputs.review;
export const evidenceImage = (key: string, path: string) =>
  path.startsWith(`.adlc/evidence/${key}/`) &&
  !/[\\]|(?:^|\/)\.\.?(?:\/|$)/.test(path) &&
  /\.(png|jpe?g|webp|gif)$/i.test(path);
export function human(value: unknown): string {
  if (typeof value === 'string') return value;
  if (!value || typeof value !== 'object') return 'No state';
  const d = value as Record<string, unknown>;
  if (typeof d.area === 'string') return [d.area, d.state, d.detail, '|', d.fix].join(' ');
  if (Array.isArray(d.metrics)) return d.metrics.join('\n');
  const block = Array.isArray(d.guides) ? guideBlock(d.guides as GuideRow[], d.key) : '',
    table = Array.isArray(d.areas) ? (d.areas as Record<string, string>[]) : [],
    tail =
      (block && `\n${block}`) + table.map((a) => `\n${a.area} / ${a.state} / ${a.fix}`).join('');
  if (Array.isArray(d.rows)) return (d.rows.map(human).join('\n') || 'No matching tickets') + tail;
  if (d.rows && typeof d.rows === 'object')
    return Object.entries(d.rows)
      .map(
        ([name, row]) => `${name}: ${(row as { exit: number }).exit === 0 ? 'passed' : 'failed'}`,
      )
      .join('\n');
  const wait = d.wait as { reason: string } | undefined;
  const summary = [d.key, d.stage, d.state, wait?.reason, d.title].filter(Boolean).join(' ');
  return d.state === 'invalid'
    ? `${summary}\n  fix: ${(d.next as { cmd: string }).cmd}`
    : summary +
        (Array.isArray(d.warnings) && d.warnings.length
          ? '; ' + d.warnings.join('; ').replace(/\s+/g, ' ')
          : '') +
        tail;
}

export function isLive(s: { claim: { holder: string | null }; state: string }, done: boolean) {
  return !!s.claim.holder && !terminal(s) && !done;
}
export function admission(
  config: { risk: Record<string, { paths: string[] }> },
  ticket: { key: string; parent: string | null; files: string[]; labels: string[] },
  live: { meta: { key: string; scope: string[] } }[],
  tickets: Map<string, { parent: string | null; files: string[]; labels: string[] }>,
  scope: string[] = [],
) {
  // Once planned, a session's scope replaces its ticket's likely files (DESIGN §3 Admission).
  const mine = scope.length ? scope : ticket.files;
  const ancestors = new Set<string>();
  let parent = ticket.parent;
  while (parent && !ancestors.has(parent)) {
    ancestors.add(parent);
    parent = tickets.get(parent)?.parent ?? null;
  }
  return live.find(({ meta }) => {
    if (meta.key === ticket.key || ancestors.has(meta.key)) return false;
    const other = tickets.get(meta.key),
      files = meta.scope.length ? meta.scope : (other?.files ?? []);
    return (
      !mine.length ||
      !files.length ||
      ticket.labels.includes('solo') ||
      other?.labels.includes('solo') ||
      overlaps(mine, files) ||
      Object.values(config.risk).some((r) => overlaps(mine, r.paths) && overlaps(files, r.paths))
    );
  })?.meta.key;
}

export function readiness(t: {
  status: string;
  size: string | null;
  body: string;
  labels: string[];
}) {
  return [
    ...(!t.size || t.status !== 'open' ? ['missing size or ticket not open'] : []),
    ...(!section(t.body.replaceAll('\r\n', '\n'), 'Verification') ? ['missing Verification'] : []),
    ...(t.labels.includes('needs-review') ? ['needs-review'] : []),
  ];
}

export type CommandResult = {
  data: unknown;
  next: { cmd: string; why: string };
  code?: number;
  output?: string;
};
export type Flags = Record<string, string | boolean | (string | boolean)[] | undefined>;
type CommandInput = { cwd: string; key: string; arg?: string; rest: string[]; values: Flags };
export type DoctorCheck<G, C> = (git: G, config: C) => Promise<string | void>;
export type Command<G, C, D = unknown> = {
  name: string;
  synopsis: string;
  purpose: string;
  help?: string;
  humanOnly?: boolean;
  args?: ParseArgsConfig['options'];
  positionals?: number | 'many';
  key?: 'required' | 'optional' | 'cwd';
  keyPosition?: number;
  session?: 'holder' | 'human' | 'optional';
} & (
  | { bootstrap: (c: CommandInput) => Promise<CommandResult>; run?: never }
  | {
      bootstrap?: never;
      run: (
        c: CommandInput & { git: G; config: C; stale: boolean; doc: D },
      ) => Promise<CommandResult>;
    }
);
export const stringFlag = (v: Flags, name: string) =>
  typeof v[name] === 'string' ? (v[name] as string) : undefined;
export const listFlag = (v: Flags, name: string) =>
  Array.isArray(v[name]) ? v[name].filter((s): s is string => typeof s === 'string') : [];

export type CommandGuard<G, C> = (c: {
  git: G;
  config: C;
  key: string;
  command: string;
  values: Flags;
}) => Promise<void>;
