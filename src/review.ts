import { refuse, refusal, type Command, type ProblemId } from './contracts.js';
import { parse } from 'yaml';
import { authorize } from './approval.js';
import { z } from 'zod';
import * as C from './contracts.js';

import type { Git } from './git.js';
import { type Config, template } from './config.js';
import { unchanged } from './proof.js';
import * as session from './session.js';

const reviewCmd = (key: string, stage = 'code') =>
  `adlc review ${key} --stage ${stage === 'plan' ? stage : 'code'} --input -`;
const id = z.string().regex(/^R\d+$/);
export const reviewInput = z.strictObject({
  findings: z.array(
    session.sessionSchema.shape.findings.element
      .pick({ id: true, sev: true, axis: true, title: true, cite: true, impact: true, ac: true })
      .partial({ id: true, axis: true }),
  ),
  closed: z.array(id).default([]),
  withdrawn: z
    .array(z.strictObject({ id, why: z.string().min(1), cite: z.string().min(1) }))
    .default([]),
  ac_confirmed: session.sessionSchema.shape.review.unwrap().shape.ac_confirmed.unwrap().default([]),
});
const current = (git: Git, config: Config, doc: session.Document) =>
  unchanged(git, doc.meta.review!.sha, template(config.plan.tasks, doc.meta.key, git.root));
