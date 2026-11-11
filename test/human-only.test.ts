import { readFileSync } from 'node:fs';
import { expect, test } from 'vite-plus/test';
import { commands as claimCommands } from '../src/claim.js';
import { commands as stageCommands } from '../src/stages.js';
import { commands as envCommands } from '../src/env.js';
const commands = new Set([...claimCommands, ...stageCommands(), ...envCommands].map((c) => c.name));
import { repo, started, type Repo } from './helpers/repo.js';

// DESIGN §5 marks a whole command human-only by opening its purpose with "**Human-only.**", one
// flag with "`--flag` **human-only**", and the two ticket fields in the `ticket` row's prose.
const rows = readFileSync('docs/design/DESIGN.md', 'utf8')
  .split(/\r?\n/)
  .flatMap((row) => {
    const [, command, purpose] = row.match(/^\| `(\w+)` \| `adlc (?:\\\||[^|])*\| (.*)$/) ?? [];
    return command ? [{ command, purpose: purpose! }] : [];
  });
const humanOnly = rows.flatMap((row) =>
  row.purpose.startsWith('**Human-only.**') ? row.command : [],
);
const humanFlags = rows.flatMap((row) =>
  [...row.purpose.matchAll(/`(--[a-z-]+)` \*\*human-only\*\*/g)].map(
    (m) => `${row.command} ${m[1]}`,
  ),
);

const body = '## Verification\n- `src/app.ts` works';
type Case = {
  /** Problem id of the exit-8 refusal. */
  id: string;
  /** Extra state after ticket t-1 is started. */
  setup?: (r: Repo) => Promise<unknown>;
  /** The human-only call. */
  argv: string[];
  /** The same command without the human-only part: an agent may run it. */
  allowed?: string[];
  /** Run in the session worktree instead of the clone. */
  worktree?: boolean;
};
const second = (r: Repo, ...extra: string[]) =>
  r.run(['ticket', 'new', 'Second', '--size', 'xs', '--body', body, ...extra]);
/** One row per human-only command, flag and field the CLI ships. */
const cases: Record<string, Case> = {
  approve: { id: 'approve.human', argv: ['approve', 't-1'], worktree: true },
  drop: { id: 'drop.human', argv: ['drop', 't-1', '--reason', 'not needed'], worktree: true },
  'start --allow-overlap': {
    id: 'start.overlap-human',
    setup: (r) => second(r),
    argv: ['start', 't-2', '--allow-overlap'],
    allowed: ['start', 't-2'],
  },
  'take --steal': { id: 'take.human', argv: ['take', 't-1', '--steal'], allowed: ['take', 't-1'] },
  'env --force': {
    id: 'env.force-human',
    argv: ['env', 'down', 't-1', '--rm', '--force'],
    allowed: ['env', 'down', 't-1'],
  },
  'ticket: remove needs-review': {
    id: 'ticket.needs-review-human',
    setup: (r) => second(r, '--label', 'needs-review'),
    argv: ['ticket', 'edit', 't-2', '--label', ''],
    allowed: ['ticket', 'edit', 't-2', '--title', 'Renamed'],
  },
  'ticket: remove a blocker': {
    id: 'ticket.blocker-human',
    setup: (r) => second(r, '--blocked-by', 't-1'),
    argv: ['ticket', 'edit', 't-2', '--blocked-by', ''],
    allowed: ['ticket', 'edit', 't-2', '--title', 'Renamed'],
  },
};

test('policy.human-only: DESIGN §5 names the human-only commands, flags and fields', () => {
  expect(humanOnly).toEqual(['approve', 'drop']);
  expect(humanFlags).toEqual(['start --allow-overlap', 'take --steal', 'env --force']);
  expect(rows.find((row) => row.command === 'ticket')!.purpose).toContain(
    'removing a blocker or `needs-review` is human-only',
  );
});

test('policy.human-only: every shipped human-only command and flag has a case', () => {
  const shipped = [...humanOnly, ...humanFlags].filter((name) => commands.has(name.split(' ')[0]!));
  expect(shipped).toEqual([
    'approve',
    'drop',
    'start --allow-overlap',
    'take --steal',
    'env --force',
  ]);
  expect(shipped.filter((name) => !Object.hasOwn(cases, name))).toEqual([]);
});

for (const [name, c] of Object.entries(cases))
  test.concurrent(`policy.human-only: ${name} exits 8 under ADLC_AGENT=1 (H2)`, async () => {
    const r = await repo(),
      worktree = await started(r),
      at = c.worktree ? worktree : r.cwd;
    await c.setup?.(r);
    const refused = await r.run(c.argv, at, { ADLC_AGENT: '1' });
    expect(refused.code, JSON.stringify(refused)).toBe(8);
    expect(refused.ok).toBe(false);
    expect(refused.problems[0].id).toBe(c.id);
    expect(refused.next.cmd.length).toBeGreaterThan(0);
    // Negative control: without the human-only part an agent is not refused by policy.
    if (c.allowed) expect((await r.run(c.allowed, at, { ADLC_AGENT: '1' })).code).not.toBe(8);
    // Positive control: the same call from a human is not a policy refusal.
    expect((await r.run(c.argv, at)).code).not.toBe(8);
  });
