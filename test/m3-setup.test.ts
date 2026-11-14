import { attest } from './m3fix-attestation.js';
import { writeFile, readFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { world } from './helpers/machine.js';
import { exec, posixShell } from './helpers/stubs.js';
import { repo, toStage, built } from './helpers/repo.js';
import { green } from './m4-ready.js';

async function doctorWorld() {
  // ADR 0015: the witness workflow is read from origin's default branch, under protect.paths.
  const w = await world({
    config: (c) => {
      c.protect.paths = ['.github/workflows/**'];
    },
  });
  await w.stubs.script('gh', { ...(await w.stubs.read('gh')), ...green });
  const dir = join(w.machines[0]!.cwd, '.github/workflows');
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'adlc.yml'), await readFile('templates/ci.yml', 'utf8'));
  await w.machines[0]!.commit('witness workflow');
  return w;
}

async function setup(existing = '') {
  const w = await doctorWorld(),
    a = w.machines[0]!;
  if (existing) await writeFile(join(a.cwd, '.git/hooks/pre-commit'), existing);
  const r = await a.run(['init', '--yes']);
  expect(r.code, r.stdout + r.stderr).toBe(0);
  return { w, a, r };
}
test.concurrent('precommit.installed-when-absent', async () => {
  const { a, r } = await setup();
  expect(r.json.data.precommit).toBe('installed');
  // Dogfood F5: the hook runs the node and CLI that installed it, not `adlc` from PATH.
  expect(await readFile(join(a.cwd, '.git/hooks/pre-commit'), 'utf8')).toMatch(
    /^#!\/bin\/sh\nexec '[^']*node[^']*' '[^']*cli\.js' hook pre-commit\n$/,
  );
  expect((await a.run(['doctor'])).code).toBe(0);
});
test.concurrent('precommit.skipped-when-existing', async () => {
  const custom = '#!/bin/sh\n# Human owned\nexit 0\n';
  const { a, r } = await setup(custom);
  expect(r.json.data.precommit).toBe('skipped: existing hook');
  expect(await readFile(join(a.cwd, '.git/hooks/pre-commit'), 'utf8')).toBe(custom);
  // F5: a skipped fallback is a warning that says how to chain it, never a silent `ok`.
  const rows = (await a.run(['doctor'])).json.data.rows as { detail: string; state: string }[];
  expect(rows.find((row) => row.detail === 'skipped: existing hook')).toMatchObject({
    state: 'warning',
    fix: 'Call adlc hook pre-commit from your own pre-commit hook; rerun adlc doctor',
  });
  await a.git(['config', 'core.hooksPath', 'custom-hooks']);
  const result = await a.run(['init', '--yes']);
  expect(result.code).toBe(0);
  expect(result.json.data.precommit).toContain('core.hooksPath');
});
test.concurrent('agents-block.lists-checks', async () => {
  const w = await doctorWorld(),
    a = w.machines[0]!;
  await writeFile(join(a.cwd, 'AGENTS.md'), 'Human instructions\n');
  await mkdir(join(a.cwd, '.claude'), { recursive: true });
  await writeFile(
    join(a.cwd, '.claude/settings.json'),
    JSON.stringify({
      env: { HUMAN: 'kept' },
      hooks: { Stop: [{ hooks: [{ type: 'command', command: 'echo human' }] }] },
      permissions: { allow: ['Read'] },
    }),
  );
  await a.git(['push', 'origin', 'HEAD:refs/heads/adlc/tickets']);
  expect((await a.run(['doctor', '--fix'])).code).toBe(0);
  const block = await readFile(join(a.cwd, 'AGENTS.md'), 'utf8');
  expect(block).toContain('Human instructions');
  expect(block).toContain('adlc env up <key>');
  expect(block).toContain('adlc proof <key> unit');
  const settings = JSON.parse(await readFile(join(a.cwd, '.claude/settings.json'), 'utf8'));
  expect(settings.env).toEqual({ HUMAN: 'kept', ADLC_AGENT: '1' });
  expect(settings.hooks.Stop[0].hooks[0].command).toBe('echo human');
  const before = await readFile(join(a.cwd, '.claude/agents/adlc-reviewer.md'), 'utf8');
  expect(before.startsWith('---\n')).toBe(true);
  expect(before).toContain('model: opus');
  expect(before).toContain('tools: Read, Grep, Glob, Bash');
  await a.git(['push', 'origin', 'HEAD:refs/heads/adlc/tickets']);
  expect((await a.run(['doctor', '--fix'])).code).toBe(0);
  expect(await readFile(join(a.cwd, 'AGENTS.md'), 'utf8')).toBe(block);
  await writeFile(join(a.cwd, '.agents/skills/adlc/SKILL.md'), 'drift');
  expect((await a.run(['doctor'])).code).toBe(3);
  await a.git(['push', 'origin', 'HEAD:refs/heads/adlc/tickets']);
  expect((await a.run(['doctor', '--fix'])).code).toBe(0);
  expect(await readFile(join(a.cwd, '.agents/skills/adlc/SKILL.md'), 'utf8')).toContain(
    'adlc next',
  );
});
test.concurrent('windows.hook-shell-form', async () => {
  const { a } = await setup();
  const settings = JSON.parse(await readFile(join(a.cwd, '.claude/settings.json'), 'utf8'));
  for (const [event, groups] of Object.entries(settings.hooks)) {
    const hook = (groups as { hooks: { command: string; shell: string }[] }[])[0]!.hooks[0]!;
    expect(hook.shell).toBe('bash');
    expect(hook.command).toBe(`adlc hook ${event} || exit 2`);
  }
});
test.concurrent('hook.missing-binary-blocks', async () => {
  const { a } = await setup();
  const settings = JSON.parse(await readFile(join(a.cwd, '.claude/settings.json'), 'utf8'));
  const command = settings.hooks.PreToolUse[0].hooks[0].command.replace(
    'adlc hook',
    'adlc-deliberately-absent hook',
  );
  const shell = await posixShell();
  const r = await exec([shell, '-c', command], { cwd: a.cwd, env: a.env });
  expect(r.code).toBe(2);
  expect(r.stderr).toContain('adlc-deliberately-absent');
  const good = await exec([shell, '-c', settings.hooks.PreToolUse[0].hooks[0].command], {
    cwd: a.cwd,
    env: a.env,
    input: JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'git status' } }),
  });
  expect(good.code, good.stderr).toBe(0);
});
test.concurrent('precommit.not-authority', async () => {
  const r = await repo(),
    at = await toStage(r, 'build');
  await built(r, at);
  await r.run(['advance', 't-1'], at);
  const path = join(r.dir, 'review.yaml');
  await writeFile(path, 'findings: []\nac_confirmed: [{ ac: AC1, cite: "src/app.ts:1" }]\n');
  expect(
    (
      await r.run(
        ['review', 't-1', '--stage', 'code', '--attest', await attest(at), '--input', path],
        at,
      )
    ).ok,
  ).toBe(true);

  await writeFile(join(r.cwd, '.git/hooks/pre-commit'), '#!/bin/sh\nexit 2\n');
  await r.git(
    ['-c', 'core.hooksPath=disabled', 'commit', '--allow-empty', '-m', 'Bypass feedback'],
    at,
  );
  await r.git(['push', 'origin', 'HEAD'], at);
  expect((await r.run(['next', 't-1'], at)).data.stage).toBe('land');
});
test.concurrent('precommit.protect-and-on-edit', async () => {
  const w = await world({
      config(c) {
        c.protect.paths = ['private/**'];
        c.verify.on_edit = [
          {
            paths: ['src/**'],
            run: [process.execPath, '-e', 'console.error("staged feedback");process.exit(1)'],
          },
        ];
      },
    }),
    a = w.machines[0]!;
  await writeFile(join(a.cwd, 'src/app.ts'), 'changed\n');
  await a.git(['add', 'src/app.ts']);
  const feedback = await a.run(['hook', 'pre-commit']);
  expect(feedback.code).toBe(2);
  expect(feedback.stderr).toContain('staged feedback');
  await a.git(['reset', 'HEAD', '--', 'src/app.ts']);
  await mkdir(join(a.cwd, 'private'));
  await writeFile(join(a.cwd, 'private/key'), 'secret');
  await a.git(['add', 'private/key']);
  const denied = await a.run(['hook', 'pre-commit'], { env: { ADLC_AGENT: '1' } });
  expect(denied.code).toBe(2);
  expect(denied.stderr).toContain('protected: ask a human');
  expect((await a.run(['hook', 'pre-commit'])).code).toBe(0);
});
