import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { expect, test } from 'vite-plus/test';
import { configSchema } from '../src/config.js';
import { human } from '../src/contracts.js';
import { serialize, readSession, sessionPath, type Session } from '../src/session.js';
import { commands as statusCommands } from '../src/status.js';
import { document, edited, memoryGit, run, session, sha, ticket } from './helpers/memory.js';

// `status --metrics` (DESIGN §13, ADR 0013 B2) on its owner, from sessions held in memory.
process.env.ADLC_AGENT = '0';
const rawConfig: unknown = parse(readFileSync('test/fixtures/adlc.yaml', 'utf8'));
const config = configSchema.parse(rawConfig);
const status = statusCommands;
test('R70.config: signed is the template and schema default; unsigned requires an explicit true', () => {
  expect(parse(readFileSync('templates/adlc.yaml', 'utf8')).human).toEqual({
    gates: ['merge'],
    key: '~/.ssh/adlc_approve',
    unsigned: false,
  });
  for (const human of [undefined, {}, { key: '~/.ssh/adlc_approve' }])
    expect(configSchema.parse({ ...config, human }).human.unsigned).toBe(false);
  expect(configSchema.parse({ ...config, human: { unsigned: true } }).human.unsigned).toBe(true);
});
test('status.html-renders-stages-and-gates / status.html-escapes-facts / status.html-no-tokens-left', async () => {
  for (const metrics of [false, true]) {
    const r = await run(status, 'status', {
      git: world(),
      config,
      values: { html: true, metrics },
    });
    expect(r.data).toContain('<!doctype html>');
    expect(r.data).toContain('t-1');
    expect(r.data).toContain('office-hours');
    expect(r.data).not.toMatch(/\{\{[^}]*\}\}/);
  }
  const html = await run(status, 'status', {
    git: memoryGit([ticket({ title: '<img src=x onerror=alert(1)> & "hi" {{fact}}' })]),
    config,
    values: { html: true },
  });
  expect(html.data).toContain('&lt;img src=x onerror=alert(1)&gt; &amp; \\&quot;hi\\&quot;');
  expect(html.data).not.toContain('<img');
  const empty = await run(status, 'status', { git: memoryGit([]), config, values: { html: true } });
  expect(empty.data).toContain('No tickets');
});
const stamp = (by: 'cli' | 'human', skill = 'builtin@aaaaaaaa') => ({
  at: '2026-01-02T00:00:00.000Z',
  sha,
  by,
  skill,
});
const finding = (id: string, axis: string, title: string): Session['findings'][number] => ({
  id,
  sev: 'major',
  axis,
  title,
  cite: 'src/app.ts:1',
  impact: 'Wrong output',
  sha,
  status: 'closed',
  round: 1,
});
const of = (key: string, over: Partial<Session> = {}, body = '') =>
  document(
    session({
      key,
      ticket: { ref: key, kind: 'change', rev: `sha256:${'a'.repeat(64)}` },
      ...over,
    }),
    body,
  );
const text = (answers: number, regressions: string[] = []) =>
  `## Answers\n${Array.from({ length: answers }, (_, i) => `H${i + 1}: yes`).join('\n')}\n\n## Plan\n${regressions.join('\n')}\n`;
