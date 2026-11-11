import { mkdir, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

/**
 * Runs once per `vp test` run, before any worker starts: one scratch directory for everything
 * the run creates (`ADLC_TEST_TMPDIR`), removed afterwards. `ADLC_TEST_KEEP=1` keeps it; an
 * `ADLC_TEST_TMPDIR` you set becomes its parent. The packed CLI and the repo snapshots are
 * built into it on first use (test/helpers/cli.ts), so a unit-only run pays for neither.
 */
export default async function setup({ config }: { config: { hookTimeout: number } }) {
  process.env.ADLC_TEST_HOOK_TIMEOUT = String(config.hookTimeout);
  const parent = process.env.ADLC_TEST_TMPDIR ?? tmpdir();
  await mkdir(parent, { recursive: true });
  const run = await mkdtemp(join(parent, 'adlc-test-'));
  process.env.ADLC_TEST_TMPDIR = run;
  return async () => {
    // A daemon leaves `.git/fsmonitor--daemon/` behind: some git child lost the
    // core.fsmonitor=false that `test.env` in vite.config.ts gives every test process.
    const daemons = (await readdir(run, { recursive: true })).filter(
      (path) => basename(path) === 'fsmonitor--daemon',
    );
    if (process.env.ADLC_TEST_KEEP !== '1')
      await rm(run, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(
        () => {},
      );
    if (daemons.length)
      throw new Error(
        `git fsmonitor daemons started in ${daemons.length} test repos: ${daemons[0]}`,
      );
  };
}
