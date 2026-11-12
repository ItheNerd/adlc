import { parse } from 'yaml';
import { z } from 'zod';
import { mkdir, writeFile, readFile, rename, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import * as C from './contracts.js';
import { refuse, refusal, type Command, type ProblemId } from './contracts.js';

import type { Git } from './git.js';
import type { Config } from './config.js';
import * as session from './session.js';

const open = (doc: session.Document) => session.blocking(doc.meta);
const reviewCmd = (key: string, stage = 'code') =>
  `adlc review ${key} --stage ${stage === 'plan' ? stage : 'code'} --input -`;
const id = z.string().regex(/^R\d+$/);
export const reviewInput = z.strictObject({
  findings: z.array(
    session.sessionSchema.shape.findings.element
      .pick({ id: true, sev: true, axis: true, title: true, cite: true, impact: true, ac: true })
      .extend({ id: id.optional() })
      .partial({ axis: true }),
  ),
  closed: z.array(id).default([]),
  withdrawn: z
    .array(z.strictObject({ id, why: z.string().min(1), cite: z.string().min(1) }))
    .default([]),
  ac_confirmed: session.sessionSchema.shape.review.unwrap().shape.ac_confirmed.unwrap().default([]),
});
export async function attest(git: Git, key: string, stage: string, token?: string) {
  const prefix = join(git.common, 'adlc', 'attest');
  const binding = JSON.stringify([git.root, key, stage, await git.tip('HEAD')]);
  if (!token) {
    const nonce = randomBytes(24).toString('hex');
    await mkdir(prefix, { recursive: true });
    await writeFile(join(prefix, nonce), JSON.stringify({ binding, until: Date.now() + 60_000 }), {
      flag: 'wx',
    });
    return `adlc-reviewer.${nonce}`;
  }
  if (!/^adlc-reviewer\.[a-f0-9]{48}$/.test(token)) return '';
  const file = join(prefix, token.slice(14)),
    used = `${file}.${process.pid}.used`;
  try {
    await rename(file, used);
    const row = JSON.parse(await readFile(used, 'utf8'));
    return row.binding === binding && row.until >= Date.now() ? 'adlc-reviewer' : '';
  } catch {
    return '';
  } finally {
    await unlink(used).catch(() => {});
  }
}
/** No product path changed since the reviewed commit. */
const current = async (git: Git, sha: string) =>
  !C.product(await git.diff(sha, 'HEAD', true)).length;
export const gates: Record<string, session.Gate> = {
  async verify({ git, config, doc }) {
    const s = doc.meta,
      cmd = reviewCmd(s.key),
      row = s.review;
    refuse(!open(doc), 'review.repair', `adlc next ${s.key} --card`);
    refuse(row?.stage === 'code' && (await current(git, row.sha)), 'review.stale', cmd);
    const attested = row.attested === 'hook' && row.agent === 'adlc-reviewer';
    const independent = config.roles.reviewer.attest === 'self' || attested;
    refuse(independent, 'review.attestation', `adlc next ${s.key} --card`);
    for (const ac of C.brief(C.section(doc.body, 'Brief')).ui) {
      const cite = row.ac_confirmed?.find((p) => p.ac === ac)?.cite ?? '';
      const shown = C.evidenceImage(s.key, cite) && (await git.files(row.sha)).includes(cite);
      // Exit 3 at the gate; the catalogue's `review.ui` (exit 2) is the same id on bad input.
      if (!shown) throw refusal('review.ui', cmd, `${ac} needs a committed screenshot`, 3);
    }
  },
  async plan({ git, doc }) {
    if (!['m', 'l'].includes(C.brief(C.section(doc.body, 'Brief')).size)) return;
    const row = doc.meta.review;
    const fresh = row?.stage === 'plan' && (await current(git, row.sha)) && !open(doc);
    refuse(fresh, 'plan.review', reviewCmd(doc.meta.key, 'plan'));
  },
};
export const commands: Command<Git, Config, session.Document>[] = [
  {
    name: 'review',
    synopsis: 'key --stage plan|code [--input -]',
    purpose: 'Submit independent findings and AC evidence',
    key: 'required',
    session: 'holder',
    args: { stage: { type: 'string' }, input: { type: 'string' }, attest: { type: 'string' } },
    async run({ git, config, doc, key, values }) {
      const stage = C.stringFlag(values, 'stage'),
        cmd = reviewCmd(key, stage);
      const check = (ok: unknown, id: ProblemId, detail?: string) => {
        if (!ok) throw refusal(id, cmd, detail, C.reviewExample);
      };
      check(stage === 'plan' || stage === 'code', 'review.stage');
      session.refuseIfWaiting(doc, 'review');
      const cwd = await git.worktree(`adlc/${key}`);
      const token = C.stringFlag(values, 'attest');
      const agent = token ? await attest(git, key, stage!, token) : '';
      refuse(cwd === git.root, 'review.cwd', cwd ? `cd "${cwd}"` : `adlc take ${key}`);
      refuse(await git.clean(), 'review.dirty', 'git add -A && git commit -m "Finish changes"');
      // Exit 8 here (policy deny); the gate's `review.attestation` is the catalogue's exit 3.
      const dispatch = 'Dispatch adlc-reviewer for hook attestation';
      if (config.roles.reviewer.attest !== 'self' && agent !== 'adlc-reviewer')
        throw refusal('review.attestation', `adlc next ${key} --card`, dispatch, 8);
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
        if (!axes.includes(axis))
          throw refusal('review.axis', cmd, axes.join(', '), C.reviewExample);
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
      s.review = {
        round,
        sha: head,
        stage: stage as 'plan' | 'code',
        agent: agent || 'self',
        attested: agent === 'adlc-reviewer' ? 'hook' : 'self',
        at: session.now(),
        ac_confirmed: input.ac_confirmed,
      };
      if (stage === 'plan' && open(doc) && ++s.rounds.plan > s.rounds.cap)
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
    async external({ git, doc, values, messages, no }) {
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
      const updated = await session.pushFirst(git, key, waive, true);
      return {
        data: session.view(updated),
        next: { cmd: `adlc next ${key}`, why: 'Accepted risk recorded; any human stop remains' },
      };
    },
  },
];
export const approveArgs: import('node:util').ParseArgsConfig['options'] = {
  waive: { type: 'string' },
};
