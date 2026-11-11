import { z } from 'zod';
import { Refusal, requireThat, ticketBody, type Command } from '../contracts.js';
import type { Git } from '../git.js';
import type { Config } from '../config.js';
import { proc } from '../proc.js';
import { decode, MarkdownTracker, ticketSchema, type Ticket } from './markdown.js';
import type { Tracker } from './index.js';

type Reply = Awaited<ReturnType<typeof proc>>;
/** Runs `gh` in the repository; a missing binary is "external unavailable" (exit 7). */
export async function gh(git: Git, args: string[], input?: string) {
  try {
    return await proc(['gh', ...args], { cwd: git.root, input });
  } catch {
    throw new Refusal(7, 'gh.missing', 'Install the GitHub CLI: gh is not on PATH', 'gh --version');
  }
}
const failed = (r: Reply): never => {
  throw new Refusal(7, 'gh.failed', r.stderr.trim() || 'Unexpected gh reply', 'gh auth status');
};
/** The stdout of a gh call that must succeed. */
export const sent = (r: Reply) => (r.code === 0 ? r.stdout.trim() : failed(r));
/** A gh JSON reply, parsed where it enters; anything else is exit 7. */
function reply<T>(r: Reply, schema: z.ZodType<T>): T {
  try {
    return schema.parse(JSON.parse(r.stdout));
  } catch {
    return failed(r);
  }
}

