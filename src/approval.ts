import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir, homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import type { Config } from './config.js';
import { type Git, isSha } from './git.js';
import { section, inScope, refuse, refusal, Refusal } from './contracts.js';
import { hash, loadSession, type Document } from './session.js';
import probe from '../templates/signing-test.json' with { type: 'json' };

const signingNext = 'ssh-keygen -t ed25519 -f ~/.ssh/adlc_approve';
const signersPath = '.adlc/allowed_signers';
const base = (git: Git) => `origin/${git.branch}`;
const tree = (git: Git, head: string) => git.exec(['rev-parse', `${head}^{tree}`]);
const tagName = (purpose: string, key: string, digest: string, t: string) =>
  purpose === 'brief' ? `adlc/${key}/brief/${digest.slice(7)}` : `adlc/merge/${t}`;
const message = (config: Config, doc: Document | null, purpose: string, b: string, t: string) =>
  JSON.stringify([
    'adlc-approval-v1',
    config.approval_repository,
    doc?.meta.key ?? '',
    purpose,
    b,
    t,
    doc ? hash(section(doc.body, 'Brief')) : '',
    doc?.meta.ticket.rev ?? '',
    doc ? hash(section(doc.body, 'Answers')) : '',
  ]);
const options = (file: string) =>
  Object.entries({
    'gpg.format': 'ssh',
    'gpg.ssh.program': 'ssh-keygen',
    'gpg.ssh.allowedSignersFile': file,
    'gpg.minTrustLevel': 'fully',
  }).flatMap(([key, value]) => ['-c', `${key}=${value}`]);

async function signature(git: Git, object: string, signers: string, raw = false) {
  const dir = await mkdtemp(join(tmpdir(), 'adlc-signers-')),
    file = join(dir, 'allowed_signers');
  try {
    await writeFile(file, signers);
    const env = raw ? { GIT_OBJECT_DIRECTORY: dir } : {};
    const put = ['hash-object', '-t', 'tag', '-w', '--stdin'];
    if (raw) object = await git.exec(put, { env, input: object });
    return (await git.run([...options(file), 'verify-tag', object], { env })).code === 0;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function approval(
  git: Git,
  config: Config,
  doc: Document | null,
  head: string,
  purpose: 'brief' | 'merge',
  action: 'verify' | 'sign' = 'verify',
) {
  if (config.human.unsigned) return;
  const key = doc?.meta.key ?? '',
    digest = doc ? hash(section(doc.body, 'Brief')) : '',
    t = await tree(git, head),
    name = tagName(purpose, key, digest, t),
    ref = `refs/${action === 'sign' ? 'tags' : 'adlc-approvals'}/${name}`,
    b = (await git.tip(base(git)))!;
  try {
    const signers = await git.show(b, signersPath);
    refuse(
      signers && config.approval_repository && inScope(signersPath, config.protect.paths),
      'ci.approval',
      signingNext,
    );
    if (action === 'sign') {
      refuse(config.human.key, 'ci.approval', signingNext);
      const privateKey = resolve(config.human.key.replace(/^~(?=[/\\])/, homedir())),
        request = message(config, doc, purpose, b, t),
        args = ['tag', '-s', '-f', '-m', request, name, head];
      const signed = await git.run(
        [...options(''), '-c', `user.signingKey=${privateKey}`, ...args],
        {
          env: { SSH_AUTH_SOCK: undefined },
          terminal: true,
        },
      );
      refuse(signed.code === 0, 'ci.approval', `adlc approve ${key}`);
    }
    const object = await git.exec(['rev-parse', '--verify', ref]);
    const raw = await git.exec(['cat-file', 'tag', object]);
    const match = raw.match(
      /^object ([a-f0-9]+)\ntype commit\ntag ([^\n]+)\ntagger [^\n]+\n\n([^\n]+)\n-----BEGIN SSH SIGNATURE-----\n/,
    );
    refuse(match?.[2] === name, 'ci.approval', `adlc approve ${key}`, name);
    const target = match[1]!,
      targetTree = await tree(git, target),
      signed = purpose === 'merge' ? doc : await loadSession(git, key, target).catch(() => null),
      context = JSON.parse(match[3]!) as string[],
      signedBase = purpose === 'merge' ? b : context[4]!;
    const bound =
      isSha(signedBase) &&
      match[3] === message(config, signed, purpose, signedBase, targetTree) &&
      (await git.ancestor(signedBase, b)) &&
      (await git.ancestor(signedBase, target)) &&
      (purpose === 'merge'
        ? targetTree === t
        : signed &&
          hash(section(signed.body, 'Brief')) === digest &&
          signed.meta.ticket.rev === doc?.meta.ticket.rev);
    refuse(bound, 'ci.approval', `adlc approve ${key}`, name);
    refuse(await signature(git, object, signers), 'ci.approval', `adlc approve ${key}`, name);
    if (action === 'sign') {
      await git.exec(['push', '--force', 'origin', `${object}:refs/tags/${name}`]);
      await git.exec(['update-ref', `refs/adlc-approvals/${name}`, object]);
    }
  } catch (error) {
    if (error instanceof Refusal && error.id === 'ci.approval') throw error;
    throw refusal('ci.approval', `adlc approve ${key}`, (error as Error).message);
  }
}

export async function confirmApproval(git: Git, doc: Document, head = doc.tip!) {
  const cmd = `adlc approve ${doc.meta.key}`;
  refuse(process.stdin.isTTY, 'approve.human', cmd);
  const key = doc.meta.key,
    t = await tree(git, head),
    text = section(doc.body, 'Brief'),
    disposition = text.match(/^Disposition: (.+)$/m)?.[1] ?? 'unsubmitted',
    reviewed = doc.meta.review?.sha ?? doc.meta.base.sha,
    stat = await git.exec(['diff', '--no-renames', '--stat', reviewed, head]);
  process.stderr.write(
    `Approve: ${key}\nhead: ${head}\ntree: ${t}\nBrief: ${disposition} — ${text}\nDiff vs reviewed commit:\n${stat}\n`.replace(
      /[^\P{Cc}\t\n\r]|\p{Cf}|\r(?!\n)/gu,
      '?',
    ),
  );
  const input = createInterface({ input: process.stdin, output: process.stderr });
  try {
    refuse((await input.question('Type yes to approve: ')).trim() === 'yes', 'approve.human', cmd);
  } finally {
    input.close();
  }
}

export async function checkSigning(git: Git, config: Config) {
  if (config.human.unsigned) return 'Unsigned approvals: TTY only, an accident guard';
  const allowed = await git.show(base(git), signersPath);
  refuse(
    allowed?.split('\n').some((l) => /^\S+ (?:namespaces="git" )?(?:ssh|ecdsa|sk)-/.test(l)) &&
      inScope(signersPath, config.protect.paths) &&
      config.human.key &&
      config.approval_repository,
    'ci.approval',
    signingNext,
    'Add each human public key to .adlc/allowed_signers; protect it and publish human.key plus approval_repository on base',
  );
  refuse(
    await signature(git, probe.tag, probe.signers, true),
    'ci.approval',
    'git --version',
    'Git must verify SSH signatures',
  );
}
