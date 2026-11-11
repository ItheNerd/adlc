import { cp, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parse, stringify } from 'yaml';
import {
  exec,
  gitEnv,
  installStubs,
  launcher,
  pathKey,
  posixShell,
  type Result,
  type Stubs,
} from './stubs.js';

const root = resolve(import.meta.dirname, '../..');
export const scratch = process.env.ADLC_TEST_TMPDIR ?? tmpdir();

let built: Promise<string> | undefined;
/**
 * Path of the CLI under test, built once per test file into a temp directory (never the shared
 * `dist/`, so it cannot race another file's build). `ADLC_TEST_CLI` names a prebuilt cli.js.
 */
export function cli() {
  return (built ??= (async () => {
    if (process.env.ADLC_TEST_CLI) return resolve(process.env.ADLC_TEST_CLI);
    await mkdir(scratch, { recursive: true });
    const out = await mkdtemp(join(scratch, 'cli-'));
    const r = await exec(['npm', 'exec', '--', 'vp', 'pack', '--out-dir', join(out, 'dist')], {
      cwd: root,
    });
    if (r.code !== 0) throw new Error(r.stdout + r.stderr);
    // The CLI reads its prose relative to dist/, as in the published package.
    for (const dir of ['cards', 'skills', 'templates'])
      if (existsSync(join(root, dir)))
        await cp(join(root, dir), join(out, dir), { recursive: true });
    return join(out, 'dist/cli.js');
  })());
}

export type RunOptions = {
  /** Working directory; default the machine's clone. */
  at?: string;
  env?: NodeJS.ProcessEnv;
  /** Append `--json` and parse the envelope (default true). */
  json?: boolean;
  /** Text for the CLI's stdin (hook payloads, `--input -`). */
  input?: string;
  timeoutMs?: number;
};
// The envelope is `{ ok, code, data, next, problems }`; tests read fields off it freely.
// oxlint-disable-next-line typescript/no-explicit-any
export type RunResult = Result & { json: any };

type Git = (args: string[], at: string, env?: NodeJS.ProcessEnv) => Promise<string>;
function machine(
  name: string,
  id: string,
  cwd: string,
  env: NodeJS.ProcessEnv,
  bin: string,
  stubs: Stubs,
  git: Git,
) {
  const argv = (args: string[], json: boolean): [string, ...string[]] => [
    process.execPath,
    bin,
    ...args,
    ...(json ? ['--json'] : []),
  ];
  const finish = (r: Result): RunResult => {
    let json = null;
    try {
      json = JSON.parse(r.stdout);
    } catch {
      // not an envelope (plain output, or a killed run)
    }
    return { ...r, json };
  };
  const options = (o: RunOptions) => ({ ...o, cwd: o.at ?? cwd, env: { ...env, ...o.env } });
  return {
    name,
    /** The clone id this machine claims with (`git config adlc.id`). */
    id,
    cwd,
    env,
    git: (args: string[], at = cwd) => git(args, at, env),
    /** Run the built CLI here: `{ code, stdout, stderr, json, killed }`. */
    run: async (args: string[], o: RunOptions = {}) =>
      finish(await exec(argv(args, o.json ?? true), options(o))),
    /**
     * Run the CLI and SIGKILL its process tree when a stub rule's `hang: <point>` is reached.
     * `killed` is false if the CLI finished without reaching the point.
     */
    async runUntil(point: string, args: string[], o: RunOptions = {}) {
      await stubs.release(point);
      const r = await exec(argv(args, o.json ?? true), options(o), () => stubs.hung(point));
      await stubs.release(point);
      return finish(r);
    },
    /** Run any argv on this machine's PATH and env (a stub directly: "the human merges"). */
    exec: (command: [string, ...string[]], o: RunOptions = {}) => exec(command, options(o)),
    /** Commit everything in `at` and push the current branch. */
    async commit(message = 'work', at = cwd) {
      await git(['add', '.'], at, env);
      await git(['commit', '-m', message], at, env);
      await git(['push', 'origin', 'HEAD'], at, env);
    },
  };
}
export type Machine = ReturnType<typeof machine>;

