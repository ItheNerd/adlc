import { parse } from 'yaml';
import { readFile } from 'node:fs/promises';
import {
  brief,
  budgets,
  cite,
  decisions,
  evidence,
  examples,
  inputSchemas,
  inScope,
  onlyBoxFlips,
  product,
  putSection,
  Refusal,
  requireThat,
  scope,
  section,
  stages,
  tasks,
} from './contracts.js';
import { template, type Config } from './config.js';
import type { Git } from './git.js';
import { proc } from './proc.js';
import { fresh } from './proof.js';
import { hash, loadSession, now, writeSession, type Document } from './session.js';
import { MarkdownTracker, revision } from './tracker/markdown.js';

export function next(doc: Document) {
  const s = doc.meta;
  if (s.wait)
    return {
      cmd: `adlc approve ${s.key}${['reserved', 'irreversible', 'credentials', 'external', 'stuck'].includes(s.wait.reason) ? ' -m "<answer>"' : ''}`,
      why: s.wait.reason,
    };
  return {
    cmd: `adlc ${s.stage === 'build' ? 'proof' : 'next'} ${s.key}${s.stage === 'build' ? '' : ' --card'}`,
    why: `${s.stage}: submit with adlc advance ${s.key}`,
  };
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
export function stop(
  doc: Document,
  reason: NonNullable<Document['meta']['wait']>['reason'],
  q: string[],
) {
  doc.meta.state = 'awaiting-human';
  doc.meta.wait = { reason, q, at: now() };
}
export async function waitForHuman(git: Git, doc: Document, reason: string, questions: string[]) {
  const key = doc.meta.key;
  requireThat(
    ['reserved', 'irreversible', 'credentials', 'external'].includes(reason) &&
      questions.length &&
      questions.every((q) => q.trim()),
    'wait.input',
    'Use an agent stop reason and at least one -q',
    `adlc wait ${key} --reason reserved -q "<question>"`,
    2,
  );
  requireThat(
    doc.meta.state === 'running',
    'wait.active',
    'Resolve the existing stop first',
    next(doc).cmd,
    4,
  );
  stop(doc, reason as 'reserved', questions);
  await writeSession(git, doc);
}
export async function integrity(git: Git, config: Config, doc: Document) {
  const s = doc.meta,
    ticket = await new MarkdownTracker(git, config).get(s.key);
  if (
    s.ticket.rev !== revision(ticket) ||
    (s.brief_hash && s.brief_hash !== hash(section(doc.body, 'Brief')))
  ) {
    if (s.wait?.reason !== 'scope-change') {
      stop(doc, 'scope-change', ['Approve the changed Brief or ticket?']);
      await writeSession(git, doc);
    }
    throw new Refusal(
      4,
      'scope-change',
      'Approved Brief or ticket changed',
      `adlc approve ${s.key}`,
    );
  }
  for (const key of ticket.blocked_by)
    requireThat(
      await new MarkdownTracker(git, config).done(key),
      'ticket.blocked',
      `Blocked by ${key}`,
      `adlc status ${key}`,
    );
}
async function validCite(git: Git, value: string) {
  if (/^https?:\/\/\S+$/.test(value)) return true;
  const location = cite(value);
  if (!location) return false;
  const text = await git.show('HEAD', location.path);
  return text !== null && location.line <= text.replace(/\n$/, '').split('\n').length;
}
function parsed<T>(stage: string, key: string, fn: () => T): T {
  try {
    return fn();
  } catch (error) {
    throw new Refusal(
      2,
      `${stage}.input`,
      (error as Error).message,
      `adlc advance ${key} --input -`,
      examples[stage] ?? '',
    );
  }
}
export async function advance(git: Git, config: Config, doc: Document, raw?: string) {
  const s = doc.meta,
    key = s.key,
    cmd = `adlc advance ${key} --input -`;
  await integrity(git, config, doc);
  requireThat(
    s.state === 'running',
    'human.wait',
    'Session is not running',
    next(doc).cmd,
    s.wait ? 4 : 3,
  );
  requireThat(
    !['verify', 'land'].includes(s.stage),
    'milestone.boundary',
    'M1 ends at verify entry',
    `adlc status ${key}`,
  );
  const shape = inputSchemas[s.stage as keyof typeof inputSchemas];
  requireThat(
    shape || raw === undefined,
    'build.input',
    'Build accepts no --input; commit tasks and product work',
    `adlc advance ${key}`,
    2,
  );
  const input = shape ? parsed(s.stage, key, () => shape.parse(parse(raw ?? ''))) : null;
  if (s.stage === 'office-hours') {
    const text = (input as { brief: string }).brief;
    const b = parsed(s.stage, key, () => brief(text));
    requireThat(
      !['m', 'l'].includes(b.size) ||
        (/\bH\d+\b/.test(text) &&
          [...text.matchAll(/\bH\d+\b/g)].every((m) =>
            section(doc.body, 'Answers').includes(`${m[0]}:`),
          )),
      'brief.ml-needs-H',
      'm/l Brief needs a recorded human interview',
      `adlc wait ${key} --reason reserved -q "What problem, user, demand, wedge and non-goals?"`,
    );
    doc.body = putSection(doc.body, 'Brief', text);
    stop(doc, 'approve-brief', [`Approve ${b.disposition} Brief?`]);
    await writeSession(git, doc);
    throw new Refusal(4, 'approve-brief', 'Brief needs human approval', `adlc approve ${key}`);
  }
  const b = parsed('office-hours', key, () => brief(section(doc.body, 'Brief')));
  if (s.stage === 'gather') {
    const text = (input as { evidence: string }).evidence;
    const rows = parsed(s.stage, key, () => evidence(text));
    requireThat(
      rows.length >= (['m', 'l'].includes(b.size) ? 3 : 1),
      'gather.depth',
      'Not enough evidence rows',
      cmd,
    );
    for (const row of rows)
      requireThat(
        await validCite(git, row.cite),
        'gather.cite',
        `Cite does not resolve: ${row.cite}`,
        cmd,
      );
    requireThat(
      !rows.some((r) => r.status === 'contradicts-brief'),
      'gather.contradiction',
      'Evidence contradicts Brief',
      `adlc regress ${key} office-hours --kind material --reason "Evidence contradicts Brief"`,
    );
    doc.body = putSection(doc.body, 'Evidence', text);
  }
  if (s.stage === 'grill') {
    const text = (input as { decisions: string }).decisions;
    parsed(s.stage, key, () =>
      decisions(
        text,
        evidence(section(doc.body, 'Evidence')).map((r) => r.id),
        [...section(doc.body, 'Answers').matchAll(/^(H\d+):/gm)].map((m) => m[1]!),
      ),
    );
    for (const m of text.matchAll(/cite:\s*(\S+)/g))
      if (!/^[EH]\d+$/.test(m[1]!))
        requireThat(
          await validCite(git, m[1]!),
          'grill.cite',
          'Decision cite does not resolve',
          cmd,
        );
    doc.body = putSection(doc.body, 'Decisions', text);
  }
  if (s.stage === 'plan' || s.stage === 'build') {
    const path = template(config.plan.tasks, key, git.root),
      text = await git.show('HEAD', path);
    requireThat(text, 'plan.tasks', `Commit tasks at ${path}`, 'git commit -am "Add plan tasks"');
    const t = parsed('plan', key, () =>
      tasks(text, b.ac, Object.keys(config.verify.checks), b.size),
    );
    if (s.stage === 'plan') {
      s.scope = parsed('plan', key, () => scope((input as { scope: string[] }).scope));
      if (config.plan.validate.length) {
        const result = await proc(
          config.plan.validate.map((a) => template(a, key, git.root, s.base.sha)) as [
            string,
            ...string[],
          ],
          { cwd: git.root },
        );
        requireThat(
          result.code === 0,
          'plan.validate',
          result.stderr || 'Plan validation failed',
          cmd,
        );
      }
      requireThat(
        !['m', 'l'].includes(b.size),
        'plan.review',
        'm/l cold-read review ships in M3',
        `adlc status ${key}`,
      );
    } else {
      requireThat(
        await git.clean(),
        'build.dirty',
        'Commit all changes before the build gate',
        'git commit -am "Complete tasks"',
      );
      requireThat(
        t.done === t.rows.length,
        'build.tasks',
        'Tasks remain unchecked',
        `adlc next ${key} --card`,
      );
      requireThat(
        s.gates.plan,
        'plan.missing',
        'Plan gate is missing',
        `adlc regress ${key} plan --kind material --reason "Missing plan"`,
      );
      const original = await git.show(s.gates.plan.sha, path);
      requireThat(
        original && onlyBoxFlips(original, text),
        'tasks.box-flips',
        'Task text changed after plan approval',
        `adlc regress ${key} plan --kind material --reason "Plan changed"`,
      );
      const paths = product(await git.diff(s.base.sha));
      const material = `adlc regress ${key} office-hours --kind material --reason "Scope or size changed"`;
      requireThat(
        paths.every((p) => inScope(p, s.scope)),
        'build.scope',
        'Product paths exceed scope',
        material,
      );
      const stats = paths.length
        ? await git.exec(['diff', '--numstat', s.base.sha, 'HEAD', '--', ...paths])
        : '';
      const lines = stats
        .split('\n')
        .filter(Boolean)
        .reduce((n, r) => {
          const [a, d] = r.split('\t');
          return n + (a === '-' || d === '-' ? Infinity : Number(a) + Number(d));
        }, 0);
      const limit = budgets[b.size]!;
      requireThat(
        paths.length <= limit[0] && lines <= limit[1],
        'build.size',
        'Size budget exceeded',
        material,
      );
      requireThat(
        s.ticket.kind === 'evidence' ? !paths.length : paths.length,
        'build.empty-diff',
        'Product diff does not match ticket kind',
        `adlc next ${key} --card`,
      );
      for (const check of t.checks)
        requireThat(
          await fresh(git, config, s.proof[check], check),
          'proof.stale',
          `${check} needs a fresh passing row`,
          `adlc proof ${key} ${check}`,
        );
      requireThat(
        (await git.tip('HEAD')) === (await git.tip(`origin/adlc/${key}`)),
        'build.unpublished',
        'Publish product commits',
        `git push origin adlc/${key}`,
      );
    }
  }
  s.gates[s.stage] = { at: now(), sha: (await git.tip('HEAD'))!, by: 'cli' };
  if (s.stage === 'plan' && s.human.includes('plan')) stop(doc, 'policy', ['Approve plan?']);
  else s.stage = stages[stages.indexOf(s.stage) + 1]!;
  await writeSession(git, doc);
  if (s.wait) throw new Refusal(4, 'policy', 'Human plan gate', `adlc approve ${key}`);
  return s;
}
export async function regress(
  git: Git,
  doc: Document,
  target: string,
  kind: string,
  reason: string,
) {
  const s = doc.meta,
    index = stages.indexOf(target as (typeof stages)[number]);
  requireThat(
    !!reason &&
      (kind === 'narrow' ? target === 'build' : kind === 'material' && index >= 0 && index <= 3),
    'regress.input',
    'narrow targets build; material targets office-hours through plan; reason required',
    `adlc regress ${s.key} build --kind narrow --reason "Implementation repair"`,
    2,
  );
  requireThat(
    index <= stages.indexOf(s.stage),
    'regress.forward',
    'Regress cannot move forward',
    `adlc next ${s.key}`,
    2,
  );
  if (kind === 'narrow') s.rounds.repair++;
  for (const stage of stages.slice(kind === 'narrow' ? 5 : index)) delete s.gates[stage];
  if (target === 'office-hours') s.brief_hash = null;
  s.stage = target as typeof s.stage;
  s.state = 'running';
  s.wait = null;
  doc.body = putSection(
    doc.body,
    'Plan',
    `${section(doc.body, 'Plan')}\nRegression (${kind}): ${reason}`,
  );
  if (s.rounds.repair > s.rounds.cap) stop(doc, 'stuck', ['Repair cap exceeded; provide guidance']);
  await writeSession(git, doc);
  return s;
}
export async function approve(
  git: Git,
  config: Config,
  doc: Document,
  messages: string[],
  no: boolean,
) {
  const s = doc.meta,
    key = s.key,
    wait = s.wait;
  requireThat(
    process.env.ADLC_AGENT !== '1',
    'approve.human',
    'approve is human-only',
    `adlc next ${key}`,
    8,
  );
  requireThat(wait, 'approve.no-stop', 'No human stop to approve', `adlc next ${key}`);
  const needsAnswer = ['reserved', 'irreversible', 'credentials', 'external', 'stuck'].includes(
    wait.reason,
  );
  requireThat(
    !needsAnswer || messages.length >= Math.max(1, wait.q.length),
    'approve.answer',
    'Answer each question with -m',
    `adlc approve ${key} -m "<answer>"`,
    2,
  );
  requireThat(
    !no || messages.length,
    'approve.no-answer',
    '--no needs an answer',
    `adlc approve ${key} --no -m "<reason>"`,
    2,
  );
  let answers = section(doc.body, 'Answers'),
    n = Math.max(0, ...[...answers.matchAll(/^H(\d+):/gm)].map((m) => Number(m[1])));
  for (const message of messages)
    answers += `\nH${++n}: ${no ? 'Refused: ' : ''}${message.replaceAll('\n', ' ')}`;
  doc.body = putSection(doc.body, 'Answers', answers);
  if (wait.reason === 'approve-brief' && !no) {
    const b = brief(section(doc.body, 'Brief'));
    requireThat(
      b.disposition === 'proceed',
      'brief.disposition',
      'Deferred/cancelled Brief requires drop (M2)',
      `adlc status ${key}`,
    );
    s.brief_hash = hash(section(doc.body, 'Brief'));
    s.stage = 'gather';
    s.gates['office-hours'] = { at: now(), sha: (await git.tip(`adlc/${key}`))!, by: 'human' };
  } else if (wait.reason === 'scope-change') {
    if (no) {
      requireThat(
        s.gates['office-hours'],
        'brief.approval-missing',
        'No prior approved Brief',
        `adlc next ${key}`,
      );
      const previous = await loadSession(git, key, s.gates['office-hours']!.sha);
      doc.body = putSection(doc.body, 'Brief', section(previous.body, 'Brief'));
    } else {
      brief(section(doc.body, 'Brief'));
      const ticket = await new MarkdownTracker(git, config).get(key);
      s.ticket.rev = revision(ticket);
      s.ticket.kind = ticket.kind;
      s.brief_hash = hash(section(doc.body, 'Brief'));
      s.stage = 'grill';
      for (const stage of stages.slice(2)) delete s.gates[stage];
    }
  } else if (wait.reason === 'policy' && !no) s.stage = stages[stages.indexOf(s.stage) + 1]!;
  else if (wait.reason === 'stuck' && !no) s.rounds.cap++;
  s.state = 'running';
  s.wait = null;
  await writeSession(git, doc, true);
  return s;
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
    rung = r.escalate[Math.max(0, s.rounds.rung) - 1] ?? { model: r.models[0], effort: r.effort };
  const text = await readFile(new URL(`../cards/${s.stage}.md`, import.meta.url), 'utf8');
  const packet = [
    `key: ${s.key}`,
    `stage: ${s.stage}`,
    `size: ${section(doc.body, 'Brief').match(/^Size:\s*(\S+)/m)?.[1] ?? 'unsized'}`,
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
