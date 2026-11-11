// Shared engine for the PATH stubs. A launcher runs `node <tool>.mjs <stubDir> <tool> <argv…>`.
// Every call is appended to <stubDir>/calls.jsonl, then answered from <stubDir>/<tool>.json:
// the first live rule whose `match` is a prefix of argv wins, else the tool's built-in.
import fs from 'node:fs';
import path from 'node:path';

export const dir = process.argv[2];
export const tool = process.argv[3];
export const args = process.argv.slice(4);

const pathKey = Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH';
const bin = path.join(dir, 'bin');
const same = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
/** PATH without the stub bin, so a stub reaches the real tool (git) and never itself. */
export const realPath = (process.env[pathKey] ?? '')
  .split(path.delimiter)
  .filter((p) => p && !same(p, bin))
  .join(path.delimiter);
export const realEnv = () => ({ ...process.env, [pathKey]: realPath });

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
/** Cross-process mutex: concurrent stubs (two clones, one "GitHub") never lose an update. */
export function locked(fn) {
  const lock = path.join(dir, 'lock');
  for (let i = 0; ; i++) {
    try {
      fs.mkdirSync(lock);
      break;
    } catch (error) {
      if (i > 4000 || !['EEXIST', 'EPERM', 'EACCES'].includes(error.code)) throw error;
      sleep(5);
    }
  }
  try {
    return fn();
  } finally {
    fs.rmdirSync(lock);
  }
}
const file = (name) => path.join(dir, `${name}.json`);
export const load = (name = tool) =>
  fs.existsSync(file(name)) ? JSON.parse(fs.readFileSync(file(name), 'utf8')) : {};
/** Read-modify-write of a tool's scenario/state file under the lock. */
export const mutate = (fn, name = tool) =>
  locked(() => {
    const state = load(name);
    const result = fn(state);
    fs.writeFileSync(file(name), JSON.stringify(state, null, 2));
    return result;
  });

function readStdin() {
  if (process.stdin.isTTY) return '';
  try {
    return fs.readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}
function setPath(target, dotted, value) {
  const keys = dotted.split('.');
  const last = keys.pop();
  let node = target;
  for (const key of keys) node = node[key] ??= {};
  node[last] = value;
}
export let stdin = '';

/**
 * Record the call, pick a rule, answer. `builtin(args)` returns `{stdout?, stderr?, code?}`
 * (or a promise of it), or undefined when the tool has no built-in for these args.
 * `match` is what rules are matched against (ssh matches `[host, command]`, not raw options).
 */
export async function run(builtin, { match = args, stdin: wantStdin = true } = {}) {
  if (wantStdin) stdin = readStdin();
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([k]) => /^(ADLC_|GH_|GIT_|COMPOSE_|CLAUDE_)/.test(k)),
  );
  fs.appendFileSync(
    path.join(dir, 'calls.jsonl'),
    JSON.stringify({
      tool,
      argv: args,
      cwd: process.cwd(),
      env,
      stdin,
      pid: process.pid,
      at: new Date().toISOString(),
    }) + '\n',
  );
  const rule = mutate((state) => {
    const hit = (state.rules ?? []).find(
      (r) =>
        (r.hits ?? 0) < (r.times ?? Infinity) &&
        r.match.length <= match.length &&
        r.match.every((m, i) => m === '*' || m === match[i]),
    );
    if (hit) hit.hits = (hit.hits ?? 0) + 1;
    return hit;
  });
  if (rule?.pause) {
    fs.mkdirSync(path.join(dir, 'hang'), { recursive: true });
    const marker = path.join(dir, 'hang', rule.pause);
    fs.writeFileSync(marker, String(process.pid));
    while (fs.existsSync(marker)) await new Promise((resolve) => setTimeout(resolve, 25));
  }
  if (rule?.hang) {
    // A named kill point: tell the test we are here, then block until it kills the tree.
    fs.mkdirSync(path.join(dir, 'hang'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'hang', rule.hang), String(process.pid));
    await new Promise((resolve) => setTimeout(resolve, 600_000));
    process.exit(98);
  }
  let out = {};
  if (!rule || rule.builtin) {
    try {
      out = (await builtin(args)) ?? {
        code: 97,
        stderr: `stub ${tool}: no rule or built-in for ${JSON.stringify(args)}\n`,
      };
    } catch (error) {
      if (error?.stub === undefined) throw error;
      out = error.stub;
    }
  }
  if (rule?.set)
    mutate((state) => {
      for (const [key, value] of Object.entries(rule.set)) setPath(state, key, value);
    });
  process.stdout.write((out.stdout ?? '') + (rule?.stdout ?? ''));
  process.stderr.write((out.stderr ?? '') + (rule?.stderr ?? ''));
  process.exitCode = rule?.code ?? out.code ?? 0;
}
/** Built-ins refuse with `throw fail('message')`: stderr line, exit 1 by default. */
export const fail = (message, code = 1, stdout = '') => ({
  stub: { stderr: message + '\n', code, stdout },
});
