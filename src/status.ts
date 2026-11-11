import { createTracker } from './tracker/index.js';
import { readFile } from 'node:fs/promises';
import type { Git } from './git.js';
import { template, slotFor, type Config } from './config.js';
import { loadSession, type Document, type Gate } from './session.js';
import { ranked } from './tracker/markdown.js';
import { next, integrity } from './stages.js';
import {
  Refusal,
  requireThat,
  section,
  readiness,
  admission,
  isLive,
  stringFlag,
  type Command,
} from './contracts.js';

async function status(
  git: Git,
  config: Config,
  key?: string,
  ready = false,
  human = false,
  released = false,
  gates?: Record<string, Gate>,
) {
  const tracker = createTracker(git, config),
    all = await tracker.list();
  const tickets = ranked(all).filter((t) => !key || t.key === key);
  const rows = [],
    live: Document[] = [],
    sessions = new Map<string, Document | Refusal>(),
    completed = new Map<string, boolean>(),
    byKey = new Map(all.map((t) => [t.key, t]));
  // Admission considers every session even when the caller requests one ticket.
  for (const t of all) {
    completed.set(t.key, await tracker.done(t.key));
    try {
      if (await git.tip(`origin/adlc/${t.key}`)) {
        const doc = await loadSession(git, t.key, `origin/adlc/${t.key}`);
        sessions.set(t.key, doc);
        if (isLive(doc.meta, !!completed.get(t.key))) live.push(doc);
      }
    } catch (error) {
      if (!(error instanceof Refusal) || error.id !== 'session.invalid') throw error;
      sessions.set(t.key, error);
    }
  }
  for (const t of tickets) {
    try {
      const blocked = [];
      for (const k of t.blocked_by)
        if (!(completed.get(k) ?? (await tracker.done(k)))) blocked.push(k);
      const doc = sessions.get(t.key);
      if (doc instanceof Refusal) throw doc;
      const done = completed.get(t.key)!,
        terminal = doc && ['done', 'dropped'].includes(doc.meta.state);
      const conflict =
        done || terminal
          ? undefined
          : admission(
              config,
              { ...t, files: doc?.meta.scope.length ? doc.meta.scope : t.files },
              live,
              byKey,
            );
      const warnings = [
        ...readiness(t),
        ...blocked.map((k) => `blocked by ${k}`),
        ...(conflict ? [`admission conflicts with ${conflict}`] : []),
        ...((!doc || !doc.meta.claim.holder) && live.length >= config.concurrency.max_live_sessions
          ? ['live session cap reached']
          : []),
      ].map((msg) => `${t.key}: ${msg}`);
      if (
        ready &&
        (warnings.length ||
          done ||
          terminal ||
          t.status !== 'open' ||
          (doc && !(released && !doc.meta.claim.holder)))
      )
        continue;
      if (human && !doc?.meta.wait) continue;
      rows.push({
        key: t.key,
        title: t.title,
        stage: doc?.meta.stage ?? 'triage',
        state: done ? 'done' : (doc?.meta.state ?? t.status),
        holder: doc?.meta.claim.holder ?? null,
        blocked_by: blocked,
        size: t.size,
        repair: doc ? `${doc.meta.rounds.repair}/${doc.meta.rounds.cap}` : null,
        wait: doc?.meta.wait ?? null,
        next: doc
          ? terminal || doc.meta.claim.holder
            ? next(doc, gates)
            : { cmd: `adlc take ${t.key}`, why: 'Released session' }
          : { cmd: `adlc start ${t.key}`, why: 'Ready ticket' },
        warnings,
      });
    } catch (error) {
      if (!(error instanceof Refusal) || error.id !== 'session.invalid') throw error;
      rows.push({
        key: t.key,
        title: t.title,
        stage: 'unknown',
        state: 'invalid',
        next: { cmd: error.cmd, why: error.message },
        warnings: [error.message],
      });
    }
  }
  for (const [invalidKey, error] of tracker.invalid)
    if ((!key || key === invalidKey) && !ready && !human)
      rows.push({
        key: invalidKey,
        title: 'Invalid ticket',
        stage: 'unknown',
        state: 'invalid',
        next: { cmd: error.cmd, why: error.message },
        warnings: [error.message],
      });
  const since = new Map(
    live.map((d) => [
      d.meta.key,
      Object.values(d.meta.gates)
        .map((gate) => gate!.at)
        .sort()
        .at(-1) ?? d.meta.claim.at,
    ]),
  );
  const rank = (row: { wait?: unknown; state: string }) =>
    row.wait ? 0 : row.state === 'running' ? 1 : 2;
  return rows.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (a.wait?.at && b.wait?.at ? a.wait.at.localeCompare(b.wait.at) : 0) ||
      (a.state === 'running' && b.state === 'running'
        ? (since.get(a.key) ?? '').localeCompare(since.get(b.key) ?? '')
        : 0),
  );
}

