import { refuse, refusal, Refusal, type Flags, type CommandResult } from './contracts.js';
import type { ProblemId } from './contracts.js';
import { PNG } from 'pngjs';
import { decode } from 'jpeg-js';
import { type Config, template } from './config.js';
import { readFile, realpath, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { parse, stringify } from 'yaml';
import { z } from 'zod';
import * as C from './contracts.js';

import { type Git, isSha, lock } from './git.js';

import { proc } from './proc.js';

const at = z.string().datetime();
const sha = z.string().regex(/^[a-f0-9]{40,64}$/);
const digest = z.string().regex(/^sha256:[a-f0-9]{64}$/);
const ac = z.string().regex(/^AC\d+$/);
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
  cmd: z.string().optional(), // hash of the check's configuration when it ran
});
export const sessionSchema = z
  .strictObject({
    adlc: z.literal(1),
    key: C.keySchema,
    ticket: z.strictObject({ ref: C.keySchema, kind: C.kindSchema, rev: digest }),
    base: z.strictObject({ branch: z.string(), sha }),
    stage: z.enum(C.stages),
    state: z.enum(['running', 'awaiting-human', 'blocked', 'done', 'dropped']),
    wait: z.strictObject({ reason: z.enum(C.reasons), q: z.array(z.string()), at }).nullable(),
    human: z.array(C.humanGates),
    authority: z.array(digest).optional(),
    claim: z.strictObject({
      holder: z.string().nullable(),
      epoch: z.number().int().positive(),
      at,
      token_hash: digest.optional(),
      release: z.string().optional(),
    }),
    brief_hash: digest.nullable(),
    scope: z.array(z.string()),
    gates: z.partialRecord(z.enum(C.stages), gate),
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
        ac_confirmed: z.array(z.strictObject({ ac, cite: z.string().min(1) })).optional(),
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
        ac: ac.optional(),
        sha,
        status: z.enum(['open', 'closed', 'withdrawn', 'waived']),
        round: z.number().int().nonnegative(),
        resolution: z.strictObject({ why: z.string().min(1), cite: z.string().min(1) }).optional(),
      }),
    ),
  })
  .refine((s) => s.key === s.ticket.ref, 'Ticket key mismatch')
  .refine(
    (s) => (s.state === 'running') === (s.wait === null) || C.terminal(s),
    'State/wait mismatch',
  );
export type Session = z.infer<typeof sessionSchema>;
export const blocking = (s: Session) =>
  s.findings.some((f) => f.status === 'open' && f.sev !== 'minor');
export async function validCite(git: Git, value: string, ref = 'HEAD') {
  if (/^https?:\/\/\S+$/.test(value)) return true;
  const location = C.cite(value),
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
  const { header, body } = C.splitDoc(text);
  for (const name of C.sections) C.section(body, name);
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
      C.reason(error),
    );
  }
  return { ...doc, tip: tip! };
}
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
    if (!tip) throw refusal('session.missing', `adlc status ${s.key}`, '', 5);
    refuse(!doc.tip || doc.tip === tip, 'session.moved', `adlc next ${s.key}`);
    const previous = await loadSession(git, s.key, tip);
    refuse(!C.terminal(previous.meta), 'session.terminal', 'adlc status --ready');
    doc.body = C.putSection(doc.body, 'Answers', C.section(previous.body, 'Answers'));
    await git.guardFile(ref, path);
    const held = await holds(git, previous.meta.claim, s.claim.epoch);
    refuse(held, 'claim.lost', `adlc status ${s.key}`);
    const blobs: Record<string, string> = {};
    for (const path of evidence) {
      const file = resolve(git.root, path);
      const bytes = await readFile(file).catch(() => Buffer.alloc(0));
      const regular = (await stat(file).catch(() => null))?.isFile();
      const real = (await realpath(file).catch(() => '')) === file;
      const image = real && regular && realImage(bytes);
      refuse(image, 'review.evidence', `adlc next ${s.key} --card`);
      blobs[path] = await git.exec(['hash-object', '-w', '--', path]);
    }
    const parent = evidence.length
      ? await git.commitFiles(tip, {}, s.key, s.claim.epoch, false, blobs)
      : tip;
    if (s.review && evidence.length) s.review.sha = doc.meta.review!.sha = parent;
    const sha = await commitSession(git, { ...doc, meta: s }, parent);
    await git.update(ref, sha, tip);
    await git.refresh(ref, path);
    for (const file of evidence) await git.refresh(ref, file);
    doc.tip = sha;
    if (!git.stale && !(await git.accepted(sha, ref))) await park(git, doc);
    const local = 'Committed locally; publish when online';
    refuse(!git.stale || allowOffline, 'publish.offline', `adlc next ${s.key}`, local);
    return sha;
  });
}
export async function park(git: Git, doc: Document, lost = true) {
  const key = doc.meta.key;
  await git.exec(['update-ref', `refs/adlc-stale/${key}/${doc.meta.claim.epoch}`, doc.tip!]);
  const why = 'Claim lost; local commits saved in refs/adlc-stale';
  if (lost) throw refusal('claim.lost', `adlc status ${key}`, why);
}
export async function pushFirst(
  git: Git,
  key: string,
  change: (doc: Document) => unknown,
  human: boolean,
  authorize?: (doc: Document, sha: string) => Promise<void>,
) {
  return lock(git, key, async () => {
    const ref = `adlc/${key}`,
      cmd = `adlc status ${key}`;
    for (let attempt = 0; attempt < (human ? 3 : 1); attempt++) {
      refuse(!git.stale, 'publish.offline', cmd);
      const doc = await loadSession(git, key, `origin/${ref}`);
      await git.guardFile(ref, sessionPath(key));
      await change(doc);
      if (human) (doc.meta.authority ??= []).push(hash(serialize(doc.meta, doc.body)));
      const sha = await commitSession(git, doc, doc.tip, human);
      await authorize?.(doc, sha);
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
      if (human) continue;
      const theirs = (await loadSession(git, key, `origin/${ref}`)).meta.claim;
      refuse(await holds(git, theirs), 'claim.lost', cmd);
    }
    throw refusal('publish.conflict', cmd);
  });
}

