import * as C from './contracts.js';

import { createTracker } from './tracker/index.js';
import type { Git } from './git.js';
import { type Config, template, slotFor } from './config.js';

import { type Document, loadSession, sessionPath } from './session.js';

import { type Ticket, ranked } from './tracker/markdown.js';

import { sessionPrs, openPr, ciRead } from './tracker/github.js';
import { next, integrity, cardText, landing, hosts, skillFile, guideFile } from './stages.js';
import { refuse, refusal, Refusal, type Command } from './contracts.js';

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
async function status(git: Git, config: Config, filter: Filter) {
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
        if (C.isLive(doc.meta, !!completed.get(t.key))) live.push(doc);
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
      ended = doc && C.terminal(doc.meta);
    const conflict =
      done || ended ? undefined : C.admission(config, t, live, byKey, doc?.meta.scope);
    const warnings = [
      ...C.readiness(t),
      ...blocked.map((k) => `blocked by ${k}`),
      ...(conflict ? [`admission conflicts with ${conflict}`] : []),
      ...((!doc || !doc.meta.claim.holder) && live.length >= config.concurrency.max_live_sessions
        ? ['live session cap reached']
        : []),
    ];
    const unready =
      warnings.length ||
      done ||
      ended ||
      t.status !== 'open' ||
      (doc && !(released && !doc.meta.claim.holder));
    const pr =
      !done &&
      !ended &&
      !doc?.meta.wait &&
      doc &&
      landing(doc) &&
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
          ? ended || doc.meta.claim.holder
            ? next(doc)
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

async function roleCard(config: Config, role: string) {
  refuse(
    ['orchestrator', 'intake', 'triage'].includes(role),
    'role.unknown',
    'adlc next --card --role orchestrator',
    'Choose orchestrator, intake or triage outside a session',
  );
  const text = await cardText(role === 'orchestrator' ? 'orchestrate' : role);
  return `${text}\nintake sources: ${config.intake.sources.join(', ')}`;
}
async function triage(config: Config, ticket: Ticket) {
  const explorer = config.roles.explorer;
  const packet = [
    `key: ${ticket.key}`,
    'stage: triage',
    `size: ${ticket.size ?? 'unsized'}`,
    `slot: ${config.slots.triage}`,
    `role: explorer; rung: 0; model: ${explorer.models[0]}; effort: ${explorer.effort}`,
    `ticket: adlc ticket show ${ticket.key} --json`,
  ];
  return `${await cardText('triage')}\n${packet.join('\n')}`;
}
const reviews = (stage: string) => stage === 'verify' || stage === 'land';
async function card(git: Git, config: Config, doc: Document, ticket: Ticket, role: string) {
  refuse(
    Object.hasOwn(config.roles, role),
    'role.unknown',
    `adlc next ${doc.meta.key} --card --role builder`,
    'Unknown role',
  );
  const s = doc.meta,
    r = config.roles[role as keyof Config['roles']],
    // Rung zero uses the base role; escalation entries start at rung one.
    rung = r.escalate[Math.max(0, s.rounds.rung) - 1] ?? { model: r.models[0], effort: r.effort };
  const packet = [
    `key: ${s.key}`,
    `stage: ${s.stage}`,
    `size: ${C.section(doc.body, 'Brief').match(/^Size:\s*(\S+)/m)?.[1] ?? ticket.size ?? 'unsized'}`,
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
    ...((role === 'reviewer' || s.stage === 'verify') && s.stage !== 'land'
      ? [`axes: ${config.review.axes.join(', ')}`]
      : []),
  ];
  return `${await cardText(s.stage)}\n${packet.join('\n')}`;
}
async function guide(git: Git, config: Config, key: string, name: string) {
  const cmd = `adlc next ${key ? `${key} ` : ''}--card`,
    g = Object.hasOwn(config.guides, name) && config.guides[name],
    host = hosts[process.env.CLAUDECODE ? 0 : 1]!;
  if (!g) throw refusal('guide.unknown', cmd, name, Object.keys(config.guides).join(', ') || cmd);
  const found = g.skill && (await skillFile(git.root, host, g.skill)),
    where = `${g.skill} at ${host}/skills/${g.skill}/SKILL.md`;
  refuse(g.file || found, 'guide.skill-missing', cmd, where);
  const body = found
    ? `Invoke skill ${g.skill} (${found.path}) with: ${g.use ?? "the card's task"}. It adds guidance only; the card and gates decide done.`
    : await guideFile(git, g.file!);
  return { data: `guide ${name}: ${g.summary}\n${body}`, next: { cmd, why: 'Return to the card' } };
}
type Counts = Map<string, number>;
const tally = (counts: Counts, text: string) => counts.set(text, (counts.get(text) ?? 0) + 1);
const frequencies = (counts: Counts) => [...counts].sort((a, b) => b[1] - a[1]);
function fact(config: Config, t: Ticket, { meta: s, body }: Document, done: boolean, pr: unknown) {
  const regressions = C.section(body, 'Plan').matchAll(/^Regression \((\w+)\): (.+)$/gm);
  return {
    key: t.key,
    kind: s.ticket.kind,
    size: t.size,
    state: s.state,
    done,
    pr,
    labels: t.labels,
    gates: s.gates,
    rounds: s.rounds,
    regress: [...regressions].map(([, kind, reason]) => ({ kind: kind!, reason: reason! })),
    findings: s.findings,
    answers: C.section(body, 'Answers').match(/^H\d+:/gm)?.length ?? 0,
    human_gates: Object.values(s.gates).filter((gate) => gate.by === 'human').length,
    merge_policy_human:
      done && s.ticket.kind === 'change' && [...config.human, ...s.human].includes('merge'),
  };
}
type Fact = ReturnType<typeof fact>;
async function metrics(git: Git, config: Config) {
  const tracker = createTracker(git, config),
    facts: (Fact | { key: string; invalid: true })[] = [],
    prs = new Map((await sessionPrs(git).catch(() => [])).map((p) => [p.headRefName, p.number]));
  // One listing: a merged session's branch may be deleted, its final file is on the default branch.
  const merged = new Set(await git.files(`origin/${git.branch}`, '.adlc/sessions/'));
  for (const t of await tracker.list()) {
    const branch = `origin/adlc/${t.key}`,
      ref = (await git.tip(branch)) ? branch : `origin/${git.branch}`;
    if (ref !== branch && !merged.has(sessionPath(t.key))) continue;
    try {
      const pr = prs.get(`adlc/${t.key}`) ?? null,
        doc = await loadSession(git, t.key, ref);
      facts.push(fact(config, t, doc, await tracker.done(t.key), pr));
    } catch (error) {
      if (!(error instanceof Refusal) || error.id !== 'session.invalid') throw error;
      facts.push({ key: t.key, invalid: true });
    }
  }
  const [stamps, landed, reasons, titles] = [1, 2, 3, 4].map((): Counts => new Map());
  const totals = { sessions: 0, done: 0, repair: 0, touches: 0 };
  let [max, key] = [0, ''];
  for (const f of facts) {
    if ('invalid' in f) continue;
    totals.sessions++;
    totals.repair += Number(f.labels.includes('factory-repair'));
    for (const [stage, g] of Object.entries(f.gates))
      for (const counts of f.done ? [stamps!, landed!] : [stamps!])
        tally(counts, `${stage} ${g.skill}`);
    if (!f.done) continue;
    totals.done++;
    const n = f.answers + f.human_gates + Number(f.merge_policy_human);
    totals.touches += n;
    if (!key || n > max || (n === max && Number(f.key.slice(2)) < Number(key.slice(2))))
      [max, key] = [n, f.key];
    for (const r of f.regress) tally(reasons, r.reason);
    for (const x of f.findings)
      if (x.status !== 'withdrawn') tally(titles, `[${x.axis}] ${x.title}`);
  }
  const topReasons = frequencies(reasons).slice(0, 5),
    topTitles = frequencies(titles).slice(0, 5),
    rule = (topReasons[0] ?? topTitles[0])?.[0].replace(/["`$\\]/g, "'");
  return {
    data: {
      metrics: [
        `sessions: ${totals.sessions}, done ${totals.done}; factory-repair ${Math.round((100 * totals.repair) / (totals.sessions || 1))}%`,
        ...frequencies(stamps).map(
          ([s, n]) => `gate ${s}: ${n} sessions, ${landed.get(s) ?? 0} done`,
        ),
        ...topReasons.map(([text, n]) => `regress ${n}x: ${text}`),
        ...topTitles.map(([text, n]) => `finding ${n}x: ${text}`),
        totals.done
          ? `human touches per done session: mean ${Math.round((totals.touches / totals.done) * 10) / 10}, max ${max} (${key})`
          : 'human touches: no done sessions',
      ],
      facts,
    },
    next: rule
      ? { cmd: `adlc ticket new "promote rule: ${rule}" --label factory-repair`, why: 'Top reason' }
      : { cmd: 'adlc status', why: 'Nothing to promote yet' },
  };
}

export function commands(): Command<Git, Config, Document>[] {
  return [
    {
      name: 'status',
      synopsis: '[key] [--ready] [--human] [--metrics] [--sync]',
      purpose: 'List tickets and session state',
      key: 'optional',
      args: {
        ...C.flagOptions('boolean', 'ready human metrics sync'),
      },
      async run({ git, config, key, stale, values: v }) {
        if (v.metrics) return metrics(git, config);
        const filter = { key, ready: !!v.ready, human: !!v.human };
        return {
          data: { stale, rows: await status(git, config, filter) },
          next: { cmd: 'adlc next', why: 'Choose work' },
        };
      },
    },
    {
      name: 'next',
      synopsis:
        '[key] [--card] [--role orchestrator|intake|triage|explorer|builder|reviewer] [--guide name]',
      purpose: 'Show the next action, the stage card or a guide',
      key: 'cwd',
      session: 'optional',
      args: { card: { type: 'boolean' }, role: { type: 'string' }, guide: { type: 'string' } },
      async run({ git, config, key, doc, stale, values: v }) {
        const flag = C.stringFlag(v, 'role'),
          name = C.stringFlag(v, 'guide');
        if (name !== undefined) return guide(git, config, key, name);

        const tracker = createTracker(git, config),
          ticket = key ? await tracker.get(key) : undefined,
          stage = doc?.meta.stage,
          work = stage === 'plan' || stage === 'build' ? 'builder' : 'explorer',
          own = !stage ? 'orchestrator' : reviews(stage) ? 'reviewer' : work,
          role = ticket && !stage ? 'triage' : (flag ?? own);
        const why = '--role needs --card and a role of this context (triage before start)';
        refuse(
          !flag || (v.card && flag === role),
          'role.unknown',
          `adlc next ${key} --card`.replace('  ', ' '),
          why,
        );
        const ui =
          doc && (C.uiTicket(ticket!) || /^\s*AC\d+\W.*\[ui\]/m.test(C.section(doc.body, 'Brief')));
        const list = C.guideList(config.guides, {
          labels: ticket && [...ticket.labels, ...(ui ? ['ui'] : [])],
          paths: doc?.meta.scope.length ? doc.meta.scope : ticket?.files,
          stages: stage ? [stage] : [],
          roles: [role],
        });
        const more = list.length ? { guides: list } : {},
          page = (text: string) => (list.length ? `${text}\n${C.guideBlock(list, key)}` : text);
        if (!ticket)
          return {
            data: v.card
              ? page(await roleCard(config, role))
              : {
                  stale,
                  rows: await status(git, config, { ready: true, released: true }),
                  ...more,
                },
            next: { cmd: 'adlc status --ready', why: 'Choose work' },
          };
        if (!doc)
          return {
            data: v.card ? page(await triage(config, ticket)) : { ...ticket, ...more },
            next: {
              cmd: ticket.size ? `adlc start ${key}` : `adlc ticket edit ${key} --size xs`,
              why: 'Triage the ticket before start',
            },
          };
        if (!stale && !C.terminal(doc.meta)) await integrity(git, config, doc, tracker, true);
        return {
          data: v.card
            ? page(await card(git, config, doc, ticket, role))
            : { ...doc.meta, stale, ...more },
          code: doc.meta.wait ? 4 : 0,
          next:
            !doc.meta.claim.holder || !(await git.tip(`adlc/${key}`))
              ? { cmd: `adlc take ${key}`, why: 'Attach the published session' }
              : next(doc),
        };
      },
    },
  ];
}
