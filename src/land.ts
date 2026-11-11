// Land (DESIGN §9). The invariant every path here holds: the merged commit is exactly the
// reviewed and verified head, merged into the intended base, with required CI green on that
// exact head, and nothing is written to the session branch once the PR exists.
import { fileURLToPath } from 'node:url';
import { parseDocument } from 'yaml';
import {
  brief,
  hasHeading,
  inScope,
  product,
  putSection,
  section,
  stages,
  refuse,
  refusal,
  Refusal,
} from './contracts.js';
import type { Command, CommandGuard, DoctorCheck, ProblemId } from './contracts.js';
import { command, type Config } from './config.js';
import { commitMessage, type Git } from './git.js';
import { proc } from './proc.js';
import {
  blocking,
  hash,
  loadSession,
  pushFirst,
  recordAnswers,
  view,
  writeSession,
} from './session.js';
import type { ApprovalRule, Document, Gate } from './session.js';
import { integrity, landing, next, regressTo, verifyGate } from './stages.js';
import { gates as reviewGates } from './review.js';
import { taskFile } from './proof.js';
import { createTracker } from './tracker/index.js';
import * as github from './tracker/github.js';

const { gh, sent, openPr } = github;
const again = (key: string) => `adlc land ${key}`;
const narrow = (key: string, why: string) =>
  `adlc regress ${key} build --kind narrow --reason "${why}"`;
/** The verify gate and the review it rests on hold at `head`: no product change since either. */
async function verified(git: Git, doc: Document, head: string) {
  const { gates, review } = doc.meta;
  for (const sha of [gates.verify?.sha, review?.sha])
    if (!sha || !(await git.tip(sha)) || product(await git.diff(sha, head, true)).length)
      return false;
  return !blocking(doc.meta);
}
type Job = { name?: string; steps?: { run?: string }[] } | null;
/**
 * The CI witness jobs as the base branch has them: `pull_request_target` runs the base's own
 * workflow file, so a PR cannot edit or remove what judges it; `protect.paths` guards the file.
 */