const gates = {
  'office-hours': stamp('human'),
  gather: stamp('cli', 'research@bbbbbbbb'),
  plan: stamp('cli'),
};
/** Sessions: t-1 squash-merged, t-2 merged with its branch deleted, t-3 corrupt, t-4 running, t-5 none. */
function world(touches2 = 2) {
  const tickets = [1, 2, 3, 4, 5, 10].map((n) =>
    ticket({ key: `t-${n}`, labels: n === 4 ? ['factory-repair'] : [] }),
  );
  const merged = of(
    't-2',
    {
      state: 'done',
      stage: 'land',
      gates: { ...gates, plan: stamp('human') },
      review: {
        round: 1,
        sha,
        attested: 'self',
        agent: 'reviewer',
        at: '2026-01-02T00:00:00.000Z',
      },
      findings: [finding('R1', 'spec', 'Wrong output')],
    },
    text(touches2, ['Regression (narrow): Tests missing', 'Regression (material): Scope "grew"']),
  );
  const git = memoryGit(
    tickets,
    {
      // A squash merge leaves the branch copy `running`: done is the default-branch copy.
      't-1': of(
        't-1',
        {
          stage: 'land',
          gates,
          findings: [
            finding('R1', 'spec', 'Wrong output'),
            finding('R2', 'security', 'Token logged'),
          ],
        },
        text(2, ['Regression (narrow): Tests missing']),
      ),
      't-3': 'not a session',
      't-4': of('t-4', { stage: 'build', gates: { 'office-hours': stamp('human') } }),
    },
    ['t-1', 't-2'],
  );
  git.objects.set(
    `${git.refs.get('origin/main')}:${sessionPath('t-2')}`,
    serialize(
      {
        ...merged.meta,
        gates: {
          ...merged.meta.gates,
          grill: stamp('cli'),
          build: stamp('cli'),
          verify: stamp('cli'),
        },
      },
      merged.body,
    ),
  );
  return git;
}
// oxlint-disable-next-line typescript/no-explicit-any
const facts = (data: any) => Object.fromEntries(data.facts.map((f: any) => [f.key, f]));

test('status.metrics-from-gates: sessions, done and outcomes per gate skill stamp come from the gates', async () => {
  const r = await run(status, 'status', { git: world(), config, values: { metrics: true } });
  expect(r.data.metrics.slice(0, 4)).toEqual([
    'sessions: 3, done 2; factory-repair 33%',
    'gate office-hours builtin@aaaaaaaa: 3 sessions, 2 done',
    'gate gather research@bbbbbbbb: 2 sessions, 2 done',
    'gate plan builtin@aaaaaaaa: 2 sessions, 2 done',
  ]);
  expect(human(r.data)).toBe(r.data.metrics.join('\n'));
  // No sessions: every line still prints, nothing divides by zero.
  const empty = await run(status, 'status', {
    git: memoryGit([ticket()]),
    config,
    values: { metrics: true },
  });
  expect(empty.data).toEqual({
    metrics: ['sessions: 0, done 0; factory-repair 0%', 'human touches: no done sessions'],
    facts: [],
  });
  expect(empty.next.cmd).toBe('adlc status');
});

test('status.metrics-top-reasons-next: top regress reasons and finding titles by axis over done sessions; NEXT promotes the top one', async () => {
  const r = await run(status, 'status', { git: world(), config, values: { metrics: true } });
  expect(r.data.metrics.filter((line: string) => /^(regress|finding) /.test(line))).toEqual([
    'regress 2x: Tests missing',
    'regress 1x: Scope "grew"',
    'finding 2x: [spec] Wrong output',
    'finding 1x: [security] Token logged',
  ]);
  expect(r.next.cmd).toBe('adlc ticket new "promote rule: Tests missing" --label factory-repair');
  // The command is runnable as printed: a reason cannot close the quote or expand in a shell.
  const quoted = world();
  const main = quoted.refs.get('origin/main')!,
    only = of(
      't-2',
      readSession(quoted.objects.get(`${main}:${sessionPath('t-2')}`)!).meta,
      text(0, ['Regression (material): Scope "grew" `now` $HOME']),
    );
  quoted.objects.set(`${main}:${sessionPath('t-2')}`, serialize(only.meta, only.body));
  quoted.objects.set(
    `${quoted.refs.get('origin/adlc/t-1')}:${sessionPath('t-1')}`,
    'not a session',
  );
  const next = (await run(status, 'status', { git: quoted, config, values: { metrics: true } }))
    .next;
  expect(next.cmd).toBe(
    `adlc ticket new "promote rule: Scope 'grew' 'now' 'HOME" --label factory-repair`,
  );
});

