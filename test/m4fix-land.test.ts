import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { green, ready, rewrite, type Ready } from './m4-ready.js';

// Regression tests for docs/reviews/m4-opus.md (F*) and m4-sol.md (S*): each drives the
// reviewer's scenario through the packed CLI and the scripted gh stub.
type Pull = { number: number; state: string; baseRefName: string; headRefName: string };
const land = (s: Ready) => s.run(['land', 't-1']);
const id = (result: { problems: { id: string }[] }) => result.problems[0]?.id;
const pulls = async (s: Ready) => (await s.stubs.read<{ prs: Pull[] }>('gh')).prs;
const merges = async (s: Ready) => (await s.gh()).filter((argv) => argv[1] === 'merge');
const rename = (s: Ready) => s.run(['ticket', 'edit', 't-1', '--title', 'Renamed']);
const material = /^adlc regress t-1 grill --kind material --reason "/;
const archive = {
  config: (c: { land: { archive: string[] } }) => {
    c.land.archive = ['openspec', 'archive', '{key}', '-y'];
  },
};

test.concurrent('land.wrong-base-refused (F1): a retargeted or second PR is never merged', async () => {
  const s = await ready();
  await s.github(green);
  expect(id(await land(s))).toBe('land.merge');
  // A human retargets PR #1 in the GitHub UI.
  const [pr] = await pulls(s);
  await s.github({ prs: [{ ...pr!, baseRefName: 'release' }] });
  for (const argv of [
    ['approve', 't-1'],
    ['land', 't-1'],
  ]) {
    const refused = await s.run(argv);
    expect([refused.code, id(refused)]).toEqual([5, 'land.pr-stray']);
    expect(refused.next.cmd).toBe('gh pr close 1');
  }
  // A second open PR of the same head into another base.
  const second = { ...pr!, number: 2, baseRefName: 'develop' };
  await s.github({ prs: [pr!, second], next: 3 });
  const two = await s.run(['approve', 't-1']);
  expect([two.code, id(two), two.next.cmd]).toEqual([5, 'land.pr-stray', 'gh pr close 2']);
  expect(await merges(s)).toEqual([]);
  // Positive control: the one PR into the default branch merges.
  await s.github({ prs: [pr!, { ...second, state: 'CLOSED' }] });
  expect((await s.run(['approve', 't-1'])).code).toBe(0);
  expect((await pulls(s))[0]).toMatchObject({ state: 'MERGED', baseRefName: 'main' });
});

test.concurrent('land.orphaned-pr-redone (F2): an open PR whose head land did not integrate', async () => {
  const s = await ready(archive);
  // A PR left open from an earlier round: its head still holds the unarchived plan.
  const orphan = {
    number: 1,
    state: 'OPEN',
    title: 'stale',
    body: 'stale body',
    baseRefName: 'main',
    headRefName: 'adlc/t-1',
    headRefOid: s.tip,
    url: 'https://github.com/acme/widgets/pull/1',
  };
  await s.github({ ...green, prs: [orphan], next: 2 });
  expect(id(await land(s))).toBe('land.merge');
  const [first, second] = await pulls(s);
  expect([first!.state, second!.state]).toEqual(['CLOSED', 'OPEN']);
  expect(await s.stubs.calls('openspec')).toHaveLength(1); // steps 1 to 3 ran
  const files = await s.r.git(
    ['ls-tree', '-r', '--name-only', await s.origin('adlc/t-1')],
    s.r.bare,
  );
  expect(files).not.toContain('openspec/changes/t-1/');
  const merged = await s.run(['approve', 't-1']);
  expect([merged.code, merged.data.pr]).toEqual([0, 2]);
});

test.concurrent('land.drift-refused-without-write (F3, F4, S03): next, land and approve', async () => {
  const s = await ready();
  await s.github(green);
  expect(id(await land(s))).toBe('land.merge');
  const tip = await s.origin('adlc/t-1');
  expect((await rename(s)).ok).toBe(true);
  for (const argv of [
    ['approve', 't-1'], // F4: before any stop exists, approve must not merge past the drift
    ['next', 't-1'],
    ['land', 't-1'],
  ]) {
    const refused = await s.run(argv);
    expect([argv[0], refused.code, id(refused)]).toEqual([argv[0], 4, 'scope.changed']);
    expect(refused.next.cmd).toMatch(material);
  }
  expect(await s.origin('adlc/t-1')).toBe(tip); // nothing was written while the PR is open
  expect(await merges(s)).toEqual([]);
  expect((await pulls(s))[0]!.state).toBe('OPEN');
  // The printed way out closes the PR first; only then is the scope-change stop written.
  const reason = ['--kind', 'material', '--reason', 'Ticket changed after the PR opened'];
  const back = await s.run(['regress', 't-1', 'grill', ...reason]);
  expect([back.code, back.data.stage]).toEqual([0, 'grill']);
  expect((await pulls(s))[0]!.state).toBe('CLOSED');
  const beforeStop = await s.origin('adlc/t-1');
  const stop = await s.run(['next', 't-1']);
  expect(await s.origin('adlc/t-1')).toBe(beforeStop);
  expect([stop.code, id(stop), stop.next.cmd]).toEqual([4, 'scope.changed', 'adlc advance t-1']);
  expect((await s.run(['advance', 't-1'])).data.wait.reason).toBe('scope-change');
});

