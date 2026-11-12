import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import {
  appendFile,
  cp,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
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
import { once, packedCli, scratch } from './cli.js';
import { terminalArgs } from './terminal.js';

const repoRoot = resolve(import.meta.dirname, '../..');
export { scratch };

/** Path of the CLI under test: packed and installed once per run (see ./cli.ts). */
export const cli = packedCli;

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
/** What a world's snapshot bookkeeping needs to hear from each helper call (see `world`). */
type Replay = {
  /** Something other than a replayable CLI step is about to change the world. */
  touch: () => Promise<void>;
  run: (
    name: string,
    args: string[],
    o: RunOptions,
    real: () => Promise<RunResult>,
  ) => Promise<RunResult>;
};
function machine(
  name: string,
  id: string,
  cwd: string,
  env: NodeJS.ProcessEnv,
  bin: string,
  stubs: Stubs,
  git: Git,
  replay: Replay,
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
    git: async (args: string[], at = cwd) => {
      await replay.touch();
      return git(args, at, env);
    },
    /** Run the built CLI here: `{ code, stdout, stderr, json, killed }`. */
    run: (args: string[], o: RunOptions = {}) =>
      replay.run(name, args, o, async () =>
        finish(
          await exec(
            [
              process.execPath,
              ...terminalArgs(args, o.env),
              ...argv(args, o.json ?? true).slice(1),
            ],
            options(o),
          ),
        ),
      ),
    /**
     * Run the CLI and SIGKILL its process tree when a stub rule's `hang: <point>` is reached.
     * `killed` is false if the CLI finished without reaching the point.
     */
    async runUntil(point: string, args: string[], o: RunOptions = {}) {
      await replay.touch();
      await stubs.release(point);
      const r = await exec(
        argv(args, o.json ?? true),
        options(o),
        () => stubs.hung(point),
        () => stubs.hungPid(point),
      );
      await stubs.release(point);
      return finish(r);
    },
    /** Run any argv on this machine's PATH and env (a stub directly: "the human merges"). */
    exec: async (command: [string, ...string[]], o: RunOptions = {}) => {
      await replay.touch();
      return exec(command, options(o));
    },
    /** Commit everything in `at` and push the current branch. */
    async commit(message = 'work', at = cwd) {
      await replay.touch();
      await git(['add', '.'], at, env);
      await git(['commit', '-m', message], at, env);
      await git(['push', 'origin', 'HEAD'], at, env);
    },
  };
}
export type Machine = ReturnType<typeof machine>;

const digest = (value: unknown) =>
  createHash('sha1').update(JSON.stringify(value)).digest('hex').slice(0, 16);
/** A world directory minus what `world()` writes itself: the repos and worktrees only. */
const repos = (name: string) => name !== 'stubs' && name !== 'gitconfig';
const gone = { recursive: true, force: true, maxRetries: 5, retryDelay: 100 };
async function walk(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true, recursive: true });
  return entries.filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name));
}
/** Every file of a world with its size and mtime: equal prints mean nothing wrote to it. */
async function print(dir: string) {
  const rows = await Promise.all(
    (await walk(dir)).sort().map(async (path) => {
      const s = await stat(path);
      return `${path} ${s.size} ${s.mtimeMs}`;
    }),
  );
  return digest(rows);
}
type Snapshot = { store?: undefined } | { store: string; from: string; result?: RunResult };
async function save(dir: string, store: string) {
  for (const name of (await readdir(dir)).filter(repos))
    await cp(join(dir, name), join(store, name), { recursive: true });
}
/**
 * Replace the repos of world `dir` with a snapshot taken in a world named `was`. Git keeps
 * absolute paths outside its object store (remote urls, worktree pointers, reflogs); world
 * names have one length, so the name is swapped in place and every other byte stays.
 */
