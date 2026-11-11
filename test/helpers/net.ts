import { readFile } from 'node:fs/promises';
import { createServer, type AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Bind a TCP port on 127.0.0.1 so another process's bind-test collides (§8 step 2).
 * `occupy()` picks a free port; `close()` frees it again.
 */
export function occupy(port = 0, host = '127.0.0.1') {
  return new Promise<{ port: number; close: () => Promise<void> }>((done, fail) => {
    const server = createServer();
    server.once('error', fail);
    server.listen({ port, host, exclusive: true }, () =>
      done({
        port: (server.address() as AddressInfo).port,
        close: () => new Promise<void>((closed) => server.close(() => closed())),
      }),
    );
  });
}
/** Whether a bind on this port would succeed right now. */
export async function isFree(port: number, host = '127.0.0.1') {
  try {
    await (await occupy(port, host)).close();
    return true;
  } catch {
    return false;
  }
}
/** Parse a dotenv file such as `<worktree>/.adlc.env` into a record. */
export async function readEnvFile(path: string) {
  const entries = (await readFile(path, 'utf8'))
    .split(/\r?\n/)
    .filter((line) => line.includes('=') && !line.startsWith('#'))
    .map((line) => {
      const at = line.indexOf('=');
      return [line.slice(0, at), line.slice(at + 1).replace(/^(["'])(.*)\1$/, '$2')] as const;
    });
  return Object.fromEntries(entries);
}
/**
 * Env that makes a spawned node process (the CLI, and every node child of it) believe it started
 * at `iso`; time then ticks normally. Spread into `run(..., { env: clock('2026-01-01T00:00:00Z') })`.
 */
export function clock(iso: string): NodeJS.ProcessEnv {
  const preload = pathToFileURL(resolve(import.meta.dirname, '../stubs/clock.mjs')).href;
  return {
    ADLC_TEST_NOW: iso,
    NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ''} --import=${preload}`.trim(),
  };
}
