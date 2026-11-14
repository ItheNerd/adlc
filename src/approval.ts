import policy from '../templates/approval.json' with { type: 'json' };
import { mkdtemp, writeFile, rm, stat } from 'node:fs/promises';
import { tmpdir, homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { configSchema, type Config } from './config.js';
import { parseDocument } from 'yaml';
import { type Git, isSha, snapshot } from './git.js';
import { section, inScope, refuse, refusal, Refusal, quote, isAgent } from './contracts.js';
import { hash, loadSession, sessionPath, type Document } from './session.js';
import probe from '../templates/signing-test.json' with { type: 'json' };
import { proc } from './proc.js';

const { signingNext, signersPath } = policy;
const base = (git: Git) => `origin/${git.branch}`;
const tree = (git: Git, head: string) => git.exec(['rev-parse', `${head}^{tree}`]);
const humanRecord = (doc: Document, config: Config) => {
  const { meta: s, body } = doc;
  const records = [
    section(body, 'Answers'),
    s.authority ?? [],
    s.rounds.cap === config.rounds.cap ? null : s.rounds.cap,
    s.findings.filter((f) => f.status === 'waived'),
    Object.entries(s.gates).filter(([stage, g]) => stage !== 'office-hours' && g?.by === 'human'),
  ];
  return records.some((r) => (Array.isArray(r) ? r.length : r)) ? JSON.stringify(records) : '';
};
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
    ...(purpose === 'human' && doc ? [hash(humanRecord(doc, config))] : []),
  ]);
