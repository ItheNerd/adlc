import { parseArgs } from 'node:util';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setTimeout } from 'node:timers/promises';
try {
  const { values: v } = parseArgs({
    options: {
      cap: { type: 'string', default: '2' },
      'poll-ms': { type: 'string', default: '5000' },
      once: { type: 'boolean' },
      help: { type: 'boolean' },
    },
  });
  if (v.help)
    process.stdout.write(
      'node examples/wave/wave.mjs --cap N [--once] [--poll-ms 5000]\nBuild dist/cli.js first or set ADLC_CLI. Host runs printed NEXT commands; failures park only that ticket. Restart to retry from published state.\n',
    );
  else {
    const cap = Number(v.cap),
      interval = Number(v['poll-ms']);
    if (!Number.isInteger(cap) || cap < 1 || !Number.isFinite(interval) || interval < 1)
      throw new Error('Positive cap and poll-ms required');
    const parked = new Set(),
      last = new Map();
    const cli = (...args) => {
      const r = spawnSync(
        process.execPath,
        [
          process.env.ADLC_CLI ?? fileURLToPath(new URL('../../dist/cli.js', import.meta.url)),
          ...args,
          '--json',
        ],
        { encoding: 'utf8', windowsHide: true },
      );
      if (r.error) throw r.error;
      return { code: r.status, value: JSON.parse(r.stdout) };
    };
    do {
      const published = cli('status', '--sync');
      if (published.code) throw new Error(published.value.next.cmd);
      let live = published.value.data.rows.filter(
        (r) => r.holder && !['done', 'dropped'].includes(r.state),
      ).length;
      const ready = cli('status', '--ready');
      if (ready.code) throw new Error(ready.value.next.cmd);
      if (ready.value.data.usage && ready.value.data.usage !== 'ok')
        process.stdout.write(`usage: ${ready.value.data.usage}\n`);
      else
        for (const row of ready.value.data.rows) {
          if (live >= cap) break;
          if (parked.has(row.key)) continue;
          const started = cli('start', row.key);
          if (started.code) {
            parked.add(row.key);
            process.stdout.write(
              `${row.key} parked (${started.code})\nNEXT: ${started.value.next.cmd}\n`,
            );
          } else live++;
        }
      const status = cli('status', '--sync');
      if (status.code) throw new Error(status.value.next.cmd);
      for (const row of status.value.data.rows) {
        if (parked.has(row.key)) continue;
        const line = `${row.key} ${row.stage} ${row.state}\nNEXT: ${row.next.cmd}\n`;
        if (last.get(row.key) !== line) process.stdout.write(line);
        last.set(row.key, line);
      }
      if (
        v.once ||
        !status.value.data.rows.some(
          (r) => !parked.has(r.key) && !['done', 'dropped'].includes(r.state),
        )
      )
        break;
      await setTimeout(interval);
    } while (!v.once);
  }
} catch (e) {
  process.stderr.write(`${e.message}\nNEXT: node examples/wave/wave.mjs --help\n`);
  process.exitCode = 2;
}
