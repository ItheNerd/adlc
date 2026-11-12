import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { expect, test } from 'vite-plus/test';
import type { Config } from '../src/config.js';
import { commands as setupCommands } from '../src/setup.js';
import { git, localRepo, refusal } from './helpers/local.js';

// Second mutation campaign (docs/reviews/mutation2.md): `adlc doctor` and `adlc init` on their
// owner, against a repository with no remote and no CLI process; the land checks are left out
// (`test/m4-ci.test.ts` owns them). Trailing ids name the mutants killed.
process.env.ADLC_AGENT = '0';
const [init, doctor] = setupCommands({ local: [], ci: [] });
type Row = { area: string; state: string; detail: string; fix: string };
type Repo = Awaited<ReturnType<typeof localRepo>>;
async function rows(r: Repo, values: Record<string, boolean> = {}) {
  const result = await doctor!.bootstrap!({ cwd: r.root, key: '', rest: [], values });
  const all = (result.data as { rows: Row[] }).rows;
  const row = (detail: string) => all.find((x) => x.detail.includes(detail));
  return { code: result.code, next: result.next, all, row };
}
/** A check as adlc.yaml writes it: the schema fills timeout and machines. */
const check = (run: string[]) => ({ run }) as Config['verify']['checks'][string];
/** Publish an edited adlc.yaml: commit it on main, where the gates read it. */
async function publish(r: Repo, edit: (c: Config) => void) {
  const config = structuredClone(r.config);
  edit(config);
  await writeFile(join(r.root, 'adlc.yaml'), stringify(config));
  await r.commit('config');
}

test.concurrent('doctor.ci-rows: version, checks, fallback and distinct models come from the base config', async () => {
  const r = await localRepo();
  const base = await rows(r, { ci: true });
  expect(base.all.map((x) => [x.detail, x.state]).slice(0, 4)).toEqual([
    ['origin reachable', 'ok'],
    ['installed version equals requires', 'ok'],
    ['checks and fallback configured', 'ok'],
    ['builder and reviewer models differ', 'ok'],
  ]);
  await publish(r, (c) => {
    c.requires = '9.9.9';
  });
  const version = await rows(r, { ci: true });
  expect(version.row('installed version')).toMatchObject({
    state: 'gap',
    fix: 'npm i -g adlc-loop@9.9.9',
  }); /* U17 */
  expect(version.code).toBe(3);
  await publish(r, (c) => {
    c.verify = { checks: {}, profiles: { code: [] }, rules: [], fallback: 'code', on_edit: [] };
  });
  expect((await rows(r, { ci: true })).row('checks and fallback')?.state).toBe('gap'); /* U18 */
  await publish(r, (c) => {
    c.verify = { checks: { unit: check(['npm', 'test']) }, profiles: {}, rules: [], on_edit: [] };
  });
  expect((await rows(r, { ci: true })).row('checks and fallback')?.state).toBe('gap'); /* U19 */
  await publish(r, (c) => {
    c.roles.reviewer.models = [...c.roles.builder.models];
  });
  expect((await rows(r, { ci: true })).row('models differ')?.state).toBe('gap'); /* U20 */
  // The working copy cannot answer for the base: an uncommitted fix changes nothing.
  await writeFile(join(r.root, 'adlc.yaml'), stringify(r.config));
  expect((await rows(r, { ci: true })).row('models differ')?.state).toBe('gap'); /* U68 */
  // CI never writes generated files.
  expect(existsSync(join(r.root, 'AGENTS.md'))).toBe(false); /* U12 */
});

