import { mkdir, mkdtemp, writeFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { green } from '../m4-ready.js';
import { world, type Machine, type RunResult, type World } from './machine.js';
import { gitEnv, launcher, posixShell } from './stubs.js';

/** A `codex` on PATH beside the `claude` stub, so both agent hosts are detected on any machine. */
export const bothHosts = (w: World) =>
  launcher(join(w.dir, 'stubs', 'bin'), 'codex', [process.execPath, '-e', '']);

/**
 * A repository `adlc init` has never seen: an empty clone of an empty bare origin inside a
 * world (for its stubs and env), with a `package.json` whose scripts init drafts checks from.
 * `home` isolates the user profile and Git defaults, so skills installed on the machine
 * running the tests do not resolve.
 */
export async function fresh(scripts: Record<string, string> = { test: 'node -e ""' }) {
  const w = await world(),
    a = w.machines[0]!,
    cwd = await mkdtemp(join(w.dir, 'fresh-')),
    home = await mkdtemp(join(w.dir, 'home-'));
  await w.stubs.script('gh', { ...(await w.stubs.read('gh')), ...green });
  for (const args of [
    ['init', '--bare', '--initial-branch=main', `${cwd}.git`],
    ['init', '--initial-branch=main', cwd],
  ])
    await a.exec(['git', ...args]);
  for (const args of [
    ['remote', 'add', 'origin', `${cwd}.git`],
    ['config', 'user.name', 'Init test'],
    ['config', 'user.email', 'init@example.invalid'],
  ])
    await a.git(args, cwd);
  await writeFile(join(cwd, 'package.json'), JSON.stringify({ scripts }));
  const env = { USERPROFILE: home, HOME: home, ...(await gitEnv(home)) };
  return { w, a, cwd, env };
}
/** Explicit accident mode for tests of onboarding unrelated to cryptographic authority. */
export async function unsigned(cwd: string) {
  const file = join(cwd, 'adlc.yaml'),
    config = parse(await readFile(file, 'utf8'));
  config.human.unsigned = true;
  await writeFile(file, stringify(config));
}
/** `init --yes`, then every printed NEXT in a shell until doctor is green (or six steps pass). */
export async function onboard(a: Machine, cwd: string, env: NodeJS.ProcessEnv = {}) {
  const shell = await posixShell();
  let result: RunResult = await a.run(['init', '--yes'], { at: cwd, env });
  await unsigned(cwd);
  for (let step = 0; result.code !== 0 && step < 6; step++) {
    const next: string = result.json.next.cmd;
    const ran = await a.exec([shell, '-c', next], { at: cwd, env });
    if (ran.code !== 0) throw new Error(`${next}\n${ran.stdout}${ran.stderr}`);
    result = await a.run(['doctor'], { at: cwd, env });
  }
  return result;
}
/** Write `files` (path → text) under `root`, creating directories. */
export async function put(root: string, files: Record<string, string | Buffer>) {
  for (const [path, text] of Object.entries(files)) {
    await mkdir(join(root, path, '..'), { recursive: true });
    await writeFile(join(root, path), text);
  }
}
