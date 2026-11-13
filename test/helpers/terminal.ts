import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/** Only ordinary human driver calls get a terminal; raw attack tests bypass this adapter. */
export function terminalArgs(args: string[], env: NodeJS.ProcessEnv = {}) {
  return ['approve', 'land'].includes(args[0] ?? '') && env.ADLC_AGENT !== '1'
    ? ['--import', pathToFileURL(resolve(import.meta.dirname, 'terminal.mjs')).href]
    : [];
}
