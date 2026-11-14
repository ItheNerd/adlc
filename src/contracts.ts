import vocabulary from '../templates/vocabulary.json' with { type: 'json' };
import commandData from '../templates/commands.json' with { type: 'json' };
import type { ParseArgsConfig } from 'node:util';
import { z } from 'zod';
import { isAbsolute, matchesGlob, relative } from 'node:path';
import exampleInputs from '../templates/examples.json' with { type: 'json' };
import problems from '../templates/problems.json' with { type: 'json' };

export const stages = Object.keys(vocabulary.stages) as (keyof typeof vocabulary.stages)[];
export const stageInputs = vocabulary.stages;
export const intake = vocabulary.intake;
export type Stage = (typeof stages)[number];
export const keySchema = z.string().regex(/^t-[1-9]\d*$/);
export const kindSchema = z.enum(['change', 'evidence']);
export const agentReasons = ['reserved', 'irreversible', 'credentials', 'external'];
export const answerReasons = [...agentReasons, 'stuck'];
export const humanGates = z.enum(['plan', 'verify', 'merge']);
export function parseKey(key: unknown) {
  const parsed = keySchema.safeParse(key);
  refuse(parsed.success, 'key.invalid', 'adlc status');
  return parsed.data;
}
export const sizeSchema = z.enum(['xs', 's', 'm', 'l']);
export const reasons = Object.keys(vocabulary.reasons) as (keyof typeof vocabulary.reasons)[];
export class Refusal extends Error {
  code!: number;
  id!: string;
  cmd!: string;
  fix!: string;
  constructor(code: number, id: string, msg: string, cmd: string, fix = cmd) {
    super(msg);
    Object.assign(this, { code, id, cmd, fix });
  }
}
export type ProblemId = keyof typeof problems;
type Problem = [number, string?, Record<string, string>?];
export function refusal(id: ProblemId, cmd: string, detail = '', fix: string | number = cmd) {
  const [primary, msg = '{}', alternate = {}] = problems[id] as Problem;
  const code = typeof fix === 'number' ? fix : primary,
    text = code === primary ? msg : alternate[code];
  if (text === undefined) throw new Error(`Uncatalogued exit ${code} for ${id}`);
  // `Message: {}` reads as `Message` when the call site has nothing to add.
  const message = text.replace(/(: )?\{\}/, (_, sep = '') => (detail ? sep + detail : '')),
    repair = typeof fix === 'string' ? fix : cmd;
  return new Refusal(code, id, message, cmd, repair);
}

export function refuse(ok: unknown, id: ProblemId, cmd = 'adlc next', detail?: string): asserts ok {
  if (!ok) throw refusal(id, cmd, detail);
}
export function reason(error: unknown) {
  const i = error instanceof z.ZodError ? error.issues[0] : undefined;
  if (!i) return String((error as Error)?.message ?? error).split('\n')[0]!;
  const more = (error as z.ZodError).issues.length > 1 ? '; see fix for the full shape' : '';
  return [i.path.join('.'), i.message].filter(Boolean).join(': ') + more;
}
export const hasHeading = (text: string) => /^#{1,6}(?:\s|$)/m.test(text);
export function within(root: string, path: string) {
  const rest = relative(root, path);
  return !isAbsolute(rest) && !/^\.\.(?:[/\\]|$)/.test(rest);
}
export const regressCmd = (key: string, stage: string, why: string) =>
  `adlc regress ${key} ${stage} --kind ${stage === 'build' ? 'narrow' : 'material'} --reason "${why}"`;
