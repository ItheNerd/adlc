import { parse } from 'yaml';
import type { Command } from './contracts.js';
import { brief, cite, product, requireThat, section, stringFlag, Refusal } from './contracts.js';
import type { Git } from './git.js';
import type { Config } from './config.js';
import {
  now,
  readInput,
  reviewInput,
  validCite,
  writeSession,
  pushFirst,
  recordAnswers,
  view,
  type Document,
  type Gate,
  type ApprovalRule,
} from './session.js';

const open = (doc: Document) =>
  doc.meta.findings.some((f) => f.status === 'open' && f.sev !== 'minor');
const reviewCmd = (key: string, stage = 'code') =>
  `adlc review ${key} --stage ${stage === 'plan' ? stage : 'code'} --input -`;
const example =
  'findings: [{sev: major, axis: spec, title: Incorrect result, cite: "src/app.ts:1", impact: Wrong output}]\nclosed: []\nwithdrawn: []\nac_confirmed: [{ac: AC1, cite: "src/app.ts:1"}]';
const image = (key: string, path: string) =>
  path.startsWith(`.adlc/evidence/${key}/`) &&
  !path.split('/').includes('..') &&
  !path.includes('\\') &&
  /\.(png|jpe?g|webp|gif)$/i.test(path);
export const gates: Record<string, Gate> = {
  async verify({ git, config, doc }) {
    const s = doc.meta,
      cmd = reviewCmd(s.key),
      row = s.review;
    if (open(doc)) {
      s.stage = 'build';
      s.rounds.repair++;
      delete s.gates.verify;
      if (s.rounds.repair > s.rounds.cap) {
        s.state = 'awaiting-human';
        s.wait = { reason: 'stuck', q: ['Repair cap exceeded; provide guidance'], at: now() };
      }
      await writeSession(git, doc, true);
      throw new Refusal(
        s.wait ? 4 : 3,
        'review.repair',
        'Repair open blocker/major findings',
        s.wait ? `adlc approve ${s.key} -m "Repair guidance"` : `adlc next ${s.key} --card`,
      );
    }
    requireThat(
      row?.stage === 'code' && !product(await git.diff(row.sha, 'HEAD', true)).length,
      'review.stale',
      'Submit a fresh code review',
      cmd,
    );
    requireThat(
      config.roles.reviewer.attest === 'self' ||
        (row.attested === 'hook' && row.agent === 'adlc-reviewer'),
      'review.attestation',
      'Independent reviewer required',
      cmd,
    );
    for (const ac of brief(section(doc.body, 'Brief')).ui) {
      const proof = row.ac_confirmed?.find((p) => p.ac === ac);
      requireThat(
        proof && image(s.key, proof.cite) && (await git.files(row.sha)).includes(proof.cite),
        'review.ui',
        `${ac} needs a committed screenshot`,
        cmd,
      );
    }
  },
  async plan({ git, doc }) {
    if (!['m', 'l'].includes(brief(section(doc.body, 'Brief')).size)) return;
    const row = doc.meta.review;
    requireThat(
      row?.stage === 'plan' &&
        !(await git.diff(row.sha, 'HEAD', true)).filter((p) => !p.startsWith('.adlc/')).length &&
        !open(doc),
      'plan.review',
      'Submit a fresh passing cold read',
      reviewCmd(doc.meta.key, 'plan'),
    );
  },
};
export const commands: Command<Git, Config, Document>[] = [
  {
    name: 'review',
    synopsis: 'key --stage plan|code [--input -]',
    purpose: 'Submit independent findings and AC evidence',
    key: 'required',
    session: 'holder',
    args: { stage: { type: 'string' }, input: { type: 'string' }, attest: { type: 'string' } },
    async run({ git, config, doc, key, values }) {
      const stage = stringFlag(values, 'stage'),
        agent = stringFlag(values, 'attest'),
        cmd = reviewCmd(key, stage);
      const check = (ok: unknown, id: string, msg: string) => {
        if (!ok) throw new Refusal(2, `review.${id}`, msg, cmd, example);
      };
      check(stage === 'plan' || stage === 'code', 'stage', 'Use --stage plan or code');
      requireThat(
        doc.meta.state === 'running',
        'review.wait',
        'Resolve the human stop',
        `adlc approve ${key} --input -`,
        4,
      );
      const cwd = await git.worktree(`adlc/${key}`);
      requireThat(
        cwd === git.root,
        'review.cwd',
        'Run in the session worktree',
        cwd ? `cd "${cwd}"` : `adlc take ${key}`,
      );
      requireThat(
        await git.clean(),
        'review.dirty',
        'Commit product edits before review',
        'git add -A && git commit -m "Finish changes"',
      );
      requireThat(
        config.roles.reviewer.attest === 'self' || agent === 'adlc-reviewer',
        'review.attestation',
        'Dispatch adlc-reviewer for hook attestation',
        `adlc next ${key} --card`,
        8,
      );
      let input;
      try {
        input = reviewInput.parse(
          parse(await readInput(stringFlag(values, 'input') ?? '-', 'review', key)),
        );
      } catch (error) {
        throw new Refusal(2, 'review.input', (error as Error).message, cmd, example);
      }
      const s = doc.meta,
        head = (await git.tip('HEAD'))!,
        round = (s.review?.round ?? 0) + 1;
      const actions = [
        ...input.findings.flatMap((f) => (f.id ? [f.id] : [])),
        ...input.closed,
        ...input.withdrawn.map((f) => f.id),
      ];
      check(
        new Set(actions).size === actions.length,
        'duplicate',
        'Each existing ID needs exactly one action',
      );
      check(
        actions.every((id) => s.findings.some((f) => f.id === id && f.status === 'open')),
        'id',
        'Only prior open IDs may be addressed',
      );
      check(
        s.findings.filter((f) => f.status === 'open').every((f) => actions.includes(f.id)),
        'omitted',
        'Repeat, close or withdraw every open ID',
      );
      let n = Math.max(0, ...s.findings.map((f) => Number(f.id.slice(1))));
      for (const f of input.findings) {
        check(
          f.title.trim() && (f.sev === 'minor' || f.impact?.trim()),
          'impact',
          'Blocker/major needs impact; every finding needs a title',
        );
        check(await validCite(git, f.cite), 'cite', 'Finding cite must resolve');
        if (!f.id) s.findings.push({ ...f, id: `R${++n}`, sha: head, status: 'open', round });
      }
      for (const id of input.closed) {
        const f = s.findings.find((f) => f.id === id)!;
        check(
          (await git.diff(f.sha, head, true)).includes(cite(f.cite)?.path ?? ''),
          'unchanged',
          `${id} cited path has not changed`,
        );
        f.status = 'closed';
      }
      for (const w of input.withdrawn) {
        check(
          w.why.trim() && (await validCite(git, w.cite)),
          'withdraw',
          'Withdrawal needs why and a resolving cite',
        );
        const f = s.findings.find((f) => f.id === w.id)!;
        f.status = 'withdrawn';
        f.resolution = { why: w.why, cite: w.cite };
      }
      const evidence: string[] = [],
        b = brief(section(doc.body, 'Brief'));
      for (const p of input.ac_confirmed) {
        check(b.ac.includes(p.ac), 'ac', 'Unknown acceptance criterion');
        if (image(key, p.cite)) evidence.push(p.cite);
        else
          check(
            !b.ui.includes(p.ac) && (await validCite(git, p.cite)),
            'ui',
            'UI confirmation needs a screenshot under this session evidence directory',
          );
      }
      s.review = {
        round,
        sha: head,
        stage: stage as 'plan' | 'code',
        agent: agent ?? 'self',
        attested: agent === 'adlc-reviewer' ? 'hook' : 'self',
        at: now(),
        ac_confirmed: input.ac_confirmed,
      };
      if (stage === 'plan' && open(doc) && ++s.rounds.plan > s.rounds.cap) {
        s.state = 'awaiting-human';
        s.wait = { reason: 'stuck', q: ['Cold-read cap exceeded; provide guidance'], at: now() };
      }
      await writeSession(git, doc, true, evidence);
      return {
        data: view(doc),
        code: s.wait ? 4 : 0,
        next: {
          cmd: s.wait ? `adlc approve ${key} -m "Plan guidance"` : `adlc advance ${key}`,
          why: 'Evaluate the gate',
        },
      };
    },
  },
];
export const approvals: ApprovalRule[] = [
  {
    async external({ git, doc, values, messages, no }) {
      const id = stringFlag(values, 'waive');
      if (!id) return;
      const key = doc.meta.key;
      requireThat(
        !no && messages.length && messages.every((m) => m.trim()),
        'review.waiver',
        'Waiver needs -m explaining accepted risk',
        `adlc approve ${key} --waive ${id} -m "Accepted risk"`,
        2,
      );
      const updated = await pushFirst(
        git,
        key,
        (d) => {
          const f = d.meta.findings.find((f) => f.id === id && f.status === 'open');
          requireThat(f, 'review.id', 'No open finding with this ID', `adlc status ${key}`, 2);
          recordAnswers(d, messages, false);
          f.status = 'waived';
          f.resolution = {
            why: messages.join('; '),
            cite: [...section(d.body, 'Answers').matchAll(/^H\d+:/gm)].at(-1)![0].slice(0, -1),
          };
        },
        true,
      );
      return {
        data: view(updated),
        next: { cmd: `adlc next ${key}`, why: 'Accepted risk recorded; any human stop remains' },
      };
    },
  },
];
export const approveArgs: import('node:util').ParseArgsConfig['options'] = {
  waive: { type: 'string' },
};
