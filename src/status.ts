import { readFile } from 'node:fs/promises';
import type { Git } from './git.js';
import { template, type Config } from './config.js';
import { loadSession, type Document } from './session.js';
import { MarkdownTracker, type Ticket } from './tracker/markdown.js';
import { next } from './stages.js';
import { Refusal, requireThat, section } from './contracts.js';

export async function warnings(
  git: Git,
  config: Config,
  ticket: Ticket,
  tracker = new MarkdownTracker(git, config),
) {
  const tickets = await tracker.list(),
    result: string[] = [];
  if (!ticket.size) result.push(`${ticket.key}: missing size`);
  const words = (t: string) => new Set(t.toLowerCase().match(/[a-z0-9]+/g) ?? []),
    a = words(ticket.title);
  for (const t of tickets.filter((t) => t.key !== ticket.key && t.status === 'open')) {
    const b = words(t.title),
      union = new Set([...a, ...b]);
    if ([...a].filter((w) => b.has(w)).length / union.size >= 0.6)
      result.push(`${ticket.key}: possible duplicate ${t.key}`);
    if (
      ticket.labels.some((l) => t.labels.includes(l)) &&
      (await git.tip(`origin/adlc/${t.key}`)) &&
      !(await tracker.done(t.key).catch(() => false))
    )
      result.push(`${ticket.key}: labels overlap live ${t.key}`);
  }
  return result;
}
export async function status(git: Git, config: Config, key?: string, ready = false, human = false) {
  const tracker = new MarkdownTracker(git, config),
    tickets = (await tracker.list()).filter((t) => !key || t.key === key);
  const rows = [];
  for (const t of tickets) {
    try {
      const blocked = [];
      for (const k of t.blocked_by) if (!(await tracker.done(k))) blocked.push(k);
      const exists = await git.tip(`origin/adlc/${t.key}`);
      const doc = exists ? await loadSession(git, t.key, `origin/adlc/${t.key}`) : null;
      const done = await tracker.done(t.key);
      if (ready && (blocked.length || !t.size || done || t.status !== 'open' || exists)) continue;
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
        next: doc ? next(doc) : { cmd: `adlc start ${t.key}`, why: 'Ready ticket' },
        warnings: await warnings(git, config, t, tracker),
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
  return rows;
}

export async function triage(git: Git, config: Config, key: string, showCard: boolean) {
  const ticket = await new MarkdownTracker(git, config).get(key);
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
export async function card(
  git: Git,
  config: Config,
  doc: Document,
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
    `size: ${section(doc.body, 'Brief').match(/^Size:\s*(\S+)/m)?.[1] ?? (await new MarkdownTracker(git, config).get(s.key)).size ?? 'unsized'}`,
    `slot: ${config.slots[s.stage === 'verify' || s.stage === 'land' ? 'review' : s.stage]}`,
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
