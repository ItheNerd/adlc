import type { Config } from './config.js';
import { readFile, realpath, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { parse, stringify } from 'yaml';
import { z } from 'zod';
import {
  keySchema,
  humanGates,
  type Flags,
  type CommandResult,
  kindSchema,
  reasons,
  stages,
  section,
  splitDoc,
  examples,
  putSection,
  cite,
  terminal,
  refuse,
  refusal,
  Refusal,
} from './contracts.js';
import { isSha, lock, type Git } from './git.js';
import { proc } from './proc.js';

const at = z.string().datetime();
const sha = z.string().regex(/^[a-f0-9]{40,64}$/);
const digest = z.string().regex(/^sha256:[a-f0-9]{64}$/);
const skill = z.string().regex(/^.+@[a-f0-9]{8}$/),
  by = z.enum(['cli', 'human']);
const gate = z.strictObject({ at, sha, by, skill });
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
    ticket: z.strictObject({ ref: keySchema, kind: kindSchema, rev: digest }),
    base: z.strictObject({ branch: z.string(), sha }),
    stage: z.enum(stages),
    state: z.enum(['running', 'awaiting-human', 'blocked', 'done', 'dropped']),
    wait: z.strictObject({ reason: z.enum(reasons), q: z.array(z.string()), at }).nullable(),
    human: z.array(humanGates),
    claim: z.strictObject({
      holder: z.string().nullable(),
      epoch: z.number().int().positive(),
      at,
    }),
    brief_hash: digest.nullable(),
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
        stage: z.enum(['plan', 'code']).optional(),
        ac_confirmed: z
          .array(z.strictObject({ ac: z.string().regex(/^AC\d+$/), cite: z.string().min(1) }))
          .optional(),
      })
      .nullable(),
    findings: z.array(
      z.strictObject({
        id: z.string().regex(/^R\d+$/),
        sev: z.enum(['blocker', 'major', 'minor']),
        axis: z.string().regex(/^[a-z][a-z0-9-]{0,23}$/), // one of review.axes when it was found
        title: z.string(),
        impact: z.string().optional(),
        cite: z.string(),
        ac: z
          .string()
          .regex(/^AC\d+$/)
          .optional(),
        sha,
        status: z.enum(['open', 'closed', 'withdrawn', 'waived']),
        round: z.number().int().nonnegative(),
        resolution: z.strictObject({ why: z.string().min(1), cite: z.string().min(1) }).optional(),
      }),
    ),
  })
  .refine((s) => s.key === s.ticket.ref, 'Ticket key mismatch')
  .refine(
    (s) => (s.state === 'running') === (s.wait === null) || terminal(s),
    'State/wait mismatch',
  );
export type Session = z.infer<typeof sessionSchema>;
/** The review bar (R14): an open blocker or major finding stops verify, plan review and land. */
export const blocking = (s: Session) =>
  s.findings.some((f) => f.status === 'open' && f.sev !== 'minor');
export async function validCite(git: Git, value: string, ref = 'HEAD') {
  if (/^https?:\/\/\S+$/.test(value)) return true;
  const location = cite(value),
    text = location ? await git.show(ref, location.path) : null;
  return !!location && text !== null && location.line <= text.replace(/\n$/, '').split('\n').length;
}
export type Document = { meta: Session; body: string; tip?: string; warnings?: string[] };
export const now = () => new Date().toISOString();
export const hash = (text: string) =>
  'sha256:' + createHash('sha256').update(text.replaceAll('\r\n', '\n').trim()).digest('hex');
export const sessionPath = (key: string) => `.adlc/sessions/${key}.md`;
export const view = (doc: Document) => ({
  ...doc.meta,
  ...(doc.warnings ? { warnings: doc.warnings } : {}),
});
export const machine = async (git: Git) =>
  (await git.run(['config', '--get', 'adlc.machine'])).stdout.trim();
