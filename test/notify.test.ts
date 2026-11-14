import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse, stringify } from 'yaml';
import { expect, test } from 'vite-plus/test';
import { configSchema } from '../src/config.js';
import { proc } from '../src/proc.js';
import { repo, started, toStage, scratch, briefText, type Repo } from './helpers/repo.js';

async function configure(r: Repo, argv: string[]) {
  await writeFile(join(r.cwd, 'adlc.yaml'), stringify({ ...r.config, notify: { on_wait: argv } }));
  await r.commit(r.cwd);
}
async function invoke(r: Repo, argv: string[], at: string) {
  const result = await r.run([...argv, '--json'], at, {}, false);
  return { ...result, value: JSON.parse(result.stdout) };
}
const waiting = ['wait', 't-1', '--reason', 'reserved', '-q', 'Choose the outcome?'];
const record = String.raw`require('node:fs').appendFileSync(process.argv[1], JSON.stringify(process.argv.slice(2))+'\n')`;

test('notify.config: optional strict argv and only key/stage/reason templates', async () => {
  const raw = parse(await readFile('test/fixtures/adlc.yaml', 'utf8'));
  expect(configSchema.parse(raw).notify.on_wait).toEqual([]);
  expect(
    configSchema.safeParse({ ...raw, notify: { on_wait: ['node', '{key}:{stage}:{reason}'] } })
      .success,
  ).toBe(true);
  for (const notify of [
    { on_wait: 'node hook' },
    { on_wait: [''] },
    { on_wait: [4] },
    { on_wait: ['{title}'] },
    { on_wait: ['{repo}'] },
    { on_wait: [], authority: true },
  ])
    expect(configSchema.safeParse({ ...raw, notify }).success).toBe(false);
});

test('notify.once: fresh stop only; reads and re-entry do not resend; literal ticket title cannot execute', async () => {
  const r = await repo(),
    at = await started(r),
    log = join(r.dir, 'notifications.jsonl');
  const marker = join(r.dir, 'injected'),
    title = `literal & echo injected > "${marker}"; $(echo injected) | more`;
  expect((await r.run(['ticket', 'edit', 't-1', `--title=${title}`])).code).toBe(0);
  await configure(r, [process.execPath, '-e', record, log, '{key}', '{stage}', '{reason}', title]);
  const first = await invoke(r, waiting, at);
  expect(first.code).toBe(4);
  expect(first.value.data.wait.reason).toBe('reserved');
  const tip = await r.git(['rev-parse', 'adlc/t-1'], at);
  for (const argv of [['next', 't-1'], ['status', 't-1'], waiting]) await invoke(r, argv, at);
  expect(await r.git(['rev-parse', 'adlc/t-1'], at)).toBe(tip);
  expect(
    (await readFile(log, 'utf8'))
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line)),
  ).toEqual([['t-1', 'office-hours', 'reserved', title]]);
  expect(existsSync(marker)).toBe(false);
  expect((await r.run(['approve', 't-1', '-m', 'Approved'], at)).code).toBe(0);
  expect((await invoke(r, waiting, at)).code).toBe(4);
  expect((await readFile(log, 'utf8')).trim().split('\n')).toHaveLength(2);
});

test('notify.automatic: Brief gate sends once and refused gate re-entry does not resend', async () => {
  const r = await repo(),
    at = await started(r),
    log = join(r.dir, 'notifications.jsonl');
  await configure(r, [process.execPath, '-e', record, log, '{key}', '{stage}', '{reason}']);
  expect((await r.submit('t-1', { brief: briefText }, at)).code).toBe(4);
  expect((await r.submit('t-1', { brief: briefText }, at)).code).toBe(4);
  expect((await readFile(log, 'utf8')).trim()).toBe(
    JSON.stringify(['t-1', 'office-hours', 'approve-brief']),
  );
});

test('notify.proof: escalation outside stages sends once from shared session persistence', async () => {
  const r = await repo(), at = await toStage(r, 'build'), log = join(r.dir, 'notifications.jsonl');
  r.config.verify.checks.unit.run = [process.execPath, '-e', 'process.exit(1)'];
  await configure(r, [process.execPath, '-e', record, log, '{key}', '{stage}', '{reason}']);
  expect((await r.run(['proof', 't-1', 'unit'], at)).code).toBe(3);
  expect(existsSync(log)).toBe(false);
  expect((await r.run(['proof', 't-1', 'unit'], at)).code).toBe(4);
  expect((await readFile(log, 'utf8')).trim()).toBe(JSON.stringify(['t-1', 'build', 'stuck']));
  await r.run(['next', 't-1'], at);
  await r.run(['proof', 't-1', 'unit'], at);
  expect((await readFile(log, 'utf8')).trim().split('\n')).toHaveLength(1);
});

