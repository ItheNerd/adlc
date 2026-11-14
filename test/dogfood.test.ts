import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parse, stringify } from 'yaml';
import { expect, test } from 'vite-plus/test';
import { fresh, onboard } from './helpers/fresh.js';
import { built, repo, started, toStage, type Repo } from './helpers/repo.js';
import { world } from './helpers/machine.js';
import { pathKey, pathWithout, posixShell } from './helpers/stubs.js';
import { attest } from './m3fix-attestation.js';

// The majors of the first dogfood run (docs/dogfood/RUN.md), reproduced through the packed CLI.
type Row = { state: string; detail: string; fix: string };
const row = (r: { data: { rows: Row[] } }, detail: string) =>
  r.data.rows.find((x) => x.detail.startsWith(detail));
const vp = resolve('node_modules/vite-plus/bin/vp');
const body =
  '## Problem\nP\n\n## Outcome\nO\n\n## Out of scope\nN\n\n## Verification\n- unit: ok\n';

test.concurrent('proof.fresh-worktree-next-env-up (F2): a red proof before env up names env up', async () => {
  // A check that needs what the create hook installs, as a test run needs its dependencies.
  const node = process.execPath,
    needs = "process.exit(require('fs').existsSync('deps') ? 0 : 1)";
  const w = await world({
      checks: { unit: { run: [node, '-e', needs] } },
      config: (c) =>
        void (c.env.hooks.create = [node, '-e', "require('fs').writeFileSync('deps','')"]),
    }),
    a = w.machines[0]!;
  await writeFile(join(a.cwd, '.gitignore'), '.adlc.env\ndeps\n');
  await a.commit('ignore');
  await a.run(['ticket', 'new', 'Deps', '--size', 'xs', '--body', body]);
  const at = (await a.run(['start', 't-1'])).json.data.worktree as string;
  for (const _ of [1, 2, 3]) {
    // F8: red before the create hook ran is the environment, so it never exhausts escalation.
    const red = (await a.run(['proof', 't-1', 'unit'], { at })).json;
    expect([red.code, red.next.cmd]).toEqual([3, 'adlc env up t-1 && adlc proof t-1 unit']);
    expect(red.next.why).toContain('env.hooks.create');
  }
  expect((await a.run(['env', 'up', 't-1'], { at })).code).toBe(0);
  const again = (await a.run(['proof', 't-1', 'unit'], { at })).json;
  expect([again.code, again.next.cmd]).toEqual([0, 'adlc next t-1 --card']);
  // Without a create hook the red counts and the why names the hook.
  const r = await repo({ unit: { run: [node, '-e', 'process.exit(1)'] } }),
    plain = await r.run(['proof', 't-1', 'unit'], await started(r));
  expect([plain.code, plain.next.cmd]).toEqual([3, 'adlc proof t-1 unit']);
  expect(plain.next.why).toContain('env.hooks.create');
  // Doctor: a lockfile with no create hook is a warning; without the lockfile it is ok.
  const deps = 'env.hooks.create installs dependencies';
  expect(row(await r.run(['doctor'], r.cwd), deps)?.state).toBe('ok');
  await writeFile(join(r.cwd, 'package-lock.json'), '{}\n');
  expect(row(await r.run(['doctor'], r.cwd), deps)?.state).toBe('warning');
});

