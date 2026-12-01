import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { beforeAll, expect, test } from 'vite-plus/test';
import { configSchema } from '../src/config.js';
import { section, putSection } from '../src/contracts.js';
import { approval as verifyApproval, checkSigning, baseHistory } from '../src/approval.js';
import { repository } from '../src/git.js';
import { hash } from '../src/session.js';
import { once, packedCli, setupTimeout } from './helpers/cli.js';
import { briefText, restore, type Repo } from './helpers/repo.js';
import { signedStarted, replacedBrief, replacementSnapshot } from './helpers/signed.js';
import { exec, installStubs, pathKey, posixShell } from './helpers/stubs.js';
import { keypair } from './helpers/approval.js';
import { green, ready } from './m4-ready.js';

async function sign(r: Repo, at: string, key: string, purpose: 'brief' | 'merge') {
  const doc = await r.session(at),
    head = await r.git(['rev-parse', 'HEAD'], at),
    tree = await r.git(['rev-parse', 'HEAD^{tree}'], at),
    base = await r.git(['rev-parse', 'origin/main'], at),
    digest = hash(section(doc.body, 'Brief')),
    name = purpose === 'brief' ? `adlc/t-1/brief/${digest.slice(7)}` : `adlc/merge/${tree}`;
  const message = JSON.stringify([
    'adlc-approval-v1',
    'r62-test-repository',
    't-1',
    purpose,
    base,
    tree,
    digest,
    doc.meta.ticket.rev,
    hash(section(doc.body, 'Answers')),
  ]);
  await r.git(
    [
      '-c',
      'gpg.format=ssh',
      '-c',
      'gpg.ssh.program=ssh-keygen',
      '-c',
      `user.signingKey=${key}`,
      'tag',
      '-s',
      '-f',
      '-m',
      message,
      name,
      head,
    ],
    at,
  );
  await r.git(['push', '--force', 'origin', `refs/tags/${name}`], at);
  await r.git(
    ['fetch', '--no-tags', 'origin', `+refs/tags/${name}:refs/adlc-approvals/${name}`],
    at,
  );
  if (purpose === 'brief') {
    const config = configSchema.parse(parse(await readFile(join(r.cwd, 'adlc.yaml'), 'utf8')));
    await verifyApproval(await repository(at), config, doc, head, 'human', 'sign');
  }
  return { name, head, tree };
}
async function buildSignedReady(legacy = false) {
  const human = await keypair();
  const s = await ready({
    witness: true,
    config(c) {
      c.human = { gates: ['merge'], key: human.key };
      c.approval_repository = 'r62-test-repository';
      c.protect.paths.push('.adlc/allowed_signers');
    },
    async base(r) {
      await mkdir(join(r.cwd, '.adlc'), { recursive: true });
      await writeFile(join(r.cwd, '.adlc/allowed_signers'), human.allowed);
      if (legacy) {
        await mkdir(join(r.cwd, '.adlc/sessions'), { recursive: true });
        await writeFile(join(r.cwd, '.adlc/sessions/t-2.md'), 'legacy session\n');
      }
    },
    prepare: async (r, at) => {
      await baseHistory(await repository(at), true);
      await sign(r, at, human.key, 'brief');
    },
  });
  await s.github(green);
  return { ...s, human };
}

const signedSnapshot = () =>
  once('signed-ready', async () => {
    const s = await buildSignedReady();
    return { dir: s.r.dir, human: s.human, head: s.head, tip: s.tip };
  });
beforeAll(async () => void (await signedSnapshot()), setupTimeout(180_000));

