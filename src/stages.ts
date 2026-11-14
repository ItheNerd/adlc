import { refuse, refusal, Refusal, type Command, type Flags } from './contracts.js';
import type { Stage } from './contracts.js';
import { hash, validCite, loadSession, now, readInput } from './session.js';
import { badInput, pushFirst, checkpoint, recordAnswers } from './session.js';
import { stop, view, writeSession as save } from './session.js';
import type { Document, Gate, Approval, ApprovalRule } from './session.js';
import { authorize, approval } from './approval.js';
import { admit } from './claim.js';
import { createTracker } from './tracker/index.js';
import { parse } from 'yaml';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import * as C from './contracts.js';

import { type Config, command, slotFor } from './config.js';

import type { Git } from './git.js';
import { proc } from './proc.js';
import { taskFile, verifyProofs, runProof } from './proof.js';

import { revision, type Ticket } from './tracker/markdown.js';

export const cardText = (name: string) =>
  readFile(new URL(`../cards/${name}.md`, import.meta.url), 'utf8');
async function notify(git: Git, config: Config, doc: Document) {
  const { key, stage, wait } = doc.meta,
    argv = config.notify.on_wait;
  if (!wait || !argv.length) return;
  const vars: Record<string, string> = { key, stage, reason: wait.reason };
  const args = argv.map((a) => a.replace(/\{(key|stage|reason)\}/g, (_, n: string) => vars[n]!));
  const failed = await proc(args as [string, ...string[]], { cwd: git.root, timeoutMs: 4000 }).then(
    (r) => r.code !== 0 || r.timedOut,
    () => true,
  );
  if (failed) process.stderr.write('notify.on_wait: failed (exit, launch or timeout)\n');
}
async function writeSession(git: Git, doc: Document, config: Config, offline = false) {
  if (!config.notify.on_wait.length) return save(git, doc, offline);
  const tip = doc.tip,
    previous = (await loadSession(git, doc.meta.key)).meta.wait;
  try {
    return await save(git, doc, offline);
  } finally {
    if (doc.tip !== tip && JSON.stringify(previous) !== JSON.stringify(doc.meta.wait))
      await notify(git, config, doc);
  }
}
export function next(doc: Document) {
  const s = doc.meta;
  if (C.terminal(s)) return { cmd: 'adlc status --ready', why: 'Choose new work' };
  if (s.wait)
    return {
      cmd: `adlc approve ${s.key}${C.answerReasons.includes(s.wait.reason) ? ' -m "Answer"' : ''}`,
      why: s.wait.reason,
    };
  const open = s.findings.filter((f) => f.status === 'open').map((f) => `${f.id} ${f.sev}`);
  const actions: Record<string, string> = { build: 'proof', verify: 'advance', land: 'land' };
  const command = actions[s.stage];
  return {
    cmd: command ? `adlc ${command} ${s.key}` : `adlc next ${s.key} --card`,
    why:
      s.stage === 'verify' || s.stage === 'land'
        ? `Evaluate stage gate${open.length ? `; open: ${open.join(', ')} (fix or file a ticket)` : ''}`
        : `${s.stage}: submit with adlc advance ${s.key}`,
  };
}

export const landing = (doc: Document) =>
  doc.meta.stage === 'land' && doc.meta.ticket.kind === 'change';
function requireRunning(doc: Document, why: string) {
  refuse(!C.terminal(doc.meta), 'session.terminal', next(doc).cmd, why);
  refuse(doc.meta.state === 'running', 'human.wait', next(doc).cmd, why);
}
const changed = (doc: Document, ticket: Ticket) =>
  doc.meta.ticket.rev !== revision(ticket) ||
  !!(doc.meta.brief_hash && doc.meta.brief_hash !== hash(C.section(doc.body, 'Brief')));
