import { z } from 'zod';
import { parse, stringify } from 'yaml';
import { createHash } from 'node:crypto';
import {
  keySchema,
  sizeSchema,
  kindSchema,
  ticketBody,
  requireThat,
  splitDoc,
  scope,
  ticketSkeleton,
  Refusal,
} from '../contracts.js';
import { lock, type Git } from '../git.js';
import type { Config } from '../config.js';

export const ticketSchema = z.strictObject({
  key: keySchema,
  title: z.string().trim().min(1),
  kind: kindSchema,
  priority: z.number().int().min(0).max(3),
  size: sizeSchema.nullable(),
  labels: z.array(z.string()),
  sources: z.array(z.string().min(1)).default([]),
  files: z
    .array(z.string())
    .refine((g) => {
      try {
        if (g.length) scope(g);
        return true;
      } catch {
        return false;
      }
    }, 'Files need a literal segment')
    .default([]),
  blocked_by: z.array(keySchema),
  parent: keySchema.nullable(),
  status: z.enum(['open', 'dropped']),
  created: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
export type Ticket = z.infer<typeof ticketSchema> & { body: string };
export function ranked(tickets: Ticket[]) {
  const unblocks = new Map<string, number>();
  for (const t of tickets)
    if (t.status === 'open')
      for (const key of t.blocked_by) unblocks.set(key, (unblocks.get(key) ?? 0) + 1);
  return [...tickets].sort(
    (a, b) =>
      Number(b.priority === 0) - Number(a.priority === 0) ||
      (unblocks.get(b.key) ?? 0) - (unblocks.get(a.key) ?? 0) ||
      a.priority - b.priority ||
      a.created.localeCompare(b.created),
  );
}
const encode = ({ body, ...meta }: Ticket) => `---\n${stringify(meta)}---\n${body}\n`;
function decode(text: string): Ticket {
  const { header, body } = splitDoc(text);
  return { ...ticketSchema.parse(parse(header)), body: ticketBody(body).trim() };
}
export function revision(ticket: Ticket) {
  const body = ticket.body
    .replace(/^blocked-by:.*(?:\n|$)/gim, '')
    .replaceAll('\r\n', '\n')
    .trim();
  return (
    'sha256:' +
    createHash('sha256')
      .update(JSON.stringify([ticket.title, ticket.kind, body]))
      .digest('hex')
  );
}
export class MarkdownTracker {
  git: Git;
  config: Config;
  tickets?: Promise<Map<string, Ticket>>;
  invalid = new Map<string, Refusal>();
  constructor(git: Git, config: Config) {
    this.git = git;
    this.config = config;
  }
  async list() {
    return [...(await this.index()).values()];
  }
  private index() {
    return (this.tickets ??= this.readTickets().then(
      (tickets) => new Map(tickets.map((t) => [t.key, t])),
    ));
  }
  private async readTickets() {
    const ref = `origin/${this.config.tracker.branch}`;
    if (!(await this.git.tip(ref))) return [];
    const files = await this.git.files(ref, 'tickets/');
    this.invalid.clear();
    const tickets = await Promise.all(
      files
        .filter((p) => /^tickets\/t-[1-9]\d*\.md$/.test(p))
        .map(async (p) => {
          try {
            const ticket = decode((await this.git.show(ref, p))!);
            requireThat(
              p === `tickets/${ticket.key}.md`,
              'ticket.key',
              'Ticket key differs from path',
              'adlc status',
              2,
            );
            return ticket;
          } catch (error) {
            this.invalid.set(
              p.slice(8, -3),
              new Refusal(
                2,
                'ticket.invalid',
                (error as Error).message,
                `git log -p ${ref} -- ${p}`,
              ),
            );
            return null;
          }
        }),
    );
    return tickets.filter((t): t is Ticket => t !== null);
  }
  async get(key: string) {
    const ticket = (await this.index()).get(key);
    if (this.invalid.has(key)) throw this.invalid.get(key)!;
    requireThat(ticket, 'ticket.missing', `No ticket ${key}`, 'adlc status');
    return ticket;
  }
  async done(key: string) {
    if (!(await this.index()).has(key)) return false;
    if (await this.git.show(`origin/${this.git.branch}`, `.adlc/sessions/${key}.md`)) return true;
    const text = await this.git.show(`origin/adlc/${key}`, `.adlc/sessions/${key}.md`);
    if (!text) return false;
    try {
      const state = z
        .object({ state: z.string(), ticket: z.object({ kind: z.string() }) })
        .safeParse(parse(splitDoc(text).header));
      return state.success && state.data.ticket.kind === 'evidence' && state.data.state === 'done';
    } catch {
      return false;
    }
  }
  async write(
    key: string | null,
    fields: Record<string, unknown>,
    body?: string,
    source?: string,
    addSources: string[] = [],
  ) {
    if (body !== undefined) {
      try {
        body = ticketBody(body);
      } catch (error) {
        throw new Refusal(
          2,
          'ticket.body',
          (error as Error).message,
          `adlc ticket ${key ? 'edit ' + key : 'new "Ticket"'} --body -`,
        );
      }
    }
    const expected = key ? JSON.stringify(await this.get(key)) : null;
    return this.mutate<{ key: string; merged_into?: string }>((tickets) => {
      const old = tickets.find((t) => t.key === key);
      requireThat(!key || old, 'ticket.missing', `No ticket ${key}`, 'adlc status');
      requireThat(
        !key || JSON.stringify(old) === expected,
        'ticket.conflict',
        `Ticket ${key} changed since read`,
        `adlc status ${key}`,
        5,
      );
      const duplicate =
        source && tickets.find((t) => t.status !== 'dropped' && t.sources.includes(source));
      if (duplicate)
        return {
          key: duplicate.key,
          files: {},
          result: { key: duplicate.key, merged_into: duplicate.key },
        };
      if (process.env.ADLC_AGENT === '1' && old?.labels.includes('needs-review') && fields.labels)
        requireThat(
          (fields.labels as string[]).includes('needs-review'),
          'ticket.needs-review-human',
          'Clearing needs-review is human-only',
          `adlc status ${key}`,
          8,
        );
      if (process.env.ADLC_AGENT === '1' && old && 'blocked_by' in fields)
        requireThat(
          old.blocked_by.every((k) => (fields.blocked_by as string[]).includes(k)),
          'ticket.blocker-human',
          'Removing blockers is human-only',
          `adlc status ${key}`,
          8,
        );
      const target =
        key ??
        `t-${Math.max(0, ...[...tickets.map((t) => t.key), ...this.invalid.keys()].map((k) => Number(k.slice(2)))) + 1}`;
      const { body: previousBody, ...previous } = old ?? { body: '' };
      const ticket = ticketSchema.parse({
        ...(old
          ? previous
          : {
              kind: 'change',
              priority: 2,
              size: null,
              labels: [],
              sources: [],
              files: [],
              blocked_by: [],
              parent: null,
              status: 'open',
              created: new Date().toISOString().slice(0, 10),
            }),
        ...fields,
        sources: [
          ...new Set([...(old?.sources ?? []), ...(source ? [source] : []), ...addSources]),
        ],
        key: target,
      });
      return {
        key: target,
        files: {
          [`tickets/${target}.md`]: encode({
            ...ticket,
            body: body ?? (old ? previousBody : ticketSkeleton),
          }),
        },
        result: { key: target },
      };
    });
  }
  private async mutate<T>(
    apply: (tickets: Ticket[]) => { key: string; files: Record<string, string>; result: T },
  ) {
    return lock(this.git, 'tickets', async () => {
      const ref = this.config.tracker.branch;
      for (let attempt = 0; attempt < 3; attempt++) {
        requireThat(!this.git.stale, 'tracker.offline', 'Origin unavailable', 'adlc status', 7);
        const { key, files, result } = apply(await this.list());
        if (!Object.keys(files).length) return result;
        const sha = await this.git.commitFiles(
          await this.git.tip(`origin/${ref}`),
          files,
          key,
          0,
          process.env.ADLC_AGENT !== '1',
        );
        if (await this.git.accepted(sha, ref)) {
          await this.git.update(ref, sha);
          this.tickets = undefined;
          return result;
        }
        this.tickets = undefined;
      }
      throw new Refusal(5, 'tracker.conflict', 'Remote moved; retry', 'adlc status');
    });
  }
  async split(key: string, titles: string[], kind?: 'change' | 'evidence') {
    return this.mutate((tickets) => {
      const parent = tickets.find((t) => t.key === key)!;
      requireThat(parent, 'ticket.missing', `No ticket ${key}`, 'adlc status');
      let n = Math.max(
        0,
        ...[...tickets.map((t) => t.key), ...this.invalid.keys()].map((k) => Number(k.slice(2))),
      );
      const files: Record<string, string> = {},
        children = [];
      for (const title of new Set(titles)) {
        let child = tickets.find((t) => t.parent === key && t.title === title);
        if (!child) {
          const { body, ...meta } = parent;
          child = {
            ...ticketSchema.parse({
              ...meta,
              key: `t-${++n}`,
              title,
              kind: kind ?? parent.kind,
              parent: key,
              sources: [],
              blocked_by: [],
              status: 'open',
            }),
            body,
          };
          files[`tickets/${child.key}.md`] = encode(child);
        }
        children.push(child.key);
      }
      const blockers = [...new Set([...parent.blocked_by, ...children])];
      if (JSON.stringify(blockers) !== JSON.stringify(parent.blocked_by))
        files[`tickets/${key}.md`] = encode({ ...parent, blocked_by: blockers });
      return { key, files, result: { key, children } };
    });
  }
}