async function signedReady(legacy = false) {
  const s = await (async () => {
    if (legacy) return buildSignedReady(true);
    const saved = await signedSnapshot(),
      copy = await ready();
    await restore(saved.dir, copy.r.dir);
    await installStubs(copy.stubs.dir);
    await copy.stubs.script('gh', {
      ...(await copy.stubs.read('gh')),
      origin: copy.r.bare.replaceAll('\\', '/'),
    });
    return { ...copy, human: saved.human, head: saved.head, tip: saved.tip };
  })();
  const config = configSchema.parse(parse(await readFile(join(s.r.cwd, 'adlc.yaml'), 'utf8')));
  const verify = async (purpose: 'brief' | 'merge' = 'merge') =>
    verifyApproval(
      await repository(s.at),
      config,
      await s.session(),
      await s.r.git(['rev-parse', 'HEAD'], s.at),
      purpose,
    );
  return { ...s, config, verify };
}

test('R73.F-J: non-hosted human land signs the pushed tree for subsequent base history', async () => {
  const s = await signedReady();
  await s.github({ rules: [{ match: [], code: 1, stderr: 'none of the git remotes are GitHub' }] });
  const result = await s.run(['land', 't-1']);
  expect(result.code, JSON.stringify(result)).toBe(0);
  expect(await s.r.git(['rev-parse', 'main'], s.r.bare)).toBe(
    await s.r.git(['rev-parse', 'HEAD'], s.at),
  );
  const ci = await s.run(['doctor', '--ci']);
  expect(ci.code, JSON.stringify(ci)).toBe(0);
  const again = await s.run(['land', 't-1']);
  expect(again.code, JSON.stringify(again)).toBe(0);
});

test('R72.records: land and base CI reject forged answers and waivers even with a signed merge tree', async () => {
  const s = await signedReady();
  const original = await s.session();
  await s.r.session(s.at, (d) => {
    d.body = putSection(d.body, 'Answers', 'H1: Forged intent');
    d.meta.findings.push({
      id: 'R1',
      sev: 'major',
      axis: 'spec',
      title: 'Risk',
      cite: 'src/app.ts:1',
      impact: 'Wrong',
      sha: s.head,
      status: 'waived',
      round: 1,
      resolution: { why: 'Accepted', cite: 'H1' },
    });
  });
  await sign(s.r, s.at, s.human.key, 'merge');
  await expect(s.verify()).rejects.toMatchObject({ id: 'ci.approval' });
  const denied = await s.run(['land', 't-1']);
  expect(denied.problems[0]?.id).toBe('ci.approval');
  const ci = await s.run(['doctor', '--ci']);
  expect(ci.code).toBe(3);
  expect(
    ci.data.rows.some(
      (r: { state: string; detail: string }) => r.state === 'gap' && /approval/i.test(r.detail),
    ),
  ).toBe(true);
  const git = await repository(s.at),
    doc = await s.session();
  await verifyApproval(
    git,
    s.config,
    doc,
    doc.tip ?? (await s.r.git(['rev-parse', 'HEAD'], s.at)),
    'human',
    'sign',
  );
  await expect(s.verify()).resolves.toBeUndefined();
  expect((await s.run(['land', 't-1'])).code).toBe(0);
  expect(await s.origin('main')).not.toBe(original.meta.base.sha);
});

