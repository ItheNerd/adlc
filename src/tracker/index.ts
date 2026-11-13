import type { Git } from '../git.js';

import type { Config } from '../config.js';

import { parseKey, stringFlag, listFlag, refuse, refusal, Refusal } from '../contracts.js';
import { flagOptions, type Command } from '../contracts.js';

import { proc } from '../proc.js';

import { type Result, type Ticket, MarkdownTracker } from './markdown.js';

import { GithubTracker } from './github.js';

export type Tracker = {
  list(): Promise<Ticket[]>;

  invalid: Map<string, Refusal>;

  get(key: string): Promise<Ticket>;

  write: MarkdownTracker['write'];

  split(key: string, titles: string[], kind?: 'change' | 'evidence'): Promise<Result>;

  done(key: string): Promise<boolean>;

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

    throw refusal('tracker.unsupported', 'git diff -- adlc.yaml', why);
  }

  return adapters[kind]!(git, config);
}

export const commands: Command<Git, Config>[] = [
  {
    name: 'ticket',

    synopsis:
      'list | show key | new "title" | edit key [--title --kind --size --priority --blocked-by --label --files --source --add-source --body] [--start]',

    purpose: 'Read, create or edit tickets',

    positionals: 'many',

    args: {
      start: { type: 'boolean' },
      ...flagOptions('string', 'title kind size priority source body'),
      ...flagOptions('string', 'blocked-by label files add-source', true),
    },

    async run({ git, config, stale, arg, rest, values: v }) {
      refuse(!v.start || arg === 'new', 'usage.args', 'adlc status', '--start requires ticket new');
      if (arg === 'list' || arg === 'show') {
        refuse(rest.length === (arg === 'list' ? 0 : 1), 'usage.args', 'adlc status');
        const tracker = createTracker(git, config),
          key = arg === 'show' ? parseKey(rest[0]) : null,
          data = key ? await tracker.get(key) : { rows: await tracker.list() };
        let cmd = 'adlc status';
        if (key && 'status' in data)
          cmd =
            data.status === 'dropped'
              ? 'adlc status --ready'
              : `adlc ${(await git.tip(`origin/adlc/${key}`)) ? 'status' : 'start'} ${key}`;
        return { data, next: { cmd, why: 'Inspect or start work on it' } };
      }
      const one = rest.length === 1 || (arg === 'new' && !rest.length && v.title),
        choose = arg === 'new' || arg === 'edit';

      refuse(!stale, 'tracker.offline', 'adlc status');

      refuse(choose, 'ticket.command', 'adlc status');

      refuse(one, 'usage.args', 'adlc status', 'Supply one title or ticket key');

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