async function restore(store: string, was: string, dir: string) {
  for (const name of (await readdir(dir)).filter(repos)) await rm(join(dir, name), gone);
  await cp(store, dir, { recursive: true });
  const now = basename(dir);
  for (const name of (await readdir(dir)).filter(repos))
    for (const path of await walk(join(dir, name))) {
      // Only git's own files: a working tree keeps its bytes, or git would call it modified.
      const internal = /[\\/]\.git[\\/]/.test(path) || basename(path) === '.git';
      if (!internal || /[\\/]objects[\\/]/.test(path) || (await stat(path)).size > 65_536) continue;
      const text = await readFile(path, 'latin1');
      if (!text.includes(was)) continue;
      // Git for Windows hides a worktree's `.git`, and a hidden file cannot be opened for writing.
      await rm(path, { force: true });
      await writeFile(path, text.replaceAll(was, now), 'latin1');
    }
}

/**
 * A "world": one bare origin, N clones of it ("machines", each with its own identity), and one
 * set of PATH stubs they share (one GitHub, one ssh network). See test/README.md.
 *
 * A world with only `machines` set is a copy of one built once per run, and its leading
 * `ticket new …` and plain `start <key>` steps are run by the real CLI once per run and copied
 * after that (test/README.md, "What a run shares"). `fresh: true` builds everything here.
 */
