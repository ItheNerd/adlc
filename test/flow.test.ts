import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { briefText } from './helpers/brief.js';
import { readSession } from '../src/session.js';
import { world, type RunResult } from './helpers/machine.js';
import { green } from './m4-ready.js';

test.each([
  ['flow.ticket-to-landed', 'change', false],
  ['flow.evidence-ticket-done', 'evidence', false],
  ['flow.two-machines-handoff-then-land', 'change', true],
])(
  '%s',
  async (_, kind, two) => {
    const w = await world({
      machines: two ? ['a', 'b'] : ['a'],
      // `handoff --to` reads the committed machine paths, which only a world built here owns.
      fresh: two,
      config(c) {
        c.land.archive = ['openspec', 'archive', '{key}', '-y'];
        c.verify.checks.unit.env = 'ready';
        if (two) c.verify.checks.unit.machines = ['b'];
        c.env.hooks.ready = [
          process.execPath,
          '-e',
          'process.exit(process.env.ADLC_KEY === "t-1" ? 0 : 1)',
        ];
      },
    });
    let a = w.machines[0]!;
    const first = a;
    if (two) await a.git(['remote', 'set-head', 'origin', 'main']);
    const ok = (r: RunResult) => {
      expect(r.code, r.stdout + r.stderr).toBe(0);
      return r.json;
    };
    await writeFile(join(a.cwd, '.gitignore'), '.adlc.env\n.adlc/evidence/\n');
    await a.commit('ignore environment and evidence');
    ok(
      await a.run([
        'ticket',
        'new',
        'Greeting',
        '--kind',
        kind,
        '--size',
        'xs',
        '--body',
        '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- `src/app.ts` is checked',
      ]),
    );
    const begun = ok(await a.run(['start', 't-1', '--human', 'verify']));
    let at: string = begun.data.worktree;
    const submit = (input?: unknown) =>
      a.run(['advance', 't-1', ...(input ? ['--input', '-'] : [])], {
        at,
        input: input ? JSON.stringify(input) : undefined,
      });
    expect(begun.data.stage).toBe('office-hours');
    expect((await submit({ brief: briefText })).json.problems[0].id).toBe('brief.approval');
    expect(ok(await a.run(['approve', 't-1'])).data.stage).toBe('gather');
    const tasks = join(at, 'openspec/changes/t-1/tasks.md');
    await mkdir(join(tasks, '..'), { recursive: true });
    await writeFile(tasks, '- [ ] T1 Check greeting [AC1] (check: unit)\n');
    const planned = ok(
      await a.run(['advance', 't-1', '--commit', '--input', '-'], {
        at,
        input: JSON.stringify({
          evidence: 'E1 | Greeting | src/app.ts:1 | verified',
          decisions: 'D1 (fact) Q: Entry? A: App. by: agent cite: E1',
          scope: ['src/**'],
        }),
      }),
    );
    expect(planned.data.stage).toBe('build');
    await writeFile(tasks, '- [x] T1 Check greeting [AC1] (check: unit)\n');
    if (kind === 'change')
      await writeFile(join(at, 'src/app.ts'), 'export const greeting = "hello";\n');
    await a.commit('complete task', at);
    ok(await a.run(['env', 'up', 't-1']));
    let advanced;
    if (two) {
      const local = await a.run(['advance', 't-1', '--prove'], { at });
      expect([local.code, local.json.problems[0].id]).toEqual([3, 'proof.stale']);
      expect(
        readSession(await readFile(join(at, '.adlc/sessions/t-1.md'), 'utf8')).meta.proof.unit,
      ).toMatchObject({ machine: 'a', epoch: 1, exit: 0 });
      const moved = ok(await a.run(['handoff', 't-1', '-m', 'Final proof on B', '--to', 'b']));
      at = moved.data.remote.worktree;
      a = w.machines[1]!;
      expect((await w.stubs.calls('ssh'))[0]!.argv).toContain('b');
      advanced = ok(await a.run(['advance', 't-1', '--prove'], { at }));
      expect(advanced.data.proof.unit).toMatchObject({ machine: 'b', epoch: 2, exit: 0 });
      expect(advanced.data.claim.holder).toBe(a.id);
    } else advanced = ok(await a.run(['advance', 't-1', '--prove'], { at }));
    expect(advanced.data.stage).toBe('verify');
    const command = 'adlc review t-1 --stage code --input -';
    const argv = command.split(' ').slice(1);
    const verify = await a.run(argv, {
      at,
      input: 'findings: []\nac_confirmed: [{ac: AC1, cite: "src/app.ts:1"}]\n',
    });
    expect([verify.code, verify.json.problems[0].id]).toEqual([4, 'policy.gate']);
    expect(ok(await a.run(['approve', 't-1'])).data.stage).toBe('land');
    if (kind === 'change') {
      await w.stubs.script('gh', { ...(await w.stubs.read('gh')), ...green });
      const stop = await a.run(['land', 't-1'], { at });
      expect([stop.code, stop.json.problems[0].id]).toEqual([4, 'land.merge']);
      if (!two) {
        const tip = await a.git(['rev-parse', 'HEAD'], at);
        const human = ok(await a.run(['status', '--human'])).data.rows;
        expect(human).toHaveLength(1);
        expect(human[0]).toMatchObject({
          key: 't-1',
          state: 'awaiting-human',
          wait: { reason: 'merge' },
          next: { cmd: 'adlc approve t-1' },
        });
        ok(await a.run(['env', 'down', 't-1']));
        expect(await a.git(['rev-parse', 'HEAD'], at)).toBe(tip);
      }
      ok(await a.run(['approve', 't-1']));
      expect(
        (await w.stubs.calls('gh')).some(
          (c) => c.argv[1] === 'merge' && c.argv.includes('--match-head-commit'),
        ),
      ).toBe(true);
      expect(await w.stubs.calls('openspec')).toHaveLength(1);
    } else {
      ok(
        await a.run(['land', 't-1', '--input', '-'], {
          at,
          input: 'Greeting inspected: src/app.ts:1\n',
        }),
      );
      expect(await w.stubs.calls('gh')).toEqual([]);
      expect(await readFile(join(at, '.adlc/sessions/t-1.md'), 'utf8')).toContain(
        '## Result\nGreeting inspected: src/app.ts:1',
      );
    }
    const cleaned = ok(await a.run(['env', 'down', 't-1', '--rm']));
    expect(cleaned.data.removed).toBe(true);
    expect(cleaned.data.status.rows[0]).toMatchObject({
      state: 'done',
      wait: null,
    });
    if (two) expect(ok(await first.run(['env', 'down', 't-1', '--rm'])).data.removed).toBe(true);
  },
  240_000,
);