export function readSession(text: string): Document {
  const { header, body } = splitDoc(text);
  return { meta: sessionSchema.parse(parse(header)), body };
}
export function serialize(meta: unknown, body: string) {
  return `---\n${stringify(meta, { lineWidth: 0 })}---\n${body.replaceAll('\r\n', '\n').trim()}\n`;
}
export async function identity(git: Git) {
  if (git.identity) return git.identity;
  const r = await git.run(['config', '--get', 'adlc.id']);
  if (r.code === 0 && r.stdout.trim()) return (git.identity = r.stdout.trim());
  const id = `${(await machine(git)) || process.env.COMPUTERNAME || 'local'}/${randomBytes(2).toString('hex')}`;
  await git.exec(['config', 'adlc.id', id]);
  return (git.identity = id);
}
/** The fence (DESIGN §3): the claim names this clone, at the epoch the caller acts under. */
export async function holds(git: Git, claim: Session['claim'], epoch = claim.epoch) {
  return claim.holder === (await identity(git)) && claim.epoch === epoch;
}
export async function loadSession(git: Git, key: string, ref = `adlc/${key}`) {
  const tip = isSha(ref) ? ref : await git.tip(ref);
  const text = tip ? await git.show(tip, sessionPath(key)) : null;
  refuse(tip, 'session.missing', `adlc start ${key}`, `No session ${key}`);
  let doc;
  try {
    doc = readSession(text ?? '');
    if (doc.meta.key !== key) throw new Error('Session key differs from path');
  } catch (error) {
    throw refusal(
      'session.invalid',
      `git log -p adlc/${key} -- ${sessionPath(key)}`,
      (error as Error).message,
    );
  }
  return { ...doc, tip: tip! };
}
/** One commit of the validated session file on `tip`; the caller moves or pushes the ref. */
export function commitSession(git: Git, doc: Document, tip: string, human = false) {
  const { key, claim } = doc.meta,
    text = serialize(sessionSchema.parse(doc.meta), doc.body);
  return git.commitFiles(tip, { [sessionPath(key)]: text }, key, claim.epoch, human);
}
export async function writeSession(
  git: Git,
  doc: Document,
  allowOffline = false,
  evidence: string[] = [],
) {
  const s = sessionSchema.parse(doc.meta),
    ref = `adlc/${s.key}`,
    path = sessionPath(s.key);
  return lock(git, s.key, async () => {
    const tip = await git.tip(ref);
    // Exit 5 here, not the catalogue's 3: the ref vanished under a holder, which is a conflict.
    if (!tip)
      throw new Refusal(5, 'session.missing', 'Missing session ref', `adlc status ${s.key}`);
    const moved = 'Session changed during command';
    refuse(!doc.tip || doc.tip === tip, 'session.moved', `adlc next ${s.key}`, moved);
    const previous = await loadSession(git, s.key, tip);
    refuse(!terminal(previous.meta), 'session.terminal', 'adlc status --ready');
    doc.body = putSection(doc.body, 'Answers', section(previous.body, 'Answers'));
    await git.guardFile(ref, path);
    const held = await holds(git, previous.meta.claim, s.claim.epoch);
    refuse(held, 'claim.lost', `adlc status ${s.key}`, 'Claim held elsewhere');
    const blobs: Record<string, string> = {};
    for (const path of evidence) {
      const file = resolve(git.root, path);
      const bytes = await readFile(file).catch(() => Buffer.alloc(0));
      const signature = bytes.subarray(0, 12).toString('hex');
      refuse(
        (await realpath(file).catch(() => '')) === file &&
          (await stat(file).catch(() => null))?.isFile() &&
          bytes.length >= 24 &&
          (/^89504e470d0a1a0a|^ffd8ff|^474946383[79]61/.test(signature) ||
            (signature.startsWith('52494646') && signature.slice(16) === '57454250')),
        'review.evidence',
        `adlc next ${s.key} --card`,
      );
      blobs[path] = await git.exec(['hash-object', '-w', '--', path]);
    }
    const parent = evidence.length
      ? await git.commitFiles(tip, {}, s.key, s.claim.epoch, false, blobs)
      : tip;
    if (s.review && evidence.length) s.review.sha = doc.meta.review!.sha = parent;
    const sha = await git.commitFiles(
      parent,
      { [path]: serialize(s, doc.body) },
      s.key,
      s.claim.epoch,
      false,
    );
    await git.update(ref, sha, tip);
    await git.refresh(ref, path);
    for (const file of evidence) await git.refresh(ref, file);
    doc.tip = sha;
    if (!git.stale && !(await git.accepted(sha, ref))) await park(git, doc);
    refuse(
      !git.stale || allowOffline,
      'publish.offline',
      `adlc next ${s.key}`,
      'Committed locally; publish when online',
    );
    return sha;
  });
}
export async function park(git: Git, doc: Document, lost = true) {
  const key = doc.meta.key;
  await git.exec(['update-ref', `refs/adlc-stale/${key}/${doc.meta.claim.epoch}`, doc.tip!]);
  const why = 'Claim lost; local commits saved in refs/adlc-stale';
  if (lost) throw refusal('claim.lost', `adlc take ${key}`, why);
}
/** A human write retries on a moved origin; a claim change does not: the claim it read is gone. */
export async function pushFirst(
  git: Git,
  key: string,
  change: (doc: Document) => unknown,
  human: boolean,
) {
  return lock(git, key, async () => {
    const ref = `adlc/${key}`,
      cmd = `adlc status ${key}`;
    for (let attempt = 0; attempt < (human ? 3 : 1); attempt++) {
      refuse(!git.stale, 'publish.offline', cmd, 'Origin unavailable');
      const doc = await loadSession(git, key, `origin/${ref}`);
      await git.guardFile(ref, sessionPath(key));
      await change(doc);
      const sha = await commitSession(git, doc, doc.tip, human);
      if (await git.accepted(sha, ref)) {
        const local = (await git.tip(ref)) ? await git.exec(['rev-parse', '--verify', ref]) : null;
        if (local) {
          const diverged = !(await git.ancestor(local, sha));
          try {
            if (diverged) {
              await park(git, await loadSession(git, key, local), false);
              doc.warnings = [
                `Published successfully; local commits saved in refs/adlc-stale. Recover with adlc take ${key}`,
              ];
            }
            await git.adopt(ref, sha, local, diverged);
          } catch (error) {
            if (!(error instanceof Refusal)) throw error;
            doc.warnings = [
              ...(doc.warnings ?? []),
              `Published successfully; local worktree unchanged: ${error.message}. Run ${error.cmd}`,
            ];
          }
        }
        doc.tip = sha;
        return doc;
      }
    }
    throw refusal('publish.conflict', cmd);
  });
}

