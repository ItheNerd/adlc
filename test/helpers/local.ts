import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { configSchema, type Config } from '../../src/config.js';
import { Refusal } from '../../src/contracts.js';
import { repository } from '../../src/git.js';
import { commands as hostCommands } from '../../src/host.js';
import { proc } from '../../src/proc.js';
import { serialize, sessionPath, type Session } from '../../src/session.js';

const scratch = process.env.ADLC_TEST_TMPDIR ?? tmpdir();
/** A new directory under the run's scratch directory (removed with it). */
export const temp = (name: string) => mkdtemp(join(scratch, `${name}-`));

export async function git(cwd: string, ...args: string[]) {
  const r = await proc(['git', ...args], { cwd });
  if (r.code !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}${r.stdout}`);
  return r.stdout.trimEnd();
}

/**
 * A repository with no remote: `main` holds this repo's adlc.yaml (after `edit`) and
 * `src/app.ts`, and `origin/main` and `origin/HEAD` point at it, as after a clone. `worktree`
 * is a session worktree on `adlc/t-1`. Nothing here starts the CLI: a module under test reads
 * it in-process, so a guard costs a few git calls instead of a packed CLI run.
 */
export async function localRepo(edit: (config: Config) => void = () => {}) {
  const dir = await temp('local'),
    root = join(dir, 'repo'),
    worktree = join(dir, 'repo.wt', 't-1'); // where adlc.yaml's env.root puts it
  const config = parse(await readFile('test/fixtures/adlc.yaml', 'utf8')) as Config;
  edit(config);
  await mkdir(join(root, 'src'), { recursive: true });
  await git(dir, 'init', '-q', '--initial-branch=main', root);
  await git(root, 'config', 'user.name', 'Local test');
  await git(root, 'config', 'user.email', 'local@example.invalid');
  await git(root, 'config', 'core.autocrlf', 'false');
  await git(root, 'config', 'adlc.id', 'box/0000');
  await writeFile(join(root, 'adlc.yaml'), stringify(config));
  await writeFile(join(root, 'src/app.ts'), 'export const greeting = "old";\n');
  /** Commit everything in `at` (default the main checkout) and move `origin/main` when on main. */
  const commit = async (message: string, at = root) => {
    await git(at, 'add', '-A');
    await git(at, 'commit', '-q', '-m', message);
    if (at === root) await git(root, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
    return git(at, 'rev-parse', 'HEAD');
  };
  await commit('base');
  await git(root, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main');
  await git(root, 'worktree', 'add', '-q', '-b', 'adlc/t-1', worktree);
  return { dir, root, worktree, config, commit };
}

/**
 * A `localRepo` whose session worktree holds `meta` and `body` as the committed session of
 * t-1, as `start` and the gates would have left it. `open()` is the repository as a command
 * sees it; it is offline (there is no origin to push to), so holder writes stay local.
 */
export async function sessionRepo(
  meta: Session,
  body: string,
  edit: (config: Config) => void = () => {},
) {
  const r = await localRepo(edit);
  await writeFile(join(r.root, '.gitignore'), '.adlc.env\n.adlc/evidence/\n');
  await r.commit('ignore');
  await git(r.worktree, 'merge', '-q', '--ff-only', 'main');
  const base = await git(r.root, 'rev-parse', 'HEAD');
  await mkdir(join(r.worktree, '.adlc/sessions'), { recursive: true });
  const first = { ...meta, base: { branch: 'main', sha: base } };
  await writeFile(join(r.worktree, sessionPath('t-1')), serialize(first, body));
  await r.commit('adlc: t-1', r.worktree);
  const open = async (at = r.worktree) => {
    const repo = await repository(at);
    repo.stale = true;
    return repo;
  };
  return { ...r, config: configSchema.parse(r.config), open, base };
}

const hookCommand = hostCommands.find((c) => c.name === 'hook')!;
type Payload = { tool_name?: string; tool_input?: object; agent_type?: string };
/**
 * `adlc hook <event>` in this process: `payload` is what the host would write to stdin (a
 * string is passed through unparsed). Returns the exit code, stderr and stdout the CLI would
 * produce. Calls must not overlap: stdin and stderr are swapped for the call.
 */
export async function hook(cwd: string, event: string, payload: Payload | string = {}) {
  const stdin = proc.stdin,
    // oxlint-disable-next-line typescript/unbound-method -- restored as it was, on the same object
    write = process.stderr.write;
  let stderr = '';
  proc.stdin = async () => (typeof payload === 'string' ? payload : JSON.stringify(payload));
  process.stderr.write = ((chunk: string) => ((stderr += chunk), true)) as typeof write;
  try {
    const r = await hookCommand.bootstrap!({ cwd, key: '', arg: event, rest: [], values: {} });
    return { code: r.code ?? 0, stderr, stdout: r.output ?? '' };
  } finally {
    proc.stdin = stdin;
    process.stderr.write = write;
  }
}
/** `code id` of the refusal a call ends in; anything else is reported as it happened. */
export async function refusal(call: () => unknown) {
  try {
    await call();
    return 'no refusal';
  } catch (error) {
    return error instanceof Refusal ? `${error.code} ${error.id}` : `threw ${String(error)}`;
  }
}
