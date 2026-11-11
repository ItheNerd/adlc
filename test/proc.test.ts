import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { proc } from '../src/proc.js';

const temp = mkdtempSync(join(process.env.ADLC_TEST_TMPDIR ?? tmpdir(), 'adlc-proc-'));

test('argv, cwd, env, output tails and exit codes survive spawning', async () => {
  const result = await proc(
    [
      process.execPath,
      '-e',
      'console.log(JSON.stringify([process.argv[1], process.cwd(), process.env.ADLC_SPIKE])); console.error("123456789"); process.exitCode = 3',
      'spaces & shell | characters',
    ],
    { cwd: temp, env: { ADLC_SPIKE: 'yes' }, tailChars: 1024 },
  );
  expect(result.code).toBe(3);
  expect(JSON.parse(result.stdout)).toEqual(['spaces & shell | characters', temp, 'yes']);
  expect(result.stderr.trim()).toBe('123456789');
  expect(result.timedOut).toBe(false);
  const tail = await proc(
    [
      process.execPath,
      '-e',
      'process.stdout.write("123456789"); process.stderr.write("abcdefghi")',
    ],
    { tailChars: 4 },
  );
  expect(tail.stdout).toBe('6789');
  expect(tail.stderr).toBe('fghi');
});

test('timeout terminates a direct child', async () => {
  const result = await proc([process.execPath, '-e', 'setInterval(() => {}, 1000)'], {
    timeoutMs: 100,
  });
  expect(result.timedOut).toBe(true);
  expect(result.code).not.toBe(0);
});

test.skipIf(process.platform !== 'win32')(
  'timeout.terminates-cmd-descendants-and-drains-pipes',
  async () => {
    const script = join(temp, 'sleep.cmd');
    writeFileSync(script, '@echo off\r\nnode -e "setTimeout(()=>{},20000)"\r\n');
    const began = Date.now();
    const result = await proc([script], { timeoutMs: 200 });
    expect(result.timedOut).toBe(true);
    expect(Date.now() - began).toBeLessThan(4_000);
  },
);

test('missing executable rejects with ENOENT', async () => {
  await expect(proc(['adlc-m0-nonexistent-binary'])).rejects.toMatchObject({ code: 'ENOENT' });
});

test.skipIf(process.platform !== 'win32')(
  'spike.cmd-spawn: a .cmd path with spaces and literal argv',
  async () => {
    const script = join(temp, 'echo args.cmd');
    writeFileSync(
      script,
      '@echo off\r\nnode -e "console.log(JSON.stringify(process.argv.slice(1)))" %*\r\n',
    );
    const result = await proc([script, 'hello world', 'a&b', 'pipe|literal']);
    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual(['hello world', 'a&b', 'pipe|literal']);
  },
);