test.concurrent('doctor.rows: unwritable env.root, missing executable, local settings that drop the guards', async () => {
  const r = await localRepo();
  await writeFile(join(r.dir, 'blocker'), 'a file where the worktree root should be\n');
  await publish(r, (c) => {
    c.env.root = '../blocker/{key}';
    c.verify.checks.unit = check(['no-such-tool-for-adlc-tests', 'run']);
  });
  await mkdir(join(r.root, '.claude'), { recursive: true });
  const local = (value: object) =>
    writeFile(join(r.root, '.claude/settings.local.json'), JSON.stringify(value));
  await local({ hooks: { PreToolUse: [] } });
  const first = await rows(r);
  expect(first.row(join(r.dir, 'blocker'))).toMatchObject({
    area: 'parallel',
    state: 'gap',
  }); /* U29 */
  expect(first.row('executable no-such-tool-for-adlc-tests')).toMatchObject({
    state: 'gap',
    fix: 'Install no-such-tool-for-adlc-tests on PATH; rerun adlc doctor',
  }); /* U37 */
  expect(first.row('executable npm')?.state).toBe('ok');
  const guards = 'settings.local.json must preserve agent guards';
  expect(first.row(guards)?.state).toBe('gap'); /* U39 */
  expect(first.code).toBe(3);
  await local({ env: { ADLC_AGENT: '0' } });
  expect((await rows(r)).row(guards)?.state).toBe('gap'); /* U40 */
  // A file that cannot be read cannot be vouched for.
  await writeFile(join(r.root, '.claude/settings.local.json'), '{ "env": ');
  expect((await rows(r)).row(guards)?.state).toBe('gap'); /* U41 */
  await local({
    env: { ADLC_AGENT: '1', EDITOR: 'vi' },
    permissions: { allow: ['Bash(npm test)'] },
  });
  const benign = await rows(r);
  expect(benign.row(guards)?.state).toBe('ok');
  // Without --fix, doctor reports and writes nothing.
  expect(benign.row('Regenerate:')?.state).toBe('gap');
  expect(benign.row('missing')).toMatchObject({ area: 'hooks', state: 'gap' });
  for (const file of ['AGENTS.md', 'CLAUDE.md', '.claude/settings.json', '.git/hooks/pre-commit'])
    expect(existsSync(join(r.root, file)), file).toBe(false); /* U12 U15 */
});

test.concurrent('doctor.refuses-to-regenerate-over-a-broken-managed-block-or-settings', async () => {
  const r = await localRepo();
  const agents = '# Notes\n\n<!-- adlc:start -->\nold block without its end marker\n';
  await writeFile(join(r.root, 'AGENTS.md'), agents);
  const run = (values: Record<string, boolean>) =>
    refusal(() => doctor!.bootstrap!({ cwd: r.root, key: '', rest: [], values }));
  expect(await run({ fix: true })).toBe('2 hooks.block'); /* U06 */
  expect(await readFile(join(r.root, 'AGENTS.md'), 'utf8')).toBe(agents);
  await writeFile(join(r.root, 'AGENTS.md'), '# Notes\n');
  await mkdir(join(r.root, '.claude'), { recursive: true });
  await writeFile(join(r.root, '.claude/settings.json'), '{ "hooks": ');
  expect(await run({ fix: true })).toBe('2 hooks.settings'); /* U01 */
  expect(await readFile(join(r.root, '.claude/settings.json'), 'utf8')).toBe('{ "hooks": ');
});

test.concurrent('init.refused-when-origin-cannot-be-fetched', async () => {
  const r = await localRepo();
  const before = await git(r.root, 'status', '--porcelain');
  expect(
    await refusal(() =>
      init!.bootstrap!({ cwd: r.root, key: '', rest: [], values: { yes: true } }),
    ),
  ).toBe('7 init.offline'); /* U55 */
  expect(await git(r.root, 'status', '--porcelain')).toBe(before);
});

