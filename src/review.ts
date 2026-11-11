import messages from '../templates/review.json' with { type: 'json' };
import { parse } from 'yaml';
import { z } from 'zod';
import { mkdir, writeFile, readFile, rename, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import {
  brief,
  cite,
  product,
  requireThat,
  section,
  stringFlag,
  Refusal,
  type Command,
} from './contracts.js';
import type { Git } from './git.js';
import type { Config } from './config.js';
import * as session from './session.js';

const open = (doc: session.Document) =>
  doc.meta.findings.some((f) => f.status === 'open' && f.sev !== 'minor');
const reviewCmd = (key: string, stage = 'code') =>
  `adlc review ${key} --stage ${stage === 'plan' ? stage : 'code'} --input -`;
const image = (key: string, path: string) =>
  path.startsWith(`.adlc/evidence/${key}/`) &&
  !/[\\]|(?:^|\/)\.\.?(?:\/|$)/.test(path) &&
  /\.(png|jpe?g|webp|gif)$/i.test(path);
const id = z.string().regex(/^R\d+$/);
export const reviewInput = z.strictObject({
  findings: z.array(
    session.sessionSchema.shape.findings.element
      .pick({ id: true, sev: true, axis: true, title: true, cite: true, impact: true, ac: true })
      .extend({
        id: id.optional(),
        axis: session.sessionSchema.shape.findings.element.shape.axis.default('spec'),
      }),
  ),
  closed: z.array(id).default([]),
  withdrawn: z
    .array(z.strictObject({ id, why: z.string().min(1), cite: z.string().min(1) }))
    .default([]),
  ac_confirmed: session.sessionSchema.shape.review.unwrap().shape.ac_confirmed.unwrap().default([]),
});
/** One-use host receipt: same OS principal can still forge the host (DESIGN §15). */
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
export const gates: Record<string, session.Gate> = {
  async verify({ git, config, doc }) {
    const s = doc.meta,
      cmd = reviewCmd(s.key),
      row = s.review;
    requireThat(
      !open(doc),
      'review.repair',
      'Repair open blocker/major findings',
      `adlc next ${s.key} --card`,
    );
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
      `adlc next ${s.key} --card`,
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
      row?.stage === 'plan' && !product(await git.diff(row.sha, 'HEAD', true)).length && !open(doc),
      'plan.review',
      'Submit a fresh passing cold read',
      reviewCmd(doc.meta.key, 'plan'),
    );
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
      const stage = stringFlag(values, 'stage'),
        cmd = reviewCmd(key, stage);
      const check = (ok: unknown, id: keyof typeof messages) => {
        if (!ok) throw new Refusal(2, `review.${id}`, messages[id], cmd, messages.example);
      };
      check(stage === 'plan' || stage === 'code', 'stage');
      session.refuseIfWaiting(doc, 'review');
      const cwd = await git.worktree(`adlc/${key}`);
      const token = stringFlag(values, 'attest');
      const agent = token ? await attest(git, key, stage!, token) : '';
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
          parse(await session.readInput(stringFlag(values, 'input') ?? '-', 'review', key)),
        );
      } catch (error) {
        throw new Refusal(2, 'review.input', (error as Error).message, cmd, messages.example);
      }
      const s = doc.meta,
        head = (await git.tip('HEAD'))!,
        round = (s.review?.round ?? 0) + 1;
      const actions = [
        ...input.findings.flatMap((f) => (f.id ? [f.id] : [])),
        ...input.closed,
        ...input.withdrawn.map((f) => f.id),
      ];
      check(new Set(actions).size === actions.length, 'duplicate');
      check(
        actions.every((id) => s.findings.some((f) => f.id === id && f.status === 'open')),
        'id',
      );
      check(
        s.findings.filter((f) => f.status === 'open').every((f) => actions.includes(f.id)),
        'omitted',
      );
      let n = Math.max(0, ...s.findings.map((f) => Number(f.id.slice(1))));
      for (const f of input.findings) {
        check(f.title.trim() && (f.sev === 'minor' || f.impact?.trim()), 'impact');
        check(await session.validCite(git, f.cite), 'cite');
        if (!f.id) s.findings.push({ ...f, id: `R${++n}`, sha: head, status: 'open', round });
      }
      for (const id of input.closed) {
        const f = s.findings.find((f) => f.id === id)!;
        check((await git.diff(f.sha, head, true)).includes(cite(f.cite)?.path ?? ''), 'unchanged');
        f.status = 'closed';
      }
      for (const w of input.withdrawn) {
        check(w.why.trim() && cite(w.cite) && (await session.validCite(git, w.cite)), 'withdraw');
        const f = s.findings.find((f) => f.id === w.id)!;
        f.status = 'withdrawn';
        f.resolution = { why: w.why, cite: w.cite };
      }
      const evidence: string[] = [],
        b = brief(section(doc.body, 'Brief'));
      const confirmations = input.ac_confirmed.filter((p) => b.ui.includes(p.ac));
      check(new Set(confirmations.map((p) => p.cite)).size === confirmations.length, 'ui');
      for (const p of input.ac_confirmed) {
        check(b.ac.includes(p.ac), 'ac');
        if (image(key, p.cite)) evidence.push(p.cite);
        else check(!b.ui.includes(p.ac) && (await session.validCite(git, p.cite)), 'ui');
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
      if (stage === 'plan' && open(doc) && ++s.rounds.plan > s.rounds.cap) {
        s.state = 'awaiting-human';
        s.wait = {
          reason: 'stuck',
          q: ['Cold-read cap exceeded; provide guidance'],
          at: session.now(),
        };
      }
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
      const updated = await session.pushFirst(
        git,
        key,
        (d) => {
          const f = d.meta.findings.find((f) => f.id === id && f.status === 'open');
          requireThat(f, 'review.id', 'No open finding with this ID', `adlc status ${key}`, 2);
          const answer = session.recordAnswers(d, messages, false);
          f.status = 'waived';
          f.resolution = { why: messages.join('; '), cite: answer };
        },
        true,
      );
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
