import { readFile, writeFile, chmod, mkdir, rename, stat, link, unlink } from 'node:fs/promises';
import { join, resolve, dirname } from 'node:path';
import { parse, stringify } from 'yaml';
import { configSchema, loadConfig, type Config } from './config.js';
import { repository, type Git } from './git.js';
import { identity } from './session.js';
import { proc } from './proc.js';
import { adapters } from './tracker/index.js';
import { requireThat, Refusal, stringFlag, type Command, type DoctorCheck } from './contracts.js';

const read = (path: string) =>
  readFile(path, 'utf8')
    .then((t) => t.replaceAll('\r\n', '\n'))
    .catch(() => '');
async function atomic(path: string, text: string) {
  await mkdir(dirname(path), { recursive: true });
  const tmp = `${path}.${process.pid}.tmp`;
  await writeFile(tmp, text);
  await rename(tmp, path);
}
async function generate(git: Git, config: Config, fix: boolean) {
  const files: Record<string, string> = {},
    base = new URL('../', import.meta.url);
  const template = async (name: string) =>
    readFile(new URL(`templates/${name}`, base), 'utf8').then((t) => t.replaceAll('\r\n', '\n'));
  const skill = await readFile(new URL('skills/adlc/SKILL.md', base), 'utf8');
  for (const host of ['.claude', '.agents']) files[`${host}/skills/adlc/SKILL.md`] = skill;
  const agent = await template('agent.md');
  for (const [role, r] of Object.entries(config.roles))
    files[`.claude/agents/adlc-${role}.md`] = agent.replace(
      /\{\s*(role|model|effort|tools)\s*\}/g,
      (_, key: string) =>
        ({
          role,
          model: r.models[0]!,
          effort: r.effort,
          tools: role === 'builder' ? '*' : 'Read, Grep, Glob, Bash',
        })[key]!,
    );
  files['.claude/agents/adlc-builder.md'] = files['.claude/agents/adlc-builder.md']!.replace(
    /^tools:.*\n/m,
    '',
  );
  const oldSettings = await read(join(git.root, '.claude/settings.json'));
  let settings: Record<string, unknown> = {};
  try {
    settings = oldSettings ? JSON.parse(oldSettings) : {};
  } catch {
    throw new Refusal(
      2,
      'hooks.settings',
      'Repair invalid settings JSON',
      'git diff -- .claude/settings.json',
    );
  }
  const wanted = JSON.parse(await template('settings.json')) as {
    hooks: Record<string, { matcher?: string; hooks: { command: string }[] }[]>;
  };
  const hooks = (settings.hooks ?? {}) as typeof wanted.hooks;
  for (const [event, entries] of Object.entries(wanted.hooks))
    hooks[event] = [
      ...(hooks[event] ?? []).flatMap((e) => {
        const keep = e.hooks.filter(
          (h) => !/^adlc hook (SessionStart|PreToolUse|PostToolUse) \|\| exit 2$/.test(h.command),
        );
        return keep.length ? [{ ...e, hooks: keep }] : [];
      }),
      ...entries,
    ];
  files['.claude/settings.json'] =
    JSON.stringify(
      { ...settings, env: { ...(settings.env as object), ADLC_AGENT: '1' }, hooks },
      null,
      2,
    ) + '\n';
  const checks = Object.entries(config.verify.checks)
    .slice(0, 8)
    .map(([name, c]) => `- Check ${name}: \`adlc proof <key> ${name}\` (${JSON.stringify(c.run)}).`)
    .join('\n');
  const block = (await template('agents-block.md')).replace(
    '{checks}',
    checks +
      (Object.keys(config.verify.checks).length > 8 ? '\n- More checks: see adlc.yaml.' : ''),
  );
  const agents = await read(join(git.root, 'AGENTS.md'));
  const marker = /<!-- adlc:start -->[\s\S]*?<!-- adlc:end -->\n?/g;
  requireThat(
    (agents.match(/<!-- adlc:start -->/g)?.length ?? 0) === (agents.match(marker)?.length ?? 0),
    'hooks.block',
    'Repair incomplete ADLC managed block',
    'git diff -- AGENTS.md',
    2,
  );
  files['AGENTS.md'] = marker.test(agents)
    ? agents.replace(marker, () => block)
    : agents.trimEnd() + (agents.trim() ? '\n\n' : '') + block;
  for (const [path, lines] of [
    ['CLAUDE.md', ['@AGENTS.md']],
    ['.gitignore', ['.adlc.env', '.adlc/evidence/']],
  ] as const) {
    let text = await read(join(git.root, path));
    for (const line of lines)
      if (!text.split(/\r?\n/).includes(line))
        text = text.trimEnd() + (text.trim() ? '\n' : '') + line + '\n';
    files[path] = text;
  }
  const drift: string[] = [];
  for (const [path, text] of Object.entries(files))
    if ((await read(join(git.root, path))) !== text) {
      drift.push(path);
      if (fix) await atomic(join(git.root, path), text);
    }
  return drift;
}
async function fallback(git: Git, fix: boolean) {
  const custom = (await git.run(['config', '--get', 'core.hooksPath'])).stdout.trim();
  if (custom) return `skipped: core.hooksPath=${custom}`;
  const file = join(git.common, 'hooks', 'pre-commit'),
    wanted = '#!/bin/sh\nexec adlc hook pre-commit\n';
  const text = await readFile(file, 'utf8').catch(() => '');
  if (text === wanted) return 'installed';
  if (await stat(file).catch(() => false)) return 'skipped: existing hook';
  if (fix) {
    await mkdir(join(git.common, 'hooks'), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    await writeFile(tmp, wanted);
    await chmod(tmp, 0o755);
    try {
      await link(tmp, file);
    } finally {
      await unlink(tmp);
    }
  }
  return fix ? 'installed' : 'missing';
}
export function commands(
  checks: Record<'local' | 'ci', DoctorCheck<Git, Config>[]>,
): Command<Git, Config>[] {
  const doctor: Command<Git, Config> = {
    name: 'doctor',
    synopsis: '[--fix] [--ci]',
    purpose: 'Audit repository readiness and regenerate owned files',
    args: { fix: { type: 'boolean' }, ci: { type: 'boolean' } },
    async bootstrap({ cwd, values }) {
      const git = await repository(cwd),
        pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')) as {
          version: string;
          name: string;
        };
      const loaded = values.ci
        ? {
            config: configSchema.parse(
              parse((await git.show(`origin/${git.branch}`, 'adlc.yaml')) ?? ''),
            ),
            stale: false,
          }
        : await loadConfig(git, pkg.version, pkg.name);
      const config = loaded.config,
        fix = !!values.fix,
        rows: { area: string; state: string; fix: string; detail: string }[] = [];
      const row = (area: string, ok: boolean, detail: string, cmd: string) =>
        rows.push({ area, state: ok ? 'ok' : 'gap', fix: cmd, detail });
      row('codebase', !loaded.stale, 'origin reachable', 'git fetch origin');
      row(
        'codebase',
        config.requires === pkg.version,
        'installed version equals requires',
        `npm i -g ${pkg.name}@${config.requires}`,
      );
      row(
        'tests',
        !!Object.keys(config.verify.checks).length && !!config.verify.fallback,
        'checks and fallback configured',
        'git diff -- adlc.yaml',
      );
      row(
        'parallel',
        config.roles.builder.models[0] !== config.roles.reviewer.models[0],
        'builder and reviewer models differ',
        'git diff -- adlc.yaml',
      );
      if (fix && !values.ci) await identity(git);
      const drift = await generate(git, config, fix && !values.ci);
      row(
        'hooks',
        (fix && !values.ci) || !drift.length,
        drift.join(', ') || 'generated files match',
        'adlc doctor --fix',
      );
      if (!values.ci) {
        const precommit = await fallback(git, fix);
        row('hooks', precommit !== 'missing', precommit, 'adlc doctor --fix');
        const argv = [
          ...Object.values(config.verify.checks).map((c) => c.run),
          ...config.verify.on_edit.map((c) => c.run),
          config.plan.validate,
          config.land.archive,
          config.concurrency.gate,
          ...Object.values(config.env.hooks),
        ];
        for (const name of new Set(argv.filter((a) => a.length).map((a) => a[0]!)))
          row(
            'codebase',
            await proc.available(name, git.root),
            `executable ${name}`,
            `adlc doctor --fix`,
          );
      }
      // `--ci` runs the PR session checks with no network; a local doctor runs the others.
      const area = values.ci ? 'tests' : 'codebase';
      for (const check of checks[values.ci ? 'ci' : 'local']) {
        try {
          const warning = await check(git, config);
          rows.push({
            area,
            state: warning ? 'warning' : 'ok',
            detail: warning || 'Land check passed',
            fix: 'adlc doctor',
          });
        } catch (error) {
          if (!(error instanceof Refusal)) throw error;
          rows.push({
            area,
            state: error.code === 7 ? 'unknown' : 'gap',
            detail: error.message,
            fix: error.cmd,
          });
        }
      }
      const gap = rows.find((r) => r.state === 'gap'),
        unknown = rows.find((r) => r.state === 'unknown');
      return {
        data: { rows },
        code: gap ? 3 : unknown ? 7 : 0,
        next: {
          cmd: (gap ?? unknown)?.fix ?? 'adlc ticket new "First change"',
          why: (gap ?? unknown)?.detail ?? 'Repository ready',
        },
      };
    },
  };
  return [
    {
      name: 'init',
      synopsis: `[--tracker ${Object.keys(adapters).join('|')}] [--yes]`,
      purpose: 'Draft config and install host guards',
      args: { tracker: { type: 'string' }, yes: { type: 'boolean' } },
      async bootstrap(c) {
        const git = await repository(c.cwd),
          path = join(git.root, 'adlc.yaml');
        const existing = await readFile(path, 'utf8').catch(() => '');
        let config: Config;
        if (existing) config = configSchema.parse(parse(existing));
        else {
          const pkg = JSON.parse(
            await readFile(new URL('../package.json', import.meta.url), 'utf8'),
          ) as { version: string };
          const scripts =
            JSON.parse(await readFile(join(git.root, 'package.json'), 'utf8').catch(() => '{}'))
              .scripts ?? {};
          const selected = Object.fromEntries(
            ['lint', 'test', 'typecheck', 'build', 'e2e']
              .filter((n) => scripts[n])
              .map((n) => [n, { run: ['npm', 'run', n] }]),
          );
          const tracker = stringFlag(c.values, 'tracker') ?? 'markdown';
          requireThat(
            Object.hasOwn(adapters, tracker),
            'init.tracker',
            `Use a registered tracker: ${Object.keys(adapters).join(', ')}`,
            'adlc init --tracker markdown --yes',
            2,
          );
          config = configSchema.parse({
            version: 1,
            requires: pkg.version,
            tracker: { kind: tracker },
            slots: Object.fromEntries(
              [
                'intake',
                'triage',
                'office-hours',
                'gather',
                'grill',
                'plan',
                'build',
                'debug',
                'review',
                'verify-ui',
              ].map((n) => [n, 'builtin']),
            ),
            protect: {
              paths: ['.env*', 'migrations/**', '.github/workflows/**'],
              main_checkout: true,
            },
            plan: { tasks: 'openspec/changes/{key}/tasks.md', validate: [] },
            roles: {
              explorer: { models: ['haiku'], effort: 'low' },
              builder: { models: ['sonnet'], effort: 'medium' },
              reviewer: {
                models: ['opus'],
                effort: 'high',
                attest: (await proc.available('claude', git.root)) ? 'hook' : 'self',
              },
            },
            human: ['merge'],
            rounds: { cap: 2 },
            concurrency: { max_live_sessions: 6 },
            env: { root: '../{repo}.wt/{key}', hooks: { create: [], ready: [], stop: [] } },
            verify: {
              checks: selected,
              profiles: { full: Object.keys(selected) },
              rules: [],
              fallback: 'full',
            },
            land: { method: 'squash', ci: 'required', archive: [] },
          });
          await writeFile(path, stringify(config), { flag: 'wx' });
        }
        if (config.tracker.kind === 'markdown' && !(await git.tip(config.tracker.branch))) {
          const tip = (await git.tip('HEAD'))!;
          await git.exec(['branch', config.tracker.branch, tip]);
          await git.exec(['push', 'origin', config.tracker.branch]);
        }
        await identity(git);
        await generate(git, config, true);
        const precommit = await fallback(git, true);
        if (!(await git.show(`origin/${git.branch}`, 'adlc.yaml')))
          return {
            data: { precommit },
            code: 3,
            next: {
              cmd: 'git add -A && git commit -m "Configure ADLC" && git push origin HEAD',
              why: 'Publish generated config for gates, then run adlc doctor',
            },
          };
        const result = await doctor.bootstrap!({
          ...c,
          values: { fix: false },
          cwd: resolve(c.cwd),
        });
        return { ...result, data: { ...(result.data as object), precommit } };
      },
    },
    doctor,
  ];
}
