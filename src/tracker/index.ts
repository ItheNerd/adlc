import type { Git } from '../git.js';
import type { Config } from '../config.js';
import { Refusal, requireThat, parseKey, stringFlag, listFlag } from '../contracts.js';
import type { Command } from '../contracts.js';
import { proc } from '../proc.js';
import { MarkdownTracker, type Result, type Ticket } from './markdown.js';
import { GithubTracker } from './github.js';

/**
 * The adapter contract (DESIGN §16). A new tracker is one file in src/tracker/ plus its line in
 * `adapters`: `tracker.kind` in adlc.yaml and `init --tracker` accept whatever is registered.
 * Keys are always `t-<n>`; "done" is derived from the session branches, never stored. The shared
 * rules (source dedupe, human-only guards, idempotent split) are MarkdownTracker's: an adapter
 * extends it and overrides `readTickets` and `mutate`, as GithubTracker does.
 */
export type Tracker = {
  /** Every readable ticket; an unreadable one is a Refusal in `invalid`, never a crash. */
  list(): Promise<Ticket[]>;
  invalid: Map<string, Refusal>;
  get(key: string): Promise<Ticket>;
  /** Create (`key` null) or edit; an open ticket holding `source` is returned, not duplicated. */
  write: MarkdownTracker['write'];
  /** Children by title under `key`, which they then block; a rerun reuses them. */
  split(key: string, titles: string[], kind?: 'change' | 'evidence'): Promise<Result>;
  done(key: string): Promise<boolean>;
  /** The PR body line that closes the ticket on merge, where the tracker has one. */
  closing?(key: string): string;
};
export const adapters: Record<string, (git: Git, config: Config) => Tracker> = {
  markdown: (git, config) => new MarkdownTracker(git, config),
  github: (git, config) => new GithubTracker(git, config),
};
export function createTracker(git: Git, config: Config): Tracker {
  const { kind } = config.tracker;
  if (!Object.hasOwn(adapters, kind)) {
    const why = `No tracker adapter ${kind}: use ${Object.keys(adapters).join(', ')}`;
    throw new Refusal(2, 'tracker.unsupported', why, 'git diff -- adlc.yaml');
  }
  return adapters[kind]!(git, config);
}

export const commands: Command<Git, Config>[] = [
  {
    name: 'ticket',
    synopsis:
      'new "title" | edit key [--title --kind --size --priority --blocked-by --label --files --source --add-source --body]',
    purpose: 'Create or edit a ticket',
    positionals: 'many',
    args: {
      title: { type: 'string' },
      kind: { type: 'string' },
      size: { type: 'string' },
      priority: { type: 'string' },
      'blocked-by': { type: 'string', multiple: true },
      label: { type: 'string', multiple: true },
      files: { type: 'string', multiple: true },
      source: { type: 'string' },
      'add-source': { type: 'string', multiple: true },
      body: { type: 'string' },
    },
    async run({ git, config, stale, arg, rest, values: v }) {
      const one = rest.length === 1 || (arg === 'new' && !rest.length && v.title),
        choose = arg === 'new' || arg === 'edit';
      requireThat(!stale, 'tracker.offline', 'Cannot fetch tracker', 'adlc status', 7);
      requireThat(choose, 'ticket.command', 'Choose ticket new or edit', 'adlc status', 2);
      requireThat(one, 'usage.args', 'Supply one title or ticket key', 'adlc status', 2);
      const fields: Record<string, unknown> = {};
      for (const n of ['kind', 'size', 'title']) if (v[n] !== undefined) fields[n] = v[n];
      if (v.priority !== undefined) fields.priority = Number(v.priority);
      if (v['blocked-by'])
        fields.blocked_by = listFlag(v, 'blocked-by').flatMap((s) => s.split(',').filter(Boolean));
      if (v.label) fields.labels = listFlag(v, 'label').filter(Boolean);
      if (v.files) fields.files = v.files;
      if (arg === 'new') fields.title = rest[0] ?? v.title;
      const body = stringFlag(v, 'body');
      const result = await createTracker(git, config).write(
        arg === 'new' ? null : parseKey(rest[0]),
        fields,
        body === '-' ? await proc.stdin() : body,
        stringFlag(v, 'source'),
        listFlag(v, 'add-source'),
      );
      return { data: result, next: { cmd: `adlc start ${result.key}`, why: 'Start sized ticket' } };
    },
  },
];