export const isAgent = () => process.env.ADLC_AGENT === '1';
export const terminal = (s: { state: string }) => s.state === 'done' || s.state === 'dropped';
export const sections = ['Brief', 'Evidence', 'Decisions', 'Answers', 'Plan', 'Handoff', 'Result'];
export function splitDoc(text: string) {
  const m = text.replaceAll('\r\n', '\n').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  return { header: m?.[1] ?? '', body: m?.[2] ?? '' };
}
export function section(text: string, name: string): string {
  const body = text.replaceAll('\r\n', '\n');
  const matches = [
    ...body.matchAll(new RegExp(`^## ${name}\\n([\\s\\S]*?)(?=^## |$(?![\\s\\S]))`, 'gm')),
  ];
  if (matches.length > 1) throw new Error(`Duplicate ${name} section`);
  return matches[0]?.[1]?.trim() ?? '';
}
export function putSection(body: string, name: string, value: string): string {
  if (hasHeading(value)) throw new Error('Section text cannot contain headings');
  if (!body.trim()) body = sections.map((n) => `## ${n}\n\n`).join('');
  section(body, name);
  const pattern = new RegExp(`^## ${name}\\n[\\s\\S]*?(?=^## |$(?![\\s\\S]))`, 'm');
  if (!pattern.test(body)) return `${body.trimEnd()}\n\n## ${name}\n${value.trim()}\n`;
  return body.replace(pattern, () => `## ${name}\n${value.trim()}\n\n`);
}
export function brief(text: string) {
  const ac = [...text.matchAll(/^\s*AC(\d+)\s*[:.)-]\s*(.+)$/gm)];
  const field = (name: string) => text.match(new RegExp(`^${name}:\\s*(\\S+)\\s*$`, 'm'))?.[1];
  const size = sizeSchema.parse(field('Size'), { error: () => 'Brief needs Size: xs, s, m or l' });
  const disposition = z
    .enum(['proceed', 'defer', 'cancel'])
    .parse(field('Disposition'), { error: () => 'Brief needs Disposition: proceed|defer|cancel' });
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
        .replace(/^\s*\||\|\s*$/g, '')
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
  const m = value.match(/^([^:\n]+):(?:\d+-)?(\d+)$/); // path:line or path:first-last
  if (!m || Number(m[2]) <= 0 || /\.\.|^\/|\\/.test(m[1]!)) return null;
  return { path: m[1]!, line: Number(m[2]) };
}
export const literalGlobs = (globs: string[]) =>
  globs.every(
    (g) =>
      !/^\/|\\|\{[^}]*\//.test(g) &&
      g.split('/').every((s) => s && s !== '.' && s !== '..') &&
      g.split('/').some((s) => /^[a-zA-Z0-9_.-]+$/.test(s)),
  );
