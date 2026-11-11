import spawn from 'cross-spawn';
import { open, mkdir, access, stat } from 'node:fs/promises';
import { constants } from 'node:fs';
import { dirname, delimiter, resolve } from 'node:path';

export function proc(
  argv: [string, ...string[]],
  {
    cwd,
    env,
    timeoutMs = 600_000,
    tailChars = 65_536,
    onOutput,
    input,
  }: {
    cwd?: string;
    env?: NodeJS.ProcessEnv;
    timeoutMs?: number;
    tailChars?: number;
    onOutput?: (chunk: string) => void;
    input?: string;
  } = {},
): Promise<{
  code: number | null;
  signal: NodeJS.Signals | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
}> {
  return new Promise((resolve, reject) => {
    const child = spawn(argv[0], argv.slice(1), {
      cwd,
      env: { ...process.env, ...env },
      shell: false,
      windowsHide: true,
      stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
    });
    if (input !== undefined) child.stdin!.end(input);
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    for (const stream of ['stdout', 'stderr'] as const)
      child[stream]!.setEncoding('utf8').on('data', (chunk: string) => {
        onOutput?.(chunk);
        if (stream === 'stdout') stdout = (stdout + chunk).slice(-tailChars);
        else stderr = (stderr + chunk).slice(-tailChars);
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
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      resolve({ code, signal, stdout, stderr, timedOut });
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
      if (
        await access(path, constants.X_OK)
          .then(() => stat(path))
          .then((s) => s.isFile())
          .catch(() => false)
      )
        return true;
    }
  return false;
};
proc.spawnDetached = async (argv: [string, ...string[]], cwd: string, log: string) => {
  await mkdir(dirname(log), { recursive: true });
  const file = await open(log, 'a');
  try {
    const child = spawn(argv[0], argv.slice(1), {
      cwd,
      env: { ...process.env, ADLC_AGENT: '1' },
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
