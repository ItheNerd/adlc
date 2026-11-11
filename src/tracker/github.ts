import { z } from 'zod';
import { Refusal, requireThat, ticketBody } from '../contracts.js';
import type { Git } from '../git.js';
import type { Config } from '../config.js';
import { proc } from '../proc.js';
import { MarkdownTracker, ticketSchema, type Ticket } from './markdown.js';

type Reply = Awaited<ReturnType<typeof proc>>;
/** Runs `gh` in the repository; a missing binary is "external unavailable" (exit 7). */
export async function gh(git: Git, args: string[], input?: string) {
  try {
    return await proc(['gh', ...args], { cwd: git.root, input });
  } catch {
    throw new Refusal(7, 'gh.missing', 'Install the GitHub CLI: gh is not on PATH', 'gh --version');
  }
}
// What a retry cannot fix, by gh's stderr: [pattern, exit, id, next]. Anything else is exit 7.
const refusals: [RegExp, number, string, string?][] = [
  [/Head branch was modified/i, 5, 'gh.head-moved'],
  [/policy prohibits|not mergeable|is not allowed/i, 3, 'gh.refused', 'adlc status --human'],
  [/gh auth login|HTTP 401/i, 7, 'gh.failed', 'gh auth status'],
];
function failed(r: Reply, retry = 'gh auth status'): never {
  const text = r.stderr.trim() || 'Unexpected gh reply',
    [, code, id, next] = refusals.find(([pattern]) => pattern.test(text)) ?? [];
  throw new Refusal(code ?? 7, id ?? 'gh.failed', text, next ?? retry);
}
/** The stdout of a gh call that must succeed; `retry` is the command to run again on exit 7. */
export const sent = (r: Reply, retry?: string) =>
  r.code === 0 ? r.stdout.trim() : failed(r, retry);
/** A gh JSON reply, parsed where it enters; anything else is refused as above. */
function reply<T>(r: Reply, schema: z.ZodType<T>, retry?: string): T {
  try {
    return schema.parse(JSON.parse(r.stdout));
  } catch {
    return failed(r, retry);
  }
}

const text = z.string(),
  pull = {
    number: z.number(),
    baseRefName: text,
    headRefOid: text,
    isCrossRepository: z.boolean(),
  };
