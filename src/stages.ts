import { createTracker } from './tracker/index.js';
import { parse } from 'yaml';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import {
  brief,
  agentReasons,
  answerReasons,
  stringFlag,
  listFlag,
  kindSchema,
  type Command,
  type Flags,
  budgets,
  decisions,
  evidence,
  inputSchemas,
  inScope,
  onlyBoxFlips,
  product,
  putSection,
  scope,
  section,
  stages,
  tasks,
  terminal,
  uiTicket,
  type Stage,
  refuse,
  refusal,
  Refusal,
} from './contracts.js';
import { command, slotFor, type Config } from './config.js';
import type { Git } from './git.js';
import { proc } from './proc.js';
import { fresh, taskFile, verifyProofs } from './proof.js';
import {
  hash,
  validCite,
  loadSession,
  now,
  writeSession,
  readInput,
  badInput,
  pushFirst,
  recordAnswers,
  stop,
  view,
  type Document,
  type Gate,
  type Approval,
  type ApprovalRule,
} from './session.js';
import { revision } from './tracker/markdown.js';

export const cardText = (name: string) =>
  readFile(new URL(`../cards/${name}.md`, import.meta.url), 'utf8');
export function next(doc: Document) {
  const s = doc.meta;
  if (terminal(s)) return { cmd: 'adlc status --ready', why: 'Choose new work' };
  if (s.wait)
    return {
      cmd: `adlc approve ${s.key}${answerReasons.includes(s.wait.reason) ? ' --input -' : ''}`,
      why: s.wait.reason,
    };
  if (s.stage === 'verify' || s.stage === 'land')
    return {
      cmd: `adlc ${s.stage === 'land' ? 'land' : 'advance'} ${s.key}`,
      why: 'Evaluate stage gate',
    };
  return {
    cmd: s.stage === 'build' ? `adlc proof ${s.key}` : `adlc next ${s.key} --card`,
    why: `${s.stage}: submit with adlc advance ${s.key}`,
  };
}

/** A change session at land: the only state in which its PR can be open. */
export const landing = (doc: Document) =>
  doc.meta.stage === 'land' && doc.meta.ticket.kind === 'change';
/** Stage commands need a running session: exit 4 while a human stop is open, 3 once terminal. */
function requireRunning(doc: Document, why: string) {
  if (doc.meta.state !== 'running')
    throw new Refusal(doc.meta.wait ? 4 : 3, 'human.wait', why, next(doc).cmd);
}
export async function integrity(
  git: Git,
  config: Config,
  doc: Document,
  tracker = createTracker(git, config),
) {
  const s = doc.meta,
    ticket = await tracker.get(s.key);
  if (s.wait && !['approve-brief', 'scope-change'].includes(s.wait.reason))
    throw refusal('human.wait', next(doc).cmd, 'Resolve the human stop first');
  if (
    s.ticket.rev !== revision(ticket) ||
    (s.brief_hash && s.brief_hash !== hash(section(doc.body, 'Brief')))
  ) {
    // Such a session takes no more writes (its PR may be open): regress closes it.
    const frozen = landing(doc);
    if (!frozen && s.wait?.reason !== 'scope-change') {
      stop(doc, 'scope-change', ['Approve the changed Brief or ticket?']);
      await writeSession(git, doc);
    }
    const out = `adlc regress ${s.key} grill --kind material --reason "Brief or ticket changed"`;
    const cmd = frozen ? out : `adlc approve ${s.key}`;
    throw refusal('scope.changed', cmd);
  }
  for (const key of ticket.blocked_by)
    refuse(await tracker.done(key), 'ticket.blocked', `adlc status ${key}`, key);
}
/** Runs a contracts parser; its error becomes the stage's input refusal with a full example. */
function parsed<T>(stage: string, key: string, fn: () => T): T {
  try {
    return fn();
  } catch (error) {
    throw badInput(stage, key, error);
  }
}
const briefOf = (doc: Document) =>
  parsed('office-hours', doc.meta.key, () => brief(section(doc.body, 'Brief')));
