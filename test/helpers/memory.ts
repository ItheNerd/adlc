import { createHash } from 'node:crypto';
import { stringify } from 'yaml';
import type { Config } from '../../src/config.js';
import type { Command } from '../../src/contracts.js';
import { Git } from '../../src/git.js';
import { serialize, sessionPath, type Document, type Session } from '../../src/session.js';
import type { Ticket } from '../../src/tracker/markdown.js';

export const sha = 'a'.repeat(40);
export const at = '2026-01-01T00:00:00.000Z';

/** A valid running session for t-1 at gather; `over` replaces top-level fields. */
export const session = (over: Partial<Session> = {}): Session => ({
  adlc: 1,
  key: 't-1',
  ticket: { ref: 't-1', kind: 'change', rev: `sha256:${'a'.repeat(64)}` },
  base: { branch: 'main', sha },
  stage: 'gather',
  state: 'running',
  wait: null,
  human: ['merge'],
  claim: { holder: 'box/0000', epoch: 1, at },
  brief_hash: null,
  scope: [],
  gates: {},
  rounds: { repair: 0, plan: 0, cap: 2, rung: 0, red: {} },
  proof: {},
  review: null,
  findings: [],
  ...over,
});
export const document = (meta: Session, body = ''): Document => ({ meta, body });

/** A valid open, sized ticket; `over` replaces fields. */
export const ticket = (over: Partial<Ticket> = {}): Ticket => ({
  key: 't-1',
  title: 'Work',
  kind: 'change',
  priority: 2,
  size: 'xs',
  labels: [],
  sources: [],
  files: [],
  blocked_by: [],
  parent: null,
  status: 'open',
  created: '2026-01-01',
  body: '',
  ...over,
});

/** A deep copy of `base` with the value at dotted `path` replaced. */
export function edited(base: unknown, path: string, value: unknown) {
  const copy = structuredClone(base) as Record<string, unknown>;
  const names = path.split('.');
  let node = copy;
  for (const name of names.slice(0, -1)) node = node[name] as Record<string, unknown>;
  node[names.at(-1)!] = value;
  return copy;
}

/**
 * A `Git` whose ref and object caches are filled the way `snapshot()` in src/git.ts fills
 * them from one `for-each-ref` and one `cat-file --batch`: tickets on `origin/adlc/tickets`,
 * one session per `origin/adlc/<key>`, and the sessions already merged to `origin/main`.
 * Reads of anything in the caches never spawn git, so read-side code runs in-process.
 */
export function memoryGit(
  tickets: Ticket[],
  sessions: Record<string, Document | string> = {},
  merged: string[] = [],
) {
  const git = new Git('/repo', '/repo/.git', 'main');
  const put = (ref: string, files: Record<string, string>, prefix: string) => {
    const tip = createHash('sha1').update(ref).digest('hex');
    git.refs.set(ref, tip);
    git.trees.set(`${ref}:${prefix}`, Object.keys(files));
    git.trees.set(`${tip}:${prefix}`, Object.keys(files));
    for (const [path, text] of Object.entries(files)) git.objects.set(`${tip}:${path}`, text);
    return tip;
  };
  const files = tickets.map(({ body, ...meta }) => [
    `tickets/${meta.key}.md`,
    `---\n${stringify(meta)}---\n${body}\n`,
  ]);
  put('origin/adlc/tickets', Object.fromEntries(files), 'tickets/');
  const main = put(
    'origin/main',
    Object.fromEntries(
      merged.map((key) => [
        sessionPath(key),
        serialize(
          {
            ...session(),
            key,
            ticket: { ...session().ticket, ref: key },
            stage: 'land',
            review: { round: 1, sha, attested: 'self', agent: 'reviewer', at },
            gates: Object.fromEntries(
              ['office-hours', 'gather', 'grill', 'plan', 'build', 'verify'].map((stage) => [
                stage,
                { sha, at, by: 'cli', skill: 'builtin@aaaaaaaa' },
              ]),
            ),
          },
          '',
        ),
      ]),
    ),
    '.adlc/sessions/',
  );
  git.objects.set(`${main}:adlc.yaml`, null);
  git.objects.set(`${main}:.adlc/allowed_signers`, null);
  // The model has one unsigned bootstrap commit, with no historical base transitions.
  const runGit = git.run.bind(git);
  git.run = (args, options) =>
    args.join(' ') === 'config --local --get adlc.trustAnchor'
      ? Promise.resolve({ code: 1, stdout: '', stderr: '', timedOut: false })
      : runGit(args, options);
  const exec = git.exec.bind(git);
  git.exec = (args, options) =>
    args[0] === 'rev-list' && args.includes('--first-parent')
      ? Promise.resolve(main)
      : exec(args, options);
  for (const [key, doc] of Object.entries(sessions))
    put(
      `origin/adlc/${key}`,
      { [sessionPath(key)]: typeof doc === 'string' ? doc : serialize(doc.meta, doc.body) },
      '.adlc/sessions/',
    );
  // As `cat-file --batch` reports them: a path absent from a commit is `null`, not unread.
  for (const { key } of tickets)
    if (!git.objects.has(`${main}:${sessionPath(key)}`))
      git.objects.set(`${main}:${sessionPath(key)}`, null);
  git.refsLoaded = true;
  return git;
}

type Definition = Command<Git, Config, Document>;
type Context = Parameters<NonNullable<Definition['run']>>[0];
/**
 * One command of an owner's exported `commands`, run as the dispatcher runs it after parsing:
 * `values` are the parsed flags, `rest` the positionals after the key, `doc` the synced session.
 */
export async function run(commands: Definition[], name: string, context: Partial<Context>) {
  const command = commands.find((c) => c.name === name)!;
  const key = context.key ?? context.doc?.meta.key ?? '';
  const filled = { cwd: '', key, rest: [], values: {}, stale: false, ...context } as Context;
  // oxlint-disable-next-line typescript/no-explicit-any -- command data is an envelope payload
  return (await command.run!(filled)) as { data: any; code?: number; next: { cmd: string } };
}