export async function integrity(
  git: Git,
  config: Config,
  doc: Document,
  tracker = createTracker(git, config),
  inspect = false,
) {
  const s = doc.meta,
    ticket = await tracker.get(s.key);
  if (s.wait && !['approve-brief', 'scope-change'].includes(s.wait.reason))
    throw refusal('human.wait', next(doc).cmd, 'Resolve the human stop first');
  if (changed(doc, ticket)) {
    // Such a session takes no more writes (its PR may be open): regress closes it.
    const frozen = landing(doc);
    if (!inspect && !frozen && s.wait?.reason !== 'scope-change') {
      stop(doc, 'scope-change', ['Approve the changed Brief or ticket?']);
      await writeSession(git, doc, config);
    }
    const out = C.regressCmd(s.key, 'grill', 'Brief or ticket changed');
    const cmd = frozen ? out : `adlc ${inspect ? 'advance' : 'approve'} ${s.key}`;
    throw refusal('scope.changed', cmd);
  }
  await approval(git, config, doc, doc.tip!, 'human');
  if (s.stage !== 'office-hours' && !s.wait) await approval(git, config, doc, doc.tip!, 'brief');
  for (const key of ticket.blocked_by)
    refuse(await tracker.done(key), 'ticket.blocked', `adlc status ${key}`, key);
}
function parsed<T>(stage: string, key: string, fn: () => T): T {
  try {
    return fn();
  } catch (error) {
    throw badInput(stage, key, error);
  }
}
const briefOf = (doc: Document) =>
  parsed('office-hours', doc.meta.key, () => C.brief(C.section(doc.body, 'Brief')));