export async function readInput(path: string, stage: string, key: string) {
  if (path === '-') return proc.stdin();
  return readFile(resolve(path), 'utf8').catch((error) => {
    throw badInput(stage, key, error);
  });
}
/** A refused `--input`: the reader's or parser's error, with the stage's full example as the fix. */
export function badInput(stage: string, key: string, error: unknown) {
  const command = ['handoff', 'approve'].includes(stage) ? stage : 'advance',
    fix = examples[stage] ?? 'Use a readable input file';
  return new Refusal(
    2,
    `${stage}.input`,
    (error as Error).message,
    `adlc ${command} ${key} --input -`,
    fix,
  );
}

export type Gate = (c: {
  git: Git;
  config: Config;
  doc: Document;
  input: unknown;
}) => Promise<void>;
export type Approval = (c: {
  git: Git;
  config: Config;
  doc: Document;
  no: boolean;
  values: Flags;
  wait: NonNullable<Session['wait']>;
}) => unknown;
export type ApprovalRule =
  | { reason?: string; flag?: string; run: Approval }
  | {
      external: (
        c: Omit<Parameters<Approval>[0], 'wait'> & { messages: string[] },
      ) => Promise<CommandResult | undefined>;
    };

export function recordAnswers(doc: Document, messages: string[], no: boolean) {
  let answers = section(doc.body, 'Answers'),
    n = Math.max(0, ...[...answers.matchAll(/^H(\d+):/gm)].map((m) => Number(m[1])));
  for (const message of messages)
    answers += `\nH${++n}: ${no ? 'Refused: ' : ''}${message.replace(/[\r\n]/g, ' ')}`;
  doc.body = putSection(doc.body, 'Answers', answers);
  return `H${n}`;
}
export function refuseIfWaiting(doc: Document, command: 'proof' | 'review') {
  const answer = command === 'review' ? ' --input -' : ' -m "Guidance"';
  refuse(!doc.meta.wait, `${command}.wait`, `adlc approve ${doc.meta.key}${answer}`);
}
/** Raises a human stop: the session waits until `approve` clears it. */
export function stop(doc: Document, reason: NonNullable<Session['wait']>['reason'], q: string[]) {
  doc.meta.state = 'awaiting-human';
  doc.meta.wait = { reason, q, at: now() };
}