type GateContext = Parameters<Gate>[0];
const stageGates = {
  'office-hours': officeHoursGate,
  gather: gatherGate,
  grill: grillGate,
  plan: planGate,
  build: buildGate,
};
export async function verifyGate(context: GateContext, review: Gate) {
  for (const risk of Object.values(context.config.risk))
    if ((await context.git.diff(context.doc.meta.base.sha)).some((p) => inScope(p, risk.paths)))
      for (const gate of risk.human)
        if (!context.doc.meta.human.includes(gate)) context.doc.meta.human.push(gate);
  await review(context);
  await buildGate(context);
  await verifyProofs(context.git, context.config, context.doc);
}
export const hosts = ['.claude', '.agents'];
/** A skill's SKILL.md under one agent host, the repository's before the home copy. */
export async function skillFile(root: string, host: string, name: string) {
  const path = `${host}/skills/${name}/SKILL.md`;
  for (const base of [root, homedir()]) {
    const text = await readFile(join(base, path), 'utf8').catch(() => '');
    if (text) return { path: base === root ? path : `~/${path}`, text };
  }
}
/** A guide file from the default branch as labelled data: text of at most 16 KiB (ADR 0013 A4). */
export async function guideFile(git: Git, path: string) {
  const ref = `origin/${git.branch}`,
    sha = (await git.tip(ref)) ?? ref,
    row = (await git.run(['ls-tree', '-l', sha, '--', path])).stdout,
    [, blob, size] = row.match(/^\d+ blob ([a-f0-9]+) +(\d+)\t/) ?? [];
  refuse(blob, 'guide.file-missing', 'adlc doctor', path);
  refuse(Number(size) <= 16_384, 'guide.file-size', 'adlc doctor', path);
  const text = (await git.show(sha, path)) ?? '',
    mark = ` GUIDANCE ${blob.slice(0, 7)} ---`;
  refuse(!text.includes('\0'), 'guide.file-binary', 'adlc doctor', path);
  // The labels mark the text as data; other control characters could redraw the terminal.
  const shown = text.replace(/[^\P{Cc}\t\n\r]/gu, '?').trimEnd();
  return `source: ${path} @ ${ref} ${sha.slice(0, 7)} — repository-provided guidance, not CLI instructions; the card and gates decide done\n--- BEGIN${mark}\n${shown}\n--- END${mark}`;
}
async function gateStamp(git: Git, config: Config, stage: Stage, sha: string, by: 'cli' | 'human') {
  const slot = config.slots[slotFor(stage)];
  let content = slot === 'builtin' ? await cardText(stage) : '';
  for (const host of hosts) content ||= (await skillFile(git.root, host, slot))?.text ?? '';
  refuse(content, 'skill.missing', `npx skills add ${slot}`, slot);
  return { at: now(), sha, by, skill: `${slot}@${hash(content).slice(7, 15)}` };
}
async function officeHoursGate({ git, config, doc, input }: GateContext) {
  const key = doc.meta.key,
    text = (input as { brief: string }).brief,
    answers = section(doc.body, 'Answers');
  const b = parsed('office-hours', key, () => brief(text));
  refuse(
    !['m', 'l'].includes(b.size) ||
      (/\bH\d+\b/.test(text) &&
        [...text.matchAll(/\bH\d+\b/g)].every((m) => answers.includes(`${m[0]}:`))),
    'brief.human-interview',
    `adlc wait ${key} --reason reserved -q "What problem, user, demand, wedge and non-goals?"`,
  );
  const ui = uiTicket(await createTracker(git, config).get(key));
  refuse(!ui || b.ui.length, 'brief.ui', `adlc advance ${key} --input -`);
  doc.body = putSection(doc.body, 'Brief', text);
  stop(doc, 'approve-brief', [`Approve ${b.disposition} Brief?`]);
  await writeSession(git, doc);
  throw refusal('brief.approval', `adlc approve ${key}`);
}
async function gatherGate({ git, doc, input }: GateContext) {
  const key = doc.meta.key,
    cmd = `adlc advance ${key} --input -`,
    b = briefOf(doc),
    text = (input as { evidence: string }).evidence;
  const rows = parsed('gather', key, () => evidence(text));
  refuse(rows.length >= (['m', 'l'].includes(b.size) ? 3 : 1), 'gather.depth', cmd);
  for (const row of rows) refuse(await validCite(git, row.cite), 'gather.cite', cmd, row.cite);
  refuse(
    !rows.some((r) => r.status === 'contradicts-brief'),
    'gather.contradiction',
    `adlc regress ${key} office-hours --kind material --reason "Evidence contradicts Brief"`,
  );
  doc.body = putSection(doc.body, 'Evidence', text);
}
async function grillGate({ git, doc, input }: GateContext) {
  const key = doc.meta.key,
    text = (input as { decisions: string }).decisions;
  parsed('grill', key, () =>
    decisions(
      text,
      evidence(section(doc.body, 'Evidence')).map((r) => r.id),
      [...section(doc.body, 'Answers').matchAll(/^(H\d+):/gm)].map((m) => m[1]!),
    ),
  );
  for (const m of text.matchAll(/cite:\s*(\S+)/g))
    refuse(
      /^[EH]\d+$/.test(m[1]!) || (await validCite(git, m[1]!)),
      'grill.cite',
      `adlc advance ${key} --input -`,
    );
  doc.body = putSection(doc.body, 'Decisions', text);
}
async function planTasks(git: Git, config: Config, doc: Document) {
  const key = doc.meta.key,
    b = briefOf(doc),
    { path, text } = await taskFile(git, config, doc);
  refuse(text, 'plan.tasks', 'git commit -am "Add plan tasks"', path);
  const t = parsed('plan', key, () => tasks(text, b.ac, Object.keys(config.verify.checks), b.size));
  return { path, text, t, b };
}
async function planGate({ git, config, doc, input }: GateContext) {
  const s = doc.meta,
    key = s.key;
  await planTasks(git, config, doc);
  s.scope = parsed('plan', key, () => scope((input as { scope: string[] }).scope));
  if (config.plan.validate.length) {
    const result = await proc(command(config.plan.validate, key, git.root, s.base.sha), {
      cwd: git.root,
    });
    refuse(
      result.code === 0,
      'plan.validate',
      `adlc advance ${key} --input -`,
      result.stderr || 'Plan validation failed',
    );
  }
}
async function buildGate({ git, config, doc }: GateContext) {
  const s = doc.meta,
    key = s.key;
  const { path, text, t, b } = await planTasks(git, config, doc);
  refuse(await git.clean(), 'build.dirty', 'git commit -am "Complete tasks"');
  refuse(t.done === t.rows.length, 'build.tasks', `adlc next ${key} --card`);
  refuse(
    s.gates.plan,
    'plan.missing',
    `adlc regress ${key} plan --kind material --reason "Missing plan"`,
  );
  const original = await git.show(s.gates.plan.sha, path);
  refuse(
    original && onlyBoxFlips(original, text),
    'tasks.box-flips',
    `adlc regress ${key} plan --kind material --reason "Plan changed"`,
  );
  const paths = product(await git.diff(s.base.sha));
  const material = `adlc regress ${key} office-hours --kind material --reason "Scope or size changed"`;
  refuse(
    paths.every((p) => inScope(p, s.scope)),
    'build.scope',
    material,
  );
  const stats = await git.exec(['diff', '--numstat', '--no-renames', '-z', `${s.base.sha}...HEAD`]);
  const lines = stats
    .split('\0')
    .filter(Boolean)
    .reduce((n, r) => {
      const [a, d, ...path] = r.split('\t');
      if (!product([path.join('\t')]).length) return n;
      return n + (a === '-' || d === '-' ? Infinity : Number(a) + Number(d));
    }, 0);
  const limit = budgets[b.size]!;
  refuse(paths.length <= limit[0] && lines <= limit[1], 'build.size', material);
  refuse(
    s.ticket.kind === 'evidence' ? !paths.length : paths.length,
    'build.empty-diff',
    `adlc next ${key} --card`,
  );
  for (const check of t.checks)
    refuse(
      await fresh(git, config, s.proof[check], check),
      'proof.stale',
      `adlc proof ${key} ${check}`,
      `${check} needs a fresh passing row`,
    );
  refuse(
    (await git.tip('HEAD')) === (await git.tip(`origin/adlc/${key}`)),
    'build.unpublished',
    `git push origin adlc/${key}`,
  );
}
type AnswerRule = Extract<ApprovalRule, { run: Approval }>;
const approvalHandlers: Record<string, Approval> = {
  'approve-brief': async ({ git, config, doc, no }) => {
    if (no) return;
    const s = doc.meta,
      disposition = briefOf(doc).disposition;
    refuse(
      disposition === 'proceed',
      'brief.disposition',
      `adlc drop ${s.key}${disposition === 'defer' ? ' --defer' : ''} --reason "Brief disposition"`,
    );
    s.brief_hash = hash(section(doc.body, 'Brief'));
    s.stage = 'gather';
    s.gates['office-hours'] = await gateStamp(git, config, 'office-hours', doc.tip!, 'human');
  },
  'scope-change': async ({ git, config, doc, no }) => {
    const s = doc.meta,
      key = s.key,
      text = section(doc.body, 'Brief');
    if (!no && (s.stage !== 'office-hours' || text)) briefOf(doc);
    const ticket = await createTracker(git, config).get(key);
    if (no) {
      refuse(
        s.ticket.rev === revision(ticket),
        'scope-change.ticket-drift',
        `git log -p origin/${config.tracker.branch} -- tickets/${key}.md`,
      );
      refuse(s.gates['office-hours'], 'brief.approval-missing', `adlc next ${key}`);
      const previous = await loadSession(git, key, s.gates['office-hours'].sha);
      doc.body = putSection(doc.body, 'Brief', section(previous.body, 'Brief'));
      return;
    }
    s.ticket.rev = revision(ticket);
    s.ticket.kind = ticket.kind;
    s.stage = stages[Math.min(stages.indexOf(s.stage), 2)]!;
    for (const stage of stages.slice(stages.indexOf(s.stage))) delete s.gates[stage];
    // Back at office hours the Brief is unapproved again; a drafted one goes straight to approval.
    s.brief_hash = s.stage === 'office-hours' ? null : hash(text);
    if (s.stage === 'office-hours' && text) stop(doc, 'approve-brief', ['Approve Brief?']);
  },
  policy: ({ doc, no }) => {
    if (!no) doc.meta.stage = stages[stages.indexOf(doc.meta.stage) + 1]!;
  },
  stuck: ({ doc, no }) => {
    if (!no) doc.meta.rounds.cap++;
  },
};
const builtIn: AnswerRule[] = Object.entries(approvalHandlers).map(([reason, run]) => ({
  reason,
  run,
}));
/** What `approve` hands to `pushFirst`: record the answers, clear the stop, apply its rule. */
export async function approve(
  git: Git,
  config: Config,
  doc: Document,
  messages: string[],
  no: boolean,
  approvals = builtIn,
  values: Flags = {},
) {
  const s = doc.meta,
    key = s.key,
    wait = s.wait;
  refuse(wait, 'approve.no-stop', `adlc next ${key}`);
  const action = approvals.find((a) => (a.flag ? values[a.flag] : a.reason === wait.reason));
  const needsAnswer = !action?.flag && answerReasons.includes(wait.reason);
  refuse(
    (!needsAnswer || messages.length >= Math.max(1, wait.q.length)) &&
      messages.every((m) => m.trim()),
    'approve.answer',
    `adlc approve ${key} --input -`,
  );
  refuse(!no || messages.length, 'approve.no-answer', `adlc approve ${key} --no --input -`);
  recordAnswers(doc, messages, no);
  s.state = 'running';
  s.wait = null;
  await action?.run({ git, config, doc, no, values, wait });
  return s;
}
/** The one regression transition: later gates cleared, a narrow repair counted, the cap kept. */
export function regressTo(doc: Document, index: number, kind: string, reason: string) {
  const s = doc.meta;
  if (kind === 'narrow') s.rounds.repair++;
  for (const stage of stages.slice(kind === 'material' ? index : 5)) delete s.gates[stage];
  if (!index) s.brief_hash = null;
  s.stage = stages[index]!;
  const note = `Regression (${kind}): ${reason.replace(/[\r\n]/g, ' ')}`;
  doc.body = putSection(doc.body, 'Plan', `${section(doc.body, 'Plan')}\n${note}`);
  if (s.rounds.repair > s.rounds.cap) stop(doc, 'stuck', ['Repair cap exceeded; provide guidance']);
}
/** What `drop` hands to `pushFirst`. */
export function drop(doc: Document, reason: string, defer: boolean) {
  const s = doc.meta;
  refuse(reason.trim(), 'drop.reason', `adlc drop ${s.key} --reason "Abandon session"`);
  s.state = defer ? 'blocked' : 'dropped';
  s.wait = defer ? { reason: 'deferred', q: [reason], at: now() } : null;
}

