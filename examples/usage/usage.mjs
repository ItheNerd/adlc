import { parseArgs } from 'node:util';
import { readFile, mkdir, writeFile, rename, rm } from 'node:fs/promises';
import { dirname } from 'node:path';
try {
  const {
    positionals: [action],
    values: v,
  } = parseArgs({
    allowPositionals: true,
    options: {
      file: { type: 'string', default: '.adlc/usage.json' },
      threshold: { type: 'string', default: '80' },
      'max-age': { type: 'string', default: '900' },
      help: { type: 'boolean' },
    },
  });
  if (v.help)
    process.stdout.write(
      'node examples/usage/usage.mjs record|check [--file path] [--threshold percent] [--max-age seconds]\nrecord reads stdin JSON: {used_percent:0..100,resets_at?:epoch_seconds}. Exit check: 0 ok, 10 pause, 3 unknown.\n',
    );
  else {
    const threshold = Number(v.threshold),
      age = Number(v['max-age']);
    if (
      !Number.isFinite(threshold) ||
      threshold < 0 ||
      threshold > 100 ||
      !Number.isFinite(age) ||
      age < 0
    )
      throw new Error('Invalid threshold or max-age');
    let snapshot;
    if (action === 'record') {
      let input = '';
      for await (const chunk of process.stdin) input += chunk;
      const raw = JSON.parse(input);
      snapshot = {
        used_percent: raw.used_percent,
        ...(raw.resets_at === undefined ? {} : { resets_at: raw.resets_at }),
        recorded_at: Date.now(),
      };
    } else if (action === 'check') snapshot = JSON.parse(await readFile(v.file, 'utf8'));
    else throw new Error('Choose record or check');
    if (
      !Number.isFinite(snapshot.used_percent) ||
      snapshot.used_percent < 0 ||
      snapshot.used_percent > 100 ||
      !Number.isFinite(snapshot.recorded_at) ||
      (snapshot.resets_at !== undefined &&
        (!Number.isFinite(snapshot.resets_at) || snapshot.resets_at < 0))
    )
      throw new Error('Invalid usage snapshot');
    if (action === 'record') {
      await mkdir(dirname(v.file), { recursive: true });
      const temporary = `${v.file}.${process.pid}.tmp`;
      let created = false;
      try {
        await writeFile(temporary, JSON.stringify(snapshot) + '\n', { flag: 'wx' });
        created = true;
        await rename(temporary, v.file);
      } finally {
        if (created) await rm(temporary, { force: true });
      }
    } else {
      if (Date.now() - snapshot.recorded_at > age * 1000 || snapshot.recorded_at > Date.now())
        throw new Error('Stale usage snapshot');
      const pause = snapshot.used_percent >= threshold;
      process.stdout.write(
        JSON.stringify({
          state: pause ? 'pause' : 'ok',
          ...(pause && snapshot.resets_at !== undefined ? { resets_at: snapshot.resets_at } : {}),
        }) + '\n',
      );
      process.exitCode = pause ? 10 : 0;
    }
  }
} catch (e) {
  process.stdout.write('{"state":"unknown"}\n');
  process.stderr.write(`${e.message}\nNEXT: node examples/usage/usage.mjs --help\n`);
  process.exitCode = 3;
}