/**
 * A "world": one bare origin, N clones of it ("machines", each with its own identity), and one
 * set of PATH stubs they share (one GitHub, one ssh network). See test/README.md.
 */
export async function world({
  machines: names = ['a'],
  tools,
  wrap,
  checks = { unit: { run: [process.execPath, '-e', 'process.exit(0)'] } },
  config: configure,
}: {
  /** Machine names; each becomes `<dir>/<name>`, `adlc.machine=<name>` and ssh host `<name>`. */
  machines?: string[];
  /** Stubs to install (default gh, openspec, ssh, claude). Omit one to leave the real tool. */
  tools?: string[];
  /** Real tools to wrap for recording and kill points, e.g. `['git']`. */
  wrap?: string[];
  checks?: Record<string, { run: string[]; machines?: string[]; env?: 'ready' }>;
  /** Last word on the adlc.yaml that is committed to origin's default branch. */
  // oxlint-disable-next-line typescript/no-explicit-any
  config?: (config: any) => void;
} = {}) {
  const bin = await cli();
  const dir = await mkdtemp(join(scratch, 'world-'));
  const bare = join(dir, 'origin.git');
  const stubs = await installStubs(join(dir, 'stubs'), { tools, wrap });
  await launcher(stubs.bin, 'adlc', [process.execPath.replaceAll('\\', '/'), bin]);
  const base: NodeJS.ProcessEnv = {
    ADLC_AGENT: '0',
    ADLC_STUB_DIR: stubs.dir,
    [pathKey]: stubs.path(),
    ...(await gitEnv(dir)),
  };
  async function git(args: string[], at: string, env = base) {
    const r = await exec(['git', ...args], { cwd: at, env });
    if (r.code !== 0) throw new Error(`git ${args.join(' ')}\n${r.stderr}${r.stdout}`);
    return r.stdout.trimEnd();
  }
  await git(['init', '--bare', '--initial-branch=main', bare], dir);

  const config = parse(await readFile(join(root, 'adlc.yaml'), 'utf8'));
  config.verify = { checks, profiles: { code: Object.keys(checks) }, rules: [], fallback: 'code' };
  config.machines = Object.fromEntries(
    names.map((name) => [name, { labels: [name], ssh: name, path: slash(join(dir, name)) }]),
  );
  configure?.(config);

  const machines: Machine[] = [];
  for (const [index, name] of names.entries()) {
    const cwd = join(dir, name);
    const id = `${name}/${(index + 1).toString(16).padStart(4, '0')}`;
    const env = { ...base, ADLC_STUB_MACHINE: name };
    if (index === 0) {
      await git(['init', '--initial-branch=main', cwd], dir);
      await git(['remote', 'add', 'origin', bare], cwd);
    } else await git(['clone', bare, cwd], dir);
    for (const [key, value] of [
      ['user.name', `Machine ${name}`],
      ['user.email', `${name}@example.invalid`],
      ['adlc.machine', name],
      ['adlc.id', id],
    ])
      await git(['config', key!, value!], cwd);
    if (index === 0) {
      await writeFile(join(cwd, 'adlc.yaml'), stringify(config));
      await mkdir(join(cwd, 'src'));
      await writeFile(join(cwd, 'src/app.ts'), 'export const greeting = "old";\n');
      await git(['add', '.'], cwd);
      await git(['commit', '-m', 'base'], cwd);
      await git(['push', '-u', 'origin', 'main'], cwd);
    }
    machines.push(machine(name, id, cwd, env, bin, stubs, git));
  }
  // One GitHub and one ssh network for the whole world; tests overwrite either with stubs.script.
  await stubs.script('gh', { origin: slash(bare), repo: 'acme/widgets', defaultBranch: 'main' });
  await stubs.script('ssh', {
    shell: await posixShell(),
    hosts: Object.fromEntries(machines.map((m) => [m.name, { cwd: m.cwd, env: m.env }])),
  });
  return { dir, bare, stubs, machines, config };
}
const slash = (path: string) => path.replaceAll('\\', '/');
export type World = Awaited<ReturnType<typeof world>>;