const options = (file: string) => [...policy.git, '-c', `gpg.ssh.allowedSignersFile=${file}`];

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
  purpose: 'brief' | 'merge' | 'human' | 'force',
  action: 'verify' | 'sign' = 'verify',
  against?: string,
) {
  const key = doc?.meta.key ?? '',
    next = key ? `adlc approve ${key}` : 'adlc status',
    treeSigned = purpose === 'merge' || purpose === 'force';
  // Trust the signed checkpoint; subsequent claim/stop changes must follow the agent protocol.
  async function history(trusted = '') {
    refuse(!trusted || (await git.ancestor(trusted, head)), 'ci.approval', next);
    const range = [head, ...(trusted ? [`^${trusted}`] : [])],
      path = sessionPath(key);
    const log = await git.exec([
      ...policy.history.filter((a) => a !== '--first-parent'),
      ...range,
      '--',
      path,
    ]);
    const commits = log.split('\n').filter(Boolean),
      paths = commits.map((sha) => `${sha}:${path}`);
    await snapshot(git, '', paths);
    let prev = trusted ? (await loadSession(git, key, trusted)).meta : undefined;
    const record = humanRecord(doc!, config);
    for (const sha of commits) {
      const entry = await loadSession(git, key, sha),
        s = entry.meta,
        a = prev?.claim,
        b = s.claim;
      const released = !!b.release && hash(b.release) === a?.token_hash;
      const claim = !a
        ? b.epoch === 1
        : (a.epoch === b.epoch &&
            a.token_hash === b.token_hash &&
            (a.holder === b.holder ? a.release === b.release : b.holder === null && released)) ||
          (a.holder === null &&
            b.holder !== null &&
            b.epoch === a.epoch + 1 &&
            !!b.token_hash &&
            !b.release);
      const stop =
        !prev?.wait ||
        JSON.stringify(prev.wait) === JSON.stringify(s.wait) ||
        (prev.wait.reason === 'approve-brief' && s.wait?.reason === 'scope-change');
      const drop =
        prev?.state === s.state ||
        (prev?.state !== 'dropped' && !['blocked', 'dropped'].includes(s.state));
      refuse(
        claim && stop && drop && humanRecord(entry, config) === record,
        'ci.approval',
        next,
        'Unsigned claim or human-stop transition',
      );
      prev = s;
    }
  }
  if (purpose === 'human' && doc && !humanRecord(doc, config))
    return action === 'verify' && (!config.human.unsigned || against) ? history() : undefined;
  if (config.human.unsigned && !against) {
    if (purpose !== 'merge') return;
    const protectedPaths = [...config.protect.paths, 'adlc.yaml', signersPath];
    if (!(await git.diff(base(git), head)).some((p) => inScope(p, protectedPaths))) return;
  }
  const digest = doc
      ? hash(purpose === 'human' ? humanRecord(doc, config) : section(doc.body, 'Brief'))
      : '',
    t = await tree(git, head),
    name = treeSigned ? `adlc/${purpose}/${t}` : `adlc/${key}/${purpose}/${digest.slice(7)}`,
    ref = `refs/${action === 'sign' ? 'tags' : 'adlc-approvals'}/${name}`,
    b = (await git.tip(against ?? base(git)))!;
  if (action === 'sign')
    refuse(
      await git.ancestor(b, head),
      'ci.approval',
      `adlc update ${key}`,
      'Session base is stale',
    );
  try {
    const signers = await git.show(b, signersPath),
      configured = config.approval_repository && inScope(signersPath, config.protect.paths);
    refuse(signers && configured, 'ci.approval', signingNext);
    if (action === 'sign') {
      refuse(config.human.key, 'ci.approval', signingNext);
      const privateKey = resolve(config.human.key.replace(/^~(?=[/\\])/, homedir())),
        request = message(config, doc, purpose, b, t),
        args = ['tag', '-s', '-f', '-m', request, name, head];
      const argv = [...options(''), '-c', `user.signingKey=${privateKey}`, ...args];
      const signed = await git.run(argv, { env: { SSH_AUTH_SOCK: undefined }, terminal: true });
      refuse(signed.code === 0, 'ci.approval', next);
    }
    const object = (await git.run(['rev-parse', '--verify', ref])).stdout.trim();
    refuse(object, 'ci.approval', next, 'No approval tag for this tree');
    const raw = await git.exec(['cat-file', 'tag', object]);
    const match = raw.match(
      /^object ([a-f0-9]+)\ntype commit\ntag ([^\n]+)\ntagger [^\n]+\n\n([^\n]+)\n-----BEGIN SSH SIGNATURE-----\n/,
    );
    refuse(match?.[2] === name, 'ci.approval', next, name);
    const target = match[1]!,
      targetTree = await tree(git, target),
      context = JSON.parse(match[3]!) as string[],
      signed =
        (purpose === 'merge' && doc) ||
        (context[2] ? await loadSession(git, context[2], target).catch(() => null) : null),
      signedBase = purpose === 'merge' ? b : context[4]!;
    const bound =
      isSha(signedBase) &&
      match[3] === message(config, signed, purpose, signedBase, targetTree) &&
      (await git.ancestor(signedBase, b)) &&
      (await git.ancestor(signedBase, target)) &&
      (treeSigned
        ? targetTree === t
        : purpose === 'human'
          ? signed && humanRecord(signed, config) === humanRecord(doc!, config)
          : signed &&
            hash(section(signed.body, 'Brief')) === digest &&
            signed.meta.ticket.rev === doc?.meta.ticket.rev);
    refuse(bound, 'ci.approval', next, name);
    refuse(await signature(git, object, signers), 'ci.approval', next, name);
    if (purpose === 'human' && doc && action === 'verify') await history(target);
    if (purpose === 'merge' && signed)
      await approval(git, config, signed, target, 'human', 'verify', against);
    if (action === 'sign') {
      await git.exec(['push', '--force', 'origin', `${object}:refs/tags/${name}`]);
      await git.exec(['update-ref', `refs/adlc-approvals/${name}`, object]);
    }
  } catch (error) {
    if (error instanceof Refusal && error.id === 'ci.approval') throw error;
    throw refusal('ci.approval', next, (error as Error).message);
  }
}

export const authorize =
  (git: Git, config: Config, confirm = false) =>
  async (doc: Document, sha: string) => {
    if (doc.tip)
      await approval(git, config, await loadSession(git, doc.meta.key, doc.tip), doc.tip, 'human');
    if (confirm) await confirmApproval(git, doc, sha);
    await approval(git, config, doc, sha, 'human', 'sign');
  };