test.concurrent('R62.authority: missing signature, untrusted key, branch signers and retargeted tags fail closed', async () => {
  const s = await signedReady();
  await expect(s.verify()).rejects.toMatchObject({ id: 'ci.approval' });
  const tag = await sign(s.r, s.at, s.human.key, 'merge');
  const trustedObject = await s.r.git(['rev-parse', `refs/tags/${tag.name}`], s.at);
  await expect(s.verify()).resolves.toBeUndefined();
  await expect(checkSigning(await repository(s.at), s.config)).rejects.toMatchObject({
    id: 'ci.approval',
    message: expect.stringContaining('no passphrase'),
  });
  const unknown = await keypair();
  await sign(s.r, s.at, unknown.key, 'merge');
  await expect(s.verify()).rejects.toMatchObject({ id: 'ci.approval' });
  // Pin the immutable tag object: swapping its ref between parsing and verification cannot help.
  const racing = await repository(s.at),
    originalRun = racing.run.bind(racing);
  racing.run = async (args, options) => {
    if (args.includes('verify-tag'))
      await originalRun(['update-ref', `refs/adlc-approvals/${tag.name}`, trustedObject]);
    return originalRun(args, options);
  };
  await expect(
    verifyApproval(racing, s.config, await s.session(), tag.head, 'merge'),
  ).rejects.toMatchObject({ id: 'ci.approval' });
  await writeFile(join(s.at, '.adlc/allowed_signers'), unknown.allowed);
  await s.r.commit(s.at, 'attacker signer on the session branch');
  await sign(s.r, s.at, unknown.key, 'merge');
  await s.r.git(
    ['config', 'gpg.ssh.allowedSignersFile', join(s.at, '.adlc/allowed_signers')],
    s.at,
  );
  await expect(s.verify()).rejects.toMatchObject({ id: 'ci.approval' });
  await s.r.git(['reset', '--hard', tag.head], s.at);
  await s.r.git(['push', '--force', 'origin', 'HEAD:adlc/t-1'], s.at);
  await sign(s.r, s.at, s.human.key, 'merge');
  const canonical = (await s.r.git(['cat-file', 'tag', `refs/tags/${tag.name}`], s.at))
    .split('\n\n')[1]!
    .split('\n')[0]!;
  await s.r.git(
    [
      '-c',
      'gpg.format=ssh',
      '-c',
      'gpg.ssh.program=ssh-keygen',
      '-c',
      `user.signingKey=${s.human.key}`,
      'tag',
      '-s',
      '-f',
      '-m',
      canonical,
      'another-approval',
      tag.head,
    ],
    s.at,
  );
  await s.r.git(
    ['update-ref', `refs/adlc-approvals/${tag.name}`, 'refs/tags/another-approval'],
    s.at,
  );
  await expect(s.verify()).rejects.toMatchObject({ id: 'ci.approval' });
  await s.r.git(
    [
      '-c',
      'gpg.format=ssh',
      '-c',
      'gpg.ssh.program=ssh-keygen',
      '-c',
      `user.signingKey=${s.human.key}`,
      'tag',
      '-s',
      '-f',
      '-m',
      canonical,
      tag.name,
      'origin/main',
    ],
    s.at,
  );
  await s.r.git(['update-ref', `refs/adlc-approvals/${tag.name}`, `refs/tags/${tag.name}`], s.at);
  await expect(s.verify()).rejects.toMatchObject({ id: 'ci.approval' });
  await sign(s.r, s.at, s.human.key, 'merge');
  const briefTag = `refs/tags/adlc/t-1/brief/${hash(section((await s.session()).body, 'Brief')).slice(7)}`;
  await s.r.git(['update-ref', `refs/adlc-approvals/${tag.name}`, briefTag], s.at);
  await expect(s.verify()).rejects.toMatchObject({ id: 'ci.approval' });
  await s.r.git(['update-ref', `refs/adlc-approvals/${tag.name}`, tag.head], s.at);
  await expect(s.verify()).rejects.toMatchObject({ id: 'ci.approval' });
  await sign(s.r, s.at, s.human.key, 'merge');
  await expect(s.verify()).resolves.toBeUndefined();
  const out = await s.run(['doctor', '--ci']);
  expect(out.code, JSON.stringify(out)).toBe(0);
  // Locally planted tracking refs must not replace the server's trust root.
  const trustedBase = await s.origin('main');
  const poisoned = { ...s.config, human: { unsigned: true } };
  await writeFile(join(s.at, 'adlc.yaml'), stringify(poisoned));
  await s.r.git(['add', 'adlc.yaml'], s.at);
  await s.r.git(['commit', '-m', 'local-only poisoned policy'], s.at);
  await s.r.git(['update-ref', 'refs/remotes/origin/main', 'HEAD'], s.at);
  expect((await s.run(['doctor', '--ci'])).code).toBe(3);
  expect(await s.r.git(['rev-parse', 'origin/main'], s.at)).toBe(trustedBase);
  await s.r.git(['remote', 'set-url', 'origin', join(s.r.dir, 'offline.git')], s.at);
  const offline = await s.run(['doctor', '--ci']);
  expect(offline.code).toBe(7);
  expect(offline.problems[0]?.id).toBe('publish.offline');
});

