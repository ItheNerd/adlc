import { attest } from './m3fix-attestation.js';
import { png } from './helpers/image.js';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { putSection, section } from '../src/contracts.js';
import { hash, type Document } from '../src/session.js';
import { briefText, repo } from './helpers/repo.js';
import { exec, installStubs, pathKey, pathWithout } from './helpers/stubs.js';
import { packedCli } from './helpers/cli.js';
import { green, ready, type Ready } from './m4-ready.js';

const pending = {
  ...green,
  checks: [
    { name: 'ci', bucket: 'pending' },
    { name: 'adlc', bucket: 'pass' },
  ],
};
const land = (s: Ready) => s.run(['land', 't-1']);
const id = (result: { problems: { id: string }[] }) => result.problems[0]?.id;
const created = async (s: Ready) => (await s.gh()).filter((argv) => argv[1] === 'create');
type Stub = { prs: { state: string; body: string; headRefOid: string }[] };
const pulls = async (s: Ready) => (await s.stubs.read<Stub>('gh')).prs;
/** Push a commit to main from the clone: the base moves under the session. */
async function moveBase(s: Ready, path: string, text: string) {
  await mkdir(join(s.r.cwd, path, '..'), { recursive: true });
  await writeFile(join(s.r.cwd, path), text);
  await s.r.commit(s.r.cwd, 'base moves');
  return s.origin('main');
}
/** A Brief the session's hash agrees with, as a human approval would have left it. */
function rebrief(doc: Document, text: string) {
  doc.body = putSection(doc.body, 'Brief', text);
  doc.meta.brief_hash = hash(section(doc.body, 'Brief'));
}

test.concurrent('land.requires-gh: exit 7 without gh on PATH', async () => {
  const s = await ready();
  await s.github(green);
  const env = { [pathKey]: await pathWithout(s.r.dir, ['gh']) };
  const without = await s.run(['land', 't-1'], { env });
  expect(without.code).toBe(7);
  expect(id(without)).toBe('gh.missing');
  expect(await s.origin('adlc/t-1')).toBe(s.tip); // nothing was archived, merged or published
  expect(id(await land(s))).toBe('land.merge'); // positive control: with gh it reaches the PR
});

test.concurrent('land.refuses-without-required-checks: human merge mode too', async () => {
  const s = await ready();
  await s.github({ checks: green.checks });
  const tip = await s.origin('adlc/t-1');
  const refused = await land(s);
  expect(refused.code).toBe(3);
  expect(id(refused)).toBe('land.unprotected');
  expect(refused.next.cmd).toBe('gh browse --settings');
  expect(refused.data.human).toEqual(['merge']);
  // T4: the refusal comes before anything is published or opened.
  expect(await created(s)).toEqual([]);
  expect(await s.origin('adlc/t-1')).toBe(tip);
  await s.github({ ...green, rules: [{ match: ['api'], code: 1, stderr: 'HTTP 502\n' }] });
  const unreadable = await land(s);
  expect([unreadable.code, id(unreadable)]).toEqual([7, 'gh.failed']);
  await s.github(green);
  expect((await land(s)).code).toBe(4);
});