test.concurrent('land.merge-stop-from-base-config (F5): a session edit cannot remove the human merge', async () => {
  const s = await ready({
    session: (doc) => {
      doc.meta.human = []; // forged with plain git; the base adlc.yaml still says human: [merge]
    },
  });
  await s.github(green);
  const stop = await s.run(['land', 't-1'], { env: { ADLC_AGENT: '1' } });
  expect([stop.code, id(stop), stop.next.cmd]).toEqual([4, 'land.merge', 'adlc approve t-1']);
  expect(await merges(s)).toEqual([]);
  expect((await s.run(['status', '--human'])).data.rows[0]).toMatchObject({
    key: 't-1',
    wait: { reason: 'merge' },
  });
});

test.concurrent('land.closers-read-strictly (F6, S03): gh down means no write; a bad regress closes nothing', async () => {
  const s = await ready();
  await s.github(green);
  expect(id(await land(s))).toBe('land.merge');
  const tip = await s.origin('adlc/t-1');
  const limit = { match: ['pr', 'list'], code: 1, stderr: 'API rate limit exceeded\n' };
  await s.github({ rules: [limit] });
  for (const argv of [
    ['regress', 't-1', 'build', '--kind', 'narrow', '--reason', 'x'],
    ['drop', 't-1', '--reason', 'x'],
  ]) {
    const refused = await s.run(argv);
    expect([argv[0], refused.code, id(refused)]).toEqual([argv[0], 7, 'gh.failed']);
    expect(refused.next.cmd).not.toBe('gh auth status'); // F10: the retry, not a diagnosis
  }
  expect(await s.origin('adlc/t-1')).toBe(tip);
  await s.github({ rules: [] });
  const invalid = await s.run(['regress', 't-1', 'build', '--kind', 'sideways', '--reason', 'x']);
  expect([invalid.code, id(invalid)]).toEqual([2, 'regress.input']);
  expect((await pulls(s))[0]!.state).toBe('OPEN');
  // Positive control: a valid closer closes the PR, then writes.
  expect((await s.run(['drop', 't-1', '--reason', 'abandoned'])).code).toBe(0);
  expect((await pulls(s))[0]!.state).toBe('CLOSED');
  expect(await s.origin('adlc/t-1')).not.toBe(tip);
});

test.concurrent('land.forged-verify-sha (F9): a re-pointed verify record does not merge unreviewed code', async () => {
  const s = await ready();
  await s.github(green);
  expect(id(await land(s))).toBe('land.merge');
  await writeFile(join(s.at, 'src/app.ts'), 'export const greeting = "UNREVIEWED";\n');
  await s.r.commit(s.at, 'product change after the PR');
  const forged = await s.r.git(['rev-parse', 'HEAD'], s.at);
  await rewrite(s.r, s.at, 'tidy', (doc) => {
    doc.meta.gates.verify!.sha = forged;
  });
  const refused = await s.run(['approve', 't-1']);
  expect([refused.code, id(refused)]).toEqual([3, 'land.head-moved']);
  expect(await merges(s)).toEqual([]);
});

test.concurrent('land.gh-error-classes (F10, S11): a moved head is 5, a policy refusal 3, an outage 7', async () => {
  const s = await ready();
  await s.github(green);
  expect(id(await land(s))).toBe('land.merge');
  const merge = (stderr: string) => ({ match: ['pr', 'merge'], times: 1, code: 1, stderr });
  await s.github({
    rules: [merge('GraphQL: Head branch was modified. Review and try the merge again.\n')],
  });
  const moved = await s.run(['approve', 't-1']);
  expect([moved.code, id(moved), moved.next.cmd]).toEqual([5, 'gh.head-moved', 'adlc land t-1']);
  await s.github({
    rules: [merge('GraphQL: the base branch policy prohibits the merge. (mergePullRequest)\n')],
  });
  const policy = await s.run(['approve', 't-1']);
  expect([policy.code, id(policy)]).toEqual([3, 'gh.refused']);
  expect(policy.next.cmd).toBe('adlc status --human');
  await s.github({ rules: [{ match: ['pr', 'list'], times: 1, code: 1, stderr: 'HTTP 502\n' }] });
  const outage = await s.run(['approve', 't-1']);
  expect([outage.code, id(outage), outage.next.cmd]).toEqual([7, 'gh.failed', 'adlc approve t-1']);
  expect((await s.run(['approve', 't-1'])).code).toBe(0); // positive control
});