export async function world({
  machines: names = ['a'],
  tools,
  wrap,
  checks,
  config: configure,
  fresh = false,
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
  /** Never a snapshot: the committed `machines.<name>.path` is then this world's own. */
  fresh?: boolean;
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
  const ids = names.map((name, index) => `${name}/${(index + 1).toString(16).padStart(4, '0')}`);
  const yaml = await readFile(join(repoRoot, 'test/fixtures/adlc.yaml'), 'utf8');
  /** The adlc.yaml this world commits, for clones under `root`. */
  function configured(root: string) {
    const config = parse(yaml);
    const run = checks ?? { unit: { run: [process.execPath, '-e', 'process.exit(0)'] } };
    config.verify = {
      checks: run,
      profiles: { code: Object.keys(run) },
      rules: [],
      fallback: 'code',
    };
    config.machines = Object.fromEntries(
      names.map((name) => [name, { labels: [name], ssh: name, path: slash(join(root, name)) }]),
    );
    configure?.(config);
    return config;
  }
  // A world may be a copy when its committed config does not depend on where it lives, beyond
  // the `machines.<name>.path` lines `world()` writes itself: the shape is then its identity.
  const shape = JSON.stringify(configured('<world>'));
  const plain = !fresh && !wrap && shape.split('<world>').length - 1 === names.length;
  /** The origin and the clones, built with git under `root`: this world, or a snapshot's master. */
  async function populate(root: string, env: NodeJS.ProcessEnv) {
    const origin = join(root, 'origin.git');
    await git(['init', '--bare', '--initial-branch=main', origin], root, env);
    const config = configured(root);
    for (const [index, name] of names.entries()) {
      const cwd = join(root, name);
      if (index === 0) {
        await git(['init', '--initial-branch=main', cwd], root, env);
        await git(['remote', 'add', 'origin', origin], cwd, env);
      } else await git(['clone', origin, cwd], root, env);
      // What four `git config` calls would leave, without the four processes.
      await appendFile(
        join(cwd, '.git/config'),
        `[user]\n\tname = Machine ${name}\n\temail = ${name}@example.invalid\n` +
          `[adlc]\n\tmachine = ${name}\n\tid = ${ids[index]}\n`,
      );
      if (index === 0) {
        await writeFile(join(cwd, 'adlc.yaml'), stringify(config));
        await mkdir(join(cwd, 'src'));
        await writeFile(join(cwd, 'src/app.ts'), 'export const greeting = "old";\n');
        await git(['add', '.'], cwd, env);
        await git(['commit', '-m', 'base'], cwd, env);
        await git(['push', '-u', 'origin', 'main'], cwd, env);
        // A copied world knows origin/HEAD, as every clone does; a world built here (wrap,
        // fresh, a path-dependent config) does not, so the CLI's `ls-remote` fallback stays
        // covered.
        if (plain) await git(['remote', 'set-head', 'origin', 'main'], cwd, env);
      }
    }
    return config;
  }

  // Snapshot bookkeeping. `at` names the snapshot this world still equals byte for byte (`seen`
  // is its print); it is null once anything else has happened, and then every step is real.
  let at: string | null = null;
  let seen = '';
  let busy = 0;
  let pending: Promise<void> = Promise.resolve();
  let config: unknown;
  if (plain) {
    const identity = digest([names, shape, tools ?? null]);
    const first = await once(`world-${identity}`, async (made) => {
      const master = await mkdtemp(join(scratch, 'world-'));
      const built: unknown = await populate(master, await gitEnv(master));
      await save(master, join(made, 'world'));
      // The committed machine paths now lead nowhere: a copy can never reach another world.
      await rm(master, gone);
      return { store: join(made, 'world'), from: basename(master), config: built };
    });
    await restore(first.store, first.from, dir);
    config = first.config;
    at = identity;
  } else config = await populate(dir, base);

  const replay: Replay = {
    async touch() {
      at = null;
      await pending;
    },
    async run(name, args, o, real) {
      if (plain && args.includes('--to'))
        throw new Error(
          'handoff --to needs world({ fresh: true }): a copied world commits stale machine paths',
        );
      // The steps nearly every test opens with. `--spawn` leaves an agent running.
      const step =
        (args[0] === 'ticket' && args[1] === 'new') ||
        (args[0] === 'start' && !args.includes('--spawn'));
      const extra = Object.keys(o).filter((key) => key !== 'input').length;
      if (at === null || !step || extra || busy) {
        await replay.touch();
        return real();
      }
      busy++;
      // Later calls wait at `pending` while this one copies; it opens as soon as this step
      // turns out to run for real, so a race the test wants stays a race.
      const before = pending;
      let open = () => {};
      pending = new Promise<void>((done) => (open = done));
      try {
        await before;
        // A call issued alongside this one has set `at` to null by now.
        await new Promise((done) => setImmediate(done));
        if (at === null || busy > 1 || (await print(dir)) !== seen) {
          at = null;
          open();
          return await real();
        }
        const id = digest([at, name, args, o.input ?? null]);
        let ran: RunResult | undefined;
        let failed: unknown;
        const shot: Snapshot = await once(`world-${id}`, async (made) => {
          try {
            ran = await real();
          } catch (error) {
            failed = error;
          }
          // Only a clean success is shared; anything else each test sees for itself.
          if (!ran || ran.code !== 0 || existsSync(join(stubs.dir, 'calls.jsonl'))) return {};
          await save(dir, join(made, 'world'));
          return { store: join(made, 'world'), from: basename(dir), result: ran };
        });
        if (failed) throw failed;
        if (!ran && shot.store) {
          await restore(shot.store, shot.from, dir);
          ran = JSON.parse(
            JSON.stringify(shot.result).replaceAll(shot.from, basename(dir)),
          ) as RunResult;
        }
        at = shot.store ? id : null;
        if (at) seen = await print(dir);
        return ran ?? (await real());
      } finally {
        busy--;
        open();
      }
    },
  };
  const machines: Machine[] = names.map((name, index) =>
    machine(
      name,
      ids[index]!,
      join(dir, name),
      { ...base, ADLC_STUB_MACHINE: name },
      bin,
      stubs,
      git,
      replay,
    ),
  );
  // One GitHub and one ssh network for the whole world; tests overwrite either with stubs.script.
  await stubs.script('gh', { origin: slash(bare), repo: 'acme/widgets', defaultBranch: 'main' });
  await stubs.script('ssh', {
    shell: await posixShell(),
    hosts: Object.fromEntries(machines.map((m) => [m.name, { cwd: m.cwd, env: m.env }])),
  });
  if (at) seen = await print(dir);
  const scripted: Stubs = {
    ...stubs,
    async script(tool, scenario) {
      await replay.touch();
      return stubs.script(tool, scenario);
    },
  };
  return { dir, bare, stubs: scripted, machines, config };
}
const slash = (path: string) => path.replaceAll('\\', '/');
export type World = Awaited<ReturnType<typeof world>>;
