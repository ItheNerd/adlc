import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { briefText } from './helpers/repo.js';
import { world, type RunResult } from './helpers/machine.js';
import { green } from './m4-ready.js';

test.concurrent.each([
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
    let at: string = ok(await a.run(['start', 't-1', '--human', 'verify'])).data.worktree;
    const stage = async (expected: string) =>
      expect(ok(await a.run(['next', 't-1'], { at })).data.stage).toBe(expected);
    const submit = (input?: unknown) =>
      a.run(['advance', 't-1', ...(input ? ['--input', '-'] : [])], {
        at,
        input: input ? JSON.stringify(input) : undefined,
      });
    await stage('office-hours');
    expect((await submit({ brief: briefText })).json.problems[0].id).toBe('brief.approval');
    ok(await a.run(['approve', 't-1']));
    await stage('gather');
    ok(await submit({ evidence: 'E1 | Greeting | src/app.ts:1 | verified' }));
    await stage('grill');
    ok(await submit({ decisions: 'D1 (fact) Q: Entry? A: App. by: agent cite: E1' }));
    await stage('plan');
    const tasks = join(at, 'openspec/changes/t-1/tasks.md');
    await mkdir(join(tasks, '..'), { recursive: true });
    await writeFile(tasks, '- [ ] T1 Check greeting [AC1] (check: unit)\n');
    await a.commit('plan', at);
    ok(await submit({ scope: ['src/**'] }));
    await stage('build');
    await writeFile(tasks, '- [x] T1 Check greeting [AC1] (check: unit)\n');
    if (kind === 'change')
      await writeFile(join(at, 'src/app.ts'), 'export const greeting = "hello";\n');
    await a.commit('complete task', at);
    ok(await a.run(['env', 'up', 't-1']));
    ok(await a.run(['proof', 't-1'], { at }));
    if (two) {
      const local = await submit();
      expect([local.code, local.json.problems[0].id]).toEqual([3, 'proof.stale']);
      const moved = ok(await a.run(['handoff', 't-1', '-m', 'Final proof on B', '--to', 'b']));
      at = moved.data.remote.worktree;
      a = w.machines[1]!;
      expect((await w.stubs.calls('ssh'))[0]!.argv).toContain('b');
      const proof = ok(await a.run(['proof', 't-1', 'unit'], { at }));
      expect(proof.data.rows.unit).toMatchObject({ machine: 'b', epoch: 2, exit: 0 });
      expect(ok(await a.run(['next', 't-1'], { at })).data.claim.holder).toBe(a.id);
    }
    ok(await submit());
    await stage('verify');
    const command = 'adlc review t-1 --stage code --input -';
    const attested = ok(
      await a.run(['hook', 'PreToolUse'], {
        at,
        input: JSON.stringify({
          tool_name: 'Bash',
          tool_input: { command },
          agent_type: 'adlc-reviewer',
        }),
      }),
    );
    const argv = attested.hookSpecificOutput.updatedInput.command.split(' ').slice(1);
    ok(
      await a.run(argv, {
        at,
        input: 'findings: []\nac_confirmed: [{ac: AC1, cite: "src/app.ts:1"}]\n',
      }),
    );
    const verify = await submit();
    expect([verify.code, verify.json.problems[0].id]).toEqual([4, 'policy.gate']);
    ok(await a.run(['approve', 't-1']));
    await stage('land');
    if (kind === 'change') {
      await w.stubs.script('gh', { ...(await w.stubs.read('gh')), ...green });
      const stop = await a.run(['land', 't-1'], { at });
      expect([stop.code, stop.json.problems[0].id]).toEqual([4, 'land.merge']);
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
      ok(await a.run(['approve', 't-1']));
      expect(ok(await a.run(['status', '--human'])).data.rows).toEqual([]);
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
    expect(ok(await a.run(['status', 't-1', '--sync'])).data.rows[0].state).toBe('done');
    ok(await a.run(['env', 'down', 't-1', '--rm']));
    if (two) ok(await first.run(['env', 'down', 't-1', '--rm']));
  },
  240_000,
);
