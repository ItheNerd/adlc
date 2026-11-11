import { createTracker } from './tracker/index.js';
import type { Git } from './git.js';
import { template, slotFor, type Config } from './config.js';
import { loadSession, type Document, type Gate } from './session.js';
import { ranked, type Ticket } from './tracker/markdown.js';
import { openPr, ciRead } from './tracker/github.js';
import { next, integrity, cardText } from './stages.js';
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

type Gates = Record<string, Gate> | undefined;
type Filter = { key?: string; ready?: boolean; human?: boolean; released?: boolean };
type Ranked = { key: string; state: string; wait?: { at: string } | null };
const invalid = (key: string, title: string, error: Refusal) => ({
  key,
  title,
  stage: 'unknown',
  state: 'invalid',
  next: { cmd: error.cmd, why: error.message },
  warnings: [error.message],
});
/** One row per ticket: `ready` keeps what can be started (or, with `released`, taken) now. */
async function status(git: Git, config: Config, gates: Gates, filter: Filter) {
  const { key, ready, human, released } = filter,
    tracker = createTracker(git, config),
    all = await tracker.list();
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
  for (const t of ranked(all).filter((t) => !key || t.key === key)) {
    const doc = sessions.get(t.key);
    if (doc instanceof Refusal) {
      rows.push(invalid(t.key, t.title, doc));
      continue;
    }
    const blocked = [];
    for (const k of t.blocked_by)
      if (!(completed.get(k) ?? (await tracker.done(k)))) blocked.push(k);
    const done = completed.get(t.key)!,
      terminal = doc && ['done', 'dropped'].includes(doc.meta.state);
    const conflict =
      done || terminal ? undefined : admission(config, t, live, byKey, doc?.meta.scope);
    const warnings = [
      ...readiness(t),
      ...blocked.map((k) => `blocked by ${k}`),
      ...(conflict ? [`admission conflicts with ${conflict}`] : []),
      ...((!doc || !doc.meta.claim.holder) && live.length >= config.concurrency.max_live_sessions
        ? ['live session cap reached']
        : []),
    ].map((msg) => `${t.key}: ${msg}`);
    const unready =
      warnings.length ||
      done ||
      terminal ||
      t.status !== 'open' ||
      (doc && !(released && !doc.meta.claim.holder));
    const pr =
      !done &&
      !terminal &&
      !doc?.meta.wait &&
      doc?.meta.stage === 'land' &&
      doc.meta.ticket.kind === 'change' &&
      [...config.human, ...doc.meta.human].includes('merge') &&
      (await openPr(git, t.key).catch(() => null));
    const ci = pr ? await ciRead(git, pr.number, config.land.ci).catch(() => null) : null;
    const merge = pr && ci?.state === 'passed';
    const wait =
      doc?.meta.wait ??
      (merge
        ? {
            reason: 'merge',
            q: [`Merge PR #${pr.number}?`],
            at: doc!.meta.gates.verify?.at ?? doc!.meta.claim.at,
          }
        : null);
    if ((ready && unready) || (human && !wait)) continue;
    rows.push({
      key: t.key,
      title: t.title,
      stage: doc?.meta.stage ?? 'triage',
      state: done ? 'done' : wait ? 'awaiting-human' : (doc?.meta.state ?? t.status),
      holder: doc?.meta.claim.holder ?? null,
      blocked_by: blocked,
      size: t.size,
      repair: doc ? `${doc.meta.rounds.repair}/${doc.meta.rounds.cap}` : null,
      wait,
      next: merge
        ? { cmd: `adlc approve ${t.key}`, why: 'merge' }
        : doc
          ? terminal || doc.meta.claim.holder
            ? next(doc, gates)
            : { cmd: `adlc take ${t.key}`, why: 'Released session' }
          : { cmd: `adlc start ${t.key}`, why: 'Ready ticket' },
      warnings,
    });
  }
  for (const [invalidKey, error] of tracker.invalid)
    if ((!key || key === invalidKey) && !ready && !human)
      rows.push(invalid(invalidKey, 'Invalid ticket', error));
  const since = new Map(
    live.map((d) => [
      d.meta.key,
      Object.values(d.meta.gates)
        .map((gate) => gate!.at)
        .sort()
        .at(-1) ?? d.meta.claim.at,
    ]),
  );
  const rank = (row: Ranked) => (row.wait ? 0 : row.state === 'running' ? 1 : 2);
  return rows.sort(
    (a: Ranked, b: Ranked) =>
      rank(a) - rank(b) ||
      (a.wait?.at && b.wait?.at ? a.wait.at.localeCompare(b.wait.at) : 0) ||
      (a.state === 'running' && b.state === 'running'
        ? (since.get(a.key) ?? '').localeCompare(since.get(b.key) ?? '')
        : 0),
  );
}

/** A ticket-level card, for the roles that work outside any session. */
async function roleCard(config: Config, role: string) {
  requireThat(
    ['orchestrator', 'intake', 'triage'].includes(role),
    'role.unknown',
    'Choose orchestrator, intake or triage outside a session',
    'adlc next --card --role orchestrator',
    2,
  );
  const text = await cardText(role === 'orchestrator' ? 'orchestrate' : role);
  return `${text}\nintake sources: ${config.intake.sources.join(', ')}`;
}
/** `next` for a ticket that has no session yet. */
async function triage(git: Git, config: Config, key: string, showCard: boolean) {
  const ticket = await createTracker(git, config).get(key),
    explorer = config.roles.explorer;
  const packet = [
    `key: ${key}`,
    'stage: triage',
    `size: ${ticket.size ?? 'unsized'}`,
    `slot: ${config.slots.triage}`,
    `role: explorer; rung: 0; model: ${explorer.models[0]}; effort: ${explorer.effort}`,
    `ticket: ${config.tracker.branch}:tickets/${key}.md`,
  ];
  return {
    data: showCard ? `${await cardText('triage')}\n${packet.join('\n')}` : ticket,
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
  ticket: Ticket,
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
  return `${await cardText(s.stage)}\n${packet.join('\n')}`;
}

export function commands(gates?: Gates): Command<Git, Config, Document>[] {
  return [
    {
      name: 'status',
      synopsis: '[key] [--ready] [--human]',
      purpose: 'List tickets and session state',
      key: 'optional',
      args: { ready: { type: 'boolean' }, human: { type: 'boolean' } },
      async run({ git, config, key, stale, values: v }) {
        const filter = { key, ready: !!v.ready, human: !!v.human };
        return {
          data: { stale, rows: await status(git, config, gates, filter) },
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
        const role = stringFlag(v, 'role');
        if (!key)
          return {
            data: v.card
              ? await roleCard(config, role ?? 'orchestrator')
              : { stale, rows: await status(git, config, gates, { ready: true, released: true }) },
            next: { cmd: 'adlc status --ready', why: 'Choose work' },
          };
        if (!doc) return triage(git, config, key, !!v.card);
        const tracker = createTracker(git, config);
        if (!stale && !['done', 'dropped'].includes(doc.meta.state))
          await integrity(git, config, doc, tracker);
        return {
          data: v.card
            ? await card(git, config, doc, await tracker.get(key), role)
            : { ...doc.meta, stale },
          code: doc.meta.wait ? 4 : 0,
          next: next(doc, gates),
        };
      },
    },
  ];
}
