import spawn from 'cross-spawn';

export function proc(
  argv: [string, ...string[]],
  {
    cwd,
    env,
    timeoutMs = 600_000,
    tailChars = 65_536,
    onOutput,
  }: {
    cwd?: string;
    env?: NodeJS.ProcessEnv;
    timeoutMs?: number;
    tailChars?: number;
    onOutput?: (chunk: string) => void;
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
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    child.stdout!.setEncoding('utf8').on('data', (chunk: string) => {
      onOutput?.(chunk);
      stdout = (stdout + chunk).slice(-tailChars);
    });
    child.stderr!.setEncoding('utf8').on('data', (chunk: string) => {
      onOutput?.(chunk);
      stderr = (stderr + chunk).slice(-tailChars);
    });
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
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
