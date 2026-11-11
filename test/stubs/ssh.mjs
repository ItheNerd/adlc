// `ssh` stub: `ssh [opts] <host> [--] <command…>` runs the command with a POSIX shell inside
// the clone that plays that host (ssh.json: { shell, hosts: { <host>: { cwd, env } } }).
// Like real ssh it forwards no environment: the local ADLC_* vars are dropped, the host's applied.
import { spawn } from 'node:child_process';
import { args, load, run } from './core.mjs';

const VALUED = new Set('BbcDEeFIiJLlmOopQRSWw');
let i = 0;
while (i < args.length && args[i].startsWith('-') && args[i] !== '--')
  i += args[i].length === 2 && VALUED.has(args[i][1]) ? 2 : 1;
if (args[i] === '--') i++;
const host = args[i++];
if (args[i] === '--') i++;
const command = args.slice(i).join(' ');

await run(
  () => {
    const { hosts = {}, shell = 'sh' } = load();
    const target = hosts[host];
    if (!target)
      return {
        code: 255,
        stderr: `ssh: Could not resolve hostname ${host}: Name or service not known\n`,
      };
    if (!command) return { code: 1, stderr: 'stub ssh: interactive sessions are not simulated\n' };
    const env = Object.fromEntries(
      Object.entries(process.env).filter(([k]) => !/^ADLC_(?!STUB_)/.test(k)),
    );
    return new Promise((resolve, reject) => {
      spawn(shell, ['-c', command], {
        cwd: target.cwd,
        // The MSYS switches keep Git-for-Windows' sh from rewriting `/x` arguments into paths.
        env: {
          ...env,
          MSYS_NO_PATHCONV: '1',
          MSYS2_ARG_CONV_EXCL: '*',
          ...target.env,
          ADLC_STUB_HOST: host,
        },
        stdio: ['ignore', 'inherit', 'inherit'],
        windowsHide: true,
      })
        .on('error', reject)
        .on('close', (code) => resolve({ code: code ?? 255 }));
    });
  },
  { match: [host ?? '', command] },
);
