import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse } from 'yaml';
import { expect, test } from 'vite-plus/test';
import pkg from '../package.json' with { type: 'json' };
import { loadConfig, type Config } from '../src/config.js';
import { putSection, section } from '../src/contracts.js';
import { repository } from '../src/git.js';
import { doctorChecks } from '../src/land.js';
import { hash } from '../src/session.js';
import { briefText, repo } from './helpers/repo.js';
import { exec, installStubs, pathKey, posixShell } from './helpers/stubs.js';
import { green, ready, rewrite } from './m4-ready.js';

// `doctor` is M3's command (src/setup.ts); these are the checks land hands it, run as it will
// run them: in the checked-out PR head, with the config of origin's default branch.
const [protection, workflow, session] = doctorChecks;
async function doctor(
  check: (typeof doctorChecks)[number] | undefined,
  at: string,
  edit?: (c: Config) => void,
) {
  const git = await repository(at),
    { config } = await loadConfig(git, pkg.version, pkg.name);
  edit?.(config);
  return check!(git, config);
}
/** Run `fn` as CI would: with the PR's labels in ADLC_PR_LABELS. */
async function labelled<T>(labels: string, fn: () => Promise<T>) {
  process.env.ADLC_PR_LABELS = labels;
  try {
    return await fn();
  } finally {
    delete process.env.ADLC_PR_LABELS;
  }
}

test('ci.doctor-detects-forged-brief: a Brief or hash not written by a human approval', async () => {
  const s = await ready();
  // Positive control: an approved, verified session passes.
  await expect(doctor(session, s.at)).resolves.toBeUndefined();
  // An agent rewrites the Brief and recomputes its hash with plain git.
  await rewrite(s.r, s.at, 'tidy', (doc) => {
    doc.body = putSection(doc.body, 'Brief', briefText.replace('New greeting', 'Anything at all'));
    doc.meta.brief_hash = hash(section(doc.body, 'Brief'));
  });
  await expect(doctor(session, s.at)).rejects.toMatchObject({ code: 3, id: 'ci.approval' });
  await rewrite(s.r, s.at, 'tidy', (doc) => {
    doc.body = putSection(doc.body, 'Brief', briefText.replace('New greeting', 'Something else'));
  });
  const forged = doctor(session, s.at);
  await expect(forged).rejects.toMatchObject({ id: 'ci.brief-hash' });
  await expect(forged).rejects.toMatchObject({ cmd: 'git diff --no-renames origin/main...HEAD' });
});

test('ci.doctor-detects-forged-brief: missing gates and open majors fail too', async () => {
  const s = await ready({
    session: (doc) => {
      delete doc.meta.gates.gather;
    },
  });
  await expect(doctor(session, s.at)).rejects.toMatchObject({ id: 'ci.gates' });
  await rewrite(s.r, s.at, 'restore', (doc) => {
    doc.meta.gates.gather = doc.meta.gates.grill!;
  });
  await expect(doctor(session, s.at)).resolves.toBeUndefined();
  await rewrite(s.r, s.at, 'review', (doc) => {
    const finding = { id: 'R1', sev: 'blocker' as const, axis: 'spec' as const, title: 'Wrong' };
    doc.meta.findings = [
      { ...finding, cite: 'src/app.ts:1', sha: s.head, status: 'open', round: 1 },
    ];
  });
  await expect(doctor(session, s.at)).rejects.toMatchObject({ id: 'ci.gates' });
  await rewrite(s.r, s.at, 'break', (doc) => {
    doc.meta.stage = 'shipping' as 'land';
  });
  await expect(doctor(session, s.at)).rejects.toMatchObject({ code: 2, id: 'session.invalid' });
});

test('ci.protected-path-needs-label: adlc-protected, and adlc-config for adlc.yaml', async () => {
  const s = await ready();
  const protect = (c: Config) => {
    c.protect.paths = ['migrations/**'];
  };
  await mkdir(join(s.at, 'migrations'));
  await writeFile(join(s.at, 'migrations/1.sql'), 'select 1;\n');
  await s.r.commit(s.at, 'migration');
  await expect(doctor(session, s.at, protect)).rejects.toMatchObject({
    id: 'ci.label',
    message: 'The change needs the adlc-protected label',
  });
  await labelled('bug,adlc-protected', () =>
    expect(doctor(session, s.at, protect)).resolves.toBeUndefined(),
  );
  // Negative control: the path matters only while the base's config protects it.
  await expect(doctor(session, s.at)).resolves.toBeUndefined();

  await writeFile(join(s.at, 'adlc.yaml'), `${await readFile(join(s.at, 'adlc.yaml'), 'utf8')}\n`);
  await s.r.commit(s.at, 'loosen the gates');
  await expect(doctor(session, s.at)).rejects.toMatchObject({
    id: 'ci.label',
    message: 'The change needs the adlc-config label',
  });
  await labelled('adlc-protected', () =>
    expect(doctor(session, s.at)).rejects.toMatchObject({
      id: 'ci.label',
      message: 'The change needs the adlc-config label',
    }),
  );
  await labelled('adlc-config', () => expect(doctor(session, s.at)).resolves.toBeUndefined());
});

