import { readFile, rm, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { expect, test } from 'vite-plus/test';
import { putSection } from '../src/contracts.js';
import { hash } from '../src/session.js';
import { briefText, repo, started, toStage, type Repo } from './helpers/repo.js';
import { pathKey, pathWithout } from './helpers/stubs.js';

// Gate refusals that survived mutation (docs/reviews/m1-fable-mutation.md), asserted through
// the built CLI by problem id. A refusal writes nothing, so one repo serves several of them.
const node = process.execPath;
const id = (result: { problems: { id: string }[] }) => result.problems[0]?.id;
const row = (n: number, cite = 'src/app.ts:1', status = 'verified') =>
  `E${n} | Fact ${n} | ${cite} | ${status}`;
const rows = (n: number) => ({
  evidence: Array.from({ length: n }, (_, i) => row(i + 1)).join('\n'),
});
const tasksPath = (at: string) => join(at, 'openspec/changes/t-1/tasks.md');
async function writeTasks(at: string, check = 'unit') {
  await mkdir(join(at, 'openspec/changes/t-1'), { recursive: true });
  await writeFile(tasksPath(at), `- [ ] T1 Change greeting [AC1] (check: ${check})\n`);
}
const tick = async (at: string) =>
  writeFile(tasksPath(at), (await readFile(tasksPath(at), 'utf8')).replace('- [ ]', '- [x]'));
/** Publish a changed adlc.yaml on the default branch; call after `toStage` (it ends the snapshot). */
async function configure(r: Repo, edit: (config: Repo['config']) => void) {
  const config = structuredClone(r.config);
  edit(config);
  await writeFile(join(r.cwd, 'adlc.yaml'), stringify(config));
  await r.commit(r.cwd, 'config');
}
/** The approved Brief of the session becomes size `size`, as if approved that way. */
const resize = (r: Repo, at: string, size: string) =>
  r.session(at, (d) => {
    const text = briefText.replace('Size: xs', `Size: ${size}`);
    d.body = putSection(d.body, 'Brief', text);
    d.meta.brief_hash = hash(text);
  });
const stageOf = async (r: Repo, at: string) => (await r.session(at)).meta.stage;

test.concurrent('gather.refuses-unresolved-cites-and-contradiction', async () => {
  const r = await repo(),
    at = await toStage(r, 'gather');
  for (const cite of ['src/missing.ts:1', 'nonsense'])
    expect(id(await r.submit('t-1', { evidence: row(1, cite) }, at))).toBe('gather.cite');
  const no = await r.submit('t-1', { evidence: row(1, 'src/app.ts:1', 'contradicts-brief') }, at);
  expect([id(no), no.next.cmd]).toEqual([
    'gather.contradiction',
    'adlc regress t-1 office-hours --kind material --reason "Evidence contradicts Brief"',
  ]);
  expect(await stageOf(r, at)).toBe('gather');
});

test.concurrent('grill.refuses-decision-cites-that-do-not-resolve', async () => {
  const r = await repo(),
    at = await toStage(r, 'grill');
  for (const cite of ['src/app.ts:999', 'src/missing.ts:1'])
    expect(
      id(
        await r.submit(
          't-1',
          { decisions: `D1 (fact) Q: Entry? A: app. by: agent cite: ${cite}` },
          at,
        ),
      ),
    ).toBe('grill.cite');
  expect(await stageOf(r, at)).toBe('grill');
});

test.concurrent('size-m.gather-needs-three-evidence-rows', async () => {
  const r = await repo(),
    at = await toStage(r, 'gather');
  await resize(r, at, 'm');
  expect(id(await r.submit('t-1', rows(2), at))).toBe('gather.depth');
  expect((await r.submit('t-1', rows(3), at)).data.stage).toBe('grill');
});

test.concurrent('size-m.plan-waits-for-cold-read-review', async () => {
  const r = await repo(),
    at = await toStage(r, 'plan');
  await writeTasks(at);
  await resize(r, at, 'l');
  expect(id(await r.submit('t-1', { scope: ['src/**'] }, at))).toBe('plan.review');
  expect(await stageOf(r, at)).toBe('plan');
});

test.concurrent('plan.refuses-failed-validation-and-stops-for-human-plan-gate', async () => {
  const r = await repo(),
    at = await toStage(r, 'plan');
  await configure(r, (c) => {
    c.plan.validate = [node, '-e', 'process.stderr.write("spec invalid"); process.exit(1)'];
  });
  await writeTasks(at);
  await r.session(at, (d) => void (d.meta.human = ['merge', 'plan']));
  const invalid = await r.submit('t-1', { scope: ['src/**'] }, at);
  expect([id(invalid), invalid.problems[0].msg]).toEqual([
    'plan.validate',
    'plan.validate failed: spec invalid',
  ]);
  expect((await r.session(at)).meta.gates.plan).toBeUndefined();
  await configure(r, (c) => {
    c.plan.validate = [node, '-e', 'process.exit(0)'];
  });
  const gate = await r.submit('t-1', { scope: ['src/**'] }, at);
  expect([gate.code, id(gate), gate.data.stage, gate.data.wait.reason]).toEqual([
    4,
    'policy.gate',
    'plan',
    'policy',
  ]);
  expect((await r.run(['approve', 't-1'], at)).data.stage).toBe('build');
});

test.concurrent('build.refuses-input-unticked-tasks-dirty-tree-and-file-count', async () => {
  const r = await repo(),
    at = await toStage(r, 'build');
  const input = await r.submit('t-1', { scope: ['src/**'] }, at);
  expect([input.code, id(input)]).toEqual([2, 'build.input']);
  expect(id(await r.run(['split', 't-1', '--into', 'Too late'], at))).toBe('split.stage');
  expect(id(await r.run(['advance', 't-1'], at))).toBe('build.tasks');
  await writeFile(join(at, 'src/wip.ts'), 'export const wip = 1;\n');
  expect(id(await r.run(['advance', 't-1'], at))).toBe('build.dirty');
  await tick(at);
  for (const name of ['a', 'b', 'c']) await writeFile(join(at, `src/${name}.ts`), 'export {};\n');
  await r.commit(at);
  // Four product files, eight lines: over the xs file budget, far under its line budget.
  expect(id(await r.run(['advance', 't-1'], at))).toBe('build.size');
  expect(await stageOf(r, at)).toBe('build');
});

test.concurrent('build.refuses-binary-product-file-and-product-diff-on-evidence-ticket', async () => {
  const r = await repo(),
    at = await toStage(r, 'build');
  await tick(at);
  await writeFile(join(at, 'src/blob.bin'), Buffer.from([0, 255, 0, 1]));
  await r.commit(at);
  expect(id(await r.run(['advance', 't-1'], at))).toBe('build.size');
  await rm(join(at, 'src/blob.bin'));
  await writeFile(join(at, 'src/app.ts'), 'export const greeting = "hello";\n');
  // Plan and session files are not product: 200 lines of notes do not count toward xs.
  await writeFile(join(at, 'openspec/changes/t-1/notes.md'), 'note\n'.repeat(200));
  await r.session(at, (d) => void (d.meta.ticket.kind = 'evidence'));
  expect(id(await r.run(['advance', 't-1'], at))).toBe('build.empty-diff');
  expect(await stageOf(r, at)).toBe('build');
  // M3's verify gate also refuses an absent independent review.
  await r.session(at, (d) => void (d.meta.stage = 'verify'));
  const boundary = await r.run(['advance', 't-1'], at);
  expect([boundary.code, id(boundary)]).toEqual([3, 'review.stale']);
});

test.concurrent('build.refuses-unpublished-product-commits-while-offline', async () => {
  const r = await repo(),
    at = await toStage(r, 'build');
  await tick(at);
  await writeFile(join(at, 'src/app.ts'), 'export const greeting = "hello";\n');
  await r.git(['add', '.'], at);
  await r.git(['commit', '-m', 'local only'], at);
  await r.git(['remote', 'set-url', 'origin', join(r.dir, 'unreachable.git')]);
  expect((await r.run(['proof', 't-1', 'unit'], at)).data.rows.unit.exit).toBe(0);
  const result = await r.run(['advance', 't-1'], at);
  expect([result.code, id(result), result.next.cmd]).toEqual([
    3,
    'build.unpublished',
    'git push origin adlc/t-1',
  ]);
  expect(await stageOf(r, at)).toBe('build');
  // Commands that must publish first refuse by name before they write anything.
  for (const [args, problem] of [
    [['take', 't-1'], 'take.offline'],
    [['approve', 't-1'], 'approve.offline'],
    [['ticket', 'new', 'Offline idea'], 'tracker.offline'],
  ] as const) {
    const refused = await r.run([...args], at);
    expect([refused.code, id(refused)]).toEqual([7, problem]);
  }
});

test.concurrent('rounds.repair-over-cap-stops-as-stuck', async () => {
  const r = await repo(),
    at = await toStage(r, 'build');
  await r.session(at, (d) => void (d.meta.rounds.cap = 1));
  const narrow = () => r.run(['regress', 't-1', 'build', '--kind', 'narrow', '--reason', 'x'], at);
  expect((await narrow()).code).toBe(0);
  const over = await narrow();
  expect([over.code, over.data.wait.reason, over.data.rounds.repair]).toEqual([4, 'stuck', 2]);
  // A printed next command is runnable as it stands: answers go through stdin, not a placeholder.
  expect(over.next.cmd).toBe('adlc approve t-1 --input -');
});

test.concurrent('wait.brief-under-approval-cannot-be-replaced', async () => {
  const r = await repo(),
    at = await started(r);
  const medium = briefText.replace('Size: xs', 'Size: m').replace('Old greeting', 'Old (H1)');
  expect(id(await r.submit('t-1', { brief: medium }, at))).toBe('brief.human-interview');
  expect((await r.submit('t-1', { brief: briefText }, at)).code).toBe(4);
  const again = await r.submit('t-1', { brief: briefText.replace('New greeting', 'Other') }, at);
  expect([again.code, id(again)]).toEqual([4, 'human.wait']);
  expect((await r.session(at)).body).toContain('Outcome: New greeting');
  const next = await r.run(['next', 't-1'], at);
  expect([next.code, next.next.cmd]).toEqual([4, 'adlc approve t-1']);
});

test.concurrent('wait.agent-stop-blocks-next-and-advance-until-answered', async () => {
  const r = await repo(),
    at = await toStage(r, 'gather');
  const wait = await r.run(['wait', 't-1', '--reason', 'reserved', '-q', 'Which outcome?'], at);
  expect([wait.code, wait.ok]).toEqual([4, false]);
  const next = await r.run(['next', 't-1'], at);
  expect([next.code, id(next)]).toEqual([4, 'human.wait']);
  const advance = await r.submit('t-1', rows(1), at);
  expect([advance.code, id(advance)]).toEqual([4, 'human.wait']);
  expect(await stageOf(r, at)).toBe('gather');
});

test.concurrent('proof.none-red-timeout-and-failed-ready-hook-never-pass', async () => {
  const r = await repo(),
    at = await started(r);
  await configure(r, (c) => {
    const pass = { run: [node, '-e', 'process.exit(0)'] };
    c.env.hooks.ready = [node, '-e', 'process.exit(1)'];
    c.verify = {
      checks: {
        unit: pass,
        docs: pass,
        red: { run: [node, '-e', 'process.exit(1)'] },
        slow: { run: [node, '-e', 'setTimeout(() => {}, 60000)'], timeout: 1 },
        'needs-env': { ...pass, env: 'ready' },
      },
      profiles: { code: ['unit'], prose: ['docs'] },
      rules: [{ paths: ['src/**'], profile: 'code' }],
      fallback: 'prose',
    };
  });
  // Only the session file differs from base: nothing is selected, and that is not a pass.
  const none = await r.run(['proof', 't-1'], at);
  expect([none.code, id(none)]).toEqual([3, 'proof.none']);
  await writeFile(join(r.cwd, '.git/info/exclude'), '\n.adlc.env\n', { flag: 'a' });
  // A failing ready hook refuses env up and writes no readiness receipt (ADR 0023)...
  const up = await r.run(['env', 'up', 't-1'], at);
  expect([up.code, id(up)]).toEqual([3, 'env.ready-failed']);
  // ...so a check that needs the environment cannot pass: it is refused, not run.
  const needs = await r.run(['proof', 't-1', 'needs-env'], at);
  expect([needs.code, id(needs), needs.next.cmd]).toEqual([3, 'env.not-up', 'adlc env up t-1']);
  for (const name of ['slow']) {
    const result = await r.run(['proof', 't-1', name], at);
    expect([name, result.code, result.data.failed, result.data.rows[name].exit]).toEqual([
      name,
      3,
      true,
      1,
    ]);
    expect(result.next.cmd).toBe(`adlc proof t-1 ${name}`);
  }
  // Without names: a rule picks `code` for src/, the fallback covers the plan file, and the
  // task adds its own check. One red row fails the run.
  await writeTasks(at, 'red');
  await writeFile(join(at, 'src/app.ts'), 'export const greeting = "hello";\n');
  await r.commit(at);
  const chosen = await r.run(['proof', 't-1'], at);
  const exits = Object.fromEntries(
    Object.entries(chosen.data.rows as Record<string, { exit: number }>).map(([k, v]) => [
      k,
      v.exit,
    ]),
  );
  expect([chosen.code, chosen.data.failed, exits]).toEqual([3, true, { unit: 0, docs: 0, red: 1 }]);
  expect((await r.session(at)).meta.proof.red?.exit).toBe(1);
});

test.concurrent('proof.check-that-cleans-or-dirties-the-tree-is-diagnostic', async () => {
  const r = await repo(),
    at = await started(r);
  await configure(r, (c) => {
    c.verify.checks = {
      unit: { run: [node, '-e', 'process.exit(0)'] },
      cleans: { run: [node, '-e', "require('fs').unlinkSync('junk')"] },
      dirties: { run: [node, '-e', "require('fs').writeFileSync('junk', 'x')"] },
    };
  });
  await writeFile(join(at, 'junk'), 'x');
  for (const name of ['cleans', 'dirties']) {
    const result = await r.run(['proof', 't-1', name], at);
    expect([name, result.code, result.data.diagnostic, result.data.rows[name].exit]).toEqual([
      name,
      3,
      true,
      0,
    ]);
  }
  expect((await r.session(at)).meta.proof).toEqual({});
});

test.concurrent('usage.errors-name-the-problem-and-a-next-command', async () => {
  const r = await repo(),
    at = await started(r);
  for (const [args, code, problem] of [
    [['nonsense', 't-1'], 2, 'usage.command'],
    [['next', 't-1', 'extra'], 2, 'usage.args'],
    [['next', 'nope'], 2, 'key.invalid'],
    [['ticket', 'rename', 't-1', '--title', 'Renamed'], 2, 'ticket.command'],
    [['ticket', 'edit', 't-9', '--title', 'Ghost'], 3, 'ticket.missing'],
    [['start', 't-9'], 3, 'ticket.missing'],
    [['split', 't-1'], 2, 'split.input'],
    [['start', 't-1', '--human', 'merge'], 2, 'input.invalid'],
  ] as const) {
    const result = await r.run([...args], at);
    expect([args.join(' '), result.code, id(result)]).toEqual([args.join(' '), code, problem]);
    expect(result.next.cmd.length).toBeGreaterThan(0);
  }
  const edit = await r.run(['ticket', 'edit', 't-1', '--priority', '1']);
  expect(edit.ok).toBe(true);
  await r.git(['fetch', 'origin']);
  const ticket = await r.git(['show', 'origin/adlc/tickets:tickets/t-1.md']);
  // An edit of one field keeps the human's title and body.
  expect(ticket).toContain('title: New greeting');
  expect(ticket).toContain('priority: 1');
  expect(ticket).toContain(
    '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- V1: `src/app.ts` exports `hello`',
  );
  expect((await r.git(['ls-tree', '--name-only', 'origin/adlc/tickets', 'tickets/'])).trim()).toBe(
    'tickets/t-1.md',
  );
});

test.concurrent('start.records-configured-human-gates-and-repair-cap', async () => {
  const r = await repo();
  await configure(r, (c) => {
    c.human = ['merge', 'plan'];
    c.rounds.cap = 5;
  });
  const body =
    '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- `src/app.ts` exports `hello`';
  await r.run(['ticket', 'new', 'New greeting', '--size', 'xs', '--body', body]);
  const result = await r.run(['start', 't-1', '--human', 'verify']);
  expect([result.code, result.data.rounds.cap]).toEqual([0, 5]);
  expect(new Set(result.data.human)).toEqual(new Set(['merge', 'plan', 'verify']));
  expect(result.data.human).toHaveLength(3);
  await configure(r, (c) => {
    c.tracker.kind = 'github';
  });
  // M4 built the adapter: with no gh on PATH the tracker is unavailable (7), not unsupported.
  const github = await r.run(['status'], r.cwd, { [pathKey]: await pathWithout(r.dir, ['gh']) });
  expect([github.code, id(github)]).toEqual([7, 'gh.missing']);
});

// Survivors of the ADR 0019 mutation sample.
test.concurrent('wait.proof-and-review-refuse-during-a-human-stop', async () => {
  const r = await repo(),
    at = await toStage(r, 'build');
  const proof = ['proof', 't-1', 'unit'],
    review = ['review', 't-1', '--stage', 'code', '--input', join(r.dir, 'none.yaml')];
  const stop = ['wait', 't-1', '--reason', 'reserved', '-q', 'Which colour?'];
  expect((await r.run(stop, at)).code).toBe(4);
  for (const [args, problem] of [
    [proof, 'proof.wait'],
    [review, 'review.wait'],
  ] as const) {
    const refused = await r.run(args, at);
    expect([args[0], refused.code, id(refused)]).toEqual([args[0], 4, problem]);
  }
  expect((await r.session(at)).meta.proof).toEqual({});
  // Positive control: once the human answers, both commands get past the wait guard.
  expect((await r.run(['approve', 't-1', '-m', 'Blue'], at)).code).toBe(0);
  const proved = await r.run(proof, at);
  expect([proved.code, proved.data.rows.unit.exit]).toEqual([0, 0]);
  expect(id(await r.run(review, at))).toBe('review.attestation');
});

test.concurrent('verify.gate-refuses-a-self-attested-review-once-the-hook-is-required', async () => {
  const r = await repo(),
    at = await toStage(r, 'verify'),
    input = join(r.dir, 'review.yaml');
  await writeFile(input, stringify({ findings: [] }));
  // While the base config trusts the reviewer's own word, a review needs no hook receipt.
  await configure(r, (c) => {
    c.roles.reviewer.attest = 'self';
  });
  const reviewed = await r.run(['review', 't-1', '--stage', 'code', '--input', input], at);
  expect([reviewed.code, reviewed.data.review.attested]).toEqual([0, 'self']);
  // The base config asks for the hook again: the recorded review no longer passes the gate.
  await configure(r, () => {});
  const refused = await r.run(['advance', 't-1'], at);
  expect([refused.code, id(refused), await stageOf(r, at)]).toEqual([
    3,
    'review.attestation',
    'verify',
  ]);
  // Positive control: under the config it was made for, the same review passes.
  await configure(r, (c) => {
    c.roles.reviewer.attest = 'self';
  });
  const passed = await r.run(['advance', 't-1'], at);
  expect([passed.code, passed.data.stage]).toEqual([0, 'land']);
});
