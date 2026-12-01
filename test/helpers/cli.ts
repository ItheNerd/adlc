import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { beforeAll } from 'vite-plus/test';
import pkg from '../../package.json' with { type: 'json' };
import { proc } from '../../src/proc.js';

const root = resolve(import.meta.dirname, '../..');
/** This run's scratch directory (test/helpers/global.ts creates and removes it). */
export const scratch = process.env.ADLC_TEST_TMPDIR ?? tmpdir();
export const setupTimeout = (minimum: number) =>
  Math.max(minimum, Number(process.env.ADLC_TEST_HOOK_TIMEOUT ?? 0));
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

const memo = new Map<string, Promise<unknown>>();
/**
 * Run `build` once per test run, however many files and workers ask: `mkdir <scratch>/<name>`
 * is the claim, the winner builds into that directory, the others wait for its JSON result.
 * A failed build fails every caller with the builder's message.
 */
export function once<T>(name: string, build: (dir: string) => Promise<T>): Promise<T> {
  const dir = join(scratch, name);
  const result = async (): Promise<T> => {
    try {
      await mkdir(dir);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      const timeout = setupTimeout(120_000);
      for (const deadline = Date.now() + timeout; Date.now() < deadline; await sleep(25)) {
        if (existsSync(join(dir, '.ready')))
          return JSON.parse(await readFile(join(dir, '.ready'), 'utf8')) as T;
        if (existsSync(join(dir, '.failed')))
          throw new Error(`${name}: ${await readFile(join(dir, '.failed'), 'utf8')}`);
      }
      throw new Error(`${name}: another worker did not finish building it in ${timeout / 1000} s`);
    }
    try {
      const value = await build(dir);
      await writeFile(join(dir, '.ready'), JSON.stringify(value));
      return value;
    } catch (error) {
      await writeFile(join(dir, '.failed'), String((error as Error).stack ?? error));
      throw error;
    }
  };
  if (!memo.has(name)) memo.set(name, result());
  return memo.get(name) as Promise<T>;
}

/**
 * Path of the CLI under test: built, packed and installed from the tarball the way a user gets
 * it, once per run. `ADLC_TEST_CLI` names a prebuilt `cli.js` instead.
 */
export function packedCli() {
  if (process.env.ADLC_TEST_CLI) return Promise.resolve(resolve(process.env.ADLC_TEST_CLI));
  return once('packed', async (temp) => {
    await writeFile(join(temp, 'package.json'), '{"private":true}\n');
    const install = ['install', '--offline', '--ignore-scripts', '--omit=dev', '--no-audit'];
    const steps: [string[], string][] = [
      [['npm', 'run', 'build'], root],
      [['npm', 'pack', '--ignore-scripts', '--pack-destination', temp], root],
      [['npm', ...install, '--no-fund', join(temp, `${pkg.name}-${pkg.version}.tgz`)], temp],
    ];
    for (const [argv, cwd] of steps) {
      const r = await proc(argv as [string, ...string[]], { cwd });
      if (r.code !== 0) throw new Error(`${argv.join(' ')}\n${r.stdout}${r.stderr}`);
    }
    return join(temp, 'node_modules', pkg.name, 'dist/cli.js');
  });
}
// Before the first test of any file that drives the CLI, so the build is not on a test's clock.
beforeAll(async () => void (await packedCli()), setupTimeout(180_000));
