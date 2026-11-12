import spawn from 'cross-spawn';
import { open, mkdir, access, stat } from 'node:fs/promises';
import { constants } from 'node:fs';
import { dirname, delimiter, resolve } from 'node:path';

type Options = {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
  tailChars?: number;
  onOutput?: (chunk: string) => void;
  input?: string;
  terminal?: boolean;
};
type Result = { code: number | null; stdout: string; stderr: string; timedOut: boolean };
export function proc(
  argv: [string, ...string[]],
  { cwd, env, timeoutMs = 600_000, tailChars = 65_536, onOutput, input, terminal }: Options = {},
) {
  return new Promise<Result>((resolve, reject) => {
    const child = spawn(argv[0], argv.slice(1), {
      cwd,
      env: { ...process.env, ...env },
      shell: false,
      windowsHide: true,
      stdio: terminal
        ? ['inherit', 'pipe', 'inherit']
        : [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
    });
    if (input !== undefined) child.stdin!.end(input);
    const tail = { stdout: '', stderr: '' };
    let timedOut = false;
    for (const stream of ['stdout', 'stderr'] as const)
      child[stream]?.setEncoding('utf8').on('data', (chunk: string) => {
        onOutput?.(chunk);
        tail[stream] = (tail[stream] + chunk).slice(-tailChars);
      });
    const timer = setTimeout(() => {
      timedOut = true;
      if (process.platform === 'win32' && child.pid) {
        spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
          windowsHide: true,
          stdio: 'ignore',
        });
      } else child.kill('SIGKILL');
      // A descendant can retain the pipes after its parent exits.
      setTimeout(() => {
        child.stdout?.destroy();
        child.stderr?.destroy();
      }, 1000).unref();
    }, timeoutMs);
    timer.unref();
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, ...tail, timedOut });
    });
  });
}
proc.available = async (binary: string, cwd: string) => {
  const directories = /[/\\]/.test(binary) ? [''] : (process.env.PATH ?? '').split(delimiter);
  const extensions =
    process.platform === 'win32'
      ? ['', ...(process.env.PATHEXT ?? '.COM;.EXE;.BAT;.CMD').split(';')]
      : [''];
  for (const dir of directories)
    for (const ext of extensions) {
      const path = resolve(cwd, dir, binary + ext);
      const file = await access(path, constants.X_OK)
        .then(() => stat(path))
        .catch(() => null);
      if (file?.isFile()) return true;
    }
  return false;
};
proc.stdin = async () => {
  let text = '';
  for await (const chunk of process.stdin) text += chunk;
  return text;
};
// A hidden launcher prevents detached Windows .cmd children from opening a console (ADR 0016).
const launch = `const [c,a,v]=JSON.parse(process.argv[1]);require('child_process').spawn(c,a,{stdio:'inherit',
windowsHide:true,windowsVerbatimArguments:v}).on('error',()=>process.exit(127)).on('exit',(x)=>process.exit(x??1))`;
type Parsed = { command: string; args: string[]; options: { windowsVerbatimArguments?: boolean } };
proc.spawnDetached = async (argv: [string, ...string[]], cwd: string, log: string) => {
  await mkdir(dirname(log), { recursive: true });
  const file = await open(log, 'a');
  const env = { ...process.env, ADLC_AGENT: '1' };
  // cross-spawn is pinned: verify _parse and .cmd spawning before any upgrade.
  const parse = (spawn as unknown as { _parse: (...a: unknown[]) => Parsed })._parse;
  const p = parse(argv[0], argv.slice(1), { cwd, env }); // cross-spawn's `.cmd` shim resolution
  const payload = JSON.stringify([p.command, p.args, p.options.windowsVerbatimArguments]);
  const [command, ...args] =
    process.platform === 'win32' ? [process.execPath, '-e', launch, payload] : argv;
  try {
    const child = spawn(command, args, {
      cwd,
      env,
      detached: true,
      windowsHide: true,
      shell: false,
      stdio: ['ignore', file.fd, file.fd],
    });
    await new Promise<void>((resolve, reject) => {
      child.once('spawn', resolve);
      child.once('error', reject);
    });
    child.unref();
  } finally {
    await file.close();
  }
};