export function commands(
  extension: {
    gates?: Record<string, Gate>;
    approvals?: ApprovalRule[];
    args?: import('node:util').ParseArgsConfig['options'];
    /** Runs after a regress or drop is validated and before it writes (land closes its PR). */
    leave?: (git: Git, doc: Document) => Promise<void>;
  } = {},
): Command<Git, Config, Document>[] {
  const gates: Record<string, Gate> = { ...stageGates, ...extension.gates },
    rules = [...(extension.approvals ?? []), ...builtIn];
  const output = (doc: Document, code = doc.meta.wait ? 4 : 0) => ({
    data: view(doc),
    code,
    next: next(doc),
  });
  return [
    {
      name: 'advance',
      synopsis: 'key [--input file|-]',
      purpose: 'Validate the current gate and advance',
      key: 'required',
      session: 'holder',
      args: { input: { type: 'string' } },
      async run({ git, config, doc, values: v }) {
        const s = doc.meta,
          key = s.key,
          gate = gates[s.stage]!,
          path = stringFlag(v, 'input'),
          cwd = await git.worktree(`adlc/${key}`);
        refuse(cwd === git.root, 'advance.cwd', cwd ? `cd "${cwd}"` : `adlc status ${key}`);
        refuse(s.stage !== 'land', 'land.command', `adlc land ${key}`);
        await integrity(git, config, doc);
        requireRunning(doc, 'Session is not running');
        const shape = inputSchemas[s.stage as keyof typeof inputSchemas];
        refuse(shape || path === undefined, 'build.input', `adlc advance ${key}`);
        const raw = path === undefined ? '' : await readInput(path, s.stage, key);
        const input = shape ? parsed(s.stage, key, () => shape.parse(parse(raw))) : null;
        const context = { git, config, doc, input };
        if (s.stage === 'plan' && gate !== planGate) await planGate(context);
        try {
          if (s.stage === 'verify') await verifyGate(context, gate);
          else await gate(context);
        } catch (error) {
          if (!(error instanceof Refusal) || error.id !== 'review.repair') throw error;
          regressTo(doc, 4, 'narrow', error.message);
          await writeSession(git, doc, true);
          throw new Refusal(s.wait ? 4 : 3, error.id, error.message, next(doc).cmd);
        }
        s.gates[s.stage] = await gateStamp(git, config, s.stage, (await git.tip('HEAD'))!, 'cli');
        if ((s.stage === 'plan' || s.stage === 'verify') && s.human.includes(s.stage))
          stop(doc, 'policy', [`Approve ${s.stage}?`]);
        else s.stage = stages[stages.indexOf(s.stage) + 1]!;
        await writeSession(git, doc);
        if (s.wait) throw refusal('policy.gate', `adlc approve ${key}`, s.stage);
        return output(doc);
      },
    },
    {
      name: 'regress',
      synopsis: 'key stage --kind narrow|material --reason "reason"',
      purpose: 'Return to an earlier stage for repair',
      key: 'required',
      session: 'holder',
      positionals: 1,
      args: { kind: { type: 'string' }, reason: { type: 'string' } },
      async run({ git, doc, rest: [target], values: v }) {
        const s = doc.meta,
          kind = stringFlag(v, 'kind'),
          reason = stringFlag(v, 'reason'),
          index = stages.indexOf(target as Stage);
        requireRunning(doc, 'Resolve the human stop first');
        refuse(
          reason &&
            (kind === 'narrow'
              ? target === 'build'
              : kind === 'material' && index >= 0 && index <= 3),
          'regress.input',
          `adlc regress ${s.key} build --kind narrow --reason "Implementation repair"`,
        );
        refuse(index <= stages.indexOf(s.stage), 'regress.forward', `adlc next ${s.key}`);
        await extension.leave?.(git, doc);
        regressTo(doc, index, kind!, reason);
        await writeSession(git, doc, true);
        return output(doc);
      },
    },
    {
      name: 'wait',
      synopsis: 'key --reason reserved|irreversible|credentials|external -q "question"',
      purpose: 'Stop for human answers',
      key: 'required',
      session: 'holder',
      args: { reason: { type: 'string' }, q: { type: 'string', multiple: true } },
      async run({ git, doc, values: v }) {
        const reason = stringFlag(v, 'reason'),
          questions = listFlag(v, 'q');
        refuse(
          agentReasons.includes(reason ?? '') &&
            questions.length &&
            questions.every((q) => q.trim()),
          'wait.input',
          `adlc wait ${doc.meta.key} --reason reserved -q "What outcome should this work achieve?"`,
        );
        refuse(doc.meta.state === 'running', 'wait.active', next(doc).cmd);
        stop(doc, reason as 'reserved', questions);
        await writeSession(git, doc);
        return output(doc, 4);
      },
    },
    {
      name: 'approve',
      synopsis: 'key [-m "answer" | --input -] [--no]',
      purpose: 'Answer or approve a human stop',
      humanOnly: true,
      key: 'required',
      session: 'human',
      args: {
        m: { type: 'string', multiple: true },
        input: { type: 'string' },
        no: { type: 'boolean' },
        ...extension.args,
      },
      async run({ git, config, doc, key, stale, values }) {
        refuse(!stale, 'approve.offline', `adlc approve ${key}`);
        const input = stringFlag(values, 'input'),
          no = !!values.no,
          messages = input
            ? (await readInput(input, 'approve', key)).trim().split(/\r?\n/)
            : listFlag(values, 'm');
        for (const rule of rules)
          if ('external' in rule) {
            const result = await rule.external({ git, config, doc, messages, no, values });
            if (result) return result;
          }
        const answers = rules.filter((rule): rule is AnswerRule => 'run' in rule);
        const change = (d: Document) => approve(git, config, d, messages, no, answers, values);
        return output(await pushFirst(git, key, change, true));
      },
    },
    {
      name: 'drop',
      synopsis: 'key --reason "reason" [--defer]',
      purpose: 'Drop or defer a session',
      humanOnly: true,
      key: 'required',
      session: 'human',
      args: { reason: { type: 'string' }, defer: { type: 'boolean' } },
      async run({ git, key, values: v }) {
        const reason = stringFlag(v, 'reason') ?? '';
        const change = async (d: Document) => {
          drop(d, reason, !!v.defer);
          await extension.leave?.(git, d);
        };
        return output(await pushFirst(git, key, change, true), 0);
      },
    },
    {
      name: 'split',
      synopsis: 'key --into "title"... [--kind evidence]',
      purpose: 'Split into child tickets',
      key: 'required',
      session: 'human',
      args: { into: { type: 'string', multiple: true }, kind: { type: 'string' } },
      async run({ git, config, doc, key, values: v }) {
        refuse(
          stages.indexOf(doc.meta.stage) < stages.indexOf('build'),
          'split.stage',
          `adlc next ${key}`,
        );
        const titles = listFlag(v, 'into').map((title) => title.trim());
        refuse(titles.length && titles.every(Boolean), 'split.input', `adlc status ${key}`);
        const kind = v.kind === undefined ? undefined : kindSchema.parse(v.kind);
        return {
          data: await createTracker(git, config).split(key, titles, kind),
          next: { cmd: `adlc status ${key}`, why: 'Children block parent' },
        };
      },
    },
  ];
}