async function triage(
  git: Git,
  config: Config,
  key: string | undefined,
  showCard: boolean,
  role = 'triage',
) {
  requireThat(
    ['orchestrator', 'intake', 'triage'].includes(role),
    'role.unknown',
    'Choose orchestrator, intake or triage outside a session',
    'adlc next --card --role orchestrator',
    2,
  );
  const name = role === 'orchestrator' ? 'orchestrate' : role;
  if (!key)
    return {
      data:
        (await readFile(new URL(`../cards/${name}.md`, import.meta.url), 'utf8')) +
        `\nintake sources: ${config.intake.sources.join(', ')}`,
      next: { cmd: 'adlc status --ready --json', why: 'Read the queue' },
    };
  const ticket = await createTracker(git, config).get(key);
  const packet = [
    `key: ${key}`,
    'stage: triage',
    `size: ${ticket.size ?? 'unsized'}`,
    `slot: ${config.slots.triage}`,
    `role: explorer; rung: 0; model: ${config.roles.explorer.models[0]}; effort: ${config.roles.explorer.effort}`,
    `ticket: ${config.tracker.branch}:tickets/${key}.md`,
  ];
  const data = showCard
    ? (await readFile(new URL('../cards/triage.md', import.meta.url), 'utf8')) +
      '\n' +
      packet.join('\n')
    : ticket;
  return {
    data,
    next: {
      cmd: ticket.size ? `adlc start ${key}` : `adlc ticket edit ${key} --size xs`,
      why: 'Triage the ticket before start',
    },
  };
}
async function card(
  git: Git,
  config: Config,
  doc: Document,
  ticket: import('./tracker/markdown.js').Ticket,
  role = ['plan', 'build'].includes(doc.meta.stage)
    ? 'builder'
    : ['verify', 'land'].includes(doc.meta.stage)
      ? 'reviewer'
      : 'explorer',
) {
  requireThat(
    Object.hasOwn(config.roles, role),
    'role.unknown',
    'Unknown role',
    `adlc next ${doc.meta.key} --card --role builder`,
    2,
  );
  const s = doc.meta,
    r = config.roles[role as keyof Config['roles']],
    // Rung zero uses the base role; escalation entries start at rung one.
    rung = r.escalate[Math.max(0, s.rounds.rung) - 1] ?? { model: r.models[0], effort: r.effort };
  const text = await readFile(new URL(`../cards/${s.stage}.md`, import.meta.url), 'utf8');
  const packet = [
    `key: ${s.key}`,
    `stage: ${s.stage}`,
    `size: ${section(doc.body, 'Brief').match(/^Size:\s*(\S+)/m)?.[1] ?? ticket.size ?? 'unsized'}`,
    `slot: ${config.slots[slotFor(s.stage)]}`,
    `role: ${role}; rung: ${s.rounds.rung}; model: ${rung.model}; effort: ${rung.effort}`,
    `session: .adlc/sessions/${s.key}.md`,
    `tasks: ${template(config.plan.tasks, s.key, git.root)}`,
    `scope: ${s.scope.join(', ')}`,
    `findings: ${s.findings
      .filter((f) => f.status === 'open')
      .map((f) => f.id)
      .join(', ')}`,
    `answers: .adlc/sessions/${s.key}.md#answers`,
  ];
  return text + '\n' + packet.join('\n');
}

export function commands(gates?: Record<string, Gate>): Command<Git, Config, Document>[] {
  return [
    {
      name: 'status',
      synopsis: '[key] [--ready] [--human]',
      purpose: 'List tickets and session state',
      key: 'optional',
      args: { ready: { type: 'boolean' }, human: { type: 'boolean' } },
      async run({ git, config, key, stale, values: v }) {
        return {
          data: {
            stale,
            rows: await status(git, config, key || undefined, !!v.ready, !!v.human, false, gates),
          },
          next: { cmd: 'adlc next', why: 'Choose work' },
        };
      },
    },
    {
      name: 'next',
      synopsis: '[key] [--card] [--role orchestrator|intake|triage|explorer|builder|reviewer]',
      purpose: 'Show the next action or stage card',
      key: 'cwd',
      session: 'optional',
      args: { card: { type: 'boolean' }, role: { type: 'string' } },
      async run({ git, config, key, doc, stale, values: v }) {
        if (!key)
          return {
            data: v.card
              ? (
                  await triage(
                    git,
                    config,
                    undefined,
                    true,
                    stringFlag(v, 'role') ?? 'orchestrator',
                  )
                ).data
              : { stale, rows: await status(git, config, undefined, true, false, true, gates) },
            next: { cmd: 'adlc status --ready', why: 'Choose work' },
          };
        if (!doc) return triage(git, config, key, !!v.card);
        const tracker = createTracker(git, config);
        if (!stale && !['done', 'dropped'].includes(doc.meta.state))
          await integrity(git, config, doc, tracker);
        return {
          data: v.card
            ? await card(git, config, doc, await tracker.get(key), stringFlag(v, 'role'))
            : { ...doc.meta, stale },
          code: doc.meta.wait ? 4 : 0,
          next: next(doc, gates),
        };
      },
    },
  ];
}
