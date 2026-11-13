import policy from '../../templates/approval.json' with { type: 'json' };
import { type ProblemId, ticketBody, reason, refuse, refusal } from '../contracts.js';
import { z } from 'zod';

import type { Git } from '../git.js';
import type { Config } from '../config.js';
import { proc } from '../proc.js';
import { type Ticket, MarkdownTracker, ticketSchema } from './markdown.js';

type Reply = Awaited<ReturnType<typeof proc>>;
export async function gh(git: Git, args: string[], input?: string) {
  try {
    return await proc(['gh', ...args], { cwd: git.root, input, tailChars: Infinity });
  } catch {
    throw refusal('gh.missing', 'gh --version');
  }
}
const refusals: [RegExp, ProblemId, string?][] = [
  [/none of the git remotes|known GitHub host/i, 'gh.not-hosted'],
  [/Head branch was modified/i, 'gh.head-moved'],
  [/policy prohibits|not mergeable|is not allowed/i, 'gh.refused', 'adlc status --human'],
  [/gh auth login|HTTP 401/i, 'gh.failed', 'gh auth status'],
];
function failed(r: Reply, retry = 'gh auth status'): never {
  const text = r.stderr.trim() || 'Unexpected gh reply',
    [, id, next] = refusals.find(([pattern]) => pattern.test(text)) ?? [];
  throw refusal(id ?? 'gh.failed', next ?? retry, text);
}
export const sent = (r: Reply, retry?: string) =>
  r.code === 0 ? r.stdout.trim() : failed(r, retry);
function reply<T>(r: Reply, schema: z.ZodType<T>, retry?: string): T {
  try {
    const rows = schema.parse(JSON.parse(r.stdout));
    if ((rows as { length?: number }).length! >= 1000)
      process.stderr.write('warning: a GitHub list hit the 1,000-item limit; the rest is unseen\n');
    return rows;
  } catch {
    return failed(r, retry);
  }
}

const text = z.string(),
  pull = {
    number: z.number(),
    baseRefName: text,
    headRefOid: text,
    body: text,
    isCrossRepository: z.boolean(),
  };
export async function openPrs(git: Git, key: string, retry?: string) {
  const list = ['pr', 'list', '--head', `adlc/${key}`, '--state', 'open', '--json'],
    r = await gh(git, [...list, Object.keys(pull).join()]);
  // An origin GitHub does not host can have no pull request: nothing is frozen.
  if (r.code && refusals[0]![0].test(r.stderr)) return [];
  return reply(r, z.array(z.object(pull)), retry);
}
export async function openPr(git: Git, key: string, retry?: string) {
  const prs = await openPrs(git, key, retry),
    stray = prs.find((pr) => pr.baseRefName !== git.branch || pr.isCrossRepository) ?? prs[1];
  const why = `PR #${stray?.number} is not the one PR of adlc/${key} into ${git.branch}`;
  refuse(!stray, 'land.pr-stray', `gh pr close ${stray?.number}`, why);
  return prs[0] ?? null;
}
export async function sessionPrs(git: Git) {
  const argv = 'pr list --state all --limit 1000 --json number,headRefName'.split(' ');
  const result = await gh(git, argv);
  sent(result);
  return reply(result, z.array(z.object({ number: z.number(), headRefName: z.string() })));
}
const checks = z.array(z.object({ name: text, bucket: text, link: text }));
export async function ciRead(git: Git, pr: number, ci: Config['land']['ci'], retry?: string) {
  const args = ['pr', 'checks', String(pr), ...(ci === 'required' ? ['--required'] : [])];
  const r = await gh(git, [...args, '--json', 'name,bucket,link']);
  const rows = /no (required )?checks reported/.test(r.stderr) ? [] : reply(r, checks, retry);
  const expected = ci === 'required' ? await required(git) : ci,
    named = expected.map((name) => rows.find((c) => c.name === name));
  const has = (bucket: string) => named.find((c) => c?.bucket === bucket),
    stopped = has('cancel') ?? has('skipping'), // gh buckets skipped and neutral as `skipping`
    run = (stopped ?? has('fail'))?.link.match(/\/runs\/(\d+)/)?.[1],
    passed = named.length && named.every((c) => c?.bucket === 'pass');
  const wait = rows.length ? `gh ${args.join(' ')} --watch && ` : '';
  const rerun = run ? `gh run rerun ${run} && ` : wait;
  if (has('fail')) return { state: 'failed', wait: run ? rerun : '' };
  if (stopped) return { state: has('cancel') ? 'cancelled' : 'skipped', wait: rerun };
  return { state: passed ? 'passed' : 'pending', wait };
}
const branch = z.object({
  protection: z
    .object({ required_status_checks: z.object({ contexts: z.array(text) }).nullish() })
    .nullish(),
});
const api = (git: Git, path = '') => gh(git, ['api', `repos/{owner}/{repo}${path && '/' + path}`]);
const requireProtection = (ok: unknown, detail: string, id: ProblemId = 'land.unprotected') =>
  refuse(ok, id, 'gh browse --settings', detail);
