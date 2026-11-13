import { execFile } from 'node:child_process';
import { chmod, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { delimiter, join, resolve } from 'node:path';
import spawn from 'cross-spawn';
import { traced } from './trace.js';

const implementations = resolve(import.meta.dirname, '../stubs');
export const TOOLS = ['gh', 'openspec', 'ssh', 'claude'] as const;
/** The PATH variable's real name: `Path` on Windows, where a second `PATH` key would be ignored. */
export const pathKey = Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH';

/** One scripted reply; see test/README.md. The first live rule whose `match` prefixes argv wins. */
export type Rule = {
  /** argv prefix; `*` matches any one argument. ssh matches `[host, command]`. */
  match: string[];
  /** Retire the rule after this many hits (sequences: pending, then pass). */
  times?: number;
  stdout?: string;
  stderr?: string;
  code?: number;
  /** Let the tool's built-in answer too (wrap: run the real tool); `code` still overrides. */
  builtin?: boolean;
  /** Side effect after answering: dotted paths into this tool's state, e.g. `checks.0.bucket`. */
  set?: Record<string, unknown>;
  /** Kill point: signal `<name>` and block until the test kills the process tree. */
  hang?: string;
  pause?: string;
};
export type Call = {
  tool: string;
  argv: string[];
  cwd: string;
  env: Record<string, string>;
  stdin: string;
  pid: number;
  at: string;
};
export type Result = { code: number | null; stdout: string; stderr: string; killed: boolean };
type Options = { cwd?: string; env?: NodeJS.ProcessEnv; input?: string; timeoutMs?: number };

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
const taskkill = (pid: number) =>
  new Promise<void>((done) =>
    execFile('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true }, () => done()),
  );
/**
 * SIGKILL a process and its descendants. `taskkill /T` ends a tree in no fixed order: with the
 * blocked stub gone first, the CLI saw its git step fail and printed a refusal before it died.
 * So when the caller knows the blocked descendant (`hung`), the root is ended first, on its own,
 * and the descendant's tree after it.
 */
async function killTree(
  child: { pid?: number; kill: (signal: 'SIGKILL') => boolean },
  hung?: number,
) {
  const pid = child.pid!;
  if (process.platform !== 'win32') {
    try {
      process.kill(-pid, 'SIGKILL');
    } catch {
      // already gone
    }
    return;
  }
  if (hung) {
    child.kill('SIGKILL');
    await taskkill(hung);
  }
  await taskkill(pid);
}
/**
 * Spawn argv (cross-spawn, so `.cmd` shims work) and collect the result. With `until`, the run is
 * killed (whole process tree, SIGKILL) as soon as `until()` turns true; a timeout kills it too.
 */
export function exec(
  argv: [string, ...string[]],
  options: Options = {},
  until?: () => boolean,
  /** Pid of the descendant that made `until` true (a stub at its `hang` point), when known. */
  hung?: () => number | undefined,
): Promise<Result> {
  const entry = argv.findIndex((arg, i) => i > 0 && arg.endsWith('cli.js'));
  const cli = argv[0] === process.execPath && entry > 0;
  const kind = cli ? 'cli' : argv[0] === 'git' ? 'git' : 'exec';
  return traced(kind, cli ? argv.slice(entry + 1) : argv, options.env, (env) =>
    start(argv, { ...options, env }, until, hung),
  );
}
async function start(
  argv: [string, ...string[]],
  { cwd, env, input, timeoutMs = 120_000 }: Options,
  until?: () => boolean,
  hung?: () => number | undefined,
): Promise<Result> {
  const child = spawn(argv[0], argv.slice(1), {
    cwd,
    env: { ...process.env, ...env },
    windowsHide: true,
    // Its own process group on POSIX, so the kill reaches the grandchildren (a hung stub).
    detached: process.platform !== 'win32',
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  let stdout = '';
  let stderr = '';
  child.stdout!.setEncoding('utf8').on('data', (chunk: string) => (stdout += chunk));
  child.stderr!.setEncoding('utf8').on('data', (chunk: string) => (stderr += chunk));
  child.stdin!.on('error', () => {});
  child.stdin!.end(input ?? '');
  let code: number | null | undefined;
  const closed = new Promise<void>((done, fail) => {
    child.on('error', fail);
    child.on('close', (status) => {
      code = status;
      done();
    });
  });
  let killed = false;
  const deadline = Date.now() + timeoutMs;
  const watch = (async () => {
    while (code === undefined && !(until?.() ?? false) && Date.now() < deadline) await sleep(15);
    if (code !== undefined) return;
    killed = true;
    await killTree(child, until?.() ? hung?.() : undefined);
  })();
  await Promise.all([closed, watch]);
  return { code: code ?? null, stdout, stderr, killed };
}

const sh = (value: string) => `'${value.replaceAll("'", "'\\''")}'`;
const cmd = (value: string) => `"${value.replaceAll('%', '%%')}"`;
/** Write `<bin>/<name>` (POSIX sh) and `<bin>/<name>.cmd`, both running `command` plus the caller's args. */
export async function launcher(bin: string, name: string, command: string[]) {
  await mkdir(bin, { recursive: true });
  const posix = join(bin, name);
  await writeFile(posix, `#!/bin/sh\nexec ${command.map(sh).join(' ')} "$@"\n`);
  await chmod(posix, 0o755);
  await writeFile(join(bin, `${name}.cmd`), `@echo off\r\n${command.map(cmd).join(' ')} %*\r\n`);
}

/**
 * Env that replaces the developer's global git config for test repos, so they behave the same on
 * every host: no signing or hooksPath, no fsmonitor (it leaves a daemon running per temp repo),
 * and no CRLF conversion (Git for Windows turns it on system-wide).
 */
export async function gitEnv(dir: string): Promise<NodeJS.ProcessEnv> {
  await mkdir(dir, { recursive: true });
  const file = join(dir, 'gitconfig');
  await writeFile(file, ['[core]', 'autocrlf = false', 'fsmonitor = false', ''].join('\n'));
  return { GIT_CONFIG_GLOBAL: file };
}

let shell: string | undefined;
/** A POSIX shell for the ssh stub: `sh` from PATH, or the one Git for Windows ships. */
export async function posixShell() {
  if (shell) return shell;
  if (process.platform !== 'win32') return (shell = 'sh');
  const dirs = (process.env[pathKey] ?? '').split(delimiter);
  const git = await exec(['git', '--exec-path']);
  dirs.push(
    resolve(git.stdout.trim(), '../../../bin'),
    resolve(git.stdout.trim(), '../../../usr/bin'),
  );
  const found = dirs.map((dir) => join(dir, 'sh.exe')).find((path) => existsSync(path));
  if (!found) throw new Error('No sh.exe found: the ssh stub needs Git for Windows');
  return (shell = found);
}

/**
 * Install PATH stubs under `<dir>/bin`. `tools` get their simulator from test/stubs/<tool>.mjs;
 * `wrap` names real tools (git) to record and pass through. Put `stubs.bin` first on PATH.
 */
export async function installStubs(
  dir: string,
  { tools = [...TOOLS], wrap = [] }: { tools?: string[]; wrap?: string[] } = {},
) {
  const bin = join(dir, 'bin');
  const log = join(dir, 'calls.jsonl');
  const node = process.execPath.replaceAll('\\', '/');
  for (const [name, file] of [
    ...tools.map((tool) => [tool, `${tool}.mjs`] as const),
    ...wrap.map((tool) => [tool, 'wrap.mjs'] as const),
  ])
    await launcher(bin, name, [node, join(implementations, file).replaceAll('\\', '/'), dir, name]);
  const state = (tool: string) => join(dir, `${tool}.json`);
  async function read<T = Record<string, unknown>>(tool: string): Promise<T> {
    return existsSync(state(tool)) ? JSON.parse(await readFile(state(tool), 'utf8')) : ({} as T);
  }
  async function calls(tool?: string): Promise<Call[]> {
    if (!existsSync(log)) return [];
    const rows = (await readFile(log, 'utf8'))
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as Call);
    return tool ? rows.filter((row) => row.tool === tool) : rows;
  }
  return {
    dir,
    bin,
    /** Prepend the stub bin to a PATH (default: this process's). */
    path: (base = process.env[pathKey] ?? '') => bin + delimiter + base,
    /** Replace a tool's scenario: `{ rules: [...], ...tool state }`. Call between CLI runs. */
    script: (tool: string, scenario: { rules?: Rule[] } & Record<string, unknown>) =>
      writeFile(state(tool), JSON.stringify(scenario, null, 2)),
    /** The tool's current scenario and state (gh: prs, issues, checks …). */
    read,
    /** Recorded invocations, oldest first. */
    calls,
    clear: () => rm(log, { force: true }),
    /** Wait for a recorded call (a detached agent logs after the CLI has returned). */
    async waitForCall(match: (call: Call) => boolean, timeoutMs = 20_000) {
      for (const deadline = Date.now() + timeoutMs; ; await sleep(25)) {
        const found = (await calls()).find(match);
        if (found) return found;
        if (Date.now() > deadline) throw new Error('No matching stub call was recorded');
      }
    },
    /** True once a rule's `hang: name` point has been reached. */
    hung: (name: string) => existsSync(join(dir, 'hang', name)),
    /** Pid of the stub process blocked at `hang: name`, once it is. */
    hungPid(name: string) {
      try {
        return Number(readFileSync(join(dir, 'hang', name), 'utf8')) || undefined;
      } catch {
        return undefined;
      }
    },
    release: (name: string) => rm(join(dir, 'hang', name), { force: true }),
  };
}
export type Stubs = Awaited<ReturnType<typeof installStubs>>;

/**
 * A PATH on which `hidden` tools cannot be found (for "exit 7 without gh"), whatever is installed
 * on this host. Directories holding a hidden tool are dropped; `keep` tools that lived in them
 * (git and sh share /usr/bin with gh on Linux) come back as launchers in `<dir>/kept`.
 */
export async function pathWithout(
  dir: string,
  hidden: string[],
  base = process.env[pathKey] ?? '',
  keep = ['node', 'npm', 'git', 'sh'],
) {
  const extensions = process.platform === 'win32' ? ['.exe', '.cmd', '.bat', '.com', ''] : [''];
  const find = (dirs: string[], name: string) =>
    dirs.flatMap((d) => extensions.map((ext) => join(d, name + ext))).find((p) => existsSync(p));
  const all = base.split(delimiter).filter(Boolean);
  const visible = all.filter((d) => !hidden.some((name) => find([d], name)));
  const kept = join(dir, 'kept');
  for (const name of keep) {
    const real = find(all, name);
    if (real && !find(visible, name)) await launcher(kept, name, [real.replaceAll('\\', '/')]);
  }
  return [kept, ...visible].join(delimiter);
}