export const gates: Record<string, session.Gate> = {
  async verify({ git, config, doc }) {
    const s = doc.meta,
      cmd = reviewCmd(s.key),
      row = s.review;
    refuse(!session.blocking(s), 'review.repair', `adlc next ${s.key} --card`);
    refuse(row?.stage === 'code' && (await current(git, config, doc)), 'review.stale', cmd);
    for (const ac of C.brief(C.section(doc.body, 'Brief')).ui) {
      const cite = row.ac_confirmed?.find((p) => p.ac === ac)?.cite ?? '';
      const shown = C.evidenceImage(s.key, cite) && (await git.files(row.sha)).includes(cite);
      if (!shown) throw refusal('review.ui', cmd, `${ac} needs a committed screenshot`, 3);
    }
  },
  async plan({ git, config, doc }) {
    if (!['m', 'l'].includes(C.brief(C.section(doc.body, 'Brief')).size)) return;
    const row = doc.meta.review;
    const fresh =
      row?.stage === 'plan' && (await current(git, config, doc)) && !session.blocking(doc.meta);
    refuse(fresh, 'plan.review', reviewCmd(doc.meta.key, 'plan'));
  },
};
export const commands: Command<Git, Config, session.Document>[] = [
  {
    ...C.commandInfo('review.review'),

    async run({ git, config, doc, key, values }) {
      const stage = C.stringFlag(values, 'stage'),
        cmd = reviewCmd(key, stage);
      const check = (ok: unknown, id: ProblemId, detail?: string) => {
        if (!ok) throw refusal(id, cmd, detail, C.reviewExample);
      };
      check(stage === 'plan' || stage === 'code', 'review.stage');
      check(
        !values.advance || (stage === 'code' && ['verify', 'land'].includes(doc.meta.stage)),
        'review.stage',
      );
      session.refuseIfWaiting(doc, 'review');
      const cwd = await git.worktree(`adlc/${key}`);
      refuse(cwd === git.root, 'review.cwd', cwd ? `cd "${cwd}"` : `adlc take ${key}`);
      refuse(await git.clean(), 'review.dirty', 'git add -A && git commit -m "Finish changes"');
      let input;
      try {
        input = reviewInput.parse(
          parse(await session.readInput(C.stringFlag(values, 'input') ?? '-', 'review', key)),
        );
      } catch (error) {
        throw refusal('review.input', cmd, C.reason(error), C.reviewExample);
      }
      refuse(doc.meta.brief_hash, 'review.brief', `adlc next ${key} --card`);
      const s = doc.meta,
        head = (await git.tip('HEAD'))!,
        round = (s.review?.round ?? 0) + 1;
      const actions = [
        ...input.findings.flatMap((f) => (f.id ? [f.id] : [])),
        ...input.closed,
        ...input.withdrawn.map((f) => f.id),
      ];
      check(new Set(actions).size === actions.length, 'review.duplicate');
      check(
        actions.every((id) => s.findings.some((f) => f.id === id && f.status === 'open')),
        'review.id',
        'Only prior open IDs may be addressed',
      );
      check(
        s.findings.filter((f) => f.status === 'open').every((f) => actions.includes(f.id)),
        'review.omitted',
      );
      let n = Math.max(0, ...s.findings.map((f) => Number(f.id.slice(1))));
      for (const f of input.findings) {
        check(f.title.trim() && (f.sev === 'minor' || f.impact?.trim()), 'review.impact');
        check(await session.validCite(git, f.cite), 'review.cite');
        if (f.id) continue; // a repeated ID keeps its stored axis, so a removed axis strands nothing
        const axes = config.review.axes,
          axis = f.axis ?? '';
        check(axes.includes(axis), 'review.axis', axes.join(', '));
        s.findings.push({ ...f, axis, id: `R${++n}`, sha: head, status: 'open', round });
      }
      for (const id of input.closed) {
        const f = s.findings.find((f) => f.id === id)!;
        check(
          (await git.diff(f.sha, head, true)).includes(C.cite(f.cite)?.path ?? ''),
          'review.unchanged',
        );
        f.status = 'closed';
      }
      for (const w of input.withdrawn) {
        check(
          w.why.trim() && C.cite(w.cite) && (await session.validCite(git, w.cite)),
          'review.withdraw',
        );
        const f = s.findings.find((f) => f.id === w.id)!;
        f.status = 'withdrawn';
        f.resolution = { why: w.why, cite: w.cite };
      }
      const evidence: string[] = [],
        b = C.brief(C.section(doc.body, 'Brief'));
      const confirmations = input.ac_confirmed.filter((p) => b.ui.includes(p.ac));
      check(new Set(confirmations.map((p) => p.cite)).size === confirmations.length, 'review.ui');
      for (const p of input.ac_confirmed) {
        check(b.ac.includes(p.ac), 'review.ac');
        if (C.evidenceImage(key, p.cite)) evidence.push(p.cite);
        else check(!b.ui.includes(p.ac) && (await session.validCite(git, p.cite)), 'review.ui');
      }
      check(
        stage !== 'code' || b.ac.every((ac) => input.ac_confirmed.some((p) => p.ac === ac)),
        'review.ac',
        'Confirm every Brief AC',
      );
      s.review = {
        round,
        sha: head,
        stage: stage as 'plan' | 'code',
        agent: 'self',
        attested: 'self',
        at: session.now(),
        ac_confirmed: input.ac_confirmed,
      };
      if (stage === 'code') delete s.gates.verify;
      if (stage === 'code' && s.stage === 'land') s.stage = 'verify';
      if (stage === 'plan' && session.blocking(s) && ++s.rounds.plan > s.rounds.cap)
        session.stop(doc, 'stuck', ['Cold-read cap exceeded; provide guidance']);
      await session.writeSession(git, doc, true, evidence);
      return {
        data: session.view(doc),
        code: s.wait ? 4 : 0,
        next: {
          cmd: s.wait ? `adlc approve ${key} -m "Plan guidance"` : `adlc advance ${key}`,
          why: 'Evaluate the gate',
        },
      };
    },
  },
];
export const approvals: session.ApprovalRule[] = [
  {
    async external({ git, config, doc, values, messages, no }) {
      const id = C.stringFlag(values, 'waive');
      if (!id) return;
      const key = doc.meta.key;
      const said = !no && messages.length && messages.every((m) => m.trim());
      refuse(said, 'review.waiver', `adlc approve ${key} --waive ${id} -m "Accepted risk"`);
      const waive = (d: session.Document) => {
        const f = d.meta.findings.find((f) => f.id === id && f.status === 'open');
        refuse(f, 'review.id', `adlc status ${key}`, 'No open finding with this ID');
        const answer = session.recordAnswers(d, messages, false);
        f.status = 'waived';
        f.resolution = { why: messages.join('; '), cite: answer };
      };
      const updated = await session.pushFirst(git, key, waive, true, authorize(git, config, true));
      return {
        data: session.view(updated),
        next: { cmd: `adlc next ${key}`, why: 'Accepted risk recorded; any human stop remains' },
      };
    },
  },
];
export const approveArgs = C.flagOptions('string', 'waive');