test.concurrent('land.ci-cancelled-reruns (F14): a cancelled check is rerun, not a repair round', async () => {
  const s = await ready();
  await s.github({ ...green, checks: [{ name: 'ci', bucket: 'cancel', run: 77 }] });
  const cancelled = await land(s);
  expect([cancelled.code, id(cancelled)]).toEqual([3, 'land.ci-cancelled']);
  expect(cancelled.next.cmd).toBe('gh run rerun 77 && adlc land t-1');
  expect(cancelled.data.rounds.repair).toBe(0);
  // Nothing reported yet: `gh pr checks --watch` would fail at once, so NEXT is land itself.
  await s.github({ checks: [] });
  const none = await land(s);
  expect([none.code, id(none), none.next.cmd]).toEqual([3, 'land.ci-pending', 'adlc land t-1']);
  await s.github(green);
  expect(id(await land(s))).toBe('land.merge');
});

test.concurrent('land.ci-on-exact-head: checks that passed on an older head do not count', async () => {
  const s = await ready();
  await s.github(green);
  expect(id(await land(s))).toBe('land.merge');
  const old = await s.origin('adlc/t-1');
  await s.github({ checks: green.checks.map((check) => ({ ...check, sha: old })) });
  expect(id(await land(s))).toBe('land.merge'); // positive control: green on this head
  // A session-only commit moves the head: no product change, so the verify gate still holds.
  await rewrite(s.r, s.at, 'session only', (doc) => {
    doc.meta.rounds.rung = 1;
  });
  const waiting = await s.run(['approve', 't-1']);
  expect([waiting.code, id(waiting)]).toEqual([3, 'land.ci-pending']);
  expect(await merges(s)).toEqual([]);
});

test.concurrent('land.take-points-to-close (F16): the refusal names a command its reader can run', async () => {
  const s = await ready();
  await s.github(green);
  expect(id(await land(s))).toBe('land.merge');
  const steal = await s.run(['take', 't-1', '--steal']);
  expect([steal.code, id(steal), steal.next.cmd]).toEqual([3, 'land.pr-open', 'gh pr close 1']);
});

test.concurrent('land.agent-merge-needs-witness (F8, F11): unattended merge only on a safe repository', async () => {
  const agent = { env: { ADLC_AGENT: '1' } };
  const s = await ready({
    witness: true,
    config: (c) => {
      c.human = { gates: [], unsigned: true };
    },
    session: (doc) => {
      doc.meta.human = [];
    },
  });
  // The witness job exists on main but is not a required check.
  const loose = { required_status_checks: { strict: true, contexts: ['ci'] } };
  await s.github({ ...green, protection: loose });
  const unrequired = await s.run(['land', 't-1'], agent);
  expect([unrequired.code, id(unrequired)]).toEqual([8, 'land.agent-merge']);
  // F11: a token that cannot read the strict flag is "unknown" (7), not a policy deny.
  const strict = 'repos/{owner}/{repo}/branches/main/protection/required_status_checks';
  const forbidden = 'gh: Must have admin rights to Repository. (HTTP 403)\n';
  await s.github({ ...green, rules: [{ match: ['api', strict], code: 1, stderr: forbidden }] });
  const unknown = await s.run(['land', 't-1'], agent);
  expect([unknown.code, id(unknown)]).toEqual([7, 'land.protection-unreadable']);
  expect((await pulls(s))[0]!.state).toBe('OPEN');
  await s.github(green);
  const merged = await s.run(['land', 't-1'], agent);
  expect([merged.code, merged.data.pr]).toEqual([0, 1]);
});

test.concurrent('land.agent-merge-needs-witness (F8): no base-run witness workflow is exit 8', async () => {
  const s = await ready({
    config: (c) => {
      c.human = { gates: [], unsigned: true };
    },
    session: (doc) => {
      doc.meta.human = [];
    },
  });
  await s.github(green);
  const denied = await s.run(['land', 't-1'], { env: { ADLC_AGENT: '1' } });
  expect([denied.code, id(denied)]).toEqual([8, 'doctor.pr-workflow']);
  expect(await merges(s)).toEqual([]);
  // The human stop still works on the same repository.
  expect((await s.run(['approve', 't-1'])).code).toBe(0);
});