test('ci.ui-cite-resolves: a [ui] AC needs an evidence file present at review.sha', async () => {
  const image = '.adlc/evidence/t-1/home.png';
  const s = await ready({
    brief: briefText.replace('AC1: ', 'AC1: [ui] '),
    review: { findings: [], ac_confirmed: [{ ac: 'AC1', cite: image }] },
    before: async (_r, at) => {
      await mkdir(join(at, '.adlc/evidence/t-1'), { recursive: true });
      await writeFile(
        join(at, image),
        Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL1kAAAAASUVORK5CYII=',
          'base64',
        ),
      );
    },
  });
  const cite = (path: string) =>
    rewrite(s.r, s.at, 'review', (doc) => {
      doc.body = putSection(doc.body, 'Plan', `AC1 confirmed by ${path}`);
      doc.meta.review!.ac_confirmed = path ? [{ ac: 'AC1', cite: path }] : [];
    });
  await expect(doctor(session, s.at)).resolves.toBeUndefined();
  await cite('');
  // No cite at all: nothing was seen.
  await expect(doctor(session, s.at)).rejects.toMatchObject({ id: 'ci.ui-cite' });
  await cite('.adlc/evidence/t-1/never-taken.png');
  await expect(doctor(session, s.at)).rejects.toMatchObject({ id: 'ci.ui-cite' });
  await cite(image);
  await expect(doctor(session, s.at)).resolves.toBeUndefined();
  // land removes the directory before the PR: the cite still resolves, at review.sha.
  await s.github(green);
  expect((await s.run(['land', 't-1'])).problems[0].id).toBe('land.merge');
  await expect(doctor(session, s.at)).resolves.toBeUndefined();
});