export async function required(git: Git) {
  const at = `branches/${git.branch}`;
  let contexts =
    reply(await api(git, at), branch).protection?.required_status_checks?.contexts ?? [];
  if (!contexts.length) {
    const r = await api(git, `rules/branches/${git.branch}`);
    if (r.code && !/HTTP 404/.test(r.stderr))
      throw refusal('land.protection-unreadable', 'gh browse --settings', r.stderr);
    if (!r.code)
      contexts = reply(r, rules).flatMap(
        (rule) => rule.parameters?.required_status_checks?.map((c) => c.context) ?? [],
      );
  }
  const why = `${git.branch} permits direct pushes or requires no status checks; require CI and the base adlc workflow with no bypass actors`;
  requireProtection(contexts.length, why);
  return contexts;
}
const flag = z.object({ strict: z.boolean() }),
  parameters = z
    .object({
      workflows: z.array(z.record(text, z.unknown())).optional(),
      required_status_checks: z.array(z.object({ context: text })).optional(),
      strict_required_status_checks_policy: z.boolean().optional(),
    })
    .optional(),
  rules = z.array(z.object({ type: text, parameters, ruleset_id: z.number().optional() }));
async function noBypass(git: Git, id?: number) {
  requireProtection(id, policy.rulesetSource, 'land.protection-unreadable');
  const r = await api(git, `rulesets/${id}`);
  requireProtection(!r.code, r.stderr, 'land.protection-unreadable');
  const set = reply(r, z.object({ enforcement: text, bypass_actors: z.array(z.unknown()) }));
  return set.enforcement === 'active' && !set.bypass_actors.length;
}
export async function directPush(git: Git, checks: string[], jobs: string[]) {
  const result = await api(git, `branches/${git.branch}/protection`),
    human = 'gh browse --settings';
  if (result.code && !/HTTP 404/.test(result.stderr))
    throw refusal('land.protection-unreadable', human, result.stderr);
  const allowance = z.record(text, z.array(z.unknown())),
    classic = result.code
      ? null
      : reply(
          result,
          z.object({
            enforce_admins: z.object({ enabled: z.boolean() }).optional(),
            required_pull_request_reviews: z
              .object({ bypass_pull_request_allowances: allowance.optional() })
              .nullish(),
          }),
        );
  const bypass = classic?.required_pull_request_reviews?.bypass_pull_request_allowances;
  let safe =
    !!classic?.enforce_admins?.enabled &&
    !!classic.required_pull_request_reviews &&
    !Object.values(bypass ?? {}).some((a) => a?.length);
  if (!safe) {
    const r = await api(git, `rules/branches/${git.branch}`);
    if (r.code && !/HTTP 404/.test(r.stderr))
      throw refusal('land.protection-unreadable', human, r.stderr);
    for (const rule of r.code ? [] : reply(r, rules)) {
      if (['pull_request', 'required_status_checks', 'workflows'].includes(rule.type))
        requireProtection(await noBypass(git, rule.ruleset_id), policy.bypass);
      if (rule.type === 'pull_request') safe = true;
    }
  }
  requireProtection(safe && jobs.some((job) => checks.includes(job)), policy.directPush);
}
export async function unattended(git: Git, checks: string[], jobs: string[], queue = true) {
  const strict = await api(git, `branches/${git.branch}/protection/required_status_checks`),
    rule = await api(git, `rules/branches/${git.branch}`),
    effective = rule.code ? [] : reply(rule, rules),
    witnessed = jobs.some((job) => checks.includes(job)),
    human = 'adlc status --human';
  let safe =
    (!strict.code && reply(strict, flag).strict) ||
    effective.some(
      (r) =>
        r.type === 'required_status_checks' && r.parameters?.strict_required_status_checks_policy,
    );
  if (!safe && queue) {
    safe = effective.some((rule) => rule.type === 'merge_queue');
  }
  if (!safe && /HTTP 403|Not Found/.test(strict.stderr))
    throw refusal('land.protection-unreadable', human, strict.stderr.trim());
  if (!queue) {
    const unreadable = `Cannot read required-workflow binding: ${rule.stderr.trim()}`;
    refuse(!rule.code, 'land.protection-unreadable', human, unreadable);
    const repo = reply(await api(git), z.object({ id: z.number() }));
    const workflows = effective
        .filter((r) => r.type === 'workflows')
        .flatMap((r) => r.parameters?.workflows ?? []),
      bound = workflows.some(
        (w) =>
          w.path === policy.workflow &&
          w.repository_id === repo.id &&
          w.ref === `refs/heads/${git.branch}`,
      );
    requireProtection(bound, policy.binding, 'land.agent-merge');
    for (const r of effective.filter((r) => r.type === 'workflows'))
      requireProtection(await noBypass(git, r.ruleset_id), policy.binding, 'land.agent-merge');
  }
  const why = 'Agent merge needs the witness job required, and strict checks or a merge queue';
  refuse(safe && witnessed, 'land.agent-merge', human, why);
}
const repo = z.object({ url: text, deleteBranchOnMerge: z.boolean() });
export const repoView = async (git: Git) =>
  reply(await gh(git, ['repo', 'view', '--json', 'url,deleteBranchOnMerge']), repo);