test('status.metrics-human-touches: answers, human gates and a human merge policy per done session', async () => {
  const r = await run(status, 'status', { git: world(), config, values: { metrics: true } });
  // t-1: 2 answers + 1 human gate + merge = 4; t-2: 2 answers + 2 human gates + merge = 5.
  expect(r.data.metrics.at(-1)).toBe('human touches per done session: mean 4.5, max 5 (t-2)');
  // A tie goes to the lowest key, compared as a number: t-1 before t-2.
  const tie = await run(status, 'status', { git: world(1), config, values: { metrics: true } });
  expect(tie.data.metrics.at(-1)).toBe('human touches per done session: mean 4, max 4 (t-1)');
  // With `merge` out of the human gates the merge is not a human touch.
  const agent = configSchema.parse(edited(rawConfig, 'human.gates', []));
  const policy = await run(status, 'status', {
    git: world(),
    config: agent,
    values: { metrics: true },
  });
  expect(facts(policy.data)['t-2'].merge_policy_human).toBe(true); // the session's own human gates
  const none = world();
  for (const key of ['t-1', 't-2'])
    none.objects.set(`${none.refs.get('origin/main')}:${sessionPath(key)}`, null);
  none.trees.set('origin/main:.adlc/sessions/', []);
  const idle = await run(status, 'status', { git: none, config, values: { metrics: true } });
  expect(idle.data.metrics.at(-1)).toBe('human touches: no done sessions');
});

test('status.metrics-json-raw-facts: one fact per ticket with a session; a script recomputes the text metric', async () => {
  const r = await run(status, 'status', { git: world(), config, values: { metrics: true } });
  const by = facts(r.data);
  expect(Object.keys(by)).toEqual(['t-1', 't-2', 't-3', 't-4']);
  // A squash-merged change whose branch copy still says `running` is done.
  expect(by['t-1']).toMatchObject({
    state: 'running',
    done: true,
    kind: 'change',
    size: 'xs',
    pr: null,
  });
  // A merged session whose branch was deleted is read from the default branch.
  expect(by['t-2']).toMatchObject({
    state: 'done',
    done: true,
    answers: 2,
    human_gates: 2,
    merge_policy_human: true,
    rounds: { repair: 0, rung: 0 },
    regress: [
      { kind: 'narrow', reason: 'Tests missing' },
      { kind: 'material', reason: 'Scope "grew"' },
    ],
  });
  expect(by['t-2'].gates.plan).toMatchObject({ at: '2026-01-02T00:00:00.000Z', by: 'human' });
  expect(by['t-2'].findings[0]).toMatchObject({
    id: 'R1',
    axis: 'spec',
    sev: 'major',
    status: 'closed',
    title: 'Wrong output',
    sha,
    round: 1,
  });
  // A corrupt session is one isolated fact, not a crash.
  expect(by['t-3']).toEqual({ key: 't-3', invalid: true });
  expect(by['t-4']).toMatchObject({
    done: false,
    labels: ['factory-repair'],
    merge_policy_human: false,
  });
  // The printed metric, recomputed from the facts alone.
  // oxlint-disable-next-line typescript/no-explicit-any
  const done = (r.data.facts as any[]).filter((f) => f.done);
  const touches = done.map((f) => f.answers + f.human_gates + Number(f.merge_policy_human));
  const mean = touches.reduce((a, b) => a + b, 0) / touches.length;
  expect(r.data.metrics.at(-1)).toBe(
    `human touches per done session: mean ${mean}, max ${Math.max(...touches)} (${done[touches.indexOf(Math.max(...touches))].key})`,
  );
});

test('config.default-slots: omitted slots, an empty table and individual omissions resolve to builtin', () => {
  for (const slots of [undefined, {}, { build: 'custom-build' }]) {
    const c = configSchema.parse({ ...(rawConfig as object), slots });
    expect(c.slots.gather).toBe('builtin');
    expect(c.slots['verify-ui']).toBe('builtin');
    expect(c.slots.build).toBe(slots?.build ?? 'builtin');
  }
});
