import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { expect, test } from 'vite-plus/test';
import { readSession, serialize } from '../src/session.js';
import { world } from './helpers/machine.js';

// Wall-clock limit: another build on the machine can slow one run, so this test alone gets
// three attempts at the unchanged limit (ADR 0017). It runs alone in the `timed` project.
test('perf.status-100-branches', { retry: 2 }, async () => {
  // `fresh`: timed as before, in a world without origin/HEAD (the `ls-remote` path).
  const w = await world({ fresh: true }),
    a = w.machines[0]!;
  expect(
    (
      await a.run(['ticket', 'new', 'seed', '--size', 'xs', '--files', 'src/**', '--body', '-'], {
        input:
          '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- `src/app.ts` prints hello',
      })
    ).code,
  ).toBe(0);
  const started = await a.run(['start', 't-1']);
  expect(started.code, started.stdout).toBe(0);
  const doc = readSession(
    await readFile(join(started.json.data.worktree, '.adlc/sessions/t-1.md'), 'utf8'),
  );
  const raw = await a.git(['show', 'adlc/tickets:tickets/t-1.md']);
  const header = parse(raw.split('---')[1]!);
  const tracker = await a.git(['rev-parse', 'adlc/tickets']);
  // Expand a CLI-created seed in one import; setup cost must not hide per-row status work.
  const data = (text: string) => `data ${Buffer.byteLength(text)}\n${text}\n`;
  let input = `commit refs/heads/adlc/tickets\ncommitter Fixture <fixture@example.invalid> 1700000000 +0000\n${data('100 tickets')}from ${tracker}\n`;
  for (let n = 2; n <= 100; n++) {
    const key = `t-${n}`;
    input += `M 100644 inline tickets/${key}.md\n${data(`---\n${stringify({ ...header, key, blocked_by: [`t-${1000 + n}`] })}---\n## Verification\n- Check greeting\n`)}`;
  }
  input += '\n';
  for (let n = 2; n <= 100; n++) {
    const key = `t-${n}`;
    const meta = { ...doc.meta, key, ticket: { ...doc.meta.ticket, ref: key } };
    input += `commit refs/heads/adlc/${key}\ncommitter Fixture <fixture@example.invalid> 1700000000 +0000\n${data(key)}from ${doc.meta.base.sha}\nM 100644 inline .adlc/sessions/${key}.md\n${data(serialize(meta, doc.body))}\n`;
  }
  const imported = await a.exec(['git', 'fast-import', '--quiet'], { input });
  expect(imported.code, imported.stderr).toBe(0);
  await a.git(['push', 'origin', '--all']);
  const trace = join(w.dir, 'status.jsonl').replaceAll('\\', '/');
  const began = performance.now();
  const r = await a.run(['status'], { env: { GIT_TRACE2_EVENT: trace } });
  const elapsed = performance.now() - began;
  expect(r.code, r.stdout).toBe(0);
  expect(r.json.data.rows).toHaveLength(100);
  expect(r.json.data.rows.every((row: { holder: string }) => row.holder === a.id)).toBe(true);
  const calls = (await readFile(trace, 'utf8'))
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
    .filter((e) => e.event === 'start' && !e.sid.includes('/'))
    .map((e) => e.argv as string[]);
  expect(calls.filter((args) => args[1] === 'fetch')).toHaveLength(0);
  expect(calls.filter((args) => args[1] === 'cat-file').map((args) => args.slice(1))).toEqual([
    ['cat-file', '--batch'],
  ]);
  expect(calls.filter((args) => args[1] === 'show')).toHaveLength(0);
  expect(calls.length).toBeLessThanOrEqual(6);
  await writeFile(
    join(w.dir, 'performance.json'),
    JSON.stringify({ ms: elapsed, git: calls.length, rows: r.json.data.rows.length }),
  );
  expect(elapsed, `status took ${elapsed.toFixed(0)} ms`).toBeLessThan(5_000);
  process.stdout.write(`status100: ${elapsed.toFixed(0)}ms; ${calls.length} git invocations
`);
});