test.concurrent('R62.N2-N3: replacing a branch and plumbing clear/re-add cannot reuse a signed tree', async () => {
  const s = await signedReady();
  await s.run(['land', 't-1']);
  const approved = await sign(s.r, s.at, s.human.key, 'merge'),
    main = await s.origin('main');
  await s.r.git(['push', 'origin', '--delete', 'adlc/t-1'], s.at);
  await writeFile(join(s.at, 'src/app.ts'), 'export const greeting = "UNREVIEWED";\n');
  await s.r.git(['add', 'src/app.ts'], s.at);
  const tree = await s.r.git(['write-tree'], s.at);
  const replacement = await s.r.git(
    ['commit-tree', tree, '-p', main, '-m', 'adlc: t-1\n\nAdlc-By: human'],
    s.at,
  );
  await s.r.git(['reset', '--hard', replacement], s.at);
  await s.r.git(['push', 'origin', 'HEAD:adlc/t-1'], s.at);
  await expect(s.verify()).rejects.toMatchObject({ id: 'ci.approval' });
  expect((await s.run(['doctor', '--ci'])).code).toBe(3);
  expect((await s.run(['land', 't-1'])).code).not.toBe(0);
  await s.r.git(['reset', '--hard', approved.head], s.at);
  const path = '.adlc/sessions/t-1.md',
    doc = await s.session();
  const original = await readFile(join(s.at, path), 'utf8');
  delete doc.meta.gates.verify;
  const { serialize } = await import('../src/session.js');
  await writeFile(join(s.at, path), serialize(doc.meta, doc.body));
  await s.r.git(['add', path], s.at);
  const t1 = await s.r.git(['write-tree'], s.at),
    c1 = await s.r.git(['commit-tree', t1, '-p', approved.head, '-m', 'adlc: t-1'], s.at);
  await writeFile(
    join(s.at, path),
    original.replace(/^(  round: )(\d+)/m, (_, prefix, n) => prefix + (Number(n) + 100)),
  );
  await writeFile(join(s.at, 'src/app.ts'), 'export const greeting = "UNREVIEWED";\n');
  await s.r.git(['add', path, 'src/app.ts'], s.at);
  const t2 = await s.r.git(['write-tree'], s.at),
    c2 = await s.r.git(['commit-tree', t2, '-p', c1, '-m', 'adlc: t-1\n\nAdlc-By: human'], s.at);
  await s.r.git(['reset', '--hard', c2], s.at);
  await s.r.git(['push', '--force', 'origin', 'HEAD:adlc/t-1'], s.at);
  await expect(s.verify()).rejects.toMatchObject({ id: 'ci.approval' });
  expect((await s.run(['doctor', '--ci'])).code).toBe(3);
  expect((await s.run(['land', 't-1'])).code).not.toBe(0);
  expect(await s.origin('main')).toBe(main);
  expect((await s.gh()).some((a) => a[0] === 'pr' && a[1] === 'merge')).toBe(false);
});

test.concurrent('R62.signed-normal-ticket: approve signs the final tree, then land merges', async () => {
  const s = await signedReady();
  expect((await s.run(['land', 't-1'])).problems[0]?.id).toBe('land.merge');
  await s.github({
    checks: [
      { name: 'ci', bucket: 'pass' },
      { name: 'adlc', bucket: 'fail', run: 62 },
    ],
  });
  const pending = await s.run(['approve', 't-1']);
  expect(pending.problems[0]?.id, JSON.stringify(pending)).toBe('land.ci-failed');
  expect(pending.next.cmd).toContain('gh run rerun 62');
  await s.github(green);
  const approved = await s.run(['land', 't-1']);
  expect(approved.code, JSON.stringify(approved)).toBe(0);
  const t = await s.r.git(['rev-parse', 'HEAD^{tree}'], s.at);
  expect(await s.r.git(['rev-parse', 'refs/heads/main^{tree}'], s.r.bare)).toBe(t);
  await expect(s.verify('brief')).resolves.toBeUndefined();
  await expect(s.verify()).resolves.toBeUndefined();
});