export async function baseHistory(git: Git, fix = false) {
  const head = (await git.tip(base(git)))!,
    anchor = (await git.run(['config', '--local', '--get', 'adlc.trustAnchor'])).stdout.trim(),
    next = `git log --first-parent -p ${base(git)}`,
    descends = !anchor || (isSha(anchor) && (await git.ancestor(anchor, head)));
  refuse(descends, 'ci.approval', next, policy.anchorChanged);
  const commits = (await git.exec([...policy.history, head])).split('\n');
  const paths = commits.flatMap((c) => [`${c}:adlc.yaml`, `${c}:${signersPath}`]);
  await snapshot(git, '', paths);
  let trusted: { sha: string; config: Config } | undefined;
  let verified = false;
  for (const sha of commits) {
    const yaml = parseDocument((await git.show(sha, 'adlc.yaml')) ?? ''),
      config = yaml.errors.length ? undefined : configSchema.safeParse(yaml.toJS()).data;
    if (trusted) {
      try {
        await approval(git, trusted.config, null, sha, 'merge', 'verify', trusted.sha);
        verified = true;
        refuse(config, 'ci.approval', policy.signingNext);
      } catch {
        throw refusal(
          'ci.approval',
          next,
          `Unapproved base history at ${sha}; last verified point ${trusted.sha}. Ask the repository owner to restore the base and land a signed merge`,
        );
      }
    }
    if (config && (trusted || (!config.human.unsigned && (await git.show(sha, signersPath)))))
      trusted = { sha, config };
  }
  if (trusted && !anchor) {
    refuse(fix, 'ci.approval', 'adlc doctor --fix', policy.anchorMissing);
    refuse(!isAgent(), 'ci.approval', 'adlc doctor --fix', 'Trust anchor writes are human-only');
    await git.exec(['config', '--local', 'adlc.trustAnchor', head]);
  }
  return verified;
}

export async function confirmApproval(git: Git, doc: Document, head = doc.tip!) {
  const cmd = `adlc approve ${doc.meta.key}`;
  refuse(process.stdin.isTTY, 'approve.human', cmd);
  const key = doc.meta.key,
    t = await tree(git, head),
    text = section(doc.body, 'Brief'),
    reviewed = doc.meta.review?.sha ?? doc.meta.base.sha,
    stat = await git.exec(['diff', '--no-renames', '--stat', reviewed, head]),
    prompt = `Approve: ${key}\nhead: ${head}\ntree: ${t}\nBrief: ${text}\nAnswers:\n${section(doc.body, 'Answers')}\nDiff vs reviewed commit:\n${stat}\n`;
  process.stderr.write(prompt.replace(/[^\P{Cc}\t\n\r]|\p{Cf}|\r(?!\n)/gu, '?'));
  const input = createInterface({ input: process.stdin, output: process.stderr });
  try {
    refuse((await input.question('Type yes to approve: ')).trim() === 'yes', 'approve.human', cmd);
  } finally {
    input.close();
  }
}

export async function checkSigning(git: Git, config: Config, setupOnly = false) {
  if (config.human.unsigned) return policy.unsigned;
  const allowed = await git.show(base(git), signersPath);
  refuse(
    allowed?.split('\n').some((l) => /^\S+ (?:namespaces="git" )?(?:ssh|ecdsa|sk)-/.test(l)) &&
      inScope(signersPath, config.protect.paths) &&
      config.human.key &&
      config.approval_repository,
    'ci.approval',
    signingNext,
    policy.policy,
  );
  if (setupOnly) return;
  const key = resolve(config.human.key!.replace(/^~(?=[/\\])/, homedir())),
    create = `ssh-keygen -t ed25519 -f ${quote(key)}`,
    change = `ssh-keygen -p -f ${quote(key)}`;
  refuse(await stat(key).catch(() => false), 'ci.approval', create, policy.missing);
  const capable = await signature(git, probe.tag, probe.signers, true);
  refuse(capable, 'ci.approval', 'git --version', 'Git must verify SSH signatures');
  const unlocked = await proc(['ssh-keygen', '-y', '-P', '', '-f', key]);
  const secure = unlocked.code !== 0 && /incorrect passphrase/i.test(unlocked.stderr),
    detail = unlocked.code === 0 ? policy.unencrypted : policy.invalid;
  refuse(secure, 'ci.approval', change, detail);
}
