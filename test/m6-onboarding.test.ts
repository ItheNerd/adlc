import { access, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { expect, test } from 'vite-plus/test';
import { bothHosts, fresh, onboard, put } from './helpers/fresh.js';
import { world } from './helpers/machine.js';
import { launcher } from './helpers/stubs.js';

// DESIGN §12 M6: onboarding on a repository adlc has never seen, and doctor as an audit.
type Row = { area: string; state: string; detail: string; fix: string; effort: string };
const areas = ['codebase', 'tests', 'parallel', 'hooks', 'tickets'];
const body =
  '## Problem\nP\n\n## Outcome\nO\n\n## Out of scope\nN\n\n## Verification\n- unit: it works\n';

test('doctor.env-keys-present-empty-missing / doctor.env-keys-hide-values', async () => {
  const w = await world({
    config(c) {
      c.env.required = ['API_KEY', 'EMPTY_KEY', 'MISSING_KEY'];
    },
  });
  const a = w.machines[0]!;
  await writeFile(
    join(a.cwd, '.env'),
    'API_KEY=fallback-secret\nEMPTY_KEY=fallback-secret\nMISSING_KEY=fallback-secret\n',
  );
  await writeFile(join(a.cwd, '.env.local'), 'API_KEY=private-secret\nEMPTY_KEY=""\n');
  const result = await a.run(['doctor']);
  const rows = (result.json.data.rows as Row[]).filter((r) =>
    /^(API_KEY|EMPTY_KEY|MISSING_KEY) /.test(r.detail),
  );
  expect(rows.map((r) => [r.detail, r.state])).toEqual([
    ['API_KEY present', 'ok'],
    ['EMPTY_KEY empty', 'gap'],
    ['MISSING_KEY missing', 'gap'],
  ]);
  expect(result.stdout + result.stderr).not.toMatch(/private-secret|fallback-secret/);
  await rm(join(a.cwd, '.env.local'));
  const fallback = await a.run(['doctor']);
  expect(
    (fallback.json.data.rows as Row[])
      .filter((r) => /^(API_KEY|EMPTY_KEY|MISSING_KEY) /.test(r.detail))
      .every((r) => r.state === 'ok'),
  ).toBe(true);
});

test.concurrent('init.fresh-repo-yes and smoke.packed-bin: init --yes, ticket new, start, next on a fresh repo from the installed tarball', async () => {
  const { a, cwd, env } = await fresh();
  const done = await onboard(a, cwd, env);
  await expect(access(join(env.HOME, '.ssh'))).rejects.toMatchObject({ code: 'ENOENT' });
  expect(done.code, done.stdout + done.stderr).toBe(0);
  expect(done.json.next.cmd).toBe('adlc ticket new "First change"');
  const config = parse(await readFile(join(cwd, 'adlc.yaml'), 'utf8'));
  // Doctor is green with every slot `builtin`, and nothing was proposed without a skill.
  expect(new Set(Object.values(config.slots))).toEqual(new Set(['builtin']));
  expect(config.guides).toEqual({});
  expect(config.verify.checks).toMatchObject({ test: { run: ['npm', 'run', 'test'] } });
  expect(Object.keys(config.verify.checks)).toEqual(['test']);
  expect(
    (done.json.data.rows as Row[]).filter((r) => r.state === 'gap' || r.state === 'unknown'),
  ).toEqual([]);
  // The first ticket, as the README quickstart runs it.
  const created = await a.run(['ticket', 'new', 'First change', '--size', 'xs', '--body', body], {
    at: cwd,
    env,
  });
  expect(created.json.next.cmd).toBe('adlc start t-1');
  const started = await a.run(['start', 't-1'], { at: cwd, env });
  expect(started.code, started.stdout).toBe(0);
  const next = await a.run(['next'], { at: started.json.data.worktree, env, json: false });
  expect(next.stdout).toBe(
    't-1 office-hours running\nNEXT: adlc next t-1 --card  # office-hours: submit with adlc advance t-1\n',
  );
});

test.concurrent('init.idempotent: a second init changes no file and stays green', async () => {
  const { a, cwd, env } = await fresh();
  expect((await onboard(a, cwd, env)).code).toBe(0);
  const head = await a.git(['rev-parse', 'HEAD'], cwd);
  const again = await a.run(['init', '--yes'], { at: cwd, env });
  expect(again.code, again.stdout).toBe(0);
  expect(await a.git(['status', '--porcelain'], cwd)).toBe('');
  expect(await a.git(['rev-parse', 'HEAD'], cwd)).toBe(head);
  expect(await a.git(['rev-parse', 'origin/adlc/tickets'], cwd)).toMatch(/^[a-f0-9]{40}$/);
});

test.concurrent('init.drafts-secrets-check: a secrets check is drafted when gitleaks is on PATH', async () => {
  const checks = async (cwd: string) =>
    parse(await readFile(join(cwd, 'adlc.yaml'), 'utf8')).verify as {
      checks: Record<string, { run: string[] }>;
      profiles: { full: string[] };
    };
  const without = await fresh();
  // A machine with gitleaks installed would draft it here too: this PATH has none.
  const found =
    (await without.a.exec(['gitleaks', 'version'], { at: without.cwd }).catch(() => null))?.code ===
    0;
  await without.a.run(['init', '--yes'], { at: without.cwd, env: without.env });
  if (!found) expect(Object.keys((await checks(without.cwd)).checks)).toEqual(['test']);
  const having = await fresh();
  await launcher(having.w.stubs.bin, 'gitleaks', [process.execPath, '-e', '']);
  await having.a.run(['init', '--yes'], { at: having.cwd, env: having.env });
  const verify = await checks(having.cwd);
  expect(verify.checks.secrets).toMatchObject({
    run: ['gitleaks', 'git', '--log-opts', '{base}..HEAD'],
  });
  expect(verify.profiles.full).toEqual(['test', 'secrets']);
});

test.concurrent('doctor.each-check-has-fix and doctor.audit-table-areas: every row has an area and a fix; the table gives each area its worst state', async () => {
  const { a, cwd, env } = await fresh();
  expect((await onboard(a, cwd, env)).code).toBe(0);
  const green = await a.run(['doctor'], { at: cwd, env });
  const rows = green.json.data.rows as Row[];
  expect(rows.length).toBeGreaterThan(8);
  for (const row of rows) {
    expect(areas, JSON.stringify(row)).toContain(row.area);
    expect(row.fix.trim(), JSON.stringify(row)).not.toBe('');
    expect(row.detail.trim()).not.toBe('');
    expect(['ok', 'warning']).toContain(row.state);
  }
  // One table row per area, in the order the areas first appear.
  expect(green.json.data.areas.map((r: Row) => r.area)).toEqual([
    ...new Set(rows.map((r) => r.area)),
  ]);
  expect(green.json.data.areas).toContainEqual({
    area: 'hooks',
    state: 'ok',
    fix: 'none',
    effort: 'none',
  });
  // No risk tags: the parallel area carries a warning a human repairs.
  expect(green.json.data.areas).toContainEqual({
    area: 'parallel',
    state: 'warning',
    fix: 'manual',
    effort: rows.find((r) => r.area === 'parallel' && r.state === 'warning')!.effort,
  });
  // A drifted generated file is a gap `--fix` repairs: the table says auto.
  await writeFile(join(cwd, '.agents/skills/adlc/SKILL.md'), 'drift\n');
  const gap = await a.run(['doctor'], { at: cwd, env });
  expect(gap.code).toBe(3);
  expect(gap.json.data.areas).toContainEqual({
    area: 'hooks',
    state: 'gap',
    fix: 'auto',
    effort: 'minutes',
  });
  expect(gap.json.next.cmd).toBe('adlc doctor --fix');
  const text = (await a.run(['doctor'], { at: cwd, env, json: false })).stdout.split('\n');
  expect(text).toContain(
    'hooks gap Regenerate: .agents/skills/adlc/SKILL.md | adlc doctor --fix (minutes)',
  );
  expect(text.slice(-areas.length - 2, -2).sort()).toEqual(
    (gap.json.data.areas as Row[])
      .map((r) => `${r.area} / ${r.state} / ${r.fix} / ${r.effort}`)
      .sort(),
  );
  expect(text.at(-2)).toMatch(/^NEXT: adlc doctor --fix {2}# Regenerate/);
  expect((await a.run(['doctor', '--fix'], { at: cwd, env })).code).toBe(0);
  // A gap only a human can repair is manual.
  const signed = parse(await readFile(join(cwd, 'adlc.yaml'), 'utf8'));
  signed.human.unsigned = false;
  await put(cwd, { 'adlc.yaml': stringify(signed) });
  await a.git(['add', 'adlc.yaml'], cwd);
  await a.git(['commit', '-m', 'Require signing'], cwd);
  await a.git(['push', 'origin', 'HEAD'], cwd);
  const manual = await a.run(['doctor'], { at: cwd, env });
  expect(manual.json.data.areas).toContainEqual({
    area: 'codebase',
    state: 'gap',
    fix: 'manual',
    effort: 'minutes',
  });
});

test.concurrent('doctor.unknown-offline: an unreachable origin is unknown, never ok, and exits 7', async () => {
  const { a, cwd, env } = await fresh();
  expect((await onboard(a, cwd, env)).code).toBe(0);
  // As after `git clone`: the default branch is known without asking origin.
  await a.git(['remote', 'set-head', 'origin', 'main'], cwd);
  await a.git(['remote', 'set-url', 'origin', `${cwd}.gone.git`], cwd);
  const offline = await a.run(['doctor'], { at: cwd, env });
  expect(offline.code).toBe(7);
  const rows = offline.json.data.rows as Row[];
  expect(rows[0]).toMatchObject({ area: 'codebase', state: 'unknown', fix: 'git fetch origin' });
  expect(offline.json.next.cmd).toBe('git fetch origin');
  expect(offline.json.data.areas).toContainEqual({
    area: 'codebase',
    state: 'unknown',
    fix: 'manual',
    effort: 'minutes',
  });
  // Back online the same row is ok.
  await a.git(['remote', 'set-url', 'origin', `${cwd}.git`], cwd);
  expect((await a.run(['doctor'], { at: cwd, env })).json.data.rows[0].state).toBe('ok');
});

test.concurrent('doctor.skill-lock-drift: a slot skill must resolve; an installer lock that disagrees with what is installed warns', async () => {
  const w = await world({
      config: (c) => {
        c.slots.build = 'acme-tdd';
      },
    }),
    a = w.machines[0]!;
  await bothHosts(w);
  const home = join(w.dir, 'home');
  const env = { USERPROFILE: home, HOME: home, CLAUDECODE: '' };
  const row = async () =>
    ((await a.run(['doctor'], { env })).json.data.rows as Row[])
      .filter((r) => r.detail.startsWith('skill '))
      .map((r) => `${r.state}: ${r.detail} | ${r.fix}`);
  expect(await row()).toEqual([
    'gap: skill acme-tdd is not installed | Install acme-tdd at .claude/skills/acme-tdd/SKILL.md or .agents/skills/acme-tdd/SKILL.md (repo or home)',
  ]);
  const skill = { '.claude/skills/acme-tdd/SKILL.md': '---\nname: acme-tdd\n---\nRed, green.\n' };
  await put(a.cwd, { ...skill, '.agents/skills/acme-tdd/SKILL.md': 'Red, green.\n' });
  expect(await row()).toEqual([
    'ok: skill acme-tdd resolves | Install acme-tdd at .claude/skills/acme-tdd/SKILL.md or .agents/skills/acme-tdd/SKILL.md (repo or home)',
  ]);
  // The lock does not list a skill installed in the repository.
  const lock = (skills: object) =>
    put(a.cwd, { 'skills-lock.json': JSON.stringify({ version: 1, skills }) });
  await lock({ other: { source: 'acme/skills' } });
  expect(await row()).toEqual([
    'warning: skill acme-tdd differs from skills-lock.json | Install acme-tdd at .claude/skills/acme-tdd/SKILL.md or .agents/skills/acme-tdd/SKILL.md (repo or home)',
  ]);
  await lock({ 'acme-tdd': { source: 'acme/skills', computedHash: 'abc' } });
  expect(await row()).toEqual([
    'ok: skill acme-tdd resolves | Install acme-tdd at .claude/skills/acme-tdd/SKILL.md or .agents/skills/acme-tdd/SKILL.md (repo or home)',
  ]);
  // The lock lists a skill the repository no longer has: only the home copy resolves.
  for (const host of ['.claude', '.agents']) {
    await rm(join(a.cwd, host, 'skills/acme-tdd'), { recursive: true });
    await put(home, { [`${host}/skills/acme-tdd/SKILL.md`]: 'Red, green.\n' });
  }
  expect(await row()).toEqual([
    'warning: skill acme-tdd differs from skills-lock.json | Install acme-tdd at .claude/skills/acme-tdd/SKILL.md or .agents/skills/acme-tdd/SKILL.md (repo or home)',
  ]);
  // Invocation metadata comes from the current Codex host, including its home copy.
  await rm(join(a.cwd, 'skills-lock.json'));
  await put(home, {
    '.agents/skills/acme-tdd/SKILL.md':
      '---\nname: acme-tdd\ndisable-model-invocation: true\n---\n',
  });
  expect((await row())[0]).toContain('warning: skill acme-tdd has disable-model-invocation');
});

test.concurrent('codex.agents-block-skill-and-precommit: Codex gets the AGENTS block, the skill copy and the git fallback, and no hooks', async () => {
  const { a, cwd, env } = await fresh();
  expect((await onboard(a, cwd, env)).code).toBe(0);
  const read = (path: string) => readFile(join(cwd, path), 'utf8');
  expect(await read('.agents/skills/adlc/SKILL.md')).toBe(
    await readFile('skills/adlc/SKILL.md', 'utf8'),
  );
  expect(await read('.agents/skills/adlc/SKILL.md')).toBe(
    await read('.claude/skills/adlc/SKILL.md'),
  );
  const agents = await read('AGENTS.md');
  expect(agents).toMatch(/<!-- adlc:start -->[\s\S]*adlc next[\s\S]*<!-- adlc:end -->/);
  expect(agents).toContain('- test: `adlc proof <key> test` (["npm","run","test"]).');
  expect(await read('.git/hooks/pre-commit')).toMatch(/^#!\/bin\/sh\nexec '.+' hook pre-commit\n$/);
  // The fallback is what guards a Codex shell: a staged protected path is refused for an agent.
  await put(cwd, { '.env': 'TOKEN=1\n' });
  await a.git(['add', '-f', '.env'], cwd);
  const denied = await a.run(['hook', 'pre-commit'], { at: cwd, env: { ...env, ADLC_AGENT: '1' } });
  expect(denied.code).toBe(2);
  expect(denied.stderr).toContain('protected: ask a human');
  expect((await a.run(['hook', 'pre-commit'], { at: cwd, env })).code).toBe(0);
  // Codex hook and agent generation is cut until a conformance run (R48).
  await expect(read('.agents/agents/adlc-builder.md')).rejects.toThrow();
  await expect(read('.codex/config.toml')).rejects.toThrow();
});