export function scope(globs: string[]) {
  if (!globs.length || !literalGlobs(globs))
    throw new Error('Scope needs globs with a literal segment');
  return globs;
}
const ticketSections = ['Problem', 'Outcome', 'Out of scope', 'Verification'];
export const ticketSkeleton = ticketSections.map((n) => `## ${n}\n\n`).join('');
export function ticketBody(text: string, complete = false) {
  const body = text.replaceAll('\r\n', '\n');
  for (const name of ticketSections)
    if (!section(body, name) && complete) throw new Error(`Missing ${name}`);
  const ids = criteria(body).map((c) => c.split(':')[0]);
  if (new Set(ids).size !== ids.length) throw new Error('Duplicate Verification criterion id');
  return body;
}
export function criteria(body: string, previous = ''): string[] {
  const old = previous ? criteria(previous) : [],
    rows = section(body, 'Verification')
      .split('\n')
      .map((s) => s.trim().replace(/^[-*+] +/, ''))
      .filter(Boolean),
    used = [...old, ...rows].map((s) => Number(s.match(/^V(\d+):/)?.[1] ?? 0));
  let next = Math.max(0, ...used);
  return rows.map((s) =>
    /^V\d+: /.test(s)
      ? s
      : (old.find((v) => v.slice(v.indexOf(':') + 2) === s) ?? `V${++next}: ${s}`),
  );
}
const wild = (segment: string) => /[?*[{(!]/.test(segment);
// Wild segments conservatively meet; directional context ** cannot absorb a guide literal.
function meet(a: string[], b: string[], dir: boolean): boolean {
  const [x, y] = [a[0], b[0]],
    rest = a.slice(1);
  if (x === '**') return meet(rest, b, dir) || (y !== undefined && meet(a, b.slice(1), dir));
  if (y === '**')
    return meet(a, b.slice(1), dir) || (!!x && (!dir || wild(x)) && meet(rest, b, dir));
  if (x === undefined || y === undefined) return x === y;
  const same = (wild(x) && wild(y)) || matchesGlob(y, x) || matchesGlob(x, y);
  return same && meet(rest, b.slice(1), dir);
}
const fold = (glob: string) =>
  (['win32', 'darwin'].includes(process.platform) ? glob.toLowerCase() : glob).split('/');
export const overlaps = (a: string[], b: string[], dir = false) =>
  a.some((x) => b.some((y) => meet(fold(x), fold(y), dir)));
export const uiTicket = (t: { labels: string[]; body: string }) =>
  t.labels.includes('ui') || /^\W*(?:V\d+: )?GUI check:/im.test(section(t.body, 'Verification'));
type When = { labels?: string[]; paths?: string[]; stages?: string[]; roles?: string[] };
type GuideRow = { name: string; summary: string; match: boolean };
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
export const guideBlock = (list: GuideRow[], key: unknown) =>
  !list.some((g) => g.match)
    ? `guides: none match this step (${list.length} configured; all in --json)`
    : [`guides (> = this step; load: adlc next ${key ? `${key as string} ` : ''}--guide <name>):`]
        .concat(list.map((g) => `${g.match ? '>' : ' '} ${g.name}: ${g.summary}`))
        .join('\n');
export const commandMatches = (text: string, entry: string, at = 0) =>
  entry
    .toLowerCase()
    .split('*')
    .every((p) => (at = text.toLowerCase().indexOf(p, at) + p.length) >= p.length);
export const checkNames = (value: string) => value.split(/[ ,]+/).filter(Boolean);
export function tasks(text: string, ac: string[], checks: string[], size: string) {
  const rows = text.split('\n').filter((l) => /^- \[[ x]\]/.test(l));
  if (!rows.length || (['xs', 's'].includes(size) && rows.length > 5))
    throw new Error('Plan needs 1–5 tasks for xs/s');
  const names = new Set<string>();
  for (const row of rows) {
    if (!/^- \[[ x]\] T\d+\s+/.test(row) || !/\[AC\d+\]/.test(row))
      throw new Error('Task needs T<n> and [AC<n>]');
    const selected = checkNames(row.match(/\(check:\s*([^)]+)\)/)?.[1] ?? '');
    if (!selected.length || selected.some((n) => !checks.includes(n)))
      throw new Error('Task needs configured checks');
    selected.forEach((n) => names.add(n));
  }
  if (ac.some((id) => !rows.some((r) => r.includes(`[${id}]`))))
    throw new Error('Every AC needs a task');
  return { rows, checks: [...names], done: rows.filter((r) => r.startsWith('- [x]')).length };
}
export const taskBox = /^- \[[ x]\]/gm;
export const archivePath = 'openspec/changes/archive/';
export const onlyBoxFlips = (before: string, after: string) =>
  before.replace(taskBox, '- [ ]') === after.replace(taskBox, '- [ ]');
export const product = (paths: string[]) =>
  paths.filter((p) => !p.startsWith('.adlc/') && !p.startsWith('openspec/'));
export const inScope = (path: string, globs: string[]) => globs.some((g) => matchesGlob(path, g));
export const budgets = { ...vocabulary.budgets, l: [Infinity, Infinity] };
const sectionText = z
  .string()
  .min(1)
  .refine((s) => !hasHeading(s), 'Section text cannot contain headings');
export function fillReport(template: string, content: string) {
  const html = template.replace('{{content}}', () => content);
  if (/\{\{.*?\}\}/s.test(html)) throw new Error('Unfilled HTML token');
  return html;
}
export function usage(code: number | null, stdout: string) {
  if (!stdout.trim()) return code === 0 ? 'ok' : code === 10 ? 'pause' : 'unknown';
  try {
    const value = z
      .strictObject({
        state: z.enum(['ok', 'pause']),
        resets_at: z.number().nonnegative().max(8.64e12).optional(),
      })
      .parse(JSON.parse(stdout));
    return code !== 0 && code !== 10
      ? 'unknown'
      : code === 10 || value.state === 'pause'
        ? `pause${value.resets_at === undefined ? '' : ` until ${new Date(value.resets_at * 1000).toISOString()}`}`
        : 'ok';
  } catch {
    return code === 10 ? 'pause' : 'unknown';
  }
}
export const inputSchemas = {
  gather: z.strictObject({ [stageInputs.gather]: sectionText }),
  grill: z.strictObject({ [stageInputs.grill]: sectionText }),
  'office-hours': z.strictObject({ [stageInputs['office-hours']]: sectionText }),
  plan: z.strictObject({ [stageInputs.plan]: z.array(z.string()).min(1) }),
};
export const examples: Record<string, string> = exampleInputs;
export const reviewExample = exampleInputs.review;
export const imageExtensions = ['png', 'jpg', 'jpeg'];
export const evidenceImage = (key: string, path: string) =>
  path.startsWith(`.adlc/evidence/${key}/`) &&
  !/[\\]|(?:^|\/)\.\.?(?:\/|$)/.test(path) &&
  imageExtensions.includes(path.split('.').at(-1)!.toLowerCase());
export function human(value: unknown): string {
  if (typeof value === 'string') return value;
  if (!value || typeof value !== 'object') return 'No state';
  const d = value as Record<string, unknown>;
  if (d.removed && d.status) return `${human(d.status)}; worktree removed`;
  if (typeof d.area === 'string')
    return [d.area, d.state, d.detail, '|', d.fix, `(${d.effort as string})`].join(' ');
  if (Array.isArray(d.metrics)) return d.metrics.join('\n');
  if (Array.isArray(d.wrote)) {
    const guides = d.guides as string[] | undefined;
    const proposed =
      guides && `${guides.join(', ') || 'none proposed'} (only skills in this repository count)`;
    return `wrote: ${d.wrote.join(', ') || 'nothing'}\nguides: ${proposed ?? 'unchanged'}\npre-commit: ${d.precommit as string}`;
  }
  const block = Array.isArray(d.guides) ? guideBlock(d.guides as GuideRow[], d.key) : '',
    table = Array.isArray(d.areas) ? (d.areas as Record<string, string>[]) : [],
    tail =
      (block && `\n${block}`) +
      table.map((a) => `\n${[a.area, a.state, a.fix, a.effort].join(' / ')}`).join('');
  if (Array.isArray(d.rows))
    return (
      (typeof d.usage === 'string' ? `usage: ${d.usage}\n` : '') +
      (d.rows.map(human).join('\n') || 'No matching tickets') +
      tail
    );
  if (d.rows && typeof d.rows === 'object')
    return Object.entries(d.rows as Record<string, { exit: number }>)
      .map(([name, row]) => `${name}: ${row.exit === 0 ? 'passed' : 'failed'}`)
      .join('\n');
  const wait = d.wait as { reason: string } | undefined;
  const summary = [d.key, d.stage, d.state, wait?.reason, d.title].filter(Boolean).join(' ');
  if (d.state === 'invalid') return `${summary}\n  fix: ${(d.next as { cmd: string }).cmd}`;
  const warnings =
    Array.isArray(d.warnings) && d.warnings.length
      ? '; ' + d.warnings.join('; ').replace(/\s+/g, ' ')
      : '';
  return summary + warnings + tail;
}

export function isLive(s: { claim: { holder: string | null }; state: string }, done: boolean) {
  return !!s.claim.holder && !terminal(s) && !done;
}
export function admission(
  config: { risk: Record<string, { paths: string[] }>; admission?: { solo_labels: string[] } },
  ticket: { key: string; parent: string | null; files: string[]; labels: string[] },
  live: { meta: { key: string; scope: string[] } }[],
  tickets: Map<string, { parent: string | null; files: string[]; labels: string[] }>,
  scope: string[] = [],
) {
  const mine = scope.length ? scope : ticket.files,
    solo = (labels: string[] = []) =>
      labels.some((l) => l === 'solo' || config.admission?.solo_labels.includes(l));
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
      solo(ticket.labels) ||
      solo(other?.labels) ||
      overlaps(mine, files) ||
      Object.values(config.risk).some((r) => overlaps(mine, r.paths) && overlaps(files, r.paths))
    );
  })?.meta.key;
}

