import { z } from 'zod';
import { parse, stringify } from 'yaml';
import { createHash } from 'node:crypto';
import { keySchema, sizeSchema, requireThat, splitDoc } from '../contracts.js';
import { lock, type Git } from '../git.js';
import type { Config } from '../config.js';

export const ticketSchema = z.strictObject({
  key: keySchema,
  title: z.string().trim().min(1),
  kind: z.enum(['change', 'evidence']),
  priority: z.number().int().min(0).max(3),
  size: sizeSchema.nullable(),
  labels: z.array(z.string()),
  blocked_by: z.array(keySchema),
  parent: keySchema.nullable(),
  status: z.enum(['open', 'dropped']),
  created: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
export type Ticket = z.infer<typeof ticketSchema> & { body: string };
function decode(text: string): Ticket {
  const { header, body } = splitDoc(text);
  return { ...ticketSchema.parse(parse(header)), body: body.trim() };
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
  tickets?: Promise<Ticket[]>;
  constructor(git: Git, config: Config) {
    this.git = git;
    this.config = config;
  }
  async list() {
    return (this.tickets ??= this.readTickets());
  }
  private async readTickets() {
    const ref = `origin/${this.config.tracker.branch}`;
    if (!(await this.git.tip(ref))) return [];
    const files = await this.git.files(ref, 'tickets/');
    return Promise.all(
      files
        .filter((p) => /^tickets\/t-[1-9]\d*\.md$/.test(p))
        .map(async (p) => {
          const ticket = decode((await this.git.show(ref, p))!);
          requireThat(
            p === `tickets/${ticket.key}.md`,
            'ticket.key',
            'Ticket key differs from path',
            'adlc status',
            2,
          );
          return ticket;
        }),
    );
  }
  async get(key: string) {
    const ticket = (await this.list()).find((t) => t.key === key);
    requireThat(ticket, 'ticket.missing', `No ticket ${key}`, 'adlc status');
    return ticket;
  }
  async done(key: string) {
    if (!(await this.list()).some((ticket) => ticket.key === key)) return false;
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
  async write(key: string | null, fields: Record<string, unknown>, body?: string) {
    return lock(this.git, 'tickets', async () => {
      const tickets = await this.list(),
        old = tickets.find((t) => t.key === key);
      requireThat(!key || old, 'ticket.missing', `No ticket ${key}`, 'adlc status');
      if (process.env.ADLC_AGENT === '1' && old && 'blocked_by' in fields)
        requireThat(
          old.blocked_by.every((k) => (fields.blocked_by as string[]).includes(k)),
          'ticket.blocker-human',
          'Removing blockers is human-only',
          `adlc status ${key}`,
          8,
        );
      key ??= `t-${Math.max(0, ...tickets.map((t) => Number(t.key.slice(2)))) + 1}`;
      const { body: previousBody, ...previous } = old ?? { body: '' };
      const ticket = ticketSchema.parse({
        ...(old
          ? previous
          : {
              kind: 'change',
              priority: 2,
              size: null,
              labels: [],
              blocked_by: [],
              parent: null,
              status: 'open',
              created: new Date().toISOString().slice(0, 10),
            }),
        ...fields,
        key,
      });
      const ref = this.config.tracker.branch,
        tip = await this.git.tip(`origin/${ref}`);
      const sha = await this.git.commitFile(
        tip,
        `tickets/${key}.md`,
        `---\n${stringify(ticket)}---\n${body ?? previousBody}\n`,
        key,
        0, // Tickets have no session claim epoch.
        process.env.ADLC_AGENT !== '1',
      );
      const pushed = await this.git.push(sha, ref);
      requireThat(
        pushed.code === 0,
        'tracker.push',
        pushed.stderr || pushed.stdout,
        'adlc status',
        7,
      );
      await this.git.update(ref, sha);
      return key;
    });
  }
}
