import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect } from 'vite-plus/test';
import { briefText } from './brief.js';
import type { Machine } from './machine.js';

// A default world's greeting ticket, through real gates, ready for its human integration.
export async function toLand(a: Machine, key: string, at: string) {
  const packet = {
    brief: briefText,
    evidence: 'E1 | Greeting | src/app.ts:1 | verified',
    decisions: 'D1 (fact) Q: Entry? A: App. by: agent cite: E1',
    scope: ['src/**'],
  };
  const step = async (args: string[], input?: unknown, code = 0) => {
    const r = await a.run(args, {
      at,
      input: input ? JSON.stringify(input) : undefined,
      env: { ADLC_AGENT: args[0] === 'approve' ? '0' : '1' },
    });
    expect(r.code, r.stdout + r.stderr).toBe(code);
    return r;
  };
  await step(['advance', key, '--input', '-'], packet, 4);
  await step(['approve', key]);
  const tasks = join(at, `openspec/changes/${key}/tasks.md`);
  await mkdir(join(tasks, '..'), { recursive: true });
  await writeFile(tasks, '- [ ] T1 Check greeting [AC1] (check: unit)\n');
  await step(['advance', key, '--commit', '--input', '-'], packet);
  await writeFile(tasks, '- [x] T1 Check greeting [AC1] (check: unit)\n');
  await writeFile(join(at, 'src/app.ts'), `export const greeting = "hello"; // ${key}\n`);
  await step(['advance', key, '--commit', '--prove']);
  const reviewed = await step(['review', key, '--stage', 'code', '--input', '-'], {
    findings: [],
    ac_confirmed: [{ ac: 'AC1', cite: 'src/app.ts:1' }],
  });
  expect(reviewed.json.data.stage).toBe('land');
}