type GateContext = Parameters<Gate>[0];
const stageGates = {
  'office-hours': async ({ git, config, doc, input }: GateContext) => {
    const key = doc.meta.key,
      text = (input as { brief: string }).brief,
      answers = C.section(doc.body, 'Answers');
    const b = parsed('office-hours', key, () => C.brief(text));
    const cited = [...text.matchAll(/\bH\d+\b/g)],
      ask = `adlc wait ${key} --reason reserved -q "${C.examples.interview}"`;
    const interviewed = cited.length && cited.every((m) => answers.includes(`${m[0]}:`));
    refuse(!['m', 'l'].includes(b.size) || interviewed, 'brief.human-interview', ask);
    const ticket = await createTracker(git, config).get(key);
    refuse(!C.uiTicket(ticket) || b.ui.length, 'brief.ui', `adlc advance ${key} --input -`);
    const gaps = uncovered(doc, ticket, text).join('; ');
    refuse(!gaps, 'brief.criteria', `adlc advance ${key} --input -`, gaps);
    doc.body = C.putSection(doc.body, 'Brief', text);
    stop(doc, 'approve-brief', [`Approve ${b.disposition} Brief?`]);
    await writeSession(git, doc, config);
    throw refusal('brief.approval', `adlc approve ${key}`);
  },
  gather: async ({ git, doc, input }: GateContext) => {
    const key = doc.meta.key,
      cmd = `adlc advance ${key} --input -`,
      b = briefOf(doc),
      text = (input as { evidence: string }).evidence;
    const rows = parsed('gather', key, () => C.evidence(text));
    refuse(rows.length >= (['m', 'l'].includes(b.size) ? 3 : 1), 'gather.depth', cmd);
    for (const row of rows) refuse(await validCite(git, row.cite), 'gather.cite', cmd, row.cite);
    const contradicted = rows.some((r) => r.status === 'contradicts-brief');
    refuse(
      !contradicted,
      'gather.contradiction',
      C.regressCmd(key, 'office-hours', 'Evidence contradicts Brief'),
    );
    doc.body = C.putSection(doc.body, 'Evidence', text);
  },
  grill: async ({ git, doc, input }: GateContext) => {
    const key = doc.meta.key,
      cmd = `adlc advance ${key} --input -`,
      text = (input as { decisions: string }).decisions;
    parsed('grill', key, () =>
      C.decisions(
        text,
        C.evidence(C.section(doc.body, 'Evidence')).map((r) => r.id),
        [...C.section(doc.body, 'Answers').matchAll(/^(H\d+):/gm)].map((m) => m[1]!),
      ),
    );
    for (const m of text.matchAll(/cite:\s*(\S+)/g))
      refuse(/^[EH]\d+$/.test(m[1]!) || (await validCite(git, m[1]!)), 'grill.cite', cmd);
    doc.body = C.putSection(doc.body, 'Decisions', text);
  },
  plan: planGate,
  build: buildGate,
};
export async function begin(git: Git, config: Config, key: string, worktree: string) {
  const ticket = await createTracker(git, config).get(key),
    doc = await loadSession(git, key);
  const field = (name: string) => C.section(ticket.body, name).replace(/\n/g, ' ');
  const ac = C.criteria(ticket.body).map(
    (c, i) =>
      `AC${i + 1}: ${/^V\d+: GUI check:/i.test(c) ? '[ui] ' : ''}[${c.split(':')[0]}] ${c.slice(c.indexOf(':') + 2)}`,
  );
  const brief = `Problem: ${field('Problem')}
Outcome: ${field('Outcome')}
Non-goals: ${field('Out of scope')}
${ac.join('\n')}
Size: ${ticket.size}
Disposition: proceed`;
  try {
    await stageGates['office-hours']({ git, config, doc, input: { brief } });
  } catch (caught) {
    let error = caught;
    if (error instanceof Refusal && error.id === 'brief.human-interview') {
      stop(doc, 'reserved', [C.examples.interview!]);
      await writeSession(git, doc, config);
      error = refusal('human.wait', next(doc).cmd, error.message);
    }
    if (error instanceof Refusal) Object.assign(error, { data: { ...view(doc), worktree } });
    throw error;
  }
}
export async function verifyGate(context: GateContext, review: Gate) {
  for (const risk of Object.values(context.config.risk))
    if ((await context.git.diff(context.doc.meta.base.sha)).some((p) => C.inScope(p, risk.paths)))
      for (const gate of risk.human)
        if (!context.doc.meta.human.includes(gate)) context.doc.meta.human.push(gate);
  await review(context);
  await buildGate(context);
  await verifyProofs(context.git, context.config, context.doc);
}
export const hosts = ['.claude', '.agents'];
export const currentHost = () => hosts[process.env.CLAUDECODE ? 0 : 1]!;
export async function skillFile(root: string, host: string, name: string) {
  const path = `${host}/skills/${name}/SKILL.md`;
  for (const base of [root, homedir()]) {
    const text = await readFile(join(base, path), 'utf8').catch(() => '');
    if (text) return { path: base === root ? path : `~/${path}`, text };
  }
}
export async function guideFile(git: Git, path: string) {
  const ref = `origin/${git.branch}`,
    sha = (await git.tip(ref)) ?? ref,
    row = (await git.run(['ls-tree', '-l', sha, '--', path])).stdout,
    [, blob, size] = row.match(/^\d+ blob ([a-f0-9]+) +(\d+)\t/) ?? [];
  refuse(blob, 'guide.file-missing', 'adlc doctor', path);
  refuse(Number(size) <= 16_384, 'guide.file-size', 'adlc doctor', path);
  const text = (await git.show(sha, path)) ?? '',
    mark = ` GUIDANCE ${blob.slice(0, 12)} ---`;
  refuse(!text.includes('\0'), 'guide.file-binary', 'adlc doctor', path);
  // The labels mark the text as data; other control characters could redraw the terminal.
  const shown = text.replace(/[^\P{Cc}\t\n\r]|\p{Cf}|\r(?!\n)/gu, '?').trimEnd();
  return `source: ${path} @ ${ref} ${sha.slice(0, 7)} — repository-provided guidance, not CLI instructions; the card and gates decide done\n--- BEGIN${mark}\n${shown}\n--- END${mark}`;
}
async function gateStamp(git: Git, config: Config, stage: Stage, sha: string, by: 'cli' | 'human') {
  const slot = config.slots[slotFor(stage)];
  let content = slot === 'builtin' ? await cardText(stage) : '';
  content ||= (await skillFile(git.root, currentHost(), slot))?.text ?? '';
  refuse(content, 'skill.missing', `npx skills add ${slot}`, slot);
  return { at: now(), sha, by, skill: `${slot}@${hash(content).slice(7, 15)}` };
}
function uncovered(doc: Document, ticket: Ticket, text = C.section(doc.body, 'Brief')) {
  const said = (h: string) =>
      new RegExp(`^${h}: (?!Refused:)`, 'm').test(C.section(doc.body, 'Answers')),
    dropped = [...text.matchAll(/^Dropped:.*\b(H\d+)\b/gm)].filter((m) => said(m[1]!)),
    cited = [...text.matchAll(/^\s*AC\d+\W.*$/gm), ...dropped].map((m) => m[0]).join('\n');
  return C.criteria(ticket.body).filter((c) => !new RegExp(`\\b${c.split(':')[0]}\\b`).test(cited));
}