export async function readInput(path: string, stage: string, key: string) {
  if (path === '-') return proc.stdin();
  return readFile(resolve(path), 'utf8').catch((error) =>
    Promise.reject(badInput(stage, key, error)),
  );
}
export function badInput(stage: string, key: string, error: unknown) {
  const command = ['handoff', 'approve'].includes(stage) ? stage : 'advance',
    fix = C.examples[stage] ?? 'Use a readable input file';
  const id = `${stage}.input` as ProblemId,
    next = `adlc ${command} ${key} --input -`;
  return refusal(id, next, C.reason(error), fix);
}

type Context = { git: Git; config: Config; doc: Document };
export type Gate = (c: Context & { input: unknown }) => Promise<void>;
export type Approval = (
  c: Context & {
    no: boolean;
    values: Flags;
    wait: NonNullable<Session['wait']>;
  },
) => unknown;
export type ApprovalRule =
  | { reason?: string; flag?: string; run: Approval }
  | {
      external: (
        c: Omit<Parameters<Approval>[0], 'wait'> & { messages: string[] },
      ) => Promise<CommandResult | undefined>;
    };

export function recordAnswers(doc: Document, messages: string[], no: boolean) {
  let answers = C.section(doc.body, 'Answers'),
    n = Math.max(0, ...[...answers.matchAll(/^H(\d+):/gm)].map((m) => Number(m[1])));
  for (const message of messages)
    answers += `\nH${++n}: ${no ? 'Refused: ' : ''}${message.replace(/[\r\n]/g, ' ')}`;
  doc.body = C.putSection(doc.body, 'Answers', answers);
  return `H${n}`;
}
export function refuseIfWaiting(doc: Document, command: 'proof' | 'review') {
  refuse(!doc.meta.wait, `${command}.wait`, `adlc approve ${doc.meta.key} -m "Answer"`);
}
export function stop(doc: Document, reason: NonNullable<Session['wait']>['reason'], q: string[]) {
  doc.meta.state = 'awaiting-human';
  doc.meta.wait = { reason, q, at: now() };
}

export function realImage(b: Buffer) {
  if (b.length < 1024 || b.length > 20 * 1024 * 1024) return false;
  try {
    const png = b.toString('hex', 0, 8) === '89504e470d0a1a0a';
    if (png && b.readUInt32BE(16) * b.readUInt32BE(20) > 32_000_000) return false;
    const { width, height, data } = png
      ? PNG.sync.read(b, { checkCRC: true })
      : decode(b, { tolerantDecoding: false, maxResolutionInMP: 32, maxMemoryUsageInMB: 256 });
    return [width, height].every((n) => n >= 32 && n <= 16_384) && data.length > 0;
  } catch {
    return false;
  }
}

type Checkpoint = { paths: string[]; message: string };
export async function checkpoint(git: Git, config: Config, doc: Document, handoff?: Checkpoint) {
  const { key, scope } = doc.meta,
    ref = `adlc/${key}`,
    cwd = await git.worktree(ref),
    untracked = handoff && !handoff.paths.length ? '-uno' : '-uall',
    status = ['status', '--porcelain', '-z', untracked, '--no-renames', '--'],
    paths = (await git.exec([...status, ...(handoff?.paths ?? [])]))
      .split('\0')
      .flatMap((row) => (row ? [row.slice(3)] : []));
  const tasks = template(config.plan.tasks, key, git.root);
  refuse(cwd === git.root, 'advance.cwd', cwd ? `cd "${cwd}"` : `adlc take ${key}`);
  const allowed = [...scope, tasks, `openspec/changes/${key}/**`],
    outside = paths.filter(
      (p) => !C.inScope(p, allowed) || C.inScope(p, config.protect.paths) || p.startsWith('.adlc/'),
    );
  refuse(!outside.length, 'build.scope', 'git status', outside.join(', '));
  if (!paths.length) return;
  await git.exec(['add', '-A', '--pathspec-from-file=-', '--pathspec-file-nul'], {
    input: paths.map((p) => `:(literal)${p}\0`).join(''),
  });
  await git.exec(['commit', '-qm', handoff?.message ?? `adlc ${key}: ${doc.meta.stage} work`]);
  git.refs.set(ref, (doc.tip = (await git.tip('HEAD'))!));
  refuse(await git.accepted(doc.tip, ref), 'session.moved', `adlc take ${key}`);
}
