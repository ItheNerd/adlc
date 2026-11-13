import { proc } from './proc.js';
import { command } from './config.js';
import { readFile } from 'node:fs/promises';
import * as C from './contracts.js';
import { refuse, refusal, Refusal, type Command } from './contracts.js';

import { createTracker } from './tracker/index.js';
import type { Git } from './git.js';
import { type Config, template, slotFor } from './config.js';

import { type Document, loadSession, sessionPath } from './session.js';

import { type Ticket, ranked } from './tracker/markdown.js';

import { sessionPrs, openPr, ciRead } from './tracker/github.js';
import { next, integrity, cardText, landing, currentHost, skillFile } from './stages.js';
import { guideFile } from './stages.js';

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
      (doc && doc.meta.wait?.reason !== 'deferred' && !(released && !doc.meta.claim.holder));
    const pr =
      !done &&
      !ended &&
      !doc?.meta.wait &&
      doc &&
      landing(doc) &&
      [...config.human.gates, ...doc.meta.human].includes('merge') &&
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
      gates: doc?.meta.gates ?? {},
      brief: C.section(doc?.body ?? '', 'Brief'),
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
      Object.values(d.meta.gates).reduce(
        (latest, gate) => (gate.at > latest ? gate.at : latest),
        '',
      ) || d.meta.claim.at,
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
const reviews = (stage: string) => stage === 'verify' || stage === 'land';
async function card(git: Git, config: Config, ticket: Ticket, role: string, doc?: Document) {
  refuse(
    Object.hasOwn(config.roles, role),
    'role.unknown',
    `adlc next ${ticket.key} --card --role builder`,
    'Unknown role',
  );
  const s = doc?.meta,
    stage = s?.stage ?? 'triage',
    r = config.roles[role as keyof Config['roles']],
    size =
      C.section(doc?.body ?? '', 'Brief').match(/^Size:\s*(\S+)/m)?.[1] ?? ticket.size ?? 'unsized',
    at = s ? Math.max(s.rounds.rung, r.start[size as 'xs'] ?? 0) : 0,
    rung = r.escalate[at - 1] ?? { model: r.models[0], effort: r.effort };
  const packet = [
    ...(s ? C.criteria(ticket.body).map((c) => `criterion ${c}`) : []),
    `key: ${ticket.key}`,
    `stage: ${stage}`,
    `size: ${size}`,
    `slot: ${config.slots[s ? slotFor(s.stage) : 'triage']}`,
    `role: ${role}; rung: ${at}; model: ${rung.model}; effort: ${rung.effort}`,
    ...(!s
      ? [`ticket: adlc ticket show ${ticket.key} --json`]
      : [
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
        ]),
  ];
  return `${await cardText(stage)}\n${packet.join('\n')}`;
}
async function guide(git: Git, config: Config, key: string, name: string) {
  const cmd = `adlc next ${key ? `${key} ` : ''}--card`,
    g = Object.hasOwn(config.guides, name) && config.guides[name],
    host = currentHost();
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
    stage: s.stage,
    acceptance: C.section(body, 'Brief').match(/^AC\d+.*$/gm) ?? [],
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
      done && s.ticket.kind === 'change' && [...config.human.gates, ...s.human].includes('merge'),
  };
}
type Fact = ReturnType<typeof fact>;
async function metrics(git: Git, config: Config) {
  const tracker = createTracker(git, config),
    facts: (Fact | { key: string; invalid: true })[] = [],
    prs = new Map((await sessionPrs(git).catch(() => [])).map((p) => [p.headRefName, p.number]));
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

async function report(data: unknown) {
  const escape = (value: unknown): string =>
    (typeof value === 'string' ? value : JSON.stringify(value ?? 'unknown'))
      .replace(
        /[&<>"']/g,
        (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
      )
      .replaceAll('{{', '&#123;&#123;');
  const table = (value: unknown): string =>
    value && typeof value === 'object'
      ? `<table>${
          Object.entries(value)
            .map(([k, v]) => `<tr><th>${escape(k)}</th><td>${table(v)}</td></tr>`)
            .join('') || '<tr><td>None recorded</td></tr>'
        }</table>`
      : escape(value);
  return C.fillReport(
    await readFile(new URL('../templates/report.html', import.meta.url), 'utf8'),
    table(data),
  );
}

export const commands: Command<Git, Config, Document>[] = [
  {
    name: 'status',
    synopsis: '[key] [--ready] [--human] [--metrics] [--sync] [--html]',
    purpose: 'List tickets and session state',
    key: 'optional',
    args: C.flagOptions('boolean', 'ready human metrics sync html'),
    async run({ git, config, key, stale, values: v }) {
      const gate =
        v.ready && config.concurrency.gate.length
          ? await proc(command(config.concurrency.gate, key, git.root), {
              cwd: git.root,
              timeoutMs: 10_000,
            })
          : null;
      const result = v.metrics
        ? await metrics(git, config)
        : {
            data: {
              stale,
              ...(gate ? { usage: C.usage(gate.code, gate.stdout) } : {}),
              rows: await status(git, config, { key, ready: !!v.ready, human: !!v.human }),
            },
            next: { cmd: 'adlc next', why: 'Choose work' },
          };
      if (!v.html) return result;
      const data = await report(result.data);
      return { ...result, data, ...(!v.json ? { output: data } : {}) };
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
          data: v.card ? page(await card(git, config, ticket, 'explorer')) : { ...ticket, ...more },
          next: {
            cmd: ticket.size ? `adlc start ${key}` : `adlc ticket edit ${key} --size xs`,
            why: 'Triage the ticket before start',
          },
        };
      if (!stale && !C.terminal(doc.meta)) await integrity(git, config, doc, tracker, true);
      if (await tracker.done(key)) doc.meta.state = 'done'; // landed: the session file is not rewritten
      return {
        data: v.card
          ? page(await card(git, config, ticket, role, doc))
          : { ...doc.meta, stale, ...more },
        code: doc.meta.wait ? 4 : 0,
        next:
          !C.terminal(doc.meta) && (!doc.meta.claim.holder || !(await git.tip(`adlc/${key}`)))
            ? { cmd: `adlc take ${key}`, why: 'Attach the published session' }
            : next(doc),
      };
    },
  },
];