const issues = z.array(
  z.object({
    number: z.number().int().positive(),
    title: z.string(),
    body: z.string(),
    state: z.string(),
    createdAt: z.string(),
    labels: z.array(z.object({ name: z.string() })),
  }),
);
const field = /^(blocked-by|parent|source|files|x-[\w-]+):[ \t]*(.*)\n?/gm;
function ticketOf(issue: z.infer<typeof issues>[number]): Ticket {
  const lines: Record<string, string[]> = {},
    extra: Record<string, string> = {};
  const body = issue.body.replaceAll('\r\n', '\n').replace(field, (_, name: string, value) => {
    if (name.startsWith('x-')) extra[name] = value.trim();
    else (lines[name] ??= []).push(value.trim());
    return '';
  });
  const names = issue.labels.map((l) => l.name),
    list = (name: string) => (lines[name] ?? []).flatMap((v) => v.split(/,\s*/).filter(Boolean)),
    keys = (name: string) => list(name).map((ref) => ref.replace(/^#(?=\d+$)/, 't-'));
  return {
    ...ticketSchema.parse({
      ...extra,
      key: `t-${issue.number}`,
      title: issue.title,
      kind: names.includes('kind:evidence') ? 'evidence' : 'change',
      priority: Number(names.find((l) => /^p[0-3]$/.test(l))?.slice(1) ?? 2),
      size: names.find((l) => l.startsWith('size:'))?.slice(5) ?? null,
      labels: names.filter((l) => !/^(p[0-3]|size:.*|kind:evidence)$/.test(l)),
      sources: lines.source ?? [],
      files: list('files'),
      blocked_by: keys('blocked-by'),
      parent: keys('parent').join() || null,
      status: issue.state === 'OPEN' ? 'open' : 'dropped',
      created: issue.createdAt.slice(0, 10),
    }),
    body: ticketBody(body).trim(),
  };
}
const number = (key: string) => key.slice(2);
function issueOf(t: Ticket) {
  const lines = [
    ...t.sources.map((s) => `source: ${s}`),
    ...(t.files.length ? [`files: ${t.files.join(', ')}`] : []),
    ...(t.blocked_by.length ? [`blocked-by: #${t.blocked_by.map(number).join(', #')}`] : []),
    ...(t.parent ? [`parent: #${number(t.parent)}`] : []),
    ...Object.entries(t).flatMap(([name, v]) =>
      name.startsWith('x-') ? [`${name}: ${String(v)}`] : [],
    ),
  ];
  return {
    body: `${t.body}\n\n${lines.join('\n')}`.trim() + '\n',
    labels: [
      ...t.labels,
      ...(t.priority === 2 ? [] : [`p${t.priority}`]),
      ...(t.size ? [`size:${t.size}`] : []),
      ...(t.kind === 'evidence' ? ['kind:evidence'] : []),
    ],
  };
}

export class GithubTracker extends MarkdownTracker {
  private run(args: string[], input?: string) {
    const { repo } = this.config.tracker;
    return gh(this.git, [...args, ...(repo ? ['--repo', repo] : [])], input);
  }
  closing = (key: string) => `Closes #${number(key)}`;
  protected override async readTickets() {
    // shortcut: one page of 1,000 issues, page when a repository holds more.
    const fields = 'number,title,body,state,createdAt,labels';
    const list = ['issue', 'list', '--state', 'all', '--limit', '1000', '--json', fields];
    this.invalid.clear();
    return reply(await this.run(list), issues).flatMap((issue) => {
      try {
        return [ticketOf(issue)];
      } catch (error) {
        const fix = `gh issue view ${issue.number}`;
        const invalid = refusal('ticket.invalid', fix, reason(error));
        this.invalid.set(`t-${issue.number}`, invalid);
        return [];
      }
    });
  }
  protected override async mutate(apply: Parameters<MarkdownTracker['mutate']>[0]) {
    this.tickets = undefined;
    const tickets = await this.list(),
      { changed, result } = apply(tickets),
      created = new Map<string, string>(),
      labelled = new Set<string>(),
      real = (key: string) => created.get(key) ?? key;
    for (const planned of changed) {
      const ticket = { ...planned, blocked_by: planned.blocked_by.map(real) },
        old = tickets.find((t) => t.key === ticket.key),
        { body, labels } = issueOf(ticket),
        before = old ? issueOf(old).labels : [],
        added = labels.filter((l) => !before.includes(l)),
        content = ['--title', ticket.title, '--body-file', '-'];
      for (const label of added.filter((l) => !labelled.has(l)))
        sent(await this.run(['label', 'create', '--force', '--', labelled.add(label) && label]));
      const flags = (name: string, of: string[]) => of.flatMap((l) => [`--${name}`, l]);
      if (old) {
        const dropped = before.filter((l) => !labels.includes(l)),
          edit = [...flags('add-label', added), ...flags('remove-label', dropped)];
        sent(await this.run(['issue', 'edit', number(old.key), ...content, ...edit], body));
        const action = ticket.status === 'open' ? 'reopen' : 'close';
        if (ticket.status !== old.status) sent(await this.run(['issue', action, number(old.key)]));
      } else {
        const create = ['issue', 'create', ...content, ...flags('label', labels)];
        const url = sent(await this.run(create, body));
        created.set(ticket.key, `t-${url.match(/\d+$/)?.[0]}`);
      }
    }
    this.tickets = undefined;
    return { ...result, key: real(result.key), children: result.children?.map(real) };
  }
}