/** Every open PR whose head branch is `adlc/<key>`, read live. */
export async function openPrs(git: Git, key: string, retry?: string) {
  const list = ['pr', 'list', '--head', `adlc/${key}`, '--state', 'open', '--json'];
  return reply(await gh(git, [...list, Object.keys(pull).join()]), z.array(z.object(pull)), retry);
}
/** The one open PR of `adlc/<key>` into the default branch, or null; any other is refused. */
export async function openPr(git: Git, key: string, retry?: string) {
  const prs = await openPrs(git, key, retry),
    stray = prs.find((pr) => pr.baseRefName !== git.branch || pr.isCrossRepository) ?? prs[1];
  const why = `PR #${stray?.number} is not the one PR of adlc/${key} into ${git.branch}`;
  requireThat(!stray, 'land.pr-stray', why, `gh pr close ${stray?.number}`, 5);
  return prs[0] ?? null;
}
const checks = z.array(z.object({ name: text, bucket: text, link: text }));
/** One read of the PR head's checks (the required ones, or those named in `land.ci`). */
export async function ciRead(git: Git, pr: number, ci: Config['land']['ci'], retry?: string) {
  const args = ['pr', 'checks', String(pr), ...(ci === 'required' ? ['--required'] : [])];
  const r = await gh(git, [...args, '--json', 'name,bucket,link']);
  // gh exits 1 or 8 with rows for failed or pending checks; "no checks reported" has none.
  const rows = /no (required )?checks reported/.test(r.stderr) ? [] : reply(r, checks, retry);
  const named = ci === 'required' ? rows : ci.map((name) => rows.find((c) => c.name === name));
  const has = (bucket: string) => named.find((c) => c?.bucket === bucket),
    run = has('cancel')?.link.match(/\/runs\/(\d+)/)?.[1],
    passed = named.length && named.every((c) => c && /^(pass|skipping)$/.test(c.bucket));
  // `wait` is gh's own way to wait: a cancelled run is rerun, reported checks are watched.
  if (has('fail')) return { state: 'failed', wait: '' };
  if (has('cancel')) return { state: 'cancelled', wait: `gh run rerun ${run ?? ''} && ` };
  const wait = rows.length ? `gh ${args.join(' ')} --watch && ` : '';
  return { state: passed ? 'passed' : 'pending', wait };
}
const branch = z.object({
  protection: z.object({ required_status_checks: z.object({ contexts: z.array(text) }) }),
});
const api = (git: Git, path: string) => gh(git, ['api', `repos/{owner}/{repo}/${path}`]);
/** DESIGN §9 step 3 and doctor 15: the default branch's required checks (unreadable: exit 7). */
export async function required(git: Git) {
  const at = `branches/${git.branch}`,
    { contexts } = reply(await api(git, at), branch).protection.required_status_checks,
    fix = `gh api -X PUT repos/{owner}/{repo}/${at}/protection -F "required_status_checks[strict]=true" -f "required_status_checks[contexts][]=adlc" -f "required_status_checks[contexts][]=ci" -F "enforce_admins=true" -F "required_pull_request_reviews=null" -F "restrictions=null"`;
  const why = `${git.branch} requires no status checks; a human protects it`;
  requireThat(contexts.length, 'land.unprotected', why, fix);
  return contexts;
}
const flag = z.object({ strict: z.boolean() }),
  rules = z.array(z.object({ type: text }));
/**
 * An unattended (agent) merge is safe only when a base-run witness job is a required check and
 * the branch needs strict up-to-date checks or a merge queue: exit 8, or 7 when unreadable.
 */
export async function unattended(git: Git, contexts: string[], witness: string[]) {
  const strict = await api(git, `branches/${git.branch}/protection/required_status_checks`),
    witnessed = witness.some((job) => contexts.includes(job)),
    human = 'adlc status --human';
  let safe = !strict.code && reply(strict, flag).strict;
  if (!safe) {
    const queue = await api(git, `rules/branches/${git.branch}`);
    safe = !queue.code && reply(queue, rules).some((rule) => rule.type === 'merge_queue');
  }
  // A token without admin rights cannot read the strict flag: unknown, not a policy deny.
  if (!safe && /HTTP 403|Not Found/.test(strict.stderr))
    throw new Refusal(7, 'land.protection-unreadable', strict.stderr.trim(), human);
  const why = 'Agent merge needs the witness job required, and strict checks or a merge queue';
  requireThat(safe && witnessed, 'land.agent-merge', why, human, 8);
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
/**
 * An issue as a ticket: key `t-<number>` (ADR 0010). These body lines are fields, not body:
 * `blocked-by: #9, #10`, `parent: #12`, `source: <id>`, `files: a, b`, `x-<name>: <value>`.
 * A reference that is not `#<n>` stays as written, so the ticket schema refuses the issue.
 */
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

/** GitHub issues behind the markdown tracker's rules: only reading and persisting differ. */
export class GithubTracker extends MarkdownTracker {
  private run(args: string[], input?: string) {
    const { repo } = this.config.tracker;
    return gh(this.git, [...args, ...(repo ? ['--repo', repo] : [])], input);
  }
  /** A merged PR closes its issue through this line in the PR body. */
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
        const refusal = new Refusal(2, 'ticket.invalid', (error as Error).message, fix);
        this.invalid.set(`t-${issue.number}`, refusal);
        return [];
      }
    });
  }
  /** One `gh issue create|edit` per changed ticket; GitHub's number replaces the planned key. */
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