const pullRequest = z.object({ number: z.number(), headRefOid: z.string(), state: z.string() });
/** The open PR of `adlc/<key>`, read live; null when there is none. */
export async function openPr(git: Git, key: string) {
  const r = await gh(git, ['pr', 'view', `adlc/${key}`, '--json', 'number,headRefOid,state']);
  if (r.code && /no pull requests found/.test(r.stderr)) return null;
  const pr = reply(r, pullRequest);
  return pr.state === 'OPEN' ? pr : null;
}
/** One read of the PR's checks: the required ones, or the names listed in `land.ci`. */
export async function ciRead(git: Git, pr: number, ci: Config['land']['ci']) {
  const args = ['pr', 'checks', String(pr), ...(ci === 'required' ? ['--required'] : [])];
  const r = await gh(git, [...args, '--json', 'name,bucket']);
  // A PR nothing has reported on yet is pending, not failed.
  const rows = /no (required )?checks reported/.test(r.stderr)
    ? []
    : reply(r, z.array(z.object({ name: z.string(), bucket: z.string() })));
  const named = ci === 'required' ? rows : ci.map((name) => rows.find((c) => c.name === name));
  const is = (buckets: RegExp) => (c?: { bucket: string }) => !!c && buckets.test(c.bucket);
  return {
    watch: `gh ${args.join(' ')} --watch`,
    failed: named.some(is(/^(fail|cancel)$/)),
    passed: named.length > 0 && named.every(is(/^(pass|skipping)$/)),
  };
}
const branch = z.object({
  protection: z.object({ required_status_checks: z.object({ contexts: z.array(z.string()) }) }),
});
// DESIGN §9 step 3 and doctor 15: the default branch requires status checks (unreadable: exit
// 7); an agent merge also needs strict up-to-date checks or a merge queue (exit 8).
export async function protection(git: Git, agent: boolean) {
  const api = `repos/{owner}/{repo}/branches/${git.branch}`,
    put = `gh api -X PUT ${api}/protection -F "required_status_checks[strict]=true"`,
    nulls = '-F "required_pull_request_reviews=null" -F "restrictions=null"';
  requireThat(
    reply(await gh(git, ['api', api]), branch).protection.required_status_checks.contexts.length,
    'land.unprotected',
    `${git.branch} requires no status checks; a human protects it`,
    `${put} -f "required_status_checks[contexts][]=ci" -F "enforce_admins=true" ${nulls}`,
  );
  if (!agent) return;
  const strict = await gh(git, ['api', `${api}/protection/required_status_checks`]),
    rules = await gh(git, ['api', `repos/{owner}/{repo}/rules/branches/${git.branch}`]),
    flag = z.object({ strict: z.boolean() }),
    types = z.array(z.object({ type: z.string() }));
  requireThat(
    (!strict.code && reply(strict, flag).strict) ||
      (!rules.code && reply(rules, types).some((r) => r.type === 'merge_queue')),
    'land.agent-merge',
    'Agent merge needs strict up-to-date checks or a merge queue',
    'adlc status --human',
    8,
  );
}
const repo = z.object({ url: z.string(), deleteBranchOnMerge: z.boolean() });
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
/** An issue as a ticket: key `t-<number>` (ADR 0010); the body lines below are fields, not body. */
function ticketOf(issue: z.infer<typeof issues>[number]): Ticket {
  const lines: Record<string, string[]> = {};
  const body = issue.body
    .replaceAll('\r\n', '\n')
    .replace(/^(blocked-by|parent|source|files):[ \t]*(.*)\n?/gim, (_, name: string, value) => {
      (lines[name.toLowerCase()] ??= []).push(value.trim());
      return '';
    });
  const names = issue.labels.map((l) => l.name),
    keys = (name: string) => (lines[name]?.join().match(/\d+/g) ?? []).map((n) => `t-${n}`);
  return {
    ...ticketSchema.parse({
      key: `t-${issue.number}`,
      title: issue.title,
      kind: names.includes('kind:evidence') ? 'evidence' : 'change',
      priority: Number(names.find((l) => /^p[0-3]$/.test(l))?.slice(1) ?? 2),
      size: names.find((l) => l.startsWith('size:'))?.slice(5) ?? null,
      labels: names.filter((l) => !/^(p[0-3]|size:.*|kind:evidence)$/.test(l)),
      sources: lines.source ?? [],
      files: (lines.files ?? []).flatMap((v) => v.split(/,\s+/)),
      blocked_by: keys('blocked-by'),
      parent: keys('parent')[0] ?? null,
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
class GithubTracker extends MarkdownTracker {
  private run(args: string[], input?: string) {
    const { repo } = this.config.tracker;
    return gh(this.git, [...args, ...(repo ? ['--repo', repo] : [])], input);
  }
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
  /** Applies the markdown rules to fresh issues, then creates or edits one issue per file. */
  protected override async mutate<T>(
    apply: (tickets: Ticket[]) => { files: Record<string, string>; result: T },
  ) {
    this.tickets = undefined;
    const tickets = await this.list(),
      { files, result } = apply(tickets),
      created = new Map<string, string>();
    // GitHub numbers a new issue, so the key the rules chose is replaced by the real one.
    const real = <V>(value: V): V =>
      JSON.parse(
        JSON.stringify(value).replace(/"(t-\d+)"/g, (_, k: string) => `"${created.get(k) ?? k}"`),
      );
    for (const text of Object.values(files)) {
      const ticket = real(decode(text)),
        old = tickets.find((t) => t.key === ticket.key),
        { body, labels } = issueOf(ticket),
        before = old ? issueOf(old).labels : [],
        added = labels.filter((l) => !before.includes(l));
      for (const label of added) sent(await this.run(['label', 'create', label, '--force']));
      const content = ['--title', ticket.title, '--body-file', '-'];
      if (old) {
        const dropped = before.filter((l) => !labels.includes(l));
        const flags = [
          ...added.map((l) => ['--add-label', l]),
          ...dropped.map((l) => ['--remove-label', l]),
        ];
        sent(await this.run(['issue', 'edit', number(old.key), ...content, ...flags.flat()], body));
      } else {
        const flags = labels.flatMap((l) => ['--label', l]);
        const url = sent(await this.run(['issue', 'create', ...content, ...flags], body));
        created.set(ticket.key, `t-${url.match(/\d+$/)?.[0]}`);
      }
    }
    this.tickets = undefined;
    return real(result);
  }
}

export const commands: Command<Git, Config>[] = [];
export const adapters: Record<string, (git: Git, config: Config) => Tracker> = {
  github: (git, config) => new GithubTracker(git, config),
};
