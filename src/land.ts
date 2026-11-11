import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import {
  brief,
  inScope,
  product,
  putSection,
  Refusal,
  requireThat,
  section,
  stages,
  type Command,
  type CommandGuard,
  type DoctorCheck,
} from './contracts.js';
import { command, type Config } from './config.js';
import type { Git } from './git.js';
import { proc } from './proc.js';
import {
  hash,
  loadSession,
  now,
  pushFirst,
  recordAnswers,
  view,
  writeSession,
  type ApprovalRule,
  type Document,
  type Gate,
} from './session.js';
import { integrity, next, verifyGate } from './stages.js';
import { gates as reviewGates } from './review.js';
import { taskFile } from './proof.js';
import { createTracker } from './tracker/index.js';
import { ciRead, gh, openPr, protection, repoView, sent } from './tracker/github.js';

const narrow = (key: string, why: string) =>
  `adlc regress ${key} build --kind narrow --reason "${why}"`;
const blocking = (doc: Document) =>
  doc.meta.findings.some((f) => f.status === 'open' && f.sev !== 'minor');
const cited = (d: Document) => [...new Set(JSON.stringify(d).match(/\.adlc\/evidence\/[\w./-]+/g))];
/** The verify gate still holds at `head`: recorded, no product change since, nothing blocking. */
async function verified(git: Git, doc: Document, head: string) {
  const gate = doc.meta.gates.verify;
  return !!gate && !product(await git.diff(gate.sha, head, true)).length && !blocking(doc);
}
/** A regress made by land: narrow to build (one repair round), or to verify after a base merge. */
function back(doc: Document, stage: 'build' | 'verify') {
  const s = doc.meta;
  if (stage === 'build' && ++s.rounds.repair > s.rounds.cap) {
    s.state = 'awaiting-human';
    s.wait = { reason: 'stuck', q: ['Repair cap exceeded; provide guidance'], at: now() };
  }
  delete s.gates.verify;
  s.stage = stage;
}
async function prBody(git: Git, config: Config, doc: Document, tasks: string) {
  const s = doc.meta,
    text = section(doc.body, 'Brief'),
    b = brief(text),
    files = cited(doc),
    blob = files.length ? `${(await repoView(git)).url}/blob/${s.review?.sha}/` : '';
  const rows = tasks.split('\n').map((l) => l.replace(/^- \[.\] /, ''));
  const unverified = [
    ...b.ui.map((ac) => `${ac} (reviewer cite only)`),
    ...s.findings.filter((f) => f.status === 'waived').map((f) => `${f.id} waived: ${f.title}`),
  ];
  return [
    text,
    '\n| AC | Evidence |\n|---|---|',
    ...b.ac.map((ac) => `| ${ac} | ${rows.filter((l) => l.includes(`[${ac}]`)).join('; ')} |`),
    '',
    ...files.map((f) => `- [${f}](${blob}${f})`),
    ...(s.review ? [`- review round ${s.review.round}, attested: ${s.review.attested}`] : []),
    `\nUnverified: ${unverified.join('; ') || 'none'}`,
    ...s.findings
      .filter((f) => f.status === 'withdrawn' || (f.status === 'open' && f.sev === 'minor'))
      .map((f) => `- ${f.id} ${f.status === 'open' ? f.sev : f.status}: ${f.title} (${f.cite})`),
    config.tracker.kind === 'github' ? `\nCloses #${s.key.slice(2)}` : '',
  ].join('\n');
}
const landed = (doc: Document, more = {}) => ({
  data: { ...view(doc), ...more },
  next: { cmd: `adlc env down ${doc.meta.key} --rm`, why: 'Landed; the branch is kept' },
});
type Pr = NonNullable<Awaited<ReturnType<typeof openPr>>>;
/** DESIGN §9 steps 4 to 7 on the live PR: pinned head, one CI read, human stop or merge. */
async function finish(git: Git, config: Config, doc: Document, pr: Pr, human: boolean) {
  const { key, human: stops } = doc.meta;
  requireThat(
    pr.headRefOid === (await git.tip(`origin/adlc/${key}`)) &&
      (await verified(git, doc, pr.headRefOid)),
    'land.head-moved',
    'The PR head is not the verified published tip',
    narrow(key, 'PR head changed after verify'),
  );
  const ci = await ciRead(git, pr.number, config.land.ci);
  requireThat(!ci.failed, 'land.ci-failed', 'Required checks failed', narrow(key, 'CI failed'));
  const watch = `${ci.watch} && adlc land ${key}`;
  requireThat(ci.passed, 'land.ci-pending', 'Required checks have not passed yet', watch);
  if (!human && stops.includes('merge'))
    throw new Refusal(4, 'land.merge', `PR #${pr.number} awaits a human`, `adlc approve ${key}`);
  if (!human) await protection(git, true);
  const merge = ['pr', 'merge', String(pr.number), `--${config.land.method}`];
  sent(await gh(git, [...merge, '--match-head-commit', pr.headRefOid]));
  return landed(doc, { pr: pr.number, merged: pr.headRefOid });
}
async function land(git: Git, config: Config, doc: Document, input: unknown) {
  const s = doc.meta,
    key = s.key,
    ref = `adlc/${key}`,
    tracker = createTracker(git, config),
    change = s.ticket.kind === 'change',
    cwd = await git.worktree(ref);
  if (await tracker.done(key)) return landed(doc);
  requireThat(
    s.stage === 'land' && cwd === git.root,
    'land.stage',
    'Run land at the land stage, from the session worktree',
    s.stage === 'land' && cwd ? `cd "${cwd}"` : next(doc).cmd,
  );
  await integrity(git, config, doc, tracker);
  requireThat(s.state === 'running', 'human.wait', 'Session is not running', next(doc).cmd, 4);
  const open = change ? await openPr(git, key) : null;
  if (open) return finish(git, config, doc, open, false);
  // Steps 1 to 3 run only while no PR is open; from the PR on, nothing is written to the branch.
  const clean = await git.clean();
  requireThat(
    clean && (await verified(git, doc, 'HEAD')),
    'land.verify',
    'Land needs a clean tree and a verify gate that holds at HEAD',
    clean ? narrow(key, 'Verify again before land') : 'git status',
  );
  await verifyGate({ git, config, doc, input: null }, reviewGates.verify!);
  if (!change) {
    const text = input === '-' ? (await proc.stdin()).trim() : '';
    if (!/\S:\d+|https?:\/\//.test(text) || /^#{1,6}(?:\s|$)/m.test(text))
      throw new Refusal(
        2,
        'land.result',
        'Result needs claims with cites and no headings, on stdin',
        `adlc land ${key} --input -`,
        'Login attempts are not rate limited: src/auth/login.ts:40',
      );
    doc.body = putSection(doc.body, 'Result', text);
    s.state = 'done';
    await writeSession(git, doc);
    return landed(doc);
  }
  const { text: tasks } = await taskFile(git, config, doc);
  if (config.land.archive.length && (await git.files('HEAD', `openspec/changes/${key}/`)).length) {
    const r = await proc(command(config.land.archive, key, git.root), { cwd: git.root });
    requireThat(r.code === 0, 'land.archive', r.stderr.trim() || 'Archive failed', 'git status');
  }
  await git.exec(['rm', '-r', '-q', '--ignore-unmatch', `.adlc/evidence/${key}`]);
  await git.exec(['add', '-A']);
  const staged = await git.exec(['diff', '--cached', '--no-renames', '--name-only', '-z']);
  requireThat(
    !product(staged.split('\0').filter(Boolean)).length,
    'land.archive-scope',
    'The archive may change only openspec/ and .adlc/evidence/',
    'git status',
  );
  const message = `adlc: land ${key}\n\nAdlc-Key: ${key}\nAdlc-Epoch: ${s.claim.epoch}\nAdlc-By: cli\n`;
  if (staged) await git.exec(['commit', '-q', '-F', '-'], { input: message });
  const base = (await git.tip(`origin/${git.branch}`))!,
    before = (await git.tip('HEAD'))!;
  // Never rebase published history: a moved base is merged in, a conflict goes back to build.
  const merged =
    (await git.ancestor(base, before)) ||
    (await git.run(['merge', '--no-edit', `origin/${git.branch}`])).code === 0;
  if (!merged) await git.exec(['merge', '--abort']);
  const tip = (await git.tip('HEAD'))!;
  git.refs.set(ref, tip);
  doc.tip = tip;
  if (!merged || product(await git.diff(before, tip, true)).length) {
    back(doc, merged ? 'verify' : 'build');
    if (merged) s.base.sha = base;
    await writeSession(git, doc);
    throw new Refusal(
      3,
      merged ? 'land.base-moved' : 'land.conflict',
      merged ? 'The base merge changed product paths' : `Conflict with ${git.branch}`,
      `adlc next ${key}`,
    );
  }
  await protection(git, false);
  if (s.base.sha !== base || tip !== (await git.tip(`origin/${ref}`))) {
    s.base.sha = base;
    await writeSession(git, doc);
  }
  const metric = brief(section(doc.body, 'Brief')).measure?.split('/')[0]!.trim();
  if (metric) {
    const followUp = { title: `check: ${metric}`, kind: 'evidence', blocked_by: [key] };
    await tracker.write(null, followUp, undefined, `adlc:${key}#measure`);
  }
  const create = ['pr', 'create', '--base', git.branch, '--head', ref, '--body-file', '-'],
    title = `${(await tracker.get(key)).title} (${key})`;
  sent(await gh(git, [...create, '--title', title], await prBody(git, config, doc, tasks ?? '')));
  const pr = await openPr(git, key);
  requireThat(pr, 'land.pr', 'The new PR is not readable yet', `adlc land ${key}`, 7);
  return finish(git, config, doc, pr, false);
}

export const commands: Command<Git, Config, Document>[] = [
  {
    name: 'land',
    synopsis: 'key [--input -]',
    purpose: 'Integrate, open the PR, read CI once, then merge or stop for the human',
    key: 'required',
    session: 'holder',
    args: { input: { type: 'string' } },
    run: ({ git, config, doc, values }) => land(git, config, doc, values.input),
  },
];
// `advance` sends land to its command; this entry tells `next` and `status` the stage is built.
export const gates: Record<string, Gate> = { land: () => Promise.resolve() };
export const approvals: ApprovalRule[] = [
  {
    /** The derived merge stop: approve merges the live PR head; `--no` closes it and regresses. */
    async external({ git, config, doc, messages, no }) {
      const { key, stage, wait, ticket } = doc.meta;
      const pr = stage === 'land' && !wait && ticket.kind === 'change' && (await openPr(git, key));
      if (!pr) return undefined;
      if (!no) return finish(git, config, doc, pr, true);
      const again = `adlc approve ${key} --no --input -`;
      requireThat(messages.length, 'approve.no-answer', '--no needs an answer', again, 2);
      sent(await gh(git, ['pr', 'close', String(pr.number)]));
      const refuse = (d: Document) => (recordAnswers(d, messages, true), back(d, 'build'));
      const out = await pushFirst(git, key, refuse, true);
      return { data: view(out), next: next(out), code: out.meta.wait ? 4 : 0 };
    },
  },
];
export const approveArgs: import('node:util').ParseArgsConfig['options'] = {};

const closers = ['regress', 'drop'],
  writers = ['advance', 'proof', 'review', 'wait', 'handoff', 'take', ...closers];
export const beforeCommands: CommandGuard<Git, Config>[] = [
  /** No writes after the PR exists: regress and drop close it first, other writers refuse. */
  async ({ git, key, command }) => {
    if (!key || !writers.includes(command)) return;
    const doc = await loadSession(git, key, `origin/adlc/${key}`).catch(() => null);
    if (doc?.meta.stage !== 'land' || doc.meta.ticket.kind !== 'change') return;
    const pr = await openPr(git, key).catch(() => null);
    if (pr && closers.includes(command)) sent(await gh(git, ['pr', 'close', String(pr.number)]));
    else if (pr) {
      const why = `PR #${pr.number} is open: adlc/${key} takes no more writes`;
      throw new Refusal(3, 'land.pr-open', why, `adlc land ${key}`);
    }
  },
];

// Doctor 15 (branch protection), 17 (PR workflow), then the `--ci` session checks of DESIGN §9.
// Each resolves (a string is a warning) or throws: code 7 is `unknown`, else a gap; `cmd` fixes it.
export const doctorChecks: DoctorCheck<Git, Config>[] = [
  async (git, config) => {
    await protection(git, !config.human.includes('merge'));
    const kept = !(await repoView(git)).deleteBranchOnMerge;
    return kept ? undefined : 'GitHub deletes merged branches: adlc/<key> is the attempt log';
  },
  async (git, config) => {
    const dir = join(git.root, '.github/workflows'),
      names = await readdir(dir).catch(() => []),
      read = async (name: string) => parse(await readFile(join(dir, name), 'utf8')),
      flows = await Promise.all(names.map(read)),
      jobs = config.land.ci === 'required' ? [] : config.land.ci,
      template = fileURLToPath(new URL('../templates/ci.yml', import.meta.url));
    const witness = (flow: { on?: unknown; jobs?: unknown } | null) =>
      /pull_request/.test(JSON.stringify(flow?.on)) &&
      /doctor --ci/.test(JSON.stringify(flow?.jobs));
    requireThat(
      flows.some(witness) && jobs.every((name) => flows.some((flow) => flow?.jobs?.[name])),
      'doctor.pr-workflow',
      'No pull_request workflow runs `adlc doctor --ci` and the land.ci jobs',
      `node -e "fs.cpSync('${template.replaceAll('\\', '/')}', '.github/workflows/adlc.yml')"`,
    );
  },
  async (git, config) => {
    const labels = (process.env.ADLC_PR_LABELS ?? '').split(','),
      base = `origin/${git.branch}`,
      head = (await git.tip('HEAD'))!,
      paths = await git.diff(base, head);
    const must = (ok: unknown, id: string, msg: string) =>
      requireThat(ok, id, msg, `git diff --no-renames ${base}...HEAD`);
    const guarded = {
      'adlc-config': paths.includes('adlc.yaml'),
      'adlc-protected': paths.some((p) => inScope(p, config.protect.paths)),
    };
    for (const [label, touched] of Object.entries(guarded))
      must(!touched || labels.includes(label), 'ci.label', `The change needs the ${label} label`);
    for (const path of paths.filter((p) => /^\.adlc\/sessions\/t-[1-9]\d*\.md$/.test(p))) {
      const doc = await loadSession(git, path.slice(15, -3), head),
        s = doc.meta,
        text = section(doc.body, 'Brief'),
        by = ['log', '-1', `-S${s.brief_hash}`, '--format=%(trailers:key=Adlc-By,valueonly)'];
      must(s.brief_hash === hash(text), 'ci.brief-hash', 'The Brief differs from its approval');
      must(
        (await git.exec([...by, head, '--', path])).trim() === 'human',
        'ci.approval',
        'brief_hash was not written by a human approval',
      );
      must(
        stages.slice(0, 6).every((stage) => s.gates[stage]) && !blocking(doc),
        'ci.gates',
        'Gates office-hours to verify need a record and no open blocker or major',
      );
      const cites = cited(doc),
        shown = s.review ? await git.files(s.review.sha, `.adlc/evidence/${s.key}/`) : [];
      must(
        (!brief(text).ui.length || cites.length) && cites.every((c) => shown.includes(c)),
        'ci.ui-cite',
        '[ui] evidence cites must resolve at review.sha',
      );
    }
  },
];
