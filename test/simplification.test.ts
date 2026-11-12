import { rm, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import { fresh, unsigned } from './helpers/fresh.js';
import { world } from './helpers/machine.js';
import { posixShell } from './helpers/stubs.js';
import { section } from '../src/contracts.js';

const body =
  '## Problem\nP\n\n## Outcome\nO\n\n## Out of scope\nN\n\n## Verification\n- unit: ok\n';

test('init.publish-before-tracker (F6): one init and its NEXT commands finish with doctor green', async () => {
  const { a, cwd, env } = await fresh();
  await a.git(['add', 'package.json'], cwd);
  await a.git(['commit', '-m', 'Initial application'], cwd);
  await a.git(['push', '-u', 'origin', 'HEAD'], cwd);
  const init = await a.run(['init', '--yes'], { at: cwd, env });
  await unsigned(cwd);
  expect(init.code).toBe(3);
  expect(await a.git(['ls-remote', '--heads', 'origin', 'adlc/tickets'], cwd)).toBe('');
  expect(init.json.next.cmd).not.toContain('adlc init');
  const next = await a.exec([await posixShell(), '-c', init.json.next.cmd], { at: cwd, env });
  expect(next.code, next.stdout + next.stderr).toBe(0);
  const doctor = await a.run(['doctor'], { at: cwd, env });
  expect(doctor.code, doctor.stdout).toBe(0);
  expect(await a.git(['show', 'origin/adlc/tickets:adlc.yaml'], cwd)).toContain('version: 1');
});

test.each(['markdown', 'github'])(
  'drop.ticket-fate (F20): %s defers to the ready backlog or cancels with a reason',
  async (kind) => {
    const w = await world({
        config: (c) => {
          c.tracker.kind = kind;
        },
      }),
      a = w.machines[0]!;
    await a.run(['ticket', 'new', 'Later', '--size', 'xs', '--body', body]);
    await a.run(['start', 't-1']);
    expect((await a.run(['drop', 't-1', '--defer', '--reason', 'Next quarter'])).code).toBe(0);
    const open = (await a.run(['ticket', 'show', 't-1'])).json.data;
    expect(open.status).toBe('open');
    const ready = (await a.run(['status', '--ready'])).json.data.rows;
    expect(ready.map((r: { key: string }) => r.key)).toContain('t-1');
    expect(ready[0].next.cmd).toBe('adlc approve t-1');
    await a.run(['ticket', 'new', 'Dependency', '--size', 'xs', '--body', body]);
    await a.run(['ticket', 'edit', 't-1', '--blocked-by', 't-2']);
    expect(
      (await a.run(['status', '--ready'])).json.data.rows.map((r: { key: string }) => r.key),
    ).not.toContain('t-1');
    const cancelled = await a.run(['drop', 't-1', '--reason', 'No longer needed']);
    expect(cancelled.code, cancelled.stdout).toBe(0);
    const ticket = (await a.run(['ticket', 'show', 't-1'])).json.data;
    expect(ticket.status).toBe('dropped');
    expect(ticket.body).toContain('No longer needed');
    expect(section(ticket.body, 'Cancellation')).toBe('Reason: No longer needed');
    for (const name of ['Problem', 'Outcome', 'Out of scope', 'Verification'])
      expect(section(ticket.body, name)).toBe(section(open.body, name));
    const repeated = await a.run(['drop', 't-1', '--reason', '## Verification']);
    expect(repeated.code, repeated.stdout).toBe(0);
    const shown = await a.run(['ticket', 'show', 't-1']);
    expect(shown.code, shown.stdout).toBe(0);
    const history = shown.json.data.body;
    for (const name of ['Problem', 'Outcome', 'Out of scope', 'Verification'])
      expect(section(history, name)).toBe(section(open.body, name));
    expect(history).toContain('Reason: ## Verification');
    expect((await a.run(['next', 't-1'])).json.data.state).toBe('dropped');
    expect(
      (await a.run(['status', '--ready'])).json.data.rows.map((r: { key: string }) => r.key),
    ).not.toContain('t-1');
  },
);

test('repository.missing-directory-refuses-before-git', async () => {
  const w = await world(),
    a = w.machines[0]!;
  expect((await a.run(['status'])).code).toBe(0);
  const missing = await a.run(['status', '-C', join(w.dir, 'absent')]);
  expect([missing.code, missing.json.problems[0].id, missing.json.next.cmd]).toEqual([
    3,
    'git.repository',
    'git status',
  ]);
});

test('sync-age.missing-stamp-and-clock-skew', async () => {
  const w = await world(),
    a = w.machines[0]!,
    stamp = join(a.cwd, '.git', 'FETCH_HEAD');
  expect((await a.run(['status'])).code).toBe(0);
  await rm(stamp, { force: true });
  expect((await a.run(['status'])).json.data.sync_age_ms).toBeNull();
  await writeFile(stamp, '');
  const later = new Date(Date.now() + 60_000);
  await utimes(stamp, later, later);
  expect((await a.run(['status'])).json.data.sync_age_ms).toBe(0);
  const earlier = new Date(Date.now() - 60_000);
  await utimes(stamp, earlier, earlier);
  expect((await a.run(['status'])).json.data.sync_age_ms).toBeGreaterThan(0);
});
