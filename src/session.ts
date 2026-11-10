import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { parse, stringify } from 'yaml';
import { z } from 'zod';
import { keySchema, reasons, stages, requireThat } from './contracts.js';
import { lock, type Git } from './git.js';

const at = z.string().datetime();
const sha = z.string().regex(/^[a-f0-9]{40,64}$/);
const gate = z.strictObject({ at, sha, by: z.enum(['cli', 'human']) });
const proof = z.strictObject({
  exit: z.number().int(),
  sha,
  ms: z.number().nonnegative(),
  machine: z.string(),
  platform: z.string(),
  epoch: z.number().int().positive(),
  at,
});
export const sessionSchema = z
  .strictObject({
    adlc: z.literal(1),
    key: keySchema,
    ticket: z.strictObject({
      ref: keySchema,
      kind: z.enum(['change', 'evidence']),
      rev: z.string().regex(/^sha256:[a-f0-9]{64}$/),
    }),
    base: z.strictObject({ branch: z.string(), sha }),
    stage: z.enum(stages),
    state: z.enum(['running', 'awaiting-human', 'blocked', 'done', 'dropped']),
    wait: z.strictObject({ reason: z.enum(reasons), q: z.array(z.string()), at }).nullable(),
    human: z.array(z.enum(['plan', 'verify', 'merge'])),
    claim: z.strictObject({
      holder: z.string().nullable(),
      epoch: z.number().int().positive(),
      at,
    }),
    brief_hash: z
      .string()
      .regex(/^sha256:[a-f0-9]{64}$/)
      .nullable(),
    scope: z.array(z.string()),
    gates: z.partialRecord(z.enum(stages), gate),
    rounds: z.strictObject({
      repair: z.number().int().nonnegative(),
      plan: z.number().int().nonnegative(),
      cap: z.number().int().nonnegative(),
      rung: z.number().int().nonnegative(),
      red: z.record(z.string(), z.number().int().nonnegative()),
    }),
    proof: z.record(z.string(), proof),
    review: z
      .strictObject({
        round: z.number().int().nonnegative(),
        sha,
        attested: z.enum(['hook', 'self']),
        agent: z.string(),
        at,
      })
      .nullable(),
    findings: z.array(
      z.strictObject({
        id: z.string().regex(/^R\d+$/),
        sev: z.enum(['blocker', 'major', 'minor']),
        axis: z.enum(['spec', 'standards', 'simplicity', 'security']),
        title: z.string(),
        impact: z.string().optional(),
        cite: z.string(),
        sha,
        status: z.enum(['open', 'closed', 'withdrawn']),
        round: z.number().int().nonnegative(),
      }),
    ),
  })
  .refine((s) => s.key === s.ticket.ref, 'Ticket key mismatch')
  .refine(
    (s) => (s.state === 'running') === (s.wait === null) || ['done', 'dropped'].includes(s.state),
    'State/wait mismatch',
  );
export type Session = z.infer<typeof sessionSchema>;
export type Document = { meta: Session; body: string; tip?: string };
export const now = () => new Date().toISOString();
export const hash = (text: string) =>
  'sha256:' + createHash('sha256').update(text.replaceAll('\r\n', '\n').trim()).digest('hex');
export const sessionPath = (key: string) => `.adlc/sessions/${key}.md`;
export function readSession(text: string): Document {
  const m = text.replaceAll('\r\n', '\n').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  return { meta: sessionSchema.parse(m ? parse(m[1]!) : null), body: m?.[2] ?? '' };
}
export function serialize(meta: unknown, body: string) {
  return `---\n${stringify(meta, { lineWidth: 0 })}---\n${body.replaceAll('\r\n', '\n').trim()}\n`;
}
export async function identity(git: Git) {
  const r = await git.run(['config', '--get', 'adlc.id']);
  if (r.code === 0 && r.stdout.trim()) return r.stdout.trim();
  const machine = await git.run(['config', '--get', 'adlc.machine']);
  const id = `${machine.stdout.trim() || process.env.COMPUTERNAME || 'local'}/${randomBytes(2).toString('hex')}`;
  await git.exec(['config', 'adlc.id', id]);
  return id;
}
export async function loadSession(git: Git, key: string, ref = `adlc/${key}`) {
  const tip = await git.tip(ref);
  const text = tip ? await git.show(tip, sessionPath(key)) : null;
  requireThat(text, 'session.missing', `No session ${key}`, `adlc start ${key}`);
  const doc = readSession(text);
  requireThat(
    doc.meta.key === key,
    'session.key',
    'Session key differs from path',
    `adlc status ${key}`,
    2,
  );
  return { ...doc, tip: tip! };
}
export async function writeSession(git: Git, doc: Document, human = false) {
  const s = sessionSchema.parse(doc.meta),
    ref = `adlc/${s.key}`,
    path = sessionPath(s.key);
  return lock(git, s.key, async () => {
    const tip = await git.tip(human ? `origin/${ref}` : ref);
    requireThat(tip, 'session.missing', 'Missing session ref', `adlc status ${s.key}`, 5);
    requireThat(
      !doc.tip || doc.tip === tip,
      'session.moved',
      'Session changed during command',
      `adlc next ${s.key}`,
      5,
    );
    const previous = await loadSession(git, s.key, tip);
    await git.guardFile(ref, path);
    requireThat(
      human ||
        (previous.meta.claim.holder === (await identity(git)) &&
          previous.meta.claim.epoch === s.claim.epoch),
      'claim.lost',
      'Claim held elsewhere',
      `adlc status ${s.key}`,
      5,
    );
    const local = await git.tip(ref);
    requireThat(
      local === tip,
      'session.moved',
      'Session changed during command',
      `adlc next ${s.key}`,
      5,
    );
    const sha = await git.commitFile(
      tip,
      path,
      serialize(s, doc.body),
      s.key,
      s.claim.epoch,
      human,
    );
    if (human) {
      const result = await git.push(sha, ref);
      requireThat(
        result.code === 0,
        'publish.failed',
        result.stderr || result.stdout,
        `adlc approve ${s.key}`,
        7,
      );
    }
    await git.update(ref, sha, tip);
    await git.refresh(ref, path);
    if (!human) {
      const result = await git.push(sha, ref);
      requireThat(
        result.code === 0,
        'publish.failed',
        result.stderr || result.stdout,
        `adlc next ${s.key}`,
        7,
      );
    }
    doc.tip = sha;
    return sha;
  });
}

export async function readInput(path: string) {
  if (path !== '-') return readFile(resolve(path), 'utf8');
  let value = '';
  for await (const chunk of process.stdin) value += chunk;
  return value;
}
