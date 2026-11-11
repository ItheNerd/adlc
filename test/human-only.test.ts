import { readFileSync } from 'node:fs';
import { expect, test } from 'vite-plus/test';
import { commands } from '../src/contracts.js';
import { repo, started } from './helpers/repo.js';

// DESIGN §5 marks a whole command human-only by opening its purpose with "**Human-only.**".
const humanOnly = readFileSync('docs/design/DESIGN.md', 'utf8')
  .split(/\r?\n/)
  .flatMap((row) => row.match(/^\| `(\w+)` \|.*\| \*\*Human-only\.\*\*/)?.[1] ?? []);
/** Arguments after `<command> t-1` that make the call valid for a human. */
const extra: Record<string, string[]> = { drop: ['--reason', 'not needed'] };

test('policy.human-only: DESIGN §5 names the human-only commands', () => {
  expect(humanOnly).toEqual(['approve', 'drop']);
});

// A command the CLI does not ship yet is skipped; its row turns on when it lands.
for (const command of humanOnly)
  test
    .skipIf(!Object.hasOwn(commands, command))
    .concurrent(`policy.human-only: ${command} exits 8 under ADLC_AGENT=1 (H2)`, async () => {
      const r = await repo(),
        at = await started(r),
        argv = [command, 't-1', ...(extra[command] ?? [])];
      const refused = await r.run(argv, at, { ADLC_AGENT: '1' });
      expect(refused.code).toBe(8);
      expect(refused.ok).toBe(false);
      expect(refused.next.cmd.length).toBeGreaterThan(0);
      // Positive control: the same call from a human is not a policy refusal.
      expect((await r.run(argv, at)).code).not.toBe(8);
    });
