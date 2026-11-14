import { refuse, refusal, Refusal } from './contracts.js';

import policy from '../templates/approval.json' with { type: 'json' };
import { dirname } from 'node:path';
import { down } from './env.js';
import { fileURLToPath } from 'node:url';
import { parseDocument } from 'yaml';
import * as C from './contracts.js';

import type { Command, CommandGuard, DoctorCheck, ProblemId } from './contracts.js';
import { type Config, command, template } from './config.js';

import { type Git, commitMessage, repository } from './git.js';

import { approval, authorize, baseHistory, confirmApproval } from './approval.js';
import { proc } from './proc.js';
import { blocking, hash, loadSession, sessionPath, pushFirst } from './session.js';
import { recordAnswers, view, writeSession } from './session.js';
import type { ApprovalRule, Document } from './session.js';
import { integrity, landing, next, regressTo, verifyGate } from './stages.js';
import { gates as reviewGates } from './review.js';
import { taskFile, unchanged, verifyProofs, runProof } from './proof.js';
import { createTracker } from './tracker/index.js';
import * as github from './tracker/github.js';

const { gh, sent, openPr } = github;
const again = (key: string) => `adlc land ${key}`;
const narrow = (key: string, why: string) => C.regressCmd(key, 'build', why);
async function verified(git: Git, config: Config, doc: Document, head: string) {
  if (!doc.meta.gates.verify || !doc.meta.review) return false;
  const tasks = template(config.plan.tasks, doc.meta.key, git.root);
  for (const sha of [doc.meta.gates.verify.sha, doc.meta.review.sha])
    if (!(await unchanged(git, sha, tasks, head))) return false;
  return !blocking(doc.meta);
}
type Job = { name?: string; steps?: { run?: string }[] } | null;
async function witness(git: Git, config: Config, code = 3) {
  const ref = `origin/${git.branch}`,
    template = fileURLToPath(new URL('../templates/ci.yml', import.meta.url)),
    doctors: string[] = [],
    onPr: string[] = [];
  for (const path of await git.files(ref, '.github/workflows/')) {
    const flow = parseDocument((await git.show(ref, path)) ?? '').toJS() ?? {},
      on = [flow.on].flat().flatMap((e) => (typeof e === 'string' ? e : Object.keys(e ?? {})));
    const trusted =
      config.human.unsigned ||
      (path === policy.workflow && flow.on?.pull_request_target?.types?.includes('edited'));
    for (const [id, job] of Object.entries<Job>(flow.jobs ?? {})) {
      if (on.some((event) => /^pull_request(_target)?$/.test(event))) onPr.push(job?.name ?? id);
      const doctor = trusted && job?.steps?.some((step) => step.run?.includes('doctor --ci'));
      if (doctor && on.includes('pull_request_target') && C.inScope(path, config.protect.paths))
        doctors.push(job?.name ?? id);
    }
  }
  const why = `${ref} needs a pull_request_target workflow under protect.paths that runs adlc doctor --ci, and the land.ci jobs: merge the template`;
  const named = config.land.ci === 'required' ? [] : config.land.ci;
  const fix = `node -e "fs.cpSync('${template.replaceAll('\\', '/')}', '.github/workflows/adlc.yml')"`;
  if (!doctors.length || !named.every((name) => onPr.includes(name)))
    throw refusal('doctor.pr-workflow', fix, why, code);
  return doctors;
}
async function prBody(git: Git, doc: Document, tasks: string, closing = '') {
  const s = doc.meta,
    text = C.section(doc.body, 'Brief'),
    b = C.brief(text),
    seen = s.review?.ac_confirmed ?? [],
    blob = seen.length ? `${(await github.repoView(git)).url}/blob/${s.review!.sha}/` : '',
    link = (cite: string) =>
      cite.startsWith('.adlc/evidence/') ? `[${cite}](${blob}${cite})` : cite,
    rows = tasks.split('\n').map((l) => l.replace(/^- \[.\] /, ''));
  const witnesses = (ac: string) => [
    ...rows.filter((l) => l.includes(`[${ac}]`)),
    ...seen.filter((p) => p.ac === ac).map((p) => link(p.cite)),
  ];
  const unverified = [
    ...b.ui.map((ac) => `${ac} (reviewer cite only)`),
    ...s.findings.filter((f) => f.status === 'waived').map((f) => `${f.id} waived: ${f.title}`),
  ];
  return [
    text,
    '\n| AC | Evidence |\n|---|---|',
    ...b.ac.map((ac) => `| ${ac} | ${witnesses(ac).join('; ')} |`),
    ...(s.review ? [`\n- review round ${s.review.round}, attested: ${s.review.attested}`] : []),
    `\nUnverified: ${unverified.join('; ') || 'none'}`,
    ...s.findings
      .filter((f) => f.status === 'withdrawn' || (f.status === 'open' && f.sev === 'minor'))
      .map((f) => `- ${f.id} ${f.status === 'open' ? f.sev : f.status}: ${f.title} (${f.cite})`),
    closing && `\n${closing}`,
  ].join('\n');
}
const landed = (doc: Document, more = {}) => ({
  data: { ...view(doc), ...more },
  next: { cmd: `adlc env down ${doc.meta.key} --rm`, why: 'Landed; the branch is kept' },
});
type Pr = NonNullable<Awaited<ReturnType<typeof openPr>>>;
async function integrated(git: Git, config: Config, doc: Document, pr: Pr) {
  const tracker = createTracker(git, config),
    { text } = await taskFile(git, config, doc);
  return (
    (await git.ancestor((await git.tip(`origin/${git.branch}`))!, pr.headRefOid)) &&
    pr.body === (await prBody(git, doc, text ?? '', tracker.closing?.(doc.meta.key)))
  );
}
async function finish(git: Git, config: Config, doc: Document, pr: Pr, human: boolean) {
  if (human) await baseHistory(git);
  const { key } = doc.meta,
    head = pr.headRefOid;
  const pinned =
    head === (await git.tip(`origin/adlc/${key}`)) && (await verified(git, config, doc, head));
  refuse(pinned, 'land.head-moved', narrow(key, 'PR head changed after verify'));
  const close = `gh pr close ${pr.number} && adlc land ${key}`;
  refuse(await integrated(git, config, doc, pr), 'land.pr-open', close, String(pr.number));
  await approval(git, config, doc, head, 'brief');
  if (human) await approval(git, config, doc, head, 'merge', 'sign');
  else
    await approval(git, config, doc, head, 'merge').catch((e) => {
      if (e.id === 'ci.approval')
        throw refusal('land.merge', `adlc approve ${key}`, String(pr.number));
      throw e;
    });
  if (!human || !config.human.unsigned) await protection(git, config, 8);
  const ci = await github.ciRead(git, pr.number, config.land.ci, again(key)),
    repair = ci.state === 'failed' && (!human || config.human.unsigned),
    cmd = repair ? narrow(key, 'CI failed') : ci.wait + again(key);
  if (ci.state !== 'passed') throw refusal(`land.ci-${ci.state}` as ProblemId, cmd, ci.state);
  if (
    config.human.unsigned &&
    !human &&
    [...config.human.gates, ...doc.meta.human].includes('merge')
  )
    throw refusal('land.merge', `adlc approve ${key}`, String(pr.number));
  const merge = ['pr', 'merge', String(pr.number), `--${config.land.method}`];
  sent(await gh(git, [...merge, '--match-head-commit', head]), again(key));
  return landed(doc, { pr: pr.number, merged: head });
}
async function protection(git: Git, config: Config, code?: number, audit = false) {
  const contexts = await github.required(git),
    unattended = !config.human.unsigned || !config.human.gates.includes('merge');
  if (!unattended && !audit) return;
  const jobs = await witness(git, config, code);
  await github.directPush(git, contexts, jobs);
  if (unattended) await github.unattended(git, contexts, jobs, config.human.unsigned);
}
const required = (git: Git) =>
  github.required(git).catch((e: Refusal) => {
    if (e.id !== 'gh.not-hosted') throw e;
    refuse(!C.isAgent(), 'land.agent-merge', 'adlc status --human', git.branch);
    return refusal(e.id, `git push origin HEAD:${git.branch}`);
  });