async function planTasks(git: Git, config: Config, doc: Document) {
  const key = doc.meta.key,
    b = briefOf(doc),
    { path, text } = await taskFile(git, config, doc);
  refuse(text, 'plan.tasks', 'git commit -am "Add plan tasks"', path);
  const t = parsed('plan', key, () =>
    C.tasks(text, b.ac, Object.keys(config.verify.checks), b.size),
  );
  return { path, text, t, b };
}
async function planGate({ git, config, doc, input }: GateContext) {
  const s = doc.meta,
    key = s.key;
  await planTasks(git, config, doc);
  const scope = parsed('plan', key, () => C.scope((input as { scope: string[] }).scope)),
    tracker = createTracker(git, config);
  await admit(
    git,
    config,
    tracker,
    await tracker.get(key),
    scope,
    /^H\d+: start --allow-overlap$/m.test(C.section(doc.body, 'Answers')),
  );
  s.scope = scope;
  if (config.plan.validate.length) {
    const argv = command(config.plan.validate, key, git.root, s.base.sha),
      r = await proc(argv, { cwd: git.root });
    refuse(!r.code, 'plan.validate', `adlc advance ${key} --input -`, r.stderr || 'Failed');
  }
}
async function buildGate({ git, config, doc }: GateContext) {
  const s = doc.meta,
    key = s.key;
  const { path, text, t, b } = await planTasks(git, config, doc);
  refuse(await git.clean(), 'build.dirty', 'git commit -am "Complete tasks"');
  refuse(t.done === t.rows.length, 'build.tasks', `adlc next ${key} --card`);
  refuse(s.gates.plan, 'plan.missing', C.regressCmd(key, 'plan', 'Missing plan'));
  const original = await git.show(s.gates.plan.sha, path);
  const flips = original && C.onlyBoxFlips(original, text);
  refuse(flips, 'tasks.box-flips', C.regressCmd(key, 'plan', 'Plan changed'));
  const paths = C.product(await git.diff(s.base.sha));
  const material = C.regressCmd(key, 'office-hours', 'Scope or size changed');
  const out = paths.filter((p) => !C.inScope(p, s.scope)),
    based = await git.diff(s.base.sha, `origin/${s.base.branch}`, true).catch((): string[] => []);
  const cmd = out.some((p) => based.includes(p)) ? `adlc update ${key}` : material;
  refuse(!out.length, 'build.scope', cmd, out.join(', '));
  const stats = await git.exec(['diff', '--numstat', '--no-renames', '-z', `${s.base.sha}...HEAD`]);
  const lines = stats
    .split('\0')
    .filter(Boolean)
    .reduce((n, r) => {
      const [a, d, ...path] = r.split('\t');
      if (!C.product([path.join('\t')]).length) return n;
      return n + (a === '-' || d === '-' ? Infinity : Number(a) + Number(d));
    }, 0);
  const limit = C.budgets[b.size]!;
  const size = `${b.size} allows ${limit[0]} files / ${limit[1]} lines; this diff: ${paths.length} / ${lines}`;
  refuse(paths.length <= limit[0] && lines <= limit[1], 'build.size', material, size);
  const shaped = s.ticket.kind === 'evidence' ? !paths.length : paths.length;
  refuse(shaped, 'build.empty-diff', `adlc next ${key} --card`);
  await verifyProofs(git, config, doc, t.checks);
  const published = (await git.tip('HEAD')) === (await git.tip(`origin/adlc/${key}`));
  refuse(published, 'build.unpublished', `git push origin adlc/${key}`);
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
    const gaps = uncovered(doc, await createTracker(git, config).get(s.key)).join('; ');
    refuse(
      !gaps,
      'brief.criteria',
      `adlc approve ${s.key} --no -m "Revise Brief to cover ticket criteria"`,
      gaps,
    );
    s.brief_hash = hash(C.section(doc.body, 'Brief'));
    s.stage = 'gather';
    s.gates['office-hours'] = await gateStamp(git, config, 'office-hours', doc.tip!, 'human');
  },
  'scope-change': async ({ git, config, doc, no }) => {
    const s = doc.meta,
      key = s.key,
      text = C.section(doc.body, 'Brief');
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
      doc.body = C.putSection(doc.body, 'Brief', C.section(previous.body, 'Brief'));
      return;
    }
    s.ticket.rev = revision(ticket);
    s.ticket.kind = ticket.kind;
    const gap = !!text && uncovered(doc, ticket).length > 0;
    s.stage = C.stages[Math.min(C.stages.indexOf(s.stage), gap ? 0 : 2)]!;
    for (const stage of C.stages.slice(C.stages.indexOf(s.stage))) delete s.gates[stage];
    s.brief_hash = s.stage === 'office-hours' ? null : hash(text);
    if (s.stage === 'office-hours' && text && !gap) stop(doc, 'approve-brief', ['Approve Brief?']);
  },
  policy: ({ doc, no }) => {
    if (!no) doc.meta.stage = C.stages[C.stages.indexOf(doc.meta.stage) + 1]!;
  },
  stuck: ({ doc, no }) => {
    if (!no) doc.meta.rounds.cap++;
  },
};
export async function approve(
  git: Git,
  config: Config,
  doc: Document,
  messages: string[],
  no: boolean,
  approvals: AnswerRule[] = [],
  values: Flags = {},
) {
  const s = doc.meta,
    { key, wait } = s;
  refuse(wait, 'approve.no-stop', `adlc next ${key}`);
  const action = approvals.find((a) => (a.flag ? values[a.flag] : a.reason === wait.reason));
  const needsAnswer = !action?.flag && C.answerReasons.includes(wait.reason);
  refuse(
    (!needsAnswer || messages.length >= Math.max(1, wait.q.length)) &&
      messages.every((m) => m.trim()),
    'approve.answer',
    `adlc approve ${key} -m "Answer"`,
  );
  refuse(!no || messages.length, 'approve.no-answer', `adlc approve ${key} --no -m "Answer"`);
  recordAnswers(doc, messages, no);
  s.state = 'running';
  s.wait = null;
  const apply = action?.run ?? approvalHandlers[wait.reason];
  await apply?.({ git, config, doc, no, values, wait });
  return s;
}
export function regressTo(doc: Document, index: number, kind: string, reason: string) {
  const s = doc.meta;
  if (kind === 'narrow') s.rounds.repair++;
  for (const stage of C.stages.slice(kind === 'material' ? index : 5)) delete s.gates[stage];
  if (!index) s.brief_hash = null;
  s.stage = C.stages[index]!;
  const note = `Regression (${kind}): ${reason.replace(/[\r\n]/g, ' ')}`;
  doc.body = C.putSection(doc.body, 'Plan', `${C.section(doc.body, 'Plan')}\n${note}`);
  if (s.rounds.repair > s.rounds.cap) stop(doc, 'stuck', ['Repair cap exceeded; provide guidance']);
}
export function drop(doc: Document, reason: string, defer: boolean) {
  const s = doc.meta;
  refuse(reason.trim(), 'drop.reason', `adlc drop ${s.key} --reason "Abandon session"`);
  s.state = defer ? 'blocked' : 'dropped';
  s.wait = defer ? { reason: 'deferred', q: [reason], at: now() } : null;
  recordAnswers(doc, [reason], false);
}

