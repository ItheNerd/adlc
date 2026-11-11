// ADR 0016: a detached spawn must not pop up a console window on Windows. A detached child has
// no console, so a console program it starts behind a `.cmd` shim used to get a new, visible one.
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { proc } from '../src/proc.js';
import { scratch } from './helpers/machine.js';

const probe = `param($out)
Add-Type @"
using System; using System.Runtime.InteropServices;
public class Console2 { [DllImport("kernel32.dll")] public static extern IntPtr GetConsoleWindow();
[DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h); }
"@
Set-Content -Path $out -Value ("visible=" + [Console2]::IsWindowVisible([Console2]::GetConsoleWindow()))
`;

test.skipIf(process.platform !== 'win32')(
  'proc.spawn-detached-shim-console-hidden',
  async () => {
    const dir = await mkdtemp(join(scratch, 'console-'));
    const script = join(dir, 'probe.ps1'),
      out = join(dir, 'result.txt'),
      shim = join(dir, 'probe.cmd');
    await writeFile(script, probe);
    await writeFile(
      shim,
      `@echo off\r\npowershell -NoProfile -ExecutionPolicy Bypass -File "${script}" %*\r\n`,
    );
    await proc.spawnDetached([shim, out], dir, join(dir, 'log.txt'));
    await expect
      .poll(() => readFile(out, 'utf8').catch(() => ''), { timeout: 60_000 })
      .toMatch(/visible=/);
    expect((await readFile(out, 'utf8')).trim()).toBe('visible=False');
  },
  90_000,
);