async function witness(git: Git, config: Config, code = 3) {
  const ref = `origin/${git.branch}`,
    template = fileURLToPath(new URL('../templates/ci.yml', import.meta.url)),
    doctors: string[] = [],
    onPr: string[] = [];
  for (const path of await git.files(ref, '.github/workflows/')) {
    const flow = parseDocument((await git.show(ref, path)) ?? '').toJS() ?? {},
      on = [flow.on].flat().flatMap((e) => (typeof e === 'string' ? e : Object.keys(e ?? {})));
    for (const [id, job] of Object.entries<Job>(flow.jobs ?? {})) {
      if (on.some((event) => /^pull_request(_target)?$/.test(event))) onPr.push(job?.name ?? id);
      const doctor = job?.steps?.some((step) => step.run?.includes('doctor --ci'));
      if (doctor && on.includes('pull_request_target') && inScope(path, config.protect.paths))
        doctors.push(job?.name ?? id);
    }
  }
  const why = `${ref} needs a pull_request_target workflow under protect.paths that runs adlc doctor --ci, and the land.ci jobs: merge the template`;
  const named = config.land.ci === 'required' ? [] : config.land.ci;
  const fix = `node -e "fs.cpSync('${template.replaceAll('\\', '/')}', '.github/workflows/adlc.yml')"`;
  // The caller's code: a doctor gap is exit 3, an agent merge without the witness is exit 8.
  if (!doctors.length || !named.every((name) => onPr.includes(name)))
    throw new Refusal(code, 'doctor.pr-workflow', why, fix);
  return doctors;
}
async function prBody(git: Git, doc: Document, tasks: string, closing = '') {
  const s = doc.meta,
    text = section(doc.body, 'Brief'),
    b = brief(text),
    seen = s.review?.ac_confirmed ?? [],
    blob = seen.length ? `${(await github.repoView(git)).url}/blob/${s.review!.sha}/` : '',
    link = (cite: string) =>
      cite.startsWith('.adlc/evidence/') ? `[${cite}](${blob}${cite})` : cite,
    rows = tasks.split('\n').map((l) => l.replace(/^- \[.\] /, ''));
  // Each AC shows its own witnesses: the tasks that name it and the reviewer's cite for it.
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
/** DESIGN §9 steps 4 to 7 on the live PR: pinned head, one CI read on it, human stop or merge. */
async function finish(git: Git, config: Config, doc: Document, pr: Pr, human: boolean) {
  const { key } = doc.meta,
    head = pr.headRefOid;
  refuse(
    head === (await git.tip(`origin/adlc/${key}`)) && (await verified(git, doc, head)),
    'land.head-moved',
    narrow(key, 'PR head changed after verify'),
  );
  const ci = await github.ciRead(git, pr.number, config.land.ci, again(key)),
    cmd = ci.state === 'failed' ? narrow(key, 'CI failed') : ci.wait + again(key);
  if (ci.state !== 'passed')
    throw new Refusal(3, `land.ci-${ci.state}`, `Required checks: ${ci.state}`, cmd);
  // The stop comes from the base config too: an edited session file cannot remove it.
  if (!human && [...config.human, ...doc.meta.human].includes('merge'))
    throw refusal('land.merge', `adlc approve ${key}`, String(pr.number));
  if (!human) await protection(git, config, 8);
  const merge = ['pr', 'merge', String(pr.number), `--${config.land.method}`];
  sent(await gh(git, [...merge, '--match-head-commit', head]), again(key));
  return landed(doc, { pr: pr.number, merged: head });
}
/** Step 3 and doctor 15: required checks; an agent merge also needs the witness and strict. */
async function protection(git: Git, config: Config, code?: number) {
  const contexts = await github.required(git);
  if (!config.human.includes('merge'))
    await github.unattended(git, contexts, await witness(git, config, code));
}
async function land(git: Git, config: Config, doc: Document, input: unknown) {
  const s = doc.meta,
    key = s.key,
    ref = `adlc/${key}`,
    tracker = createTracker(git, config),
    cwd = await git.worktree(ref);
  if (await tracker.done(key)) return landed(doc);
  refuse(
    s.stage === 'land' && cwd === git.root,
    'land.stage',
    s.stage === 'land' && cwd ? `cd "${cwd}"` : next(doc).cmd,
  );
  await integrity(git, config, doc, tracker);
  refuse(s.state === 'running', 'human.wait', next(doc).cmd, 'Session is not running');
  const open = landing(doc) ? await openPr(git, key, again(key)) : null,
    count = async (at: string, dir: string) => (await git.files(at, `${dir}/${key}/`)).length,
    archive = async (at: string) =>
      config.land.archive.length && (await count(at, 'openspec/changes')),
    tip = `origin/${ref}`;
  // Only a PR whose head went through steps 1 to 3 is finished: a leftover one is closed, redone.
  const left = open && ((await archive(tip)) || (await count(tip, '.adlc/evidence')));
  if (open && !left) return finish(git, config, doc, open, false);
  if (open) sent(await gh(git, ['pr', 'close', String(open.number)]), again(key));
  const clean = await git.clean();
  refuse(
    clean && (await verified(git, doc, 'HEAD')),
    'land.verify',
    clean ? narrow(key, 'Verify again before land') : 'git status',
  );
  await verifyGate({ git, config, doc, input: null }, reviewGates.verify!);
  if (!landing(doc)) {
    // An evidence ticket lands as its Result section: claims with cites, no PR.
    const text = input === '-' ? (await proc.stdin()).trim() : '',
      example = 'Login attempts are not rate limited: src/auth/login.ts:40',
      why = 'Result needs claims with cites and no headings, on stdin';
    if (!/\S:\d+|https?:\/\//.test(text) || hasHeading(text))
      throw refusal('land.result', `adlc land ${key} --input -`, why, example);
    doc.body = putSection(doc.body, 'Result', text);
    s.state = 'done';
    await writeSession(git, doc);
    return landed(doc);
  }
  const { text: tasks } = await taskFile(git, config, doc),
    title = `${(await tracker.get(key)).title} (${key})`;
  if (await archive('HEAD')) {
    const r = await proc(command(config.land.archive, key, git.root), { cwd: git.root });
    refuse(r.code === 0, 'land.archive', 'git status', r.stderr.trim() || 'Archive failed');
  }
  await git.exec(['rm', '-r', '-q', '--ignore-unmatch', `.adlc/evidence/${key}`]);
  await git.exec(['add', '-A']);
  const staged = await git.exec(['diff', '--cached', '--no-renames', '--name-only', '-z']),
    outside = product(staged.split('\0').filter(Boolean)).length,
    scope = 'The archive may change only openspec/ and .adlc/evidence/';
  refuse(!outside, 'land.archive-scope', 'git status', scope);
  if (staged)
    await git.exec(['commit', '-q', '-F', '-'], { input: commitMessage(key, s.claim.epoch) });
  const base = (await git.tip(`origin/${git.branch}`))!,
    before = (await git.tip('HEAD'))!;
  // Never rebase published history: a moved base is merged in, a conflict goes back to build.
  const merged =
    (await git.ancestor(base, before)) ||
    (await git.run(['merge', '--no-edit', `origin/${git.branch}`])).code === 0;
  if (!merged) await git.exec(['merge', '--abort']);
  const head = (await git.tip('HEAD'))!;
  git.refs.set(ref, head);
  doc.tip = head;
  if (!merged || product(await git.diff(before, head, true)).length) {
    const [stage, kind, id, why] = merged
      ? ([5, 'base', 'land.base-moved', 'The base merge changed product paths'] as const)
      : ([4, 'narrow', 'land.conflict', `Conflict with ${git.branch}`] as const);
    regressTo(doc, stage, kind, why);
    if (merged) s.base.sha = base;
    await writeSession(git, doc);
    throw new Refusal(3, id, why, `adlc next ${key}`);
  }
  await github.required(git);
  if (s.base.sha !== base || head !== (await git.tip(tip))) {
    s.base.sha = base;
    await writeSession(git, doc);
  }
  const metric = brief(section(doc.body, 'Brief')).measure?.split('/')[0]!.trim();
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
    name: 'land',
    help: 'Once a PR is open the branch is frozen. Repair: adlc regress key build --kind narrow --reason "Repair" closes it first. Human merge: adlc approve key. Exits: 0 landed; 1 bug; 2 input; 3 follow NEXT (CI or repair); 4 human stop; 5 conflict; 7 retry; 8 human-only. Full policy: adlc next key --card.',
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
/** Every way out of land closes the PR first, read strictly: with gh down nothing is written. */
export async function leave(git: Git, doc: Document) {
  if (!landing(doc)) return;
  for (const pr of await github.openPrs(git, doc.meta.key, `adlc next ${doc.meta.key}`))
    sent(await gh(git, ['pr', 'close', String(pr.number)]));
}
export const approvals: ApprovalRule[] = [
  {
    /** The derived merge stop: approve merges the live PR head; `--no` closes it and regresses. */
    async external({ git, config, doc, messages, no }) {
      const key = doc.meta.key,
        live = landing(doc) && !doc.meta.wait,
        pr = live && (await openPr(git, key, `adlc approve ${key}`));
      if (!pr) return undefined;
      // Drift is refused here too, without a write: approve must not merge past it.
      if (!no) return (await integrity(git, config, doc), finish(git, config, doc, pr, true));
      const cmd = `adlc approve ${key} --no --input -`;
      refuse(messages.length, 'approve.no-answer', cmd);
      const reject = async (d: Document) => {
        await leave(git, d);
        recordAnswers(d, messages, true);
        regressTo(d, 4, 'narrow', 'The human refused the merge');
      };
      const out = await pushFirst(git, key, reject, true);
      return { data: view(out), next: next(out), code: out.meta.wait ? 4 : 0 };
    },
  },
];

const writers = ['advance', 'proof', 'review', 'wait', 'handoff', 'take'];
export const beforeCommands: CommandGuard<Git, Config>[] = [
  /** No writes after the PR exists: these refuse before the session syncs (closers: `leave`). */
  async ({ git, key, command }) => {
    if (!key || !writers.includes(command)) return;
    const doc = await loadSession(git, key, `origin/adlc/${key}`).catch(() => null),
      pr = doc && landing(doc) && (await openPr(git, key, `adlc next ${key}`));
    // `take` is a human's: they merge, or refuse with `--no`, which closes the PR for repair.
    const cmd = command === 'take' ? `adlc approve ${key}` : again(key);
    if (pr) throw refusal('land.pr-open', cmd, String(pr.number));
  },
];

// A check resolves (a string is a warning) or throws: code 7 is `unknown`, else a gap; `cmd` fixes
// it. `local` is doctor 15 (protection) and 17 (witness); `ci` is the DESIGN §9 session check.
export const doctorChecks: Record<'local' | 'ci', DoctorCheck<Git, Config>[]> = {
  local: [
    async (git, config) => {
      await protection(git, config);
      const kept = !(await github.repoView(git)).deleteBranchOnMerge;
      return kept ? undefined : 'GitHub deletes merged branches: adlc/<key> is the attempt log';
    },
    async (git, config) => void (await witness(git, config)),
  ],
  ci: [
    async (git, config) => {
      const labels = (process.env.ADLC_PR_LABELS ?? '').split(','),
        base = `origin/${git.branch}`,
        head = (await git.tip('HEAD'))!,
        paths = await git.diff(base, head);
      const must = (ok: unknown, id: ProblemId, detail?: string) =>
        refuse(ok, id, `git diff --no-renames ${base}...HEAD`, detail);
      const guarded = {
        'adlc-config': paths.includes('adlc.yaml'),
        'adlc-protected': paths.some((p) => inScope(p, config.protect.paths)),
      };
      for (const [label, touched] of Object.entries(guarded))
        must(!touched || labels.includes(label), 'ci.label', label);
      for (const path of paths.filter((p) => /^\.adlc\/sessions\/t-[1-9]\d*\.md$/.test(p))) {
        const doc = await loadSession(git, path.slice(15, -3), head),
          s = doc.meta,
          text = section(doc.body, 'Brief'),
          by = ['log', '-1', `-S${s.brief_hash}`, '--format=%(trailers:key=Adlc-By,valueonly)'],
          author = (await git.exec([...by, head, '--', path])).trim(),
          recorded = stages.slice(0, 6).every((stage) => s.gates[stage]),
          shown = s.review ? await git.files(s.review.sha, `.adlc/evidence/${s.key}/`) : [],
          seen = (ac: string) =>
            s.review?.ac_confirmed?.some((p) => p.ac === ac && shown.includes(p.cite));
        must(s.brief_hash === hash(text), 'ci.brief-hash');
        must(author === 'human', 'ci.approval');
        must(recorded && (await verified(git, doc, head)), 'ci.gates');
        must(brief(text).ui.every(seen), 'ci.ui-cite');
      }
    },
  ],
};
