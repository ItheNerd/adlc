import doctorRows from '../templates/doctor.json' with { type: 'json' };
import { z } from 'zod';
import { readFile, writeFile, stat, mkdtemp, rmdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { parse, stringify } from 'yaml';
import { type Config, configSchema, loadConfig, slotFor, worktreePath } from './config.js';

import { type Git, repository, snapshot, writeAtomic } from './git.js';

import { identity } from './session.js';
import { proc } from './proc.js';
import { quote } from './env.js';
import { gh, repoView } from './tracker/github.js';
import { adapters } from './tracker/index.js';
import { owned } from './host.js';
import { guideFile, hosts, skillFile } from './stages.js';
import { type Command, type DoctorCheck, refuse, refusal, Refusal } from './contracts.js';
import { commandMatches, stringFlag } from './contracts.js';

const hookEntry = z.looseObject({
  hooks: z.array(z.looseObject({ type: z.string(), command: z.string().optional() })),
});
const settingsSchema = z.looseObject({
  env: z.record(z.string(), z.string()).optional(),
  hooks: z.record(z.string(), z.array(hookEntry)).optional(),
});

const metadata = () =>
  readFile(new URL('../package.json', import.meta.url), 'utf8').then(
    (t) => JSON.parse(t) as { version: string; name: string },
  );
const template = (name: string, vars: Record<string, string> = {}) =>
  readFile(new URL(`../templates/${name}`, import.meta.url), 'utf8').then((t) =>
    t
      .replaceAll('\r\n', '\n')
      .replace(/\{\s*(\w+)\s*\}|__(\w+)__/g, (m, a: string, b: string) => vars[a ?? b] ?? m),
  );
const read = (path: string) =>
  readFile(path, 'utf8')
    .then((t) => t.replaceAll('\r\n', '\n'))
    .catch(() => '');
async function generate(git: Git, config: Config, fix: boolean) {
  const files: Record<string, string> = {};
  const skill = await readFile(new URL('../skills/adlc/SKILL.md', import.meta.url), 'utf8');
  for (const pattern of [owned.claudeSkill, owned.codexSkill])
    files[pattern.replace('**', 'SKILL.md')] = skill;
  for (const [role, r] of Object.entries(config.roles))
    files[owned.roles.replace('**', `adlc-${role}.md`)] = await template('agent.md', {
      role,
      model: r.models[0]!,
      effort: r.effort,
      toolsline: role === 'builder' ? '' : 'tools: Read, Grep, Glob, Bash\n',
    });
  const oldSettings = await read(join(git.root, owned.settings));
  let settings;
  try {
    settings = settingsSchema.parse(oldSettings ? JSON.parse(oldSettings) : {});
  } catch {
    throw refusal('hooks.settings', 'git diff -- .claude/settings.json');
  }
  const wanted = settingsSchema.parse(JSON.parse(await template('settings.json')));
  const hooks = settings.hooks ?? {};
  for (const [event, entries] of Object.entries(wanted.hooks!))
    hooks[event] = [
      ...(hooks[event] ?? []).flatMap((e) => {
        const keep = e.hooks.filter(
          (h) =>
            !/^adlc hook (SessionStart|PreToolUse|PostToolUse) \|\| exit 2$/.test(h.command ?? ''),
        );
        return keep.length ? [{ ...e, hooks: keep }] : [];
      }),
      ...entries,
    ];
  files[owned.settings] =
    JSON.stringify(
      { ...settings, env: { ...(settings.env as object), ADLC_AGENT: '1' }, hooks },
      null,
      2,
    ) + '\n';
  const checks = Object.entries(config.verify.checks)
    .slice(0, 8)
    .map(([name, c]) => `- ${name}: \`adlc proof <key> ${name}\` (${JSON.stringify(c.run)}).`)
    .join('\n');
  const block = (await template('agents-block.md')).replace(
    '{checks}',
    checks +
      (Object.keys(config.verify.checks).length > 8 ? '\n- More checks: see adlc.yaml.' : ''),
  );
  const agents = await read(join(git.root, owned.instructions));
  const marker = /<!-- adlc:start -->[\s\S]*?<!-- adlc:end -->\n?/g;
  refuse(
    (agents.match(/<!-- adlc:start -->/g)?.length ?? 0) === (agents.match(marker)?.length ?? 0),
    'hooks.block',
    'git diff -- AGENTS.md',
  );
  files[owned.instructions] = marker.test(agents)
    ? agents.replace(marker, () => block)
    : agents.trimEnd() + (agents.trim() ? '\n\n' : '') + block;
  for (const [path, lines] of [
    [owned.claude, ['@AGENTS.md']],
    ['.gitignore', ['.adlc.env', '.adlc/evidence/']],
  ] as const) {
    let text = await read(join(git.root, path));
    for (const line of lines)
      if (!text.split(/\r?\n/).includes(line))
        text = text.trimEnd() + (text.trim() ? '\n' : '') + line + '\n';
    files[path] = text;
  }
  const drift: string[] = [];
  const workflow = '.github/workflows/adlc.yml';
  if (!(await read(join(git.root, workflow)))) files[workflow] = await template('ci.yml');
  for (const [path, text] of Object.entries(files))
    if ((await read(join(git.root, path))) !== text) {
      drift.push(path);
      if (fix) await writeAtomic(join(git.root, path), text);
    }
  return drift;
}
const installed = (root: string, name: string) =>
  Promise.all(hosts.map((host) => skillFile(root, host, name)));
async function fallback(git: Git, fix: boolean) {
  const custom = (await git.run(['config', '--get', 'core.hooksPath'])).stdout.trim();
  if (custom) return `skipped: core.hooksPath=${custom}`;
  const file = join(git.common, 'hooks', 'pre-commit'),
    wanted = '#!/bin/sh\nexec adlc hook pre-commit\n';
  const text = await readFile(file, 'utf8').catch(() => '');
  if (text === wanted) return 'installed';
  if (await stat(file).catch(() => false)) return 'skipped: existing hook';
  if (fix) await writeAtomic(file, wanted, true);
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
        pkg = await metadata();
      const loaded = values.ci
        ? {
            config: configSchema.parse(
              parse((await git.show(`origin/${git.branch}`, 'adlc.yaml')) ?? ''),
            ),
            stale: false,
          }
        : await loadConfig(git, pkg.version, pkg.name, !!values.fix);
      const config = loaded.config,
        fix = !!values.fix,
        rows: { area: string; state: string; fix: string; detail: string }[] = [];
      const row = (
        id: keyof typeof doctorRows,
        state: boolean | string,
        detail?: string,
        fix?: string,
      ) => {
        const [area, description, command] = doctorRows[id];
        rows.push({
          area: area!,
          state: typeof state === 'string' ? state : state ? 'ok' : 'gap',
          detail: detail ?? description!,
          fix: (fix ?? command!)
            .replaceAll('{branch}', git.branch)
            .replaceAll('{tracker}', config.tracker.branch),
        });
      };
      const attempt = async (id: keyof typeof doctorRows, run: () => unknown, fix?: string) => {
        try {
          const result = await run();
          if (Array.isArray(result)) row(id, ...(result as [boolean | string, string?, string?]));
          else
            row(id, typeof result === 'string' ? 'warning' : true, (result as string) || undefined);
        } catch (error) {
          if (error instanceof Refusal)
            row(id, error.code === 7 ? 'unknown' : false, error.message, fix || error.cmd);
          else if ((error as NodeJS.ErrnoException).code)
            row(id, 'unknown', (error as Error).message);
          else throw error;
        }
      };
      row(
        'origin',
        values.ci || (await git.run(['ls-remote', 'origin', 'HEAD'])).code === 0 ? true : 'unknown',
      );
      row(
        'version',
        config.requires === pkg.version,
        undefined,
        `npm i -g ${pkg.name}@${config.requires}`,
      );
      row('checks', !!Object.keys(config.verify.checks).length && !!config.verify.fallback);
      row('models', config.roles.builder.models[0] !== config.roles.reviewer.models[0]);
      const machine = (await git.run(['config', '--get', 'adlc.machine'])).stdout.trim();
      let clone = (await git.run(['config', '--get', 'adlc.id'])).stdout.trim();
      if (fix && !values.ci && (!Object.keys(config.machines).length || machine))
        clone = await identity(git);
      const argv = [
        ['bash'],
        ...Object.values(config.verify.checks).map((c) => c.run),
        ...config.verify.on_edit.map((c) => c.run),
        config.plan.validate,
        config.land.archive,
        config.concurrency.gate,
        ...Object.values(config.env.hooks),
      ];
      const versionOf = async (argv: [string, ...string[]]) => {
        const r = await proc(argv, { cwd: git.root, timeoutMs: 10_000 });
        refuse(r.code === 0 && !r.timedOut, 'doctor.external', argv.map(quote).join(' '), r.stderr);
        return r.stdout.trim();
      };
      const audit: Partial<
        Record<keyof typeof doctorRows, () => Promise<[boolean | string, string?, string?]>>
      > = {
        node: async () => [Number(process.versions.node.split('.')[0]) >= 24],
        git: async () => {
          const version = await git.exec(['--version']),
            match = version.match(/(\d+)\.(\d+)/);
          return [
            !match
              ? 'unknown'
              : Number(match[1]) > 2 || (Number(match[1]) === 2 && Number(match[2]) >= 40),
            version,
          ];
        },
        working: async () => {
          let same = false;
          try {
            same =
              JSON.stringify(
                configSchema.parse(parse(await read(join(git.root, owned.config)))),
              ) === JSON.stringify(config);
          } catch {
            /* working copy may be mid-edit */
          }
          return [same ? true : 'warning', 'Gates use origin/' + git.branch + '/adlc.yaml'];
        },
        machine: async () => [
          !Object.keys(config.machines).length || !!machine,
          undefined,
          `git config adlc.machine ${quote(clone.split('/')[0] || Object.keys(config.machines)[0] || 'local')}`,
        ],
        identity: async () => [!!clone],
        tracker: async () => {
          if (config.tracker.kind === 'markdown')
            return [!!(await git.tip(`origin/${config.tracker.branch}`)), undefined];
          const auth = await gh(git, ['auth', 'status']);
          if (auth.code !== 0) return ['unknown', auth.stderr, 'gh auth login'];
          await repoView(git);
          return [true];
        },
        recommendations: async () => {
          const missing = [
            !Object.keys(config.verify.checks).some((n) => /secret|gitleak/i.test(n)) &&
              'secrets check',
            !config.verify.on_edit.length && 'on_edit feedback',
            !config.concurrency.gate.length && 'concurrency gate',
          ].filter(Boolean);
          return [missing.length ? 'warning' : true, 'Consider: ' + missing.join(', ')];
        },
        root: async () => {
          let path = worktreePath(config, 'doctor', git.root);
          while (!(await stat(path).catch(() => false))) path = dirname(path);
          const probe = await mkdtemp(join(path, '.adlc-doctor-')).catch(() => null);
          if (probe) await rmdir(probe);
          return [!!probe, path];
        },
        longpaths: async () => [
          process.platform !== 'win32' ||
          worktreePath(config, 'doctor', git.root).length <= 60 ||
          (await git.run(['config', '--get', 'core.longpaths'])).stdout.trim() === 'true'
            ? true
            : 'warning',
        ],
        openspec: async () => {
          const used = argv.some((a) => /(?:^|[/\\])openspec(?:\.cmd|\.exe)?$/i.test(a[0] ?? ''));
          if (!used) return [true, 'OpenSpec not used'];
          const version = await versionOf(['openspec', '--version']),
            m = version.match(/^(\d+)\.(\d+)\.\d+$/);
          return [!m ? 'unknown' : Number(m[1]) === 1 && Number(m[2]) >= 17, version];
        },
        remote: async () => {
          const issues = [];
          let fix: string | undefined;
          for (const [name, m] of Object.entries(config.machines))
            if (m.ssh) {
              const version = await versionOf([
                'ssh',
                '-oBatchMode=yes',
                '-oConnectTimeout=5',
                '--',
                m.ssh,
                'adlc --version',
              ]);
              if (version !== config.requires) {
                issues.push(`${name}: ${version}`);
                fix ??= `ssh -- ${quote(m.ssh)} ${quote(`npm i -g adlc-loop@${config.requires}`)}`;
              }
            }
          return [!issues.length, issues.join('; ') || undefined, fix];
        },
        permissions: async () => {
          const mode =
            /^(?:--permission-mode|--dangerously-skip-permissions|--full-auto|--sandbox|--ask-for-approval)(?:=|$)/;
          const missing = Object.entries(config.machines)
            .filter(([, m]) => m.agent && !m.agent.some((a) => mode.test(a)))
            .map(([n]) => n);
          return [
            missing.length ? 'warning' : true,
            'Explicit agent permission mode: ' + (missing.join(', ') || 'configured'),
          ];
        },
        unpushed: async () => {
          await snapshot(git, config.tracker.branch);
          const ahead = [];
          for (const [ref, sha] of git.refs)
            if (/^adlc\/t-[1-9]\d*$/.test(ref)) {
              const remote = git.refs.get(`origin/${ref}`);
              if (!remote || (remote !== sha && !(await git.ancestor(sha, remote))))
                ahead.push(ref.slice(5));
            }
          return [
            ahead.length ? 'warning' : true,
            ahead.length ? 'Local commits pending sync: ' + ahead.join(', ') : undefined,
            ahead.length ? `adlc take ${ahead[0]}` : 'adlc status --sync',
          ];
        },
      };
      for (const [id, check] of Object.entries(values.ci ? {} : audit))
        await attempt(id as keyof typeof doctorRows, check);

      const drift = await generate(git, config, fix && !values.ci);
      row(
        'generated',
        (fix && !values.ci) || !drift.length,
        drift.length ? 'Regenerate: ' + drift.join(', ') : undefined,
      );
      if (!values.ci) {
        const precommit = await fallback(git, fix);
        row('fallback', precommit !== 'missing', precommit);
        for (const name of new Set(argv.filter((a) => a.length).map((a) => a[0]!)))
          row(
            'executable',
            await proc.available(name, git.root),
            `executable ${name}`,
            `Install ${name} on PATH; rerun adlc doctor`,
          );
        const localPath = join(git.root, '.claude/settings.local.json');
        const local = await read(localPath);
        if (local) {
          let safe = false;
          try {
            const s = settingsSchema.parse(JSON.parse(local));
            safe =
              !s.disableAllHooks &&
              !s.hooks &&
              (s.env?.ADLC_AGENT === undefined || s.env.ADLC_AGENT === '1');
          } catch {
            /* malformed overrides must be repaired by the human */
          }
          row('local', safe);
        }
        if (config.roles.reviewer.attest === 'self' && (await proc.available('claude', git.root)))
          row('self', 'warning');
        const lock = await read(join(git.root, 'skills-lock.json')),
          used = Object.values(config.guides).flatMap((g) => g.skill ?? []),
          on = await Promise.all(['claude', 'codex'].map((cli) => proc.available(cli, git.root))),
          wanted = on.some(Boolean) ? hosts.filter((_, i) => on[i]) : hosts;
        for (const name of new Set([...Object.values(config.slots), ...used])) {
          const found = await installed(git.root, name),
            hit = found.find(Boolean),
            absent = wanted.filter((host) => !found[hosts.indexOf(host)]).join(', '),
            local = found.some((f) => f && !f.path.startsWith('~'));
          const why =
            (!hit && 'is not installed') ||
            (absent && `is missing for ${absent}`) ||
            (/^disable-model-invocation:\s*true/m.test(hit!.text) && doctorRows.skill[3]) ||
            (lock && lock.includes(`"${name}"`) !== local && 'differs from skills-lock.json');
          const state = hit ? (why ? 'warning' : true) : false;
          if (name !== 'builtin')
            row('skill', state, `skill ${name} ${why || 'resolves'}`, `npx skills add ${name}`);
        }
        const commit = doctorRows.guide[2];
        for (const { file } of Object.values(config.guides))
          if (file) await attempt('guide', () => guideFile(git, file).then(() => {}), commit);
        const loop = doctorRows.commands[3]!.split('; '),
          dead = (e: string) => /["'`^\\]/.test(e) || loop.some((c) => commandMatches(c, e)),
          broken = config.protect.commands.filter(dead).join(', ');
        if (broken) row('commands', false, `${doctorRows.commands[1]}: ${broken}`);
        const tags = Object.entries(config.risk).map(([t, r]) => `${t} (${r.paths.join(', ')})`),
          sequenced = tags.length && doctorRows.parallel[3]!.replace('{}', tags.join(', '));
        row('parallel', sequenced ? true : 'warning', sequenced || undefined);
      }
      const area = values.ci ? 'ci' : 'land';
      for (const check of checks[values.ci ? 'ci' : 'local'])
        await attempt(area, () => check(git, config));
      const gap = rows.find((r) => r.state === 'gap'),
        unknown = rows.find((r) => r.state === 'unknown'),
        order = ['gap', 'unknown', 'warning', 'ok'];
      const areas = [...new Set(rows.map((r) => r.area))].map((area) => {
        const mine = rows.filter((r) => r.area === area),
          worst = mine.sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state))[0]!,
          auto = worst.fix === 'adlc doctor --fix' ? 'auto' : 'manual';
        return { area, state: worst.state, fix: worst.state === 'ok' ? 'none' : auto };
      });
      return {
        data: { rows, areas },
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
        const git = await repository(c.cwd, true),
          path = join(git.root, owned.config);
        refuse(await git.fetch(), 'init.offline', 'git fetch origin');
        const existing = await readFile(path, 'utf8').catch(() => '');
        let config: Config;
        if (existing) config = configSchema.parse(parse(existing));
        else {
          const pkg = await metadata();
          const scripts =
            JSON.parse(await readFile(join(git.root, 'package.json'), 'utf8').catch(() => '{}'))
              .scripts ?? {};
          const selected = Object.fromEntries(
            ['lint', 'test', 'typecheck', 'build', 'e2e']
              .filter((n) => scripts[n])
              .map((n) => [n, { run: ['npm', 'run', n] }]),
          );
          let tracker = stringFlag(c.values, 'tracker') ?? 'markdown',
            merge = 'human';
          if (!c.values.yes) {
            const input = createInterface({ input: process.stdin }),
              lines = input[Symbol.asyncIterator]();
            const ask = async (question: string, fallback: string) => {
              process.stderr.write(`${question} [${fallback}]: `);
              const answer = await lines.next();
              refuse(!answer.done, 'init.answers', 'adlc init --yes');
              return answer.value.trim() || fallback;
            };
            try {
              tracker = await ask('Tracker (markdown/github)', tracker);
              merge = await ask('Merge (human/agent)', merge);
            } finally {
              input.close();
            }
          }
          refuse(['human', 'agent'].includes(merge), 'init.merge', 'adlc init --yes');
          refuse(
            Object.hasOwn(adapters, tracker),
            'init.tracker',
            'adlc init --tracker markdown --yes',
            Object.keys(adapters).join(', '),
          );
          if (await proc.available('gitleaks', git.root))
            selected.secrets = { run: ['gitleaks', 'git', '--log-opts', '{base}..HEAD'] };
          const substitutions = {
            requires: JSON.stringify(pkg.version),
            tracker: JSON.stringify(tracker),
            attest: (await proc.available('claude', git.root)) ? 'hook' : 'self',
            checks: JSON.stringify({
              checks: selected,
              profiles: { full: Object.keys(selected) },
              rules: [],
              fallback: 'full',
            }),
          };
          const draft = parse(await template('adlc.yaml', substitutions)),
            proposed: Config['guides'] = parse(await template('guides.yaml'));
          draft.human = merge === 'human' ? ['merge'] : [];
          draft.guides = {};
          for (const [name, g] of Object.entries(proposed))
            if (
              (await installed(git.root, g.skill!)).some(Boolean) &&
              !g.when.stages!.every((stage) => draft.slots[slotFor(stage)] === g.skill)
            )
              draft.guides[name] = g;
          config = configSchema.parse(draft);
        }
        const base = await git.show(`origin/${git.branch}`, 'adlc.yaml');
        refuse(
          !base || configSchema.parse(parse(base)).tracker.kind === config.tracker.kind,
          'init.tracker-switch',
          'git restore -- adlc.yaml',
        );
        if (!existing) await writeFile(path, stringify(config), { flag: 'wx' });
        const tip = await git.tip('HEAD');
        if (tip && config.tracker.kind === 'markdown' && !(await git.tip(config.tracker.branch))) {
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
              cmd: 'git add -A && git commit -m "Configure ADLC" && git push -u origin HEAD && adlc init --yes',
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