test.concurrent('init.draft: human merge by default, hook attestation with claude present, an existing config untouched', async () => {
  const { temp } = await import('./helpers/local.js');
  const { launcher, pathKey } = await import('./helpers/stubs.js');
  const { parse } = await import('yaml');
  const dir = await temp('init');
  // `claude` is on PATH for this file from here on: init then drafts hook attestation.
  await launcher(join(dir, 'bin'), 'claude', [process.execPath, '-e', '']);
  process.env[pathKey] =
    `${join(dir, 'bin')}${process.platform === 'win32' ? ';' : ':'}${process.env[pathKey]}`;
  const fresh = async (name: string) => {
    const cwd = join(dir, name);
    await git(dir, 'init', '-q', '--bare', '--initial-branch=main', `${cwd}.git`);
    await git(dir, 'init', '-q', '--initial-branch=main', cwd);
    await git(cwd, 'remote', 'add', 'origin', `${cwd}.git`);
    await git(cwd, 'config', 'user.name', 'Init test');
    await git(cwd, 'config', 'user.email', 'init@example.invalid');
    await writeFile(join(cwd, 'package.json'), JSON.stringify({ scripts: { test: 'node -e ""' } }));
    return cwd;
  };
  const run = (cwd: string) => init!.bootstrap!({ cwd, key: '', rest: [], values: { yes: true } });
  const first = await fresh('first');
  const drafted = await run(first);
  // Nothing is published yet: init stops and says how to publish.
  expect([drafted.code, drafted.next.cmd.startsWith('git add -A && git commit')]).toEqual([
    3,
    true,
  ]);
  const config = parse(await readFile(join(first, 'adlc.yaml'), 'utf8'));
  expect(config.human).toEqual(['merge']); /* U61 */
  expect(config.roles.reviewer.attest).toBe('hook'); /* U65 */
  expect(config.tracker.kind).toBe('markdown');
  expect(Object.keys(config.verify.checks)).toEqual(['test']);
  // A second init keeps the file as the human left it, comments included.
  const edited = `# reviewed by a human\n${await readFile(join(first, 'adlc.yaml'), 'utf8')}`;
  await writeFile(join(first, 'adlc.yaml'), edited);
  await run(first);
  expect(await readFile(join(first, 'adlc.yaml'), 'utf8')).toBe(edited); /* U57 */
});

test.concurrent('doctor.fix-keeps-what-the-human-wrote-in-settings-claude-md-and-gitignore', async () => {
  const r = await localRepo();
  await mkdir(join(r.root, '.claude'), { recursive: true });
  const own = { type: 'command', command: 'npm run lint' };
  const stale = { type: 'command', shell: 'bash', command: 'adlc hook PreToolUse || exit 2' };
  await writeFile(
    join(r.root, '.claude/settings.json'),
    JSON.stringify({
      permissions: { allow: ['Bash(npm test)'] },
      env: { EDITOR: 'vi' },
      hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [own, stale] }] },
    }),
  );
  await writeFile(join(r.root, 'CLAUDE.md'), '# House rules\nUse tabs.\n');
  await writeFile(join(r.root, '.gitignore'), 'node_modules/\n');
  await doctor!.bootstrap!({ cwd: r.root, key: '', rest: [], values: { fix: true } });
  const settings = JSON.parse(await readFile(join(r.root, '.claude/settings.json'), 'utf8'));
  expect(settings.permissions).toEqual({ allow: ['Bash(npm test)'] }); /* U05 */
  expect(settings.env).toEqual({ EDITOR: 'vi', ADLC_AGENT: '1' }); /* U04 U69 */
  // The human's own hook stays; the old adlc entry is replaced, not doubled.
  const pre = settings.hooks.PreToolUse.flatMap((e: { hooks: { command: string }[] }) =>
    e.hooks.map((h) => h.command),
  );
  expect(pre).toEqual(['npm run lint', 'adlc hook PreToolUse || exit 2']); /* U02 U03 */
  expect(await readFile(join(r.root, 'CLAUDE.md'), 'utf8')).toBe(
    '# House rules\nUse tabs.\n@AGENTS.md\n',
  ); /* U10 */
  expect(await readFile(join(r.root, '.gitignore'), 'utf8')).toBe(
    'node_modules/\n.adlc.env\n.adlc/evidence/\n',
  ); /* U10 */
  // A second run finds every line in place and appends nothing.
  await doctor!.bootstrap!({ cwd: r.root, key: '', rest: [], values: { fix: true } });
  expect(await readFile(join(r.root, '.gitignore'), 'utf8')).toBe(
    'node_modules/\n.adlc.env\n.adlc/evidence/\n',
  ); /* U09 */
});
