import type { Git } from '../git.js';
import type { Config } from '../config.js';
import { requireThat, parseKey, stringFlag, listFlag, type Command } from '../contracts.js';
import { MarkdownTracker } from './markdown.js';
import { adapters, commands as githubCommands } from './github.js';

export type Tracker = Pick<
  MarkdownTracker,
  'list' | 'get' | 'write' | 'done' | 'split' | 'invalid'
>;
export function createTracker(git: Git, config: Config): Tracker {
  const factories = { markdown: (g: Git, c: Config) => new MarkdownTracker(g, c), ...adapters };
  const factory = factories[config.tracker.kind as keyof typeof factories];
  requireThat(
    factory,
    'tracker.unsupported',
    'Tracker adapter is not built yet',
    'git diff -- adlc.yaml',
  );
  return factory(git, config);
}

const ticketCommands: Command<Git, Config>[] = [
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
      requireThat(!stale, 'tracker.offline', 'Cannot fetch tracker', 'adlc status', 7);
      requireThat(
        arg === 'new' || arg === 'edit',
        'ticket.command',
        'Choose ticket new or edit',
        'adlc status',
        2,
      );
      requireThat(
        rest.length === 1 || (arg === 'new' && !rest.length && v.title),
        'usage.args',
        'Supply one title or ticket key',
        'adlc status',
        2,
      );
      const fields: Record<string, unknown> = {};
      for (const n of ['kind', 'size', 'title']) if (v[n] !== undefined) fields[n] = v[n];
      if (v.priority !== undefined) fields.priority = Number(v.priority);
      if (v['blocked-by'])
        fields.blocked_by = listFlag(v, 'blocked-by').flatMap((s) => s.split(',').filter(Boolean));
      if (v.label) fields.labels = listFlag(v, 'label').filter(Boolean);
      if (v.files) fields.files = v.files;
      if (arg === 'new') fields.title = rest[0] ?? v.title;
      const body = stringFlag(v, 'body');
      let text = body;
      if (body === '-') {
        text = '';
        for await (const chunk of process.stdin) text += chunk;
      }
      const result = await createTracker(git, config).write(
        arg === 'new' ? null : parseKey(rest[0]),
        fields,
        text,
        stringFlag(v, 'source'),
        listFlag(v, 'add-source'),
      );
      return { data: result, next: { cmd: `adlc start ${result.key}`, why: 'Start sized ticket' } };
    },
  },
];

export const commands = [...ticketCommands, ...githubCommands];