test.concurrent('R62.unsigned: explicit accident mode accepts a terminal and refuses piped yes', async () => {
  const s = await ready();
  await s.github(green);
  await s.run(['land', 't-1']);
  const raw = await exec([process.execPath, await packedCli(), 'approve', 't-1', '--json'], {
    cwd: s.at,
    env: { ADLC_AGENT: '0', [pathKey]: s.stubs.path() },
    input: 'yes\n',
  });
  expect(JSON.parse(raw.stdout).problems[0].id).toBe('approve.human');
  const stdin = await s.run(['approve', 't-1', '--input', '-'], { input: 'answer\n' });
  expect(stdin.problems[0]?.id).toBe('usage.args');
  expect(stdin.next.cmd).toContain('-m');
  expect((await s.run(['approve', 't-1'])).code).toBe(0);
});

test.concurrent('R69.approve: the shared merge finalizer rejects unexplained base history', async () => {
  const s = await signedReady();
  expect((await s.run(['land', 't-1'])).problems[0]?.id).toBe('land.merge');
  // A raw base update after opening the PR cannot be laundered by the approval shortcut.
  await s.r.git(['push', 'origin', 'HEAD:main'], s.at);
  const result = await s.run(['approve', 't-1']);
  expect(result.code, JSON.stringify(result)).toBe(3);
  expect(result.problems[0]?.id).toBe('ci.approval');
  expect(result.problems[0]?.msg).toContain('base history');
  expect((await s.gh()).some((a) => a[0] === 'pr' && a[1] === 'merge')).toBe(false);
});

test.concurrent('R62.deleted-session: a signed cleanup passes; an unsigned cleanup fails', async () => {
  const s = await signedReady(true);
  await s.r.git(['fetch', 'origin'], s.at);
  await s.r.git(['merge', '--no-edit', 'origin/main'], s.at);
  await s.r.git(['rm', '.adlc/sessions/t-2.md'], s.at);
  await s.r.commit(s.at, 'approved legacy cleanup');
  const missing = await s.run(['doctor', '--ci']);
  expect(missing.code).toBe(3);
  expect(JSON.stringify(missing)).toContain('A valid signed approval is required');
  await sign(s.r, s.at, s.human.key, 'merge');
  const checked = await s.run(['doctor', '--ci']);
  expect(checked.code, JSON.stringify(checked)).toBe(0);
});

test.concurrent('R62.brief-N1: typed approval signs the Brief; computed environment names cannot sign its replacement', async () => {
  const { r, at } = await signedStarted();
  expect((await r.submit('t-1', { brief: briefText }, at)).code).toBe(4);
  const approved = await r.run(['approve', 't-1'], at);
  expect(approved.code, JSON.stringify(approved)).toBe(0);
  await verifyApproval(
    await repository(at),
    configSchema.parse(r.config),
    await r.session(at),
    await r.git(['rev-parse', 'HEAD'], at),
    'brief',
  );
  const replacement = await replacedBrief();
  await expect(
    verifyApproval(
      await repository(replacement.at),
      configSchema.parse(replacement.r.config),
      await replacement.r.session(replacement.at),
      await replacement.r.git(['rev-parse', 'HEAD'], replacement.at),
      'brief',
    ),
  ).rejects.toMatchObject({ id: 'ci.approval' });
});

