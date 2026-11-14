import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { beforeAll, expect } from 'vite-plus/test';
import { once, setupTimeout } from './cli.js';
import { keypair } from './approval.js';
import { repo, restore, started, briefText } from './repo.js';
import { baseHistory } from '../../src/approval.js';
import { repository } from '../../src/git.js';

/** Real encrypted signing policy and started session, built once and copied per test. */
const snapshot = () =>
  once('signed-started', async () => {
    const r = await repo(),
      human = await keypair('r75-snapshot');
    r.config.human = { unsigned: false, gates: ['merge'], key: human.key };
    r.config.approval_repository = 'r75-test';
    r.config.protect.paths.push('.adlc/allowed_signers');
    await mkdir(join(r.cwd, '.adlc'), { recursive: true });
    await writeFile(join(r.cwd, '.adlc/allowed_signers'), human.allowed);
    await writeFile(join(r.cwd, 'adlc.yaml'), stringify(r.config));
    await r.commit(r.cwd, 'signed policy');
    await baseHistory(await repository(r.cwd), true);
    await started(r);
    return { dir: r.dir, config: r.config, human };
  });
beforeAll(async () => void (await snapshot()), setupTimeout(180_000));

async function copy(saved: Awaited<ReturnType<typeof snapshot>>) {
  const r = await repo();
  await restore(saved.dir, r.dir);
  r.config = structuredClone(saved.config);
  // Invalidate repo's untouched-base shortcut after restoring a different snapshot.
  expect(await r.git(['branch', '--show-current'])).toBe('main');
  const run = r.run;
  r.run = (args, at, env, json) => run(args, at, { ...saved.human.env, ...env }, json);
  return { r, at: join(r.dir, 'worktrees/t-1'), human: saved.human };
}
export const signedStarted = async () => copy(await snapshot());

/** A legitimately approved Brief replaced through regress/advance; its old signature must fail. */
export function replacementSnapshot() {
  return once('signed-replacement', async () => {
    const { r, at, human } = await signedStarted();
    expect((await r.submit('t-1', { brief: briefText }, at)).code).toBe(4);
    expect((await r.run(['approve', 't-1'], at)).code).toBe(0);
    expect(
      (
        await r.run(
          ['regress', 't-1', 'office-hours', '--kind', 'material', '--reason', 'new Brief'],
          at,
        )
      ).code,
    ).toBe(0);
    expect(
      (
        await r.submit(
          't-1',
          { brief: briefText.replace('New greeting', 'Unsigned new greeting') },
          at,
        )
      ).code,
    ).toBe(4);
    return { dir: r.dir, config: r.config, human };
  });
}
export const replacedBrief = async () => copy(await replacementSnapshot());