async function land(git: Git, config: Config, doc: Document, input: unknown) {
  const s = doc.meta,
    key = s.key,
    ref = `adlc/${key}`,
    tracker = createTracker(git, config),
    cwd = await git.worktree(ref),
    done = await tracker.done(key);
  await baseHistory(git);
  await approval(git, config, doc, doc.tip!, 'human');
  if (done) {
    const base = `origin/${git.branch}`;
    if (C.isAgent() && (await git.show(base, sessionPath(key)))) await required(git);
    refuse(
      s.ticket.kind === 'evidence' || (await verified(git, config, doc, doc.tip!)),
      'land.verify',
      `adlc review ${key} --stage code --input -`,
    );
    s.state = 'done';
    return landed(doc);
  }
  const here = s.stage === 'land' && cwd;
  refuse(here && cwd === git.root, 'land.stage', here ? `cd "${cwd}"` : next(doc).cmd);
  await integrity(git, config, doc, tracker);
  refuse(s.state === 'running', 'human.wait', next(doc).cmd, 'Session is not running');
  const open = landing(doc) ? await openPr(git, key, again(key)) : null,
    count = async (at: string, dir: string) => (await git.files(at, `${dir}/${key}/`)).length,
    archive = async (at: string) =>
      config.land.archive.length && (await count(at, 'openspec/changes')),
    tip = `origin/${ref}`;
  const left =
    open &&
    ((await archive(tip)) ||
      (await count(tip, '.adlc/evidence')) ||
      !(await integrated(git, config, doc, open)));
  if (open && !left) return finish(git, config, doc, open, false);
  if (open) sent(await gh(git, ['pr', 'close', String(open.number)]), again(key));
  const clean = await git.clean();
  const reverify = clean ? `adlc review ${key} --stage code --input -` : 'git status';
  refuse(clean && (await verified(git, config, doc, 'HEAD')), 'land.verify', reverify);
  await verifyGate({ git, config, doc, input: null }, reviewGates.verify!);
  if (!landing(doc)) {
    const text = input === '-' ? (await proc.stdin()).trim() : '',
      example = 'Login attempts are not rate limited: src/auth/login.ts:40',
      why = 'Result needs claims with cites and no headings, on stdin';
    if (!/\S:\d+|https?:\/\//.test(text) || C.hasHeading(text))
      throw refusal('land.result', `adlc land ${key} --input -`, why, example);
    doc.body = C.putSection(doc.body, 'Result', text);
    s.state = 'done';
    await writeSession(git, doc);
    return landed(doc);
  }
  const boundary = await required(git);
  const { text: tasks } = await taskFile(git, config, doc),
    title = `${(await tracker.get(key)).title} (${key})`;
  if (await archive('HEAD')) {
    const r = await proc(command(config.land.archive, key, git.root), { cwd: git.root });
    refuse(r.code === 0, 'land.archive', 'git status', r.stderr.trim() || 'Archive failed');
  }
  await git.exec(['rm', '-r', '-q', '--ignore-unmatch', `.adlc/evidence/${key}`]);
  await git.exec(['add', '-A']);
  const staged = await git.exec(['diff', '--cached', '--no-renames', '--name-only', '-z']),
    outside = C.product(staged.split('\0').filter(Boolean)).length,
    scope = 'The archive may change only openspec/ and .adlc/evidence/';
  refuse(!outside, 'land.archive-scope', 'git status', scope);
  if (staged)
    await git.exec(['commit', '-q', '-F', '-'], { input: commitMessage(key, s.claim.epoch) });
  const base = (await git.tip(`origin/${git.branch}`))!,
    before = (await git.tip('HEAD'))!;
  const merged =
    (await git.ancestor(base, before)) ||
    (await git.run(['merge', '--no-edit', `origin/${git.branch}`])).code === 0;
  if (!merged) await git.exec(['merge', '--abort']);
  const head = (await git.tip('HEAD'))!;
  git.refs.set(ref, head);
  doc.tip = head;
  if (!merged || C.product(await git.diff(before, head, true)).length) {
    const [stage, kind, id, why] = merged
      ? ([5, 'base', 'land.base-moved', 'The base merge changed product paths'] as const)
      : ([4, 'narrow', 'land.conflict', `Conflict with ${git.branch}`] as const);
    regressTo(doc, stage, kind, why);
    if (merged) s.base.sha = base;
    await writeSession(git, doc);
    throw refusal(id as ProblemId, `adlc next ${key}`, why);
  }
  if (s.base.sha !== base || head !== (await git.tip(tip))) {
    s.base.sha = base;
    await writeSession(git, doc);
  }
  await verifyProofs(git, config, doc);
  if (boundary instanceof Refusal) {
    const checks = await runProof(git, config, doc, []);
    refuse(
      !checks.failed && !checks.diagnostic && !s.wait,
      'proof.stale',
      checks.next.cmd,
      checks.next.why,
    );
    const before = (await git.tip('HEAD'))!,
      tree = await git.exec(['rev-parse', 'HEAD^{tree}']),
      merge = await git.exec(['commit-tree', tree, '-p', base, '-p', before], { input: title });
    await confirmApproval(git, doc, merge);
    await approval(git, config, doc, merge, 'merge', 'sign');
    await git.adopt(ref, merge, before);
    if (!(await git.accepted(merge, git.branch))) throw boundary;
    s.state = 'done';
    return landed(doc);
  }
  const metric = C.brief(C.section(doc.body, 'Brief')).measure?.split('/')[0]!.trim();
  if (metric) {
    const followUp = { title: `check: ${metric}`, kind: 'evidence', blocked_by: [key] };
    await tracker.write(null, followUp, undefined, `adlc:${key}#measure`);
  }
  const create = ['pr', 'create', '--base', git.branch, '--head', ref, '--body-file', '-'],
    body = await prBody(git, doc, tasks ?? '', tracker.closing?.(key));
  sent(await gh(git, [...create, '--title', title], body), again(key));
  const pr = await openPr(git, key, again(key));
  refuse(pr, 'land.pr', again(key));
  return finish(git, config, doc, pr, false);
}

export const commands: Command<Git, Config, Document>[] = [
  {
    ...policy.land,
    key: 'required',
    session: 'holder',
    args: { input: { type: 'string' }, rm: { type: 'boolean' } },
    async run({ git, config, doc, values }) {
      const result = await land(git, config, doc, values.input);
      if (!values.rm) return result;
      process.chdir(dirname(git.common));
      await down(await repository(dirname(git.common)), config, doc.meta.key, true, false);
      return {
        ...result,
        next: { cmd: 'adlc status --ready', why: 'Worktree removed; branch kept' },
      };
    },
  },
  {
    ...policy.update,
    key: 'required',
    session: 'holder',
    async run({ git, doc }) {
      refuse(!C.terminal(doc.meta), 'session.terminal', next(doc).cmd);
      const s = doc.meta,
        ref = `adlc/${s.key}`,
        up = `origin/${s.base.branch}`,
        cwd = await git.worktree(ref);
      refuse(s.stage !== 'land', 'update.land', `adlc land ${s.key}`);
      refuse(cwd, 'env.no-worktree', `adlc take ${s.key}`);
      refuse(await git.clean(cwd), 'sync.dirty', `git -C "${cwd}" status`);
      const base = (await git.tip(up))!,
        merge = await git.run(['merge', '--no-edit', up], { cwd });
      if (merge.code) await git.run(['merge', '--abort'], { cwd });
      const why = `${up}; resolve and commit it, then adlc update ${s.key}`;
      refuse(!merge.code, 'land.conflict', `git -C "${cwd}" merge ${up}`, why);
      git.refs.set(ref, (doc.tip = await git.exec(['rev-parse', 'HEAD'], { cwd })));
      s.base.sha = base; // proof stamps and the scope diff now count from the merged base
      await writeSession(git, doc);
      const cmd = `adlc ${C.stages.indexOf(s.stage) >= 4 ? 'proof' : 'next'} ${s.key}`;
      return { data: view(doc), next: s.wait ? next(doc) : { cmd, why: `Merged ${up}` } };
    },
  },
];
export async function leave(git: Git, doc: Document) {
  if (!landing(doc)) return;
  for (const pr of await github.openPrs(git, doc.meta.key, `adlc next ${doc.meta.key}`))
    sent(await gh(git, ['pr', 'close', String(pr.number)]));
}
export const approvals: ApprovalRule[] = [
  {
    async external({ git, config, doc, messages, no }) {
      const key = doc.meta.key,
        live = landing(doc) && !doc.meta.wait,
        pr = live && (await openPr(git, key, `adlc approve ${key}`));
      if (!pr) return undefined;
      if (!no)
        return (
          await confirmApproval(git, doc),
          await integrity(git, config, doc),
          finish(git, config, doc, pr, true)
        );
      const cmd = `adlc approve ${key} --no -m "Answer"`;
      refuse(messages.length, 'approve.no-answer', cmd);
      const reject = async (d: Document) => {
        await leave(git, d);
        recordAnswers(d, messages, true);
        regressTo(d, 4, 'narrow', 'The human refused the merge');
      };
      const out = await pushFirst(git, key, reject, true, authorize(git, config, true));
      return { data: view(out), next: next(out), code: out.meta.wait ? 4 : 0 };
    },
  },
];

const writers = ['advance', 'proof', 'review', 'wait', 'handoff', 'take'];
export const beforeCommands: CommandGuard<Git, Config>[] = [
  async ({ git, key, command }) => {
    if (!key || !writers.includes(command)) return;
    const doc = await loadSession(git, key, `origin/adlc/${key}`).catch(() => null),
      pr = doc && landing(doc) && (await openPr(git, key, `adlc next ${key}`));
    if (!pr) return;
    const cmd = command === 'take' ? `gh pr close ${pr.number}` : again(key);
    throw refusal('land.pr-open', cmd, String(pr.number));
  },
];

export const doctorChecks: Record<'local' | 'ci', DoctorCheck<Git, Config>[]> = {
  local: [
    async (git, config) => {
      const repo = await github.repoView(git).catch((e) => {
        if (e.id === 'gh.not-hosted') return null;
        throw refusal('land.protection-unreadable', e.cmd, e.message);
      });
      if (!repo) return 'enforcement is local only';
      await protection(git, config, undefined, true);
      return repo.deleteBranchOnMerge ? policy.deletedBranch : undefined;
    },
  ],
  ci: [
    async (git, config) => {
      const approvedBase = await baseHistory(git);
      const base = `origin/${git.branch}`,
        head = (await git.tip('HEAD'))!,
        paths = await git.diff(base, head),
        present = await git.files(head, '.adlc/sessions/');
      const must = (ok: unknown, id: ProblemId, detail?: string) =>
        refuse(ok, id, `git diff --no-renames ${base}...HEAD`, detail);
      must(await git.ancestor((await git.tip(base))!, head), 'ci.approval');
      const docs = await Promise.all(
        paths
          .filter((p) => /^\.adlc\/sessions\/t-[1-9]\d*\.md$/.test(p) && present.includes(p))
          .map((path) => loadSession(git, path.slice(15, -3), head)),
      );
      for (const doc of docs) await approval(git, config, doc, head, 'human');
      if (head !== (await git.tip(base)) || !approvedBase)
        await approval(git, config, docs.at(-1) ?? null, head, 'merge');
      for (const doc of docs) {
        const s = doc.meta,
          text = C.section(doc.body, 'Brief'),
          recorded = C.stages.slice(0, 6).every((stage) => s.gates[stage]),
          shown = s.review ? await git.files(s.review.sha, `.adlc/evidence/${s.key}/`) : [],
          seen = (ac: string) =>
            s.review?.ac_confirmed?.some((p) => p.ac === ac && shown.includes(p.cite));
        must(s.brief_hash === hash(text), 'ci.brief-hash');
        await approval(git, config, doc, head, 'brief');
        must(recorded && (await verified(git, config, doc, head)), 'ci.gates');
        must(C.brief(text).ui.every(seen), 'ci.ui-cite');
      }
    },
  ],
};