test('notify.push-first: accepted human deferral sends once; repeated deferral does not resend', async () => {
  const r = await repo(), at = await started(r), log = join(r.dir, 'notifications.jsonl');
  await configure(r, [process.execPath, '-e', record, log, '{key}', '{stage}', '{reason}']);
  const argv = ['drop', 't-1', '--defer', '--reason', 'Pause for the owner'];
  expect((await r.run(argv, at)).code).toBe(0);
  expect((await readFile(log, 'utf8')).trim()).toBe(JSON.stringify(['t-1', 'office-hours', 'deferred']));
  expect((await r.run(argv, at)).code).toBe(0);
  expect((await readFile(log, 'utf8')).trim().split('\n')).toHaveLength(1);
});

test.each(['exit', 'missing', 'timeout'])(
  'notify.best-effort: %s preserves exit and committed stop; stderr only',
  async (mode) => {
    const r = await repo(),
      at = await started(r),
      late = join(r.dir, 'late');
    const argv =
      mode === 'missing'
        ? ['adlc-notify-no-such-executable']
        : [
            process.execPath,
            '-e',
            mode === 'exit'
              ? 'process.stdout.write("PRIVATE STDOUT"); process.stderr.write("WEBHOOK_SECRET"); process.exit(9)'
              : `const fs=require('node:fs');fs.writeFileSync(process.argv[1]+'.start',String(Date.now()));setTimeout(()=>fs.writeFileSync(process.argv[1],'late'),15000)`,
            late,
          ];
    await configure(r, argv);
    const result = await invoke(r, waiting, at);
    if (mode === 'timeout')
      expect(Date.now() - Number(await readFile(late + '.start', 'utf8'))).toBeLessThan(5000);
    expect(result.code).toBe(4);
    expect(result.value.code).toBe(4);
    expect(result.value.problems).toEqual([]);
    expect(result.stdout).not.toContain('PRIVATE STDOUT');
    expect(result.stderr).toContain('notify.on_wait');
    expect(result.stderr).not.toContain('WEBHOOK_SECRET');
    if (mode === 'timeout') expect(result.stderr).toContain('timeout');
    const doc = await r.session(at);
    expect(doc.meta.state).toBe('awaiting-human');
    expect(doc.meta.wait?.reason).toBe('reserved');
    expect(existsSync(late)).toBe(false);
    const tip = await r.git(['rev-parse', 'adlc/t-1'], at);
    expect((await invoke(r, waiting, at)).code).toBe(4);
    expect(await r.git(['rev-parse', 'adlc/t-1'], at)).toBe(tip);
  },
);

test.each(['slack', 'discord', 'ntfy'])(
  'notify.example: %s payload uses env secret and stubbed HTTP',
  async (channel) => {
    const dir = await mkdtemp(join(scratch, 'notify-'));
    try {
      const hook = join(dir, 'fetch.mjs'),
        output = join(dir, 'http.json');
      await writeFile(
        hook,
        `import { writeFileSync } from 'node:fs'; globalThis.fetch=async(url,options)=>{writeFileSync(process.env.NOTIFY_CAPTURE,JSON.stringify({url,options}));return {ok:process.env.NOTIFY_FAIL!=='1'}};`,
      );
      const script = resolve('examples/notify', `${channel}.mjs`),
        url = 'https://notify.invalid/secret';
      const run = (extra: NodeJS.ProcessEnv = {}) =>
        proc(
          [process.execPath, '--import', pathToFileURL(hook).href, script, 't-1', 'plan', 'policy'],
          {
            cwd: dir,
            env: {
              [`${channel.toUpperCase()}_WEBHOOK_URL`]: url,
              NOTIFY_CAPTURE: output,
              ...extra,
            },
          },
        );
      const result = await run();
      expect(result.code, result.stderr).toBe(0);
      expect(result.stdout).toBe('');
      const sent = JSON.parse(await readFile(output, 'utf8'));
      expect(sent.url).toBe(url);
      expect(sent.options.method).toBe('POST');
      const body =
        channel === 'ntfy'
          ? sent.options.body
          : JSON.parse(sent.options.body)[channel === 'slack' ? 'text' : 'content'];
      expect(body).toBe('ADLC t-1: plan needs a human (policy)');
      const failed = await run({ NOTIFY_FAIL: '1' });
      expect(failed.code).toBe(1);
      expect(failed.stderr).not.toContain(url);
      const missing = await run({ [`${channel.toUpperCase()}_WEBHOOK_URL`]: '' });
      expect(missing.code).toBe(1);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  },
);
