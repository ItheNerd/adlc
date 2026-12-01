import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, delimiter, join, resolve } from 'node:path';
import { checkTempEntries } from './temp.js';

/**
 * Git for Windows puts `Git/cmd` on PATH, and its `git.exe` is a launcher that starts
 * `mingw64/bin/git.exe`: two processes for every git call, where a process is what a test run
 * spends its time on. Put the real one first for this run (ADR 0017).
 */
function directGit() {
  if (process.platform !== 'win32' || process.env.ADLC_TEST_GIT_LAUNCHER === '1') return;
  const key = Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH';
  try {
    const core = execFileSync('git', ['--exec-path'], { encoding: 'utf8', windowsHide: true });
    const bin = resolve(core.trim(), '../../bin');
    if (existsSync(join(bin, 'git.exe'))) process.env[key] = bin + delimiter + process.env[key];
  } catch {
    // no git on PATH: the first test that needs it says so
  }
}

/**
 * Runs once per `vp test` run, before any worker starts: one scratch directory for everything
 * the run creates (`ADLC_TEST_TMPDIR`), removed afterwards. `ADLC_TEST_KEEP=1` keeps it; an
 * `ADLC_TEST_TMPDIR` you set becomes its parent. The packed CLI and the repo snapshots are
 * built into it on first use (test/helpers/cli.ts), so a unit-only run pays for neither.
 */
export default async function setup({ config }: { config: { hookTimeout: number } }) {
  process.env.ADLC_TEST_HOOK_TIMEOUT = String(config.hookTimeout);
  directGit();
  const osTemp = process.env.ADLC_TEST_OS_TMPDIR ?? tmpdir();
  process.env.ADLC_TEST_OS_TMPDIR = osTemp;
  const before = await readdir(osTemp);
  const parent = process.env.ADLC_TEST_TMPDIR ?? tmpdir();
  await mkdir(parent, { recursive: true });
  // Not `adlc-test-`: a random suffix starting with 1 would put `t-1` in every temp path, and
  // tests assert a path or listing does not name the ticket (1 run in 62 failed that way).
  const run = await mkdtemp(join(parent, 'adlc-run-'));
  process.env.ADLC_TEST_TMPDIR = run;
  // Product port reservations and third-party tools also belong to this run.
  process.env.TMP = process.env.TEMP = process.env.TMPDIR = run;
  const home = join(process.env.ADLC_TEST_HOME ?? run, 'home');
  await mkdir(home);
  process.env.HOME = process.env.USERPROFILE = home;
  process.env.GIT_CONFIG_GLOBAL = join(home, '.gitconfig');
  await writeFile(
    process.env.GIT_CONFIG_GLOBAL,
    '[core]\n\tautocrlf = false\n\tlongpaths = true\n',
  );
  return async () => {
    // A daemon leaves `.git/fsmonitor--daemon/` behind: some git child lost the
    // core.fsmonitor=false that `test.env` in vite.config.ts gives every test process.
    const daemons = (await readdir(run, { recursive: true })).filter(
      (path) => basename(path) === 'fsmonitor--daemon',
    );
    if (process.env.ADLC_TEST_KEEP !== '1')
      await rm(run, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    checkTempEntries(
      process.env.ADLC_TEST_KEEP === '1' ? [...before, basename(run)] : before,
      await readdir(osTemp),
    );
    if (daemons.length)
      throw new Error(
        `git fsmonitor daemons started in ${daemons.length} test repos: ${daemons[0]}`,
      );
  };
}