test.concurrent('generated.formatter-stable (F3, F5): generated files pass the formatter, doctor accepts a formatted block, the hook needs no adlc on PATH', async () => {
  const { w, a, cwd, env } = await fresh();
  expect((await onboard(a, cwd, env)).code).toBe(0);
  await a.run(['ticket', 'new', 'First change', '--size', 'xs', '--body', body], { at: cwd, env });
  const at = (await a.run(['start', 't-1'], { at: cwd, env })).json.data.worktree as string;
  const fmt = (...args: string[]) => a.exec([process.execPath, vp, 'fmt', ...args], { at, env });
  const check = await fmt('--check', 'AGENTS.md', '.adlc');
  expect(check.code, check.stdout + check.stderr).toBe(0);
  // A formatter that reflows the block (indent, blank lines) is not drift.
  const agents = join(cwd, 'AGENTS.md');
  await writeFile(agents, (await readFile(agents, 'utf8')).replace(/\n(Submit)/, '\n\n  $1'));
  expect(row((await a.run(['doctor'], { at: cwd, env })).json, 'generated')?.state).toBe('ok');
  // F5: the pre-commit hook runs the CLI that installed it; doctor names a missing `adlc`.
  const bare = { ...env, [pathKey]: await pathWithout(w.dir, ['adlc']) };
  await writeFile(join(cwd, 'notes.txt'), 'x\n');
  await a.git(['add', 'notes.txt'], cwd);
  const commit = await a.exec(['git', 'commit', '-m', 'notes'], { at: cwd, env: bare });
  expect(commit.code, commit.stderr).toBe(0);
  const doctor = await a.run(['doctor'], { at: cwd, env: bare });
  expect(row(doctor.json, 'executable adlc')?.state).toBe('gap');
});

test.concurrent('machine.one-resolver (F4): a configured machine name set before start passes proof', async () => {
  const { a, cwd, env } = await fresh();
  const config = parse(await readFile('test/fixtures/adlc.yaml', 'utf8'));
  config.verify = {
    checks: { unit: { run: [process.execPath, '-e', 'process.exit(0)'] } },
    profiles: { code: ['unit'] },
    rules: [],
    fallback: 'code',
  };
  config.roles.reviewer.attest = 'self';
  await writeFile(join(cwd, 'adlc.yaml'), stringify(config));
  // As in RUN.md: init first (it publishes the config), then a configured machine name.
  const init = await a.run(['init', '--yes'], { at: cwd, env });
  await a.exec([await posixShell(), '-c', init.json.next.cmd], { at: cwd, env });
  const doctor = await a.run(['doctor'], { at: cwd, env });
  expect(row(doctor.json, 'machine name')?.fix).toBe("git config adlc.machine 'laptop'");
  await a.git(['config', 'adlc.machine', 'laptop'], cwd);
  await a.run(['ticket', 'new', 'Machine', '--size', 'xs', '--body', body], { at: cwd, env });
  const at = (await a.run(['start', 't-1'], { at: cwd, env })).json.data.worktree as string;
  const proof = await a.run(['proof', 't-1', 'unit'], { at, env });
  expect([proof.code, proof.json.problems]).toEqual([0, []]);
  expect(proof.json.data.rows.unit.machine).toBe('laptop');
});

const repaired = async (r: Repo) => {
  await writeFile(join(r.cwd, 'README.md'), 'repaired\n');
  await r.commit(r.cwd, 'repair the base');
};
test.concurrent('update.base-merge-is-not-scope (F9, F10): the scope refusal lists paths and sends a base merge to adlc update', async () => {
  const r = await repo(),
    at = await toStage(r, 'build');
  await repaired(r);
  expect((await built(r, at)).code).toBe(0);
  await r.git(['fetch', 'origin'], at);
  await r.git(['merge', '--no-edit', 'origin/main'], at);
  await r.git(['push', 'origin', 'HEAD'], at);
  expect((await r.run(['proof', 't-1', 'unit'], at)).code).toBe(0);
  const refused = await r.run(['advance', 't-1'], at);
  expect([refused.code, refused.problems[0].id, refused.next.cmd]).toEqual([
    3,
    'build.scope',
    'adlc update t-1',
  ]);
  expect(refused.problems[0].msg).toContain('README.md');
  expect((await r.run(['update', 't-1'], at, { ADLC_AGENT: '1' })).code).toBe(0);
  expect((await r.run(['proof', 't-1', 'unit'], at)).code).toBe(0);
  expect((await r.run(['advance', 't-1'], at)).data.stage).toBe('verify');
});

