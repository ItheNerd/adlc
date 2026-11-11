import { z } from 'zod';
import { parse, parseDocument, stringify } from 'yaml';
import { createHash } from 'node:crypto';
import {
  keySchema,
  sizeSchema,
  kindSchema,
  ticketBody,
  requireThat,
  splitDoc,
  literalGlobs,
  ticketSkeleton,
  Refusal,
} from '../contracts.js';
import { lock, type Git } from '../git.js';
import type { Config } from '../config.js';

const ticketObject = z.strictObject({
  key: keySchema,
  title: z.string().trim().min(1),
  kind: kindSchema,
  priority: z.number().int().min(0).max(3),
  size: sizeSchema.nullable(),
  // No leading `-`: a label must never read as a flag where an adapter passes it on.
  labels: z.array(z.string().regex(/^[^-]/)),
  sources: z.array(z.string().min(1)).default([]),
  files: z.array(z.string()).refine(literalGlobs, 'Files need a literal segment').default([]),
  blocked_by: z.array(keySchema),
  parent: keySchema.nullable(),
  status: z.enum(['open', 'dropped']),
  created: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
/** `x-*` keys are kept and ignored, as in adlc.yaml (R56); any other unknown key is refused. */
export const ticketSchema = ticketObject.catchall(z.unknown()).superRefine((t, ctx) => {
  for (const key of Object.keys(t))
    if (!Object.hasOwn(ticketObject.shape, key) && !key.startsWith('x-'))
      ctx.addIssue({ code: 'custom', message: `Unknown key: ${key}` });
});
export type Ticket = z.infer<typeof ticketSchema> & { body: string };
/** What a write or split changes: the tickets to persist, in order, and the command's data. */
export type Result = { key: string; merged_into?: string; children?: string[] };
type Plan = { changed: Ticket[]; result: Result };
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
  const text = ticket.body.replace(/^blocked-by:.*(?:\n|$)/gim, '').replaceAll('\r\n', '\n'),
    hashed = JSON.stringify([ticket.title, ticket.kind, text.trim()]);
  return 'sha256:' + createHash('sha256').update(hashed).digest('hex');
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
  protected async readTickets() {
    const ref = `origin/${this.config.tracker.branch}`;
    if (!(await this.git.tip(ref))) return [];
    const files = await this.git.files(ref, 'tickets/');
    this.invalid.clear();
    const read = async (p: string) => {
      const key = p.slice(8, -3);
      try {
        const ticket = decode((await this.git.show(ref, p))!),
          why = 'Ticket key differs from path';
        requireThat(ticket.key === key, 'ticket.key', why, 'adlc status', 2);
        return [ticket];
      } catch (error) {
        const fix = `git log -p ${ref} -- ${p}`;
        this.invalid.set(key, new Refusal(2, 'ticket.invalid', (error as Error).message, fix));
        return [];
      }
    };
    const paths = files.filter((p) => /^tickets\/t-[1-9]\d*\.md$/.test(p));
    return (await Promise.all(paths.map(read))).flat();
  }
  async get(key: string) {
    const ticket = (await this.index()).get(key);
    if (this.invalid.has(key)) throw this.invalid.get(key)!;
    requireThat(ticket, 'ticket.missing', `No ticket ${key}`, 'adlc status');
    return ticket;
  }
  async done(key: string) {
    if (!(await this.index()).has(key)) return false;
    const path = `.adlc/sessions/${key}.md`;
    // One listing for every ticket: no git spawn per key, whichever adapter numbers them.
    if ((await this.git.files(`origin/${this.git.branch}`, '.adlc/sessions/')).includes(path))
      return true;
    // An evidence ticket is done when its own session says so; an unreadable one is not done.
    const text = await this.git.show(`origin/adlc/${key}`, path),
      meta = text && parseDocument(splitDoc(text).header).toJS();
    return meta?.ticket?.kind === 'evidence' && meta.state === 'done';
  }
  async write(
    key: string | null,
    fields: Record<string, unknown>,
    body?: string,
    source?: string,
    addSources: string[] = [],
  ) {
    const agent = process.env.ADLC_AGENT === '1',
      see = `adlc status ${key}`,
      human = (ok: unknown, id: string, why: string) => requireThat(ok, id, why, see, 8);
    try {
      if (body !== undefined) body = ticketBody(body);
    } catch (error) {
      const again = `adlc ticket ${key ? 'edit ' + key : 'new "Ticket"'} --body -`;
      throw new Refusal(2, 'ticket.body', (error as Error).message, again);
    }
    const expected = key ? JSON.stringify(await this.get(key)) : null;
    return this.mutate((tickets) => {
      const old = tickets.find((t) => t.key === key);
      const same = !key || JSON.stringify(old) === expected,
        labels = fields.labels as string[] | undefined,
        blockers = fields.blocked_by as string[] | undefined,
        kept = !!labels?.includes('needs-review'),
        blocked = !!old?.blocked_by.every((k) => blockers?.includes(k));
      requireThat(same, 'ticket.conflict', `Ticket ${key} changed since read`, see, 5);
      const duplicate =
        source && tickets.find((t) => t.status !== 'dropped' && t.sources.includes(source));
      if (duplicate)
        return { changed: [], result: { key: duplicate.key, merged_into: duplicate.key } };
      if (agent && labels && old?.labels.includes('needs-review'))
        human(kept, 'ticket.needs-review-human', 'Clearing needs-review is human-only');
      if (agent && blockers && old)
        human(blocked, 'ticket.blocker-human', 'Removing blockers is human-only');
      const target = key ?? `t-${this.last(tickets) + 1}`;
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
      const text = body ?? (old ? previousBody : ticketSkeleton);
      return { changed: [{ ...ticket, body: text }], result: { key: target } };
    });
  }
  /** The highest ticket number in use; a corrupt ticket file keeps its number reserved. */
  private last(tickets: Ticket[]) {
    const keys = [...tickets.map((t) => t.key), ...this.invalid.keys()];
    return Math.max(0, ...keys.map((k) => Number(k.slice(2))));
  }
  /** Applies the rules to the current tickets and persists what changed: one commit here. */
  protected async mutate(apply: (tickets: Ticket[]) => Plan): Promise<Result> {
    return lock(this.git, 'tickets', async () => {
      const ref = this.config.tracker.branch;
      for (let attempt = 0; attempt < 3; attempt++) {
        requireThat(!this.git.stale, 'tracker.offline', 'Origin unavailable', 'adlc status', 7);
        const { changed, result } = apply(await this.list());
        if (!changed.length) return result;
        const sha = await this.git.commitFiles(
          await this.git.tip(`origin/${ref}`),
          Object.fromEntries(changed.map((t) => [`tickets/${t.key}.md`, encode(t)])),
          result.key,
          0,
          process.env.ADLC_AGENT !== '1',
        );
        const accepted = await this.git.accepted(sha, ref);
        this.tickets = undefined;
        if (accepted) {
          await this.git.update(ref, sha);
          return result;
        }
      }
      throw new Refusal(5, 'tracker.conflict', 'Remote moved; retry', 'adlc status');
    });
  }
  async split(key: string, titles: string[], kind?: 'change' | 'evidence') {
    return this.mutate((tickets) => {
      const parent = tickets.find((t) => t.key === key)!;
      requireThat(parent, 'ticket.missing', `No ticket ${key}`, 'adlc status');
      let n = this.last(tickets);
      const changed: Ticket[] = [],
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
          changed.push(child);
        }
        children.push(child.key);
      }
      const blockers = [...new Set([...parent.blocked_by, ...children])];
      if (JSON.stringify(blockers) !== JSON.stringify(parent.blocked_by))
        changed.push({ ...parent, blocked_by: blockers });
      return { changed, result: { key, children } };
    });
  }
}