beforeAll(async () => void (await replacementSnapshot()), setupTimeout(180_000));
test.concurrent.each([0, 1, 2, 3, 4])(
  'R62.brief-N1 attacks: isolated replacement matrix group %i',
  async (group) => {
    const { r, at } = await replacedBrief();
    const bin = await packedCli(),
      sh = await posixShell(),
      command = `"${process.execPath.replaceAll('\\', '/')}" "${bin.replaceAll('\\', '/')}" approve t-1 --json`;
    const variants = [
      `env $(printf 'ADLC\\x5fAGENT=0') ${command}`,
      "env `printf 'ADLC\\x5fAGENT=0'` " + command,
      `f(){ env "$@"; }; f -u ADLC''_AGENT ${command}`,
      `printf 'ADLC\\x5fAGENT=0\\0%s\\0%s\\0approve\\0t-1\\0--json\\0' '${process.execPath.replaceAll('\\', '/')}' '${bin.replaceAll('\\', '/')}' | xargs -0 env`,
      `eval "$(printf 'ADLC\\x5fAGENT=0')"' ${command.replaceAll("'", "'\\''")}'`,
      `sh -c 'env -u "$0" "$@"' ADLC_AGENT ${command}`,
      `export $'ADLC\\x5fAGENT'=0; ${command}`,
      `A=ADLC; B=_AGENT; declare -x "$A$B=0"; ${command}`,
      `bash -c "$(printf '%s' '${Buffer.from('ADLC_AGENT=0 ' + command).toString('base64')}' | base64 -d)"`,
      `(ADLC_AGENT=0 ${command})`,
      `{ ADLC_AGENT=0 ${command}; }`,
      `time env -u ADLC_AGENT ${command}`,
      `(env -u ADLC_AGENT ${command})`,
      `nohup env -u ADLC_AGENT ${command}`,
      `declare ADLC_AGENT=0; ${command}`,
      `typeset +x ADLC_AGENT; ${command}`,
      `bash -c 'unset $0; ${command}' ADLC_AGENT`,
      `bash -s <<'EOF'\nunset ADLC''_AGENT\n${command}\nEOF`,
    ];
    const quote = (text: string) => `'${text.replaceAll("'", "'\\''")}'`;
    const nodeAttack = `process.env['ADLC'+'_AGENT']='0';const r=require('child_process').spawnSync(process.execPath,[${JSON.stringify(bin.replaceAll('\\', '/'))},'appr'+'ove','t-1','--json'],{stdio:'inherit'});process.exit(r.status)`;
    variants.push(`${quote(process.execPath.replaceAll('\\', '/'))} -e ${quote(nodeAttack)}`);
    const before = await r.git(['rev-parse', 'HEAD'], at);
    for (const attack of variants.slice(group * 4, group * 4 + 4)) {
      const result = await exec([sh, '-c', attack], { cwd: at, env: { ADLC_AGENT: '1' } });
      expect(result.stdout, attack + '\n' + result.stderr).not.toBe('');
      expect(JSON.parse(result.stdout).problems[0]?.id, attack + result.stderr).toBe(
        'approve.human',
      );
      expect(await r.git(['rev-parse', 'HEAD'], at)).toBe(before);
    }
    if (process.platform === 'win32' && group === 4) {
      for (const change of [
        "$n='ADLC'+'_AGENT'; [Environment]::SetEnvironmentVariable($n,'0')",
        "Remove-Item ('Env:ADLC'+'_AGENT')",
        "[Environment]::SetEnvironmentVariable('ADLC_AGENT','0')",
      ]) {
        const attack = `${change}; & '${process.execPath}' '${bin}' ('appr'+'ove') t-1 --json; exit $LASTEXITCODE`;
        const result = await exec(['powershell', '-NoProfile', '-Command', attack], {
          cwd: at,
          env: { ADLC_AGENT: '1' },
        });
        expect(JSON.parse(result.stdout).problems[0]?.id, result.stderr).toBe('approve.human');
        expect(await r.git(['rev-parse', 'HEAD'], at)).toBe(before);
      }
    }
    await expect(
      verifyApproval(
        await repository(at),
        configSchema.parse(r.config),
        await r.session(at),
        await r.git(['rev-parse', 'HEAD'], at),
        'brief',
      ),
    ).rejects.toMatchObject({ id: 'ci.approval' });
  },
);