test.concurrent('update.merges-the-base (F9): adlc update merges origin/main, moves base.sha and invalidates proof', async () => {
  const r = await repo(),
    at = await toStage(r, 'build');
  expect((await built(r, at)).code).toBe(0);
  await repaired(r);
  const synced = await r.run(['update', 't-1'], at, { ADLC_AGENT: '1' });
  expect([synced.code, synced.next.cmd]).toEqual([0, 'adlc proof t-1']);
  const main = await r.git(['rev-parse', 'origin/main']);
  expect((await r.session(at)).meta.base.sha).toBe(main);
  await r.git(['merge-base', '--is-ancestor', main, 'origin/adlc/t-1'], at);
  expect((await r.run(['advance', 't-1'], at)).problems[0].id).toBe('proof.stale');
  expect((await r.run(['proof', 't-1', 'unit'], at)).code).toBe(0);
  expect((await r.run(['advance', 't-1'], at)).data.stage).toBe('verify');
});

test.concurrent('identity.missing-names-git-config (F11): a CLI commit without a git identity says how to set one', async () => {
  const r = await repo(),
    at = await toStage(r, 'verify'),
    input = join(r.dir, 'review.yaml'),
    none = { GIT_CONFIG_GLOBAL: join(r.dir, 'no-global'), GIT_CONFIG_NOSYSTEM: '1' };
  await writeFile(
    input,
    stringify({ findings: [], ac_confirmed: [{ ac: 'AC1', cite: 'src/app.ts:1' }] }),
  );
  await r.git(['config', '--unset', 'user.name']);
  await r.git(['config', '--unset', 'user.email']);
  await r.git(['config', 'user.useConfigOnly', 'true']);
  const review = async () =>
    r.run(
      ['review', 't-1', '--stage', 'code', '--attest', await attest(at), '--input', input],
      at,
      none,
    );
  const refused = await review();
  expect([refused.code, refused.problems[0].id]).toEqual([3, 'git.identity']);
  expect(refused.next.cmd).toContain('git config user.name');
  expect(refused.problems[0].msg).toContain('GIT_AUTHOR_NAME');
  expect(row(await r.run(['doctor'], r.cwd, none), 'git author identity')?.state).toBe('gap');
  await r.git(['config', 'user.name', 'Back']);
  await r.git(['config', 'user.email', 'back@example.invalid']);
  expect((await review()).code).toBe(0);
});

test.concurrent('dogfood.minors (F12-F15): landed next, ticket show, agent approve, stale origin HEAD', async () => {
  const r = await repo(),
    at = await toStage(r, 'land');
  // F15: the refusal prints its id and says human-only once.
  const agent = await r.run(['approve', 't-1'], at, { ADLC_AGENT: '1' }, false);
  expect(agent.stdout.split('\n')[0]).toBe('approve.human');
  expect(agent.stdout).toContain('# Run approve yourself in a terminal and type yes\n');
  // F14 / final F4: an existing session is inspected rather than started again.
  expect((await r.run(['ticket', 'show', 't-1'])).next.cmd).toBe('adlc status t-1');
  // F13: after the human merge, next reads done instead of sending the agent back to land.
  await r.git(['push', 'origin', 'HEAD:main'], at);
  await r.git(['fetch', 'origin']);
  const after = await r.run(['next', 't-1'], at);
  expect([after.data.state, after.next.cmd]).toEqual(['done', 'adlc status --ready']);
  // F12: an origin/HEAD the remote no longer has is a warning with the repair.
  await r.git(['update-ref', 'refs/remotes/origin/old', 'origin/main']);
  await r.git(['symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/old']);
  const origin = row(await r.run(['doctor']), 'origin HEAD is main');
  expect([origin?.state, origin?.fix]).toEqual(['warning', 'git remote set-head origin -a']);
});
