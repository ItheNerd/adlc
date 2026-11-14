import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export function adlc(args, body, echo = true) {
  const cli = process.env.ADLC_CLI ?? fileURLToPath(new URL('../../dist/cli.js', import.meta.url));
  try {
    const stdout = execFileSync(process.execPath, [cli, ...args, '--json'], {
      input: body,
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'inherit'],
      windowsHide: true,
    });
    if (echo) process.stdout.write(stdout);
    return JSON.parse(stdout).data;
  } catch (error) {
    if (error.stdout) process.stdout.write(error.stdout);
    throw error;
  }
}

// The tracker owns source deduplication; no second ledger can drift from its tickets.
export function createTickets(rows) {
  for (const { title, source, body } of rows) {
    adlc(
      [
        'ticket',
        'new',
        `--title=${title}`,
        '--source',
        source,
        '--label',
        'needs-review',
        '--body',
        '-',
      ],
      body,
    );
  }
}
