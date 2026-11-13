import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { expect, test } from 'vite-plus/test';
import { fresh } from './helpers/fresh.js';
import { writeFile } from 'node:fs/promises';

test('R70.default: init requires signed setup and gates refuse with the doctor setup NEXT', async () => {
  const { a, cwd, env } = await fresh();
  const initialized = await a.run(['init', '--yes'], { at: cwd, env });
  expect(initialized.code).toBe(3);
  const config = parse(await readFile(join(cwd, 'adlc.yaml'), 'utf8'));
  expect(config.human).toMatchObject({ unsigned: false, key: '~/.ssh/adlc_approve' });
  expect(config.approval_repository).toBe(`${cwd}.git`);
  for (const args of [
    ['add', '-A'],
    ['commit', '-qm', 'Configure ADLC'],
    ['push', '-u', 'origin', 'HEAD'],
  ])
    await a.git(args, cwd);
  const doctor = await a.run(['doctor', '--fix'], { at: cwd, env });
  expect(doctor.code).toBe(3);
  const signing = doctor.json.data.rows.find((row: { detail: string }) =>
    row.detail.includes('public key'),
  );
  expect(signing.state).toBe('gap');
  expect(doctor.json.next.cmd).toBe(signing.fix);
  expect(signing.fix).toContain('ssh-keygen -t ed25519');
  expect(signing.fix).toContain('.adlc/allowed_signers');
  for (const args of [
    ['start', 't-1'],
    ['advance', 't-1'],
    ['proof', 't-1'],
    ['approve', 't-1'],
    ['land', 't-1'],
  ]) {
    const refused = await a.run(args, { at: cwd, env });
    expect(refused.code, args.join(' ') + refused.stdout).toBe(3);
    expect(refused.json.problems[0].id).toBe('ci.approval');
    expect(refused.json.next.cmd).toBe(signing.fix);
  }
  expect(await a.git(['status', '--porcelain'], cwd)).toBe('');
  config.human = { unsigned: true };
  await writeFile(join(cwd, 'adlc.yaml'), stringify(config));
  for (const args of [
    ['add', 'adlc.yaml'],
    ['commit', '-qm', 'Opt into accident guards'],
    ['push', 'origin', 'HEAD'],
  ])
    await a.git(args, cwd);
  await a.git(['symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main'], cwd);
  for (const args of [
    ['status'],
    ['next'],
    ['ticket', 'list'],
    ['start', 't-1'],
    ['advance', 't-1'],
    ['approve', 't-1'],
    ['land', 't-1'],
    ['doctor'],
    ['doctor', '--ci'],
    ['init', '--yes'],
    ['hook', 'PreToolUse'],
  ]) {
    const result = await a.run(args, {
      at: cwd,
      env,
      input: JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'git status' } }),
    });
    expect(
      result.stderr
        .split('\n')
        .filter((line) => line === 'WARNING: Unsigned approvals: TTY only, an accident guard'),
      args.join(' '),
    ).toHaveLength(1);
    if (args[0] !== 'hook') expect(() => JSON.parse(result.stdout)).not.toThrow();
  }
});