export function commands(
  extension: {
    gates?: Record<string, Gate>;
    approvals?: ApprovalRule[];
    args?: import('node:util').ParseArgsConfig['options'];
    leave?: (git: Git, doc: Document) => Promise<void>;
  } = {},
): Command<Git, Config, Document>[] {
  const gates: Record<string, Gate> = { ...stageGates, ...extension.gates },
    approvalRules = extension.approvals ?? [];
  const output = (doc: Document, code = doc.meta.wait ? 4 : 0) => ({
    data: view(doc),
    code,
    next: next(doc),
  });
  return [
    {
      ...C.commandInfo('stages.advance'),

      async run({ git, config, doc, values: v }) {
        const s = doc.meta,
          key = s.key,
          path = C.stringFlag(v, 'input'),
          cwd = await git.worktree(`adlc/${key}`);
        refuse(cwd === git.root, 'advance.cwd', cwd ? `cd "${cwd}"` : `adlc status ${key}`);
        refuse(s.stage !== 'land', 'land.command', `adlc land ${key}`);
        await integrity(git, config, doc);
        requireRunning(doc, 'Session is not running');
        const raw = path === undefined ? '' : await readInput(path, s.stage, key);
        const payload = path === undefined ? {} : parsed(s.stage, key, () => parse(raw));
        const names = C.stageInputs;
        const fields = Object.keys(payload ?? {}),
          batch = fields.filter((k) => Object.values(names).includes(k)).length > 1,
          example = C.stages
            .filter((stage) => names[stage])
            .map((stage) => C.examples[stage])
            .join('\n');
        if (batch && fields.some((k) => !Object.values(names).includes(k)))
          throw refusal('input.invalid', `adlc next ${key} --card`, 'Unknown batch field', example);
        let prepared = false;
        do {
          try {
            const gate = gates[s.stage]!,
              shape = C.inputSchemas[s.stage as keyof typeof C.inputSchemas];
            const field = names[s.stage];
            const part =
              batch && field && Object.hasOwn(payload, field)
                ? { [field]: payload[field] }
                : payload;
            refuse(shape || !path || batch, 'build.input', `adlc advance ${key}`);
            const input = shape ? parsed(s.stage, key, () => shape.parse(part)) : null;
            const context = { git, config, doc, input };
            if (!prepared) {
              if (v.commit) await checkpoint(git, config, doc);
              if (v.prove && ['build', 'verify'].includes(s.stage)) {
                const proof = await runProof(git, config, doc, []);
                if (proof.failed || proof.diagnostic || s.wait)
                  return { ...output(doc, s.wait ? 4 : 3), next: proof.next };
              }
              prepared = true;
            }
            if (s.stage === 'plan' && gate !== planGate) await planGate(context);
            if (s.stage === 'verify') await verifyGate(context, gate);
            else await gate(context);
          } catch (error) {
            if (error instanceof Refusal && error.code === 2 && batch) error.fix = example;
            if (!(error instanceof Refusal) || error.id !== 'review.repair') throw error;
            regressTo(doc, 4, 'narrow', error.message);
            await writeSession(git, doc, config, true);
            throw refusal('review.repair', next(doc).cmd, error.message, s.wait ? 4 : 3);
          }
          s.gates[s.stage] = await gateStamp(git, config, s.stage, (await git.tip('HEAD'))!, 'cli');
          if ((s.stage === 'plan' || s.stage === 'verify') && s.human.includes(s.stage))
            stop(doc, 'policy', [`Approve ${s.stage}?`]);
          else s.stage = C.stages[C.stages.indexOf(s.stage) + 1]!;
          await writeSession(git, doc, config);
          if (s.wait) throw refusal('policy.gate', `adlc approve ${key}`, s.stage);
        } while (names[s.stage] && Object.hasOwn(payload ?? {}, names[s.stage]!));
        return output(doc);
      },
    },
    {
      ...C.commandInfo('stages.regress'),

      async run({ git, config, doc, rest: [target], values: v }) {
        const s = doc.meta,
          kind = C.stringFlag(v, 'kind'),
          reason = C.stringFlag(v, 'reason'),
          index = C.stages.indexOf(target as Stage);
        requireRunning(doc, 'Resolve the human stop first');
        refuse(
          reason &&
            (kind === 'narrow'
              ? target === 'build'
              : kind === 'material' && index >= 0 && index <= 3),
          'regress.input',
          C.regressCmd(s.key, 'build', 'Implementation repair'),
        );
        refuse(index <= C.stages.indexOf(s.stage), 'regress.forward', `adlc next ${s.key}`);
        await extension.leave?.(git, doc);
        regressTo(doc, index, kind!, reason);
        await writeSession(git, doc, config, true);
        return output(doc);
      },
    },
    {
      ...C.commandInfo('stages.wait'),

      async run({ git, config, doc, values: v }) {
        const reason = C.stringFlag(v, 'reason'),
          questions = C.listFlag(v, 'q');
        refuse(
          C.agentReasons.includes(reason ?? '') &&
            questions.length &&
            questions.every((q) => q.trim()),
          'wait.input',
          `adlc wait ${doc.meta.key} --reason reserved -q "What outcome should this work achieve?"`,
        );
        refuse(doc.meta.state === 'running', 'wait.active', next(doc).cmd);
        stop(doc, reason as 'reserved', questions);
        await writeSession(git, doc, config);
        return output(doc, 4);
      },
    },
    {
      ...C.commandInfo('stages.approve'),

      args: {
        ...C.commandInfo('stages.approve').args,
        ...extension.args,
      },
      async run({ git, config, doc, key, stale, values }) {
        refuse(!stale, 'approve.offline', `adlc approve ${key}`);
        const input = C.stringFlag(values, 'input'),
          approvingBrief =
            ['approve-brief', 'scope-change'].includes(doc.meta.wait?.reason ?? '') && !values.no;
        refuse(input !== '-', 'usage.args', `adlc approve ${key} -m "Answer"`);
        const no = !!values.no,
          messages = input
            ? (await readInput(input, 'approve', key)).trim().split(/\r?\n/)
            : C.listFlag(values, 'm');
        for (const rule of approvalRules)
          if ('external' in rule) {
            const result = await rule.external({ git, config, doc, messages, no, values });
            if (result) return result;
          }
        const answers = approvalRules.filter((rule): rule is AnswerRule => 'run' in rule);
        const change = async (d: Document) => {
          if (
            (!d.meta.wait || d.meta.wait.reason === 'approve-brief') &&
            changed(d, await createTracker(git, config).get(key))
          )
            throw refusal('scope.changed', `adlc advance ${key}`);
          await approve(git, config, d, messages, no, answers, values);
        };
        const approved = await pushFirst(git, key, change, true, async (candidate, sha) => {
          await authorize(git, config, true)(candidate, sha);
          if (approvingBrief && candidate.meta.brief_hash)
            await approval(git, config, candidate, sha, 'brief', 'sign');
        });
        if (approved.meta.wait?.at !== doc.meta.wait?.at) await notify(git, config, approved);
        return output(approved);
      },
    },
    {
      ...C.commandInfo('stages.drop'),

      async run({ git, config, doc: existing, key, values: v }) {
        const reason = C.stringFlag(v, 'reason') ?? '',
          tracker = createTracker(git, config),
          ticket = await tracker.get(key);
        const body = `${ticket.body}\n\n## Cancellation\nReason: ${reason.replace(/[\r\n]/g, ' ')}`;
        refuse(reason.trim(), 'drop.reason', `adlc drop ${key} --reason "Abandon ticket"`);
        if (!existing) {
          refuse(!v.defer, 'session.missing', `adlc start ${key}`);
          await tracker.write(key, { status: 'dropped' }, body);
          return {
            data: { key, stage: 'triage', state: 'dropped' },
            next: { cmd: 'adlc status --ready', why: 'Ticket dropped' },
          };
        }
        const change = async (d: Document) => {
          drop(d, reason, !!v.defer);
          await extension.leave?.(git, d);
        };
        const doc = await pushFirst(git, key, change, true, authorize(git, config));
        if (!existing.meta.wait) await notify(git, config, doc);
        const status = v.defer ? 'open' : 'dropped';
        await tracker.write(key, { status }, v.defer ? undefined : body);
        return output(doc, 0);
      },
    },
    {
      ...C.commandInfo('stages.split'),

      async run({ git, config, doc, key, values: v }) {
        refuse(
          C.stages.indexOf(doc.meta.stage) < C.stages.indexOf('build'),
          'split.stage',
          `adlc next ${key}`,
        );
        const titles = C.listFlag(v, 'into').map((title) => title.trim());
        refuse(titles.length && titles.every(Boolean), 'split.input', `adlc status ${key}`);
        const kind = v.kind === undefined ? undefined : C.kindSchema.parse(v.kind);
        return {
          data: await createTracker(git, config).split(key, titles, kind),
          next: { cmd: `adlc status ${key}`, why: 'Children block parent' },
        };
      },
    },
  ];
}
