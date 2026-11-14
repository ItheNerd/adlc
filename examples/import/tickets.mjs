import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// The tracker owns source deduplication; no second ledger can drift from its tickets.
export function createTickets(rows) {
  const cli = process.env.ADLC_CLI ?? fileURLToPath(new URL('../../dist/cli.js', import.meta.url));
  for (const { title, source, body } of rows) {
    const result = execFileSync(
      process.execPath,
      [
        cli,
        'ticket',
        'new',
        `--title=${title}`,
        '--source',
        source,
        '--label',
        'needs-review',
        '--body',
        '-',
        '--json',
      ],
      { input: body, encoding: 'utf8', windowsHide: true },
    );
    process.stdout.write(result);
  }
}