test('ci.version-from-base: the template reads `requires` from the base adlc.yaml', async () => {
  const flow = parse(await readFile('templates/ci.yml', 'utf8'));
  const steps: { id?: string; run?: string; if?: string }[] = flow.jobs.ci.steps;
  const version = steps.find((step) => step.id === 'adlc')!;
  const r = await repo(),
    output = join(r.dir, 'github-output');
  const read = async (base: string) => {
    await writeFile(output, '');
    const env = { GITHUB_BASE_REF: base, GITHUB_OUTPUT: output };
    const result = await exec([await posixShell(), '-c', version.run!], { cwd: r.cwd, env });
    return { ...result, output: await readFile(output, 'utf8') };
  };
  expect((await read('main')).output).toBe(`version=${pkg.version}\n`);
  // No base config yet: an empty version, a notice, and the doctor step does not run.
  const none = await read('no-such-branch');
  expect([none.code, none.output]).toEqual([0, 'version=\n']);
  expect(none.stdout).toContain('::notice::');
  const check = steps.find((step) => step.run?.includes('doctor --ci'))!;
  expect(check.if).toBe("steps.adlc.outputs.version != ''");
  expect(check.run).toBe(`npx -y ${pkg.name}@\${{ steps.adlc.outputs.version }} doctor --ci`);
  expect(flow.on).toHaveProperty('pull_request');
  expect(steps[0]).toMatchObject({ with: { ref: '${{ github.event.pull_request.head.sha }}' } });
  // The preview job ships commented out (B28).
  expect(flow.jobs.preview).toBeUndefined();
  expect(await readFile('templates/ci.yml', 'utf8')).toMatch(/^ {2}# preview:$/m);
});

test('doctor.pr-workflow-check: a pull_request workflow must run adlc doctor --ci', async () => {
  const r = await repo();
  const missing = await doctor(workflow, r.cwd).catch(
    (error: { id: string; cmd: string }) => error,
  );
  expect(missing).toMatchObject({ code: 3, id: 'doctor.pr-workflow' });
  // The fix is runnable as printed: it copies the shipped template.
  const script = /^node -e "(.+)"$/.exec((missing as { cmd: string }).cmd)![1]!;
  expect((await exec([process.execPath, '-e', script], { cwd: r.cwd })).code).toBe(0);
  await expect(doctor(workflow, r.cwd)).resolves.toBeUndefined();
  // Jobs named in land.ci must exist; the template's preview job is only a comment.
  const preview = (c: Config) => {
    c.land.ci = ['ci', 'preview'];
  };
  await expect(doctor(workflow, r.cwd, preview)).rejects.toMatchObject({
    id: 'doctor.pr-workflow',
  });
  // A push-only workflow does not witness pull requests, whatever its steps mention.
  const path = join(r.cwd, '.github/workflows/adlc.yml');
  await writeFile(path, (await readFile(path, 'utf8')).replace('  pull_request:', '  push:'));
  await expect(doctor(workflow, r.cwd)).rejects.toMatchObject({ id: 'doctor.pr-workflow' });
});

test('doctor.branch-protection-check: required checks; agent merge needs strict or a queue', async () => {
  const r = await repo(),
    stubs = await installStubs(join(r.dir, 'stubs')),
    path = process.env[pathKey];
  const github = (state: object) =>
    stubs.script('gh', { origin: r.bare.replaceAll('\\', '/'), repo: 'acme/widgets', ...state });
  const agentMerge = (c: Config) => {
    c.human = [];
  };
  process.env[pathKey] = stubs.path();
  try {
    await github({});
    await expect(doctor(protection, r.cwd)).rejects.toMatchObject({
      code: 3,
      id: 'land.unprotected',
    });
    await github({ rules: [{ match: ['api'], code: 1, stderr: 'HTTP 502\n' }] });
    await expect(doctor(protection, r.cwd)).rejects.toMatchObject({ code: 7, id: 'gh.failed' });
    const loose = { required_status_checks: { strict: false, contexts: ['ci'] } };
    await github({ protection: loose });
    await expect(doctor(protection, r.cwd)).resolves.toBeUndefined();
    await expect(doctor(protection, r.cwd, agentMerge)).rejects.toMatchObject({
      code: 8,
      id: 'land.agent-merge',
    });
    await github({ ...green, deleteBranchOnMerge: true });
    await expect(doctor(protection, r.cwd, agentMerge)).resolves.toMatch(/deletes merged branches/);
  } finally {
    process.env[pathKey] = path;
  }
});

test('doctor.composes-land-checks: CI labels reach the session check; CI never regenerates files', async () => {
  const s = await ready({
    config: (c) => {
      c.protect.paths = ['src/**'];
    },
  });
  const flows = join(s.at, '.github/workflows');
  await mkdir(flows, { recursive: true });
  await writeFile(join(flows, 'adlc.yml'), await readFile('templates/ci.yml', 'utf8'));
  await s.github(green);
  // Normal doctor runs checks 15 and 17, but not the PR session check.
  expect((await s.run(['doctor', '--fix'])).code).toBe(0);
  const blocked = await s.run(['doctor', '--ci']);
  expect(blocked.code).toBe(3);
  expect(blocked.data.rows).toContainEqual(
    expect.objectContaining({ state: 'gap', detail: 'The change needs the adlc-protected label' }),
  );
  expect(
    (await s.run(['doctor', '--ci'], { env: { ADLC_PR_LABELS: 'bug,adlc-protected' } })).code,
  ).toBe(0);
  await rm(join(s.at, '.claude/settings.json'));
  const before = await s.r.git(['status', '--porcelain', '--untracked-files=all'], s.at);
  expect(
    (await s.run(['doctor', '--ci', '--fix'], { env: { ADLC_PR_LABELS: 'adlc-protected' } })).code,
  ).toBe(3);
  expect(await s.r.git(['status', '--porcelain', '--untracked-files=all'], s.at)).toBe(before);
  await s.github({ rules: [{ match: ['api'], code: 1, stderr: 'HTTP 502\n' }] });
  const unknown = await s.run(['doctor', '--fix']);
  expect(unknown.code).toBe(7);
  expect(unknown.data.rows).toContainEqual(
    expect.objectContaining({ state: 'unknown', detail: 'HTTP 502' }),
  );
}, 240_000);

// Opt-in: ADLC_LIVE_GITHUB names a local clone of a GitHub repository `gh` can read. Read-only:
// it proves the real replies parse; it opens, merges and writes nothing.
test.skipIf(!process.env.ADLC_LIVE_GITHUB)('live.github-land: real gh replies parse', async () => {
  const git = await repository(process.env.ADLC_LIVE_GITHUB!);
  const outcome = await protection!(git, { human: ['merge'] } as Config).catch(
    (error: { id: string }) => error.id,
  );
  expect(outcome === undefined || typeof outcome === 'string').toBe(true);
  expect(outcome).not.toBe('gh.failed');
});
