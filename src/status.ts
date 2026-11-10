import type { Git } from './git.js';
import type { Config } from './config.js';
import { loadSession } from './session.js';
import { MarkdownTracker, type Ticket } from './tracker/markdown.js';
import { next } from './stages.js';

export async function warnings(git: Git, config: Config, ticket: Ticket) {
  const tracker = new MarkdownTracker(git, config),
    tickets = await tracker.list(),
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
      !(await tracker.done(t.key))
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
    const blocked = [];
    for (const k of t.blocked_by) if (!(await tracker.done(k))) blocked.push(k);
    const done = await tracker.done(t.key),
      exists = await git.tip(`origin/adlc/${t.key}`);
    const doc = exists ? await loadSession(git, t.key, `origin/adlc/${t.key}`) : null;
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
      warnings: await warnings(git, config, t),
    });
  }
  return rows;
}