test.concurrent('land.pinned-live-head: a head pushed after verify is never merged', async () => {
  const s = await ready();
  await s.github(green);
  expect(id(await land(s))).toBe('land.merge');
  await writeFile(join(s.at, 'src/app.ts'), 'export const greeting = "unreviewed";\n');
  await s.r.commit(s.at, 'pushed after the PR opened');
  for (const argv of [
    ['approve', 't-1'],
    ['land', 't-1'],
  ]) {
    const moved = await s.run(argv);
    expect([moved.code, id(moved)]).toEqual([3, 'land.head-moved']);
    expect(moved.next.cmd).toMatch(/^adlc regress t-1 build --kind narrow --reason "/);
  }
  expect((await s.gh()).filter((argv) => argv[1] === 'merge')).toEqual([]);
  expect((await pulls(s))[0]!.state).toBe('OPEN');
});

test.concurrent('land.no-writes-after-pr: writers refuse, regress closes the PR first', async () => {
  const s = await ready();
  await s.github(green);
  expect((await land(s)).code).toBe(4);
  const tip = await s.origin('adlc/t-1');
  for (const argv of [
    ['proof', 't-1', 'unit'],
    ['wait', 't-1', '--reason', 'reserved', '-q', 'Ship it?'],
    ['handoff', 't-1', '-m', 'for later'],
  ]) {
    const refused = await s.run(argv);
    expect([refused.code, id(refused)]).toEqual([3, 'land.pr-open']);
    expect(refused.next.cmd).toBe('adlc land t-1');
  }
  expect((await land(s)).code).toBe(4); // land reads the PR again and writes nothing
  expect(await s.origin('adlc/t-1')).toBe(tip);
  const reason = ['--kind', 'narrow', '--reason', 'CI found a bug'];
  const back = await s.run(['regress', 't-1', 'build', ...reason]);
  expect([back.code, back.data.stage]).toEqual([0, 'build']);
  expect((await pulls(s))[0]!.state).toBe('CLOSED');
  expect((await s.gh()).findLast((argv) => argv[0] === 'pr')).toEqual(['pr', 'close', '1']);
  // Positive control: with the PR closed the branch takes writes again.
  expect((await s.run(['wait', 't-1', '--reason', 'reserved', '-q', 'Ship it?'])).code).toBe(4);
  expect(await s.origin('adlc/t-1')).not.toBe(tip);
});

test.concurrent('land.base-merge-reenters-verify: a product change on the base', async () => {
  const s = await ready({
    config: (c) => {
      c.land.archive = ['openspec', 'archive', '{key}', '-y'];
    },
  });
  await s.github(green);
  const base = await moveBase(s, 'src/other.ts', 'export const other = 1;\n');
  const moved = await land(s);
  expect([moved.code, id(moved)]).toEqual([3, 'land.base-moved']);
  expect(moved.next.cmd).toBe('adlc next t-1');
  const { meta } = await s.session();
  expect([meta.stage, meta.gates.verify, meta.base.sha]).toEqual(['verify', undefined, base]);
  expect(await s.origin('adlc/t-1')).toBe(await s.r.git(['rev-parse', 'HEAD'], s.at));
  expect(await s.r.git(['merge-base', '--is-ancestor', base, 'HEAD'], s.at)).toBe('');
  expect(await created(s)).toEqual([]);
  expect((await s.run(['proof', 't-1'])).ok).toBe(true);
  expect(
    (
      await s.run(
        ['review', 't-1', '--stage', 'code', '--attest', await attest(s.at), '--input', '-'],
        { input: 'findings: []\nac_confirmed: [{ ac: AC1, cite: "src/app.ts:1" }]' },
      )
    ).ok,
  ).toBe(true);
  const verified = await s.run(['next', 't-1']);
  expect(verified, JSON.stringify(verified)).toMatchObject({ code: 0, data: { stage: 'land' } });
  expect(id(await land(s))).toBe('land.merge');
  expect((await pulls(s))[0]!.body).toContain(
    '| AC1 | T1 Change greeting [AC1] (check: unit); src/app.ts:1 |',
  );
  expect(await s.stubs.calls('openspec')).toHaveLength(1);
});

test.concurrent('land.openspec-semantic-edit-stales: integration requires fresh proof and review before opening a PR', async () => {
  const s = await ready();
  await s.github(green);
  const base = await moveBase(s, 'openspec/specs/greeting.md', '# Greeting\n');
  const stale = await land(s);
  expect([stale.code, id(stale), stale.next.cmd]).toEqual([
    3,
    'proof.stale',
    'adlc proof t-1 unit',
  ]);
  expect(await created(s)).toEqual([]);
  const { meta } = await s.session();
  expect([meta.stage, meta.base.sha]).toEqual(['land', base]);
  expect((await s.run(['proof', 't-1'])).ok).toBe(true);
  const review = await land(s);
  expect([id(review), review.next.cmd]).toEqual([
    'land.verify',
    'adlc review t-1 --stage code --input -',
  ]);
  expect(await created(s)).toEqual([]);
  expect(
    (
      await s.run(
        ['review', 't-1', '--stage', 'code', '--attest', await attest(s.at), '--input', '-'],
        { input: 'findings: []\nac_confirmed: [{ ac: AC1, cite: "src/app.ts:1" }]' },
      )
    ).ok,
  ).toBe(true);
  expect((await s.run(['next', 't-1'])).data.stage).toBe('land');
  expect(id(await land(s))).toBe('land.merge');
  expect((await pulls(s))[0]!.headRefOid).toBe(await s.origin('adlc/t-1'));
});

test.concurrent('land.archive-idempotent: the archive argv runs once', async () => {
  const s = await ready({
    config: (c) => {
      c.land.archive = ['openspec', 'archive', '{key}', '-y'];
    },
  });
  const archives = async () => (await s.stubs.calls('openspec')).map((call) => call.argv);
  await s.github({ checks: green.checks });
  expect(id(await land(s))).toBe('land.unprotected'); // checked before archive/publication
  expect(await archives()).toEqual([]);
  await s.github(pending);
  expect(id(await land(s))).toBe('land.ci-pending');
  expect(id(await land(s))).toBe('land.ci-pending');
  expect(await archives()).toHaveLength(1);
  const files = await s.r.git(
    ['ls-tree', '-r', '--name-only', await s.origin('adlc/t-1')],
    s.r.bare,
  );
  expect(files).toMatch(/^openspec\/changes\/archive\/\d{4}-\d\d-\d\d-t-1\/tasks\.md$/m);
  expect(files).not.toContain('openspec/changes/t-1/');
  // The PR body still shows the tasks, read from the verified commit.
  expect((await pulls(s))[0]!.body).toContain(
    '| AC1 | T1 Change greeting [AC1] (check: unit); src/app.ts:1 |',
  );
});

test.concurrent('land.conflict-regresses-build: merge aborted, one repair round', async () => {
  const s = await ready();
  await s.github(green);
  await moveBase(s, 'src/app.ts', 'export const greeting = "theirs";\n');
  const conflict = await land(s);
  expect([conflict.code, id(conflict)]).toEqual([3, 'land.conflict']);
  expect(conflict.next.cmd).toBe('adlc next t-1');
  const { meta } = await s.session();
  expect([meta.stage, meta.rounds.repair, meta.gates.verify]).toEqual(['build', 1, undefined]);
  expect(await s.r.git(['status', '--porcelain'], s.at)).toBe('');
  expect(await created(s)).toEqual([]);
  expect((await s.run(['next', 't-1'])).next.cmd).toBe('adlc proof t-1');
});

test.concurrent('land.ci-pending-exit-3: NEXT is gh pr checks --watch', async () => {
  const s = await ready();
  // The first read is pending, then CI turns green.
  const once = {
    match: ['pr', 'checks'],
    times: 1,
    builtin: true,
    set: { 'checks.0.bucket': 'pass' },
  };
  await s.github({ ...pending, rules: [once] });
  const waiting = await land(s);
  expect([waiting.code, id(waiting)]).toEqual([3, 'land.ci-pending']);
  expect(waiting.next.cmd).toBe('gh pr checks 1 --required --watch && adlc land t-1');
  expect((await s.gh()).filter((argv) => argv[1] === 'checks')).toHaveLength(1); // read once
  expect(id(await land(s))).toBe('land.merge');
  await s.github({ checks: [{ name: 'ci', bucket: 'fail' }] });
  const failed = await land(s);
  expect([failed.code, id(failed)]).toEqual([3, 'land.ci-failed']);
  expect(failed.next.cmd).toMatch(/^adlc regress t-1 build --kind narrow/);
});

test.concurrent('land.ci-pending-exit-3: no check reported yet is pending', async () => {
  const s = await ready();
  await s.github({ ...green, checks: [] });
  expect(id(await land(s))).toBe('land.ci-pending');
});

test.concurrent('land.evidence-removed-before-pr: linked at review.sha instead', async () => {
  const image = '.adlc/evidence/t-1/home.png';
  const s = await ready({
    brief: briefText.replace('AC1: ', 'AC1: [ui] '),
    review: { findings: [], ac_confirmed: [{ ac: 'AC1', cite: image }] },
    before: async (r, at) => {
      await mkdir(join(at, '.adlc/evidence/t-1'), { recursive: true });
      await writeFile(join(at, image), png());
    },
  });
  await s.github(green);
  expect(id(await land(s))).toBe('land.merge');
  const [pr] = await pulls(s);
  expect(pr!.headRefOid).toBe(await s.origin('adlc/t-1'));
  const at = (sha: string) => s.r.git(['ls-tree', '-r', '--name-only', sha], s.r.bare);
  expect(await at(pr!.headRefOid)).not.toContain('.adlc/evidence');
  expect(await at(s.head)).toContain(image);
  expect(pr!.body).toContain(`[${image}](https://github.com/acme/widgets/blob/${s.head}/${image})`);
  // land.pr-body-unverified-line: a [ui] AC rests on the reviewer's cite alone.
  expect(pr!.body).toContain('\nUnverified: AC1 (reviewer cite only)\n');
});

test.concurrent('land.pr-body-unverified-line: none, with Brief and the AC table', async () => {
  const s = await ready();
  await s.github(green);
  await land(s);
  const { body } = (await pulls(s))[0]!;
  expect(body).toContain(briefText);
  expect(body).toContain(
    '| AC | Evidence |\n|---|---|\n| AC1 | T1 Change greeting [AC1] (check: unit); src/app.ts:1 |',
  );
  expect(body).toContain('\nUnverified: none\n');
  expect(body).not.toContain('Closes #');
});

test.concurrent('land.pr-body-unverified-line: waived, minor and withdrawn findings', async () => {
  const finding = { axis: 'spec' as const, cite: 'src/app.ts:1', round: 1 };
  const s = await ready({
    session: (doc, sha) => {
      doc.meta.findings = [
        { ...finding, id: 'R1', sev: 'minor', title: 'Typo', sha, status: 'open' },
        {
          ...finding,
          id: 'R2',
          sev: 'major',
          title: 'No limit',
          sha,
          status: 'waived',
          impact: 'x',
        },
        { ...finding, id: 'R3', sev: 'major', title: 'Not a bug', sha, status: 'withdrawn' },
      ];
    },
  });
  await s.github(green);
  expect(id(await land(s))).toBe('land.merge');
  const { body } = (await pulls(s))[0]!;
  expect(body).toContain('\nUnverified: R2 waived: No limit\n');
  expect(body).toContain(
    '- R1 minor: Typo (src/app.ts:1)\n- R3 withdrawn: Not a bug (src/app.ts:1)',
  );
});

test.concurrent('land.refuses-open-major: the verify gate must still hold', async () => {
  const s = await ready({
    session: (doc, sha) => {
      const finding = { id: 'R1', sev: 'major' as const, axis: 'spec' as const, title: 'Late' };
      doc.meta.findings = [{ ...finding, cite: 'src/app.ts:1', sha, status: 'open', round: 2 }];
    },
  });
  await s.github(green);
  const refused = await land(s);
  expect([refused.code, id(refused)]).toEqual([3, 'land.verify']);
  expect(refused.next.cmd).toBe('adlc review t-1 --stage code --input -');
  await writeFile(join(s.at, 'untracked.txt'), 'x');
  expect((await land(s)).next.cmd).toBe('git status');
});

test.concurrent('land.measure-files-followup: one evidence ticket, however often land runs', async () => {
  const s = await ready({
    session: (doc) => rebrief(doc, `${briefText}\nMeasure: latency / 50ms / 10ms / 2026-12-01`),
  });
  await s.github({
    ...green,
    rules: [{ match: ['pr', 'create'], times: 1, code: 1, stderr: 'HTTP 502\n' }],
  });
  expect((await land(s)).code).toBe(7);
  expect(id(await land(s))).toBe('land.merge');
  const tickets = await s.r.git(
    ['ls-tree', '--name-only', 'refs/heads/adlc/tickets', 'tickets/'],
    s.r.bare,
  );
  expect(tickets.split('\n')).toEqual(['tickets/t-1.md', 'tickets/t-2.md']);
  const ticket = await s.r.git(['show', 'refs/heads/adlc/tickets:tickets/t-2.md'], s.r.bare);
  expect(ticket).toContain('title: "check: latency"');
  expect(ticket).toContain('kind: evidence');
  expect(ticket).toMatch(/sources:\n  - adlc:t-1#measure\n/);
  expect(ticket).toMatch(/blocked_by:\n  - t-1\n/);
});

test.concurrent('land.ci-list-requires-preview: every job named in land.ci must pass', async () => {
  const s = await ready({
    config: (c) => {
      c.land.ci = ['ci', 'preview'];
    },
  });
  await s.github(green); // `ci` passed; `preview` has not reported
  const waiting = await land(s);
  expect([waiting.code, id(waiting)]).toEqual([3, 'land.ci-pending']);
  expect(waiting.next.cmd).toBe('gh pr checks 1 --watch && adlc land t-1');
  const preview = (bucket: string) => ({
    checks: [...green.checks, { name: 'preview', bucket, required: false }],
  });
  await s.github(preview('pending'));
  expect(id(await land(s))).toBe('land.ci-pending');
  await s.github(preview('pass'));
  expect(id(await land(s))).toBe('land.merge');
});

test.concurrent('land.branch-kept: the human merges the pinned head; done is derived', async () => {
  const s = await ready();
  await s.github(green);
  const stop = await land(s);
  expect([stop.code, stop.next.cmd]).toEqual([4, 'adlc approve t-1']);
  const tip = await s.origin('adlc/t-1');
  const refused = await s.run(['approve', 't-1'], { env: { ADLC_AGENT: '1' } });
  expect(refused.code).toBe(8);
  const merged = await s.run(['approve', 't-1']);
  expect([merged.code, merged.data.merged]).toEqual([0, tip]);
  expect(merged.next.cmd).toBe('adlc env down t-1 --rm');
  const merge = ['pr', 'merge', '1', '--squash', '--match-head-commit', tip];
  expect((await s.gh()).filter((argv) => argv[1] === 'merge')).toEqual([merge]);
  expect(await s.origin('adlc/t-1')).toBe(tip); // approve wrote nothing; the branch is kept
  const main = await s.origin('main');
  expect(await s.r.git(['ls-tree', '--name-only', main, '.adlc/sessions/'], s.r.bare)).toBe(
    '.adlc/sessions/t-1.md',
  );
  expect((await s.run(['status', 't-1', '--sync'])).data.rows[0].state).toBe('done');
  const again = await land(s);
  expect([again.code, again.next.cmd]).toEqual([0, 'adlc env down t-1 --rm']);
  expect(await created(s)).toHaveLength(1);
});

test.concurrent('land.agent-merge: exit 8 without strict checks or a merge queue', async () => {
  // Agent merge is the base config's choice (`human: []`), taken by a session started under it.
  const s = await ready({
    witness: true,
    config: (c) => {
      c.human = { gates: [], unsigned: true };
    },
    session: (doc) => {
      doc.meta.human = [];
    },
  });
  const loose = {
    ...green.protection,
    required_status_checks: { strict: false, contexts: ['adlc', 'ci'] },
  };
  await s.github({ ...green, protection: loose });
  const denied = await s.run(['land', 't-1'], { env: { ADLC_AGENT: '1' } });
  expect([denied.code, id(denied)]).toEqual([8, 'land.agent-merge']);
  expect((await pulls(s))[0]!.state).toBe('OPEN');
  const queue = { 'repos/acme/widgets/rules/branches/main': [{ type: 'merge_queue' }] };
  await s.github({ api: queue });
  const merged = await s.run(['land', 't-1'], { env: { ADLC_AGENT: '1' } });
  expect([merged.code, merged.data.pr]).toEqual([0, 1]);
  expect((await pulls(s))[0]!.state).toBe('MERGED');
});

test.concurrent('land.approve-no: closes the PR, records the answer, regresses to build', async () => {
  const s = await ready();
  await s.github(green);
  await land(s);
  const bare = await s.run(['approve', 't-1', '--no']);
  expect([bare.code, id(bare)]).toEqual([2, 'approve.no-answer']);
  expect((await pulls(s))[0]!.state).toBe('OPEN');
  const no = await s.run(['approve', 't-1', '--no', '-m', 'Rename the export first']);
  expect([no.code, no.data.stage, no.data.rounds.repair]).toEqual([0, 'build', 1]);
  expect((await pulls(s))[0]!.state).toBe('CLOSED');
  const { body } = await s.session();
  expect(section(body, 'Answers')).toMatch(/^H\d+: Refused: Rename the export first$/m);
});

test.concurrent('evidence.done-without-pr: Result on stdin, state done, no PR', async () => {
  const r = await repo(),
    stubs = await installStubs(join(r.dir, 'stubs')),
    bin = await packedCli();
  const ok = (result: { ok: boolean }) =>
    expect(result, JSON.stringify(result)).toMatchObject({ ok: true });
  const verification =
    '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- `src/app.ts` is described';
  ok(
    await r.run([
      'ticket',
      'new',
      'Audit',
      '--kind',
      'evidence',
      '--size',
      'xs',
      '--body',
      verification,
    ]),
  );
  const at: string = (await r.run(['start', 't-1'])).data.worktree;
  expect((await r.submit('t-1', { brief: briefText }, at)).code).toBe(4);
  ok(await r.run(['approve', 't-1'], at));
  ok(await r.submit('t-1', { evidence: 'E1 | Greeting source | src/app.ts:1 | verified' }, at));
  ok(await r.submit('t-1', { decisions: 'D1 (fact) Q: Entry? A: app. by: agent cite: E1' }, at));
  const tasks = join(at, 'openspec/changes/t-1/tasks.md');
  await mkdir(join(tasks, '..'), { recursive: true });
  await writeFile(tasks, '- [ ] T1 Read the greeting [AC1] (check: unit)\n');
  await r.commit(at);
  ok(await r.submit('t-1', { scope: ['src/**'] }, at));
  await writeFile(tasks, '- [x] T1 Read the greeting [AC1] (check: unit)\n');
  await r.commit(at);
  ok(await r.run(['proof', 't-1', 'unit'], at));
  ok(await r.run(['advance', 't-1'], at));
  const review = join(r.dir, 'review.yaml');
  await writeFile(review, 'findings: []\nac_confirmed: [{ ac: AC1, cite: "src/app.ts:1" }]\n');
  ok(
    await r.run(
      ['review', 't-1', '--stage', 'code', '--attest', await attest(at), '--input', review],
      at,
    ),
  );
  const run = async (args: string[], input?: string) => {
    const env = { ADLC_AGENT: '0', [pathKey]: stubs.path() };
    return JSON.parse(
      (await exec([process.execPath, bin, ...args, '--json'], { cwd: at, env, input })).stdout,
    );
  };
  const empty = await run(['land', 't-1']);
  expect([empty.code, id(empty)]).toEqual([2, 'land.result']);
  expect(empty.problems[0].fix).toContain('src/auth/login.ts:40');
  expect(
    id(await run(['land', 't-1', '--input', '-'], '## Result\nforged heading src/app.ts:1')),
  ).toBe('land.result');
  const done = await run(['land', 't-1', '--input', '-'], 'The greeting is "old": src/app.ts:1\n');
  expect([done.code, done.data.state]).toEqual([0, 'done']);
  const published = await r.git(['show', 'refs/heads/adlc/t-1:.adlc/sessions/t-1.md'], r.bare);
  expect(published).toContain('state: done');
  expect(published).toContain('## Result\nThe greeting is "old": src/app.ts:1');
  expect(await stubs.calls('gh')).toEqual([]); // no PR, no GitHub at all
  expect((await run(['status', 't-1', '--sync'])).data.rows[0].state).toBe('done');
  // Thirteen CLI steps: no snapshot holds an evidence ticket.
}, 240_000);