type Readiness = { status: string; size: string | null; body: string; labels: string[] };
export function readiness(t: Readiness) {
  return [
    ...(!t.size || t.status !== 'open' ? ['missing size or ticket not open'] : []),
    ...ticketSections.filter((n) => !section(t.body, n)).map((n) => `missing ${n}`),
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
type RunInput<G, C, D> = CommandInput & { git: G; config: C; stale: boolean; doc: D };
type Handler<Input> = (c: Input) => Promise<CommandResult>;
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
  | { bootstrap: Handler<CommandInput>; run?: never }
  | { bootstrap?: never; run: Handler<RunInput<G, C, D>> }
);
export const stringFlag = (v: Flags, name: string) =>
  typeof v[name] === 'string' ? (v[name] as string) : undefined;
export const listFlag = (v: Flags, name: string) =>
  Array.isArray(v[name]) ? v[name].filter((s): s is string => typeof s === 'string') : [];

export type CommandGuard<G, C> = (
  c: Pick<CommandInput, 'key' | 'values'> & { git: G; config: C; command: string },
) => Promise<void>;

export const commandInfo = (name: keyof typeof commandData) =>
  commandData[name] as Omit<Command<never, never>, 'run' | 'bootstrap'>;

export const flagOptions = (type: 'string' | 'boolean', names: string, multiple = false) =>
  Object.fromEntries(names.split(' ').map((name) => [name, { type, multiple }]));

export const quote = (s: string) => `'${s.replaceAll("'", `'\\''`)}'`;
