import { commandInfo, quote, stringFlag } from './contracts.js';
import hostPolicy from '../templates/host.json' with { type: 'json' };
import { parseEnv } from 'node:util';
import doctorRows from '../templates/doctor.json' with { type: 'json' };
import pkg from '../package.json' with { type: 'json' };
import { z } from 'zod';
import { readFile, readdir, writeFile, stat, mkdtemp, rmdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { parse, stringify } from 'yaml';
import { type Config, configSchema, loadConfig, slotFor, worktreePath } from './config.js';
import { warnUnsigned } from './config.js';

import { type Git, repository, setIdentity, snapshot, writeAtomic } from './git.js';

import { identity, machine as machineName } from './session.js';
import { proc } from './proc.js';
import { gh, repoView, required } from './tracker/github.js';
import { adapters } from './tracker/index.js';
import { owned } from './host.js';
import { currentHost, guideFile, hosts, skillFile } from './stages.js';
import { type Command, type DoctorCheck, refuse, refusal, Refusal } from './contracts.js';
import { checkSigning, baseHistory } from './approval.js';

const hookEntry = z.looseObject({
  hooks: z.array(z.looseObject({ type: z.string(), command: z.string().optional() })),
});
const settingsSchema = z.looseObject({
  env: z.record(z.string(), z.string()).optional(),
  hooks: z.record(z.string(), z.array(hookEntry)).optional(),
});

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
  if (!(await read(join(git.root, '.adlc/allowed_signers'))))
    files['.adlc/allowed_signers'] = '# email namespaces="git" ssh-ed25519 ...\n';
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
  const env = { ...(settings.env as object), ADLC_AGENT: '1' };
  files[owned.settings] = JSON.stringify({ ...settings, env, hooks }, null, 2) + '\n';
  const checks = Object.entries(config.verify.checks)
    .slice(0, 8)
    .map(([name, c]) => `- ${name}: \`adlc proof <key> ${name}\` (${JSON.stringify(c.run)}).`)
    .join('\n');
  const more = Object.keys(config.verify.checks).length > 8 ? '\n- More checks: adlc.yaml.' : '';
  const block = (await template('agents-block.md')).replace('{checks}', checks + more);
  const agents = await read(join(git.root, owned.instructions));
  const marker = /<!-- adlc:start -->[\s\S]*?<!-- adlc:end -->\n?/g;
  const starts = agents.match(/<!-- adlc:start -->/g)?.length ?? 0;
  refuse(starts === (agents.match(marker)?.length ?? 0), 'hooks.block', 'git diff -- AGENTS.md');
  files[owned.instructions] = marker.test(agents)
    ? agents.replace(marker, () => block)
    : agents.trimEnd() + (agents.trim() ? '\n\n' : '') + block;
  for (const [path, lines] of Object.entries(hostPolicy.append)) {
    let text = await read(join(git.root, path));
    for (const line of lines)
      if (!text.split(/\r?\n/).includes(line))
        text = text.trimEnd() + (text.trim() ? '\n' : '') + line + '\n';
    files[path] = text;
  }
  const drift: string[] = [];
  for (const [name, source] of Object.entries({ adlc: 'ci.yml', 'adlc-checks': 'checks.yml' }))
    if (!(await read(join(git.root, `.github/workflows/${name}.yml`))))
      files[`.github/workflows/${name}.yml`] = await template(source);
  for (const [path, text] of Object.entries(files))
    if (squash(await read(join(git.root, path))) !== squash(text)) {
      drift.push(path);
      if (fix) await writeAtomic(join(git.root, path), text);
    }
  return drift;
}
const squash = (text: string) => text.replace(/\s+/g, ' ').trim(); // formatters only move whitespace
const installed = (root: string, name: string) =>
  Promise.all(hosts.map((host) => skillFile(root, host, name)));
async function trackerBranch(git: Git, { kind, branch }: Config['tracker'], fix: boolean) {
  if (kind !== 'markdown' || (await git.tip(`origin/${branch}`))) return true;
  if (!fix) return false;
  if (!(await git.tip(branch))) await git.exec(['branch', branch, `origin/${git.branch}`]);
  await git.exec(['push', 'origin', branch]);
  return true;
}
async function fallback(git: Git, fix: boolean) {
  const custom = (await git.run(['config', '--get', 'core.hooksPath'])).stdout.trim();
  if (custom) return `skipped: core.hooksPath=${custom}`;
  const file = join(git.common, 'hooks', 'pre-commit'),
    self = [process.execPath, process.argv[1]!].map((p) => quote(p.replaceAll('\\', '/'))),
    wanted = `#!/bin/sh\nexec ${self.join(' ')} hook pre-commit\n`; // the CLI that installed it
  const text = await readFile(file, 'utf8').catch(() => '');
  if (text === wanted) return 'installed';
  const ours = /^#!\/bin\/sh\nexec .* hook pre-commit\n$/.test(text);
  if (!ours && (await stat(file).catch(() => false))) return 'skipped: existing hook';
  if (fix) await writeAtomic(file, wanted, true);
  return fix ? 'installed' : 'missing';
}
type Id = keyof typeof doctorRows;
type Result = [boolean | string, string?, string?];
function settled(error: unknown): Result {
  if (error instanceof Refusal)
    return [error.code === 7 ? 'unknown' : false, error.message, error.cmd];
  if ((error as NodeJS.ErrnoException).code) return ['unknown', (error as Error).message];
  throw error;
}
async function each<T>(items: T[], probe: (item: T) => Promise<Result>) {
  return Promise.all(items.map((item) => probe(item).catch(settled)));
}
function warn(bad: unknown, detail?: string, fix?: string): Result {
  return [bad ? 'warning' : true, detail, fix];
}
const onCi = ['origin', 'version', 'checks', 'models', 'ci'];
export function commands(
  checks: Record<'local' | 'ci', DoctorCheck<Git, Config>[]>,
): Command<Git, Config>[] {
  const doctor: Command<Git, Config> = {
    ...commandInfo('setup.doctor'),

    async bootstrap({ cwd, values }) {
      const git = await repository(cwd),
        ci = !!values.ci,
        fix = !!values.fix && !ci;
      if (ci) {
        refuse(await git.fetch(), 'publish.offline', 'git fetch origin');
        await snapshot(git, 'adlc/tickets');
      }
      const config = ci
        ? configSchema.parse(parse((await git.show(`origin/${git.branch}`, 'adlc.yaml')) ?? ''))
        : (await loadConfig(git, pkg.version, pkg.name, !!values.fix)).config;
      warnUnsigned(config);
      const machine = await machineName(git);
      let clone = (await git.run(['config', '--get', 'adlc.id'])).stdout.trim();
      if (fix && (!Object.keys(config.machines).length || machine)) clone = await identity(git);
      const argv = [
        ['bash'],
        ['adlc'], // the generated host hooks call it from PATH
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
      const landed = (list: DoctorCheck<Git, Config>[]) =>
        each(list, (check) => check(git, config).then((w) => warn(w, w || undefined)));
      const among = async (name: RegExp) => {
        const ci =
            config.land.ci === 'required' ? await required(git).catch(() => []) : config.land.ci,
          inner = ci.includes('checks')
            ? Object.keys(config.verify.checks).filter((n) => !config.verify.checks[n]!.env)
            : [];
        return warn(![...ci, ...inner].some((n) => name.test(n)));
      };
      const tracker = config.tracker.branch,
        fill: Record<string, string> = { branch: git.branch, tracker, requires: config.requires },
        { builder, reviewer } = config.roles;
      const probes: Record<Id, () => Promise<boolean | string | Result | Result[] | undefined>> = {
        envkeys: async () => {
          const envfile = (name: string) =>
            readFile(join(git.root, name), 'utf8').catch((e: NodeJS.ErrnoException) =>
              e.code === 'ENOENT' ? null : Promise.reject(e),
            );
          const vars = parseEnv((await envfile('.env.local')) ?? (await envfile('.env')) ?? '');
          return config.env.required.map((key): Result => {
            const state = !Object.hasOwn(vars, key) ? 'missing' : vars[key] ? 'present' : 'empty';
            return [
              state === 'present',
              `${key} ${state}`,
              `Add ${key} to .env.local (value stays local)`,
            ];
          });
        },
        origin: async () => {
          const r = ci ? null : await git.run(['ls-remote', '--symref', 'origin', 'HEAD']);
          const head = r?.stdout.match(/^ref: refs\/heads\/(\S+)/m)?.[1] ?? git.branch;
          if (head !== git.branch)
            return ['warning', `origin HEAD is ${head}`, doctorRows.origin[4]];
          return !r?.code || 'unknown';
        },
        version: async () => config.requires === pkg.version,
        checks: async () => !!Object.keys(config.verify.checks).length && !!config.verify.fallback,
        models: async () => builder.models[0] !== reviewer.models[0],
        node: async () => Number(process.versions.node.split('.')[0]) >= 24,
        git: async () => {
          const version = await git.exec(['--version']),
            [, major, minor] = version.match(/(\d+)\.(\d+)/) ?? [];
          return [!major ? 'unknown' : +major > 2 || (+major === 2 && +minor! >= 40), version];
        },
        working: async () => {
          const same = await read(join(git.root, owned.config)) // a working copy may be mid-edit
            .then((t) => JSON.stringify(configSchema.parse(parse(t))) === JSON.stringify(config))
            .catch(() => false);
          return warn(!same, 'Gates use origin/' + git.branch + '/adlc.yaml');
        },
        machine: async () => [
          !Object.keys(config.machines).length || !!machine,
          undefined,
          `git config adlc.machine ${quote(clone.split('/')[0] || Object.keys(config.machines)[0] || 'local')}`,
        ],
        identity: async () => !!clone,
        author: async () => [
          !(await git.run(['var', 'GIT_COMMITTER_IDENT'])).code,
          undefined,
          setIdentity,
        ],
        signing: async () => {
          const warning = await checkSigning(git, config);
          await baseHistory(git, fix);
          return warn(warning, warning);
        },
        deps: async () => {
          const files = await readdir(git.root);
          const locked = doctorRows.deps[4]!.split(' ').some((f) => files.includes(f));
          return warn(!config.env.hooks.create.length && locked);
        },
        tracker: async () => {
          if (config.tracker.kind === 'markdown') return trackerBranch(git, config.tracker, fix);
          const auth = await gh(git, ['auth', 'status']);
          if (auth.code !== 0) return ['unknown', auth.stderr, 'gh auth login'];
          await repoView(git);
          return true;
        },
        recommendations: async () => {
          const missing = [
            !config.verify.on_edit.length && 'on_edit feedback',
            !config.concurrency.gate.length && 'concurrency gate',
          ].filter(Boolean);
          return warn(missing.length, 'Consider: ' + missing.join(', '));
        },
        root: async () => {
          let path = worktreePath(config, 'doctor', git.root);
          while (!(await stat(path).catch(() => false))) path = dirname(path);
          const probe = await mkdtemp(join(path, '.adlc-doctor-')).catch(() => null);
          if (probe) await rmdir(probe);
          return [!!probe, path];
        },
        longpaths: async () =>
          warn(
            process.platform === 'win32' &&
              worktreePath(config, 'doctor', git.root).length > 60 &&
              (await git.run(['config', '--get', 'core.longpaths'])).stdout.trim() !== 'true',
          ),
        openspec: async () => {
          if (!argv.some((a) => /(?:^|[/\\])openspec(?:\.cmd|\.exe)?$/i.test(a[0] ?? '')))
            return [true, 'OpenSpec not used'];
          const version = await versionOf(['openspec', '--version']),
            m = version.match(/^(\d+)\.(\d+)\.\d+$/);
          return [!m ? 'unknown' : Number(m[1]) === 1 && Number(m[2]) >= 17, version];
        },
        remote: async () => {
          const issues = [];
          let fix: string | undefined;
          for (const [name, m] of Object.entries(config.machines))
            if (m.ssh) {
              const ssh = ['ssh', '-oBatchMode=yes', '-oConnectTimeout=5', '--', m.ssh] as const;
              const version = await versionOf([...ssh, 'adlc --version']);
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
          const why = 'Explicit agent permission mode: ' + (missing.join(', ') || 'configured');
          return warn(missing.length, why);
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
          const why = 'Local commits pending sync: ' + ahead.join(', ');
          return ahead.length ? warn(1, why, `adlc take ${ahead[0]}`) : [true];
        },
        generated: async () => {
          const drift = await generate(git, config, fix);
          return [
            fix || !drift.length,
            drift.length ? 'Regenerate: ' + drift.join(', ') : undefined,
          ];
        },
        fallback: async () => {
          const precommit = await fallback(git, fix);
          if (precommit.startsWith('skipped'))
            return ['warning', precommit, doctorRows.fallback[4]];
          return [precommit !== 'missing', precommit];
        },
        executable: async () =>
          each([...new Set(argv.filter((a) => a.length).map((a) => a[0]!))], async (name) => [
            await proc.available(name, git.root),
            `executable ${name}`,
            `Install ${name} on PATH; rerun adlc doctor`,
          ]),
        skill: async () => {
          const lock = await read(join(git.root, 'skills-lock.json')),
            guided = Object.entries(config.guides),
            slots = Object.values(config.slots),
            on = await Promise.all(['claude', 'codex'].map((cli) => proc.available(cli, git.root))),
            wanted = on.some(Boolean) ? hosts.filter((_, i) => on[i]) : hosts,
            names = new Set([...slots, ...guided.flatMap(([, g]) => g.skill ?? [])]);
          names.delete('builtin');
          return each([...names], async (name) => {
            const found = await installed(git.root, name),
              hit = found.find(Boolean),
              model = found[hosts.indexOf(currentHost())]?.text ?? '',
              absent = wanted.filter((host) => !found[hosts.indexOf(host)]).join(', '),
              local = found.some((f) => f && !f.path.startsWith('~')),
              optional = !slots.includes(name),
              guides = guided.filter(([, g]) => g.skill === name).map(([n]) => n),
              where = hosts.map((h) => `${h}/skills/${name}/SKILL.md`).join(' or ');
            const why =
              (!hit &&
                (optional
                  ? `is not installed: guides ${guides.join(', ')} stay unloaded until it is at ${where} (repo or home)`
                  : 'is not installed')) ||
              (absent && `is missing for ${absent}`) ||
              (/^disable-model-invocation:\s*true/m.test(model) && doctorRows.skill[4]) ||
              (lock && lock.includes(`"${name}"`) !== local && 'differs from skills-lock.json');
            const state = hit || optional ? (why ? 'warning' : true) : false;
            const fix = `Install ${name} at ${where} (repo or home)`;
            return [state, `skill ${name} ${why || 'resolves'}`, fix];
          });
        },
        guide: async () =>
          each(
            Object.entries(config.guides).filter(([, g]) => g.file),
            ([name, { file }]) =>
              guideFile(git, file!).then(
                (): Result => [true, `guide ${name}: ${file} resolves on the default branch`],
                (e): Result => [settled(e)[0], `guide ${name}: ${e.message}`, doctorRows.guide[2]],
              ),
          ),
        parallel: async () => {
          const tags = Object.entries(config.risk).map(([t, r]) => `${t} (${r.paths.join(', ')})`),
            sequenced = tags.length && doctorRows.parallel[4]!.replace('{}', tags.join(', '));
          return warn(!sequenced, sequenced || undefined);
        },
        scan: () => among(/secret|leak|scan/i),
        audit: () => among(/audit|deps|dependabot/i),
        preview: () => among(/preview|staging|deploy/i),
        protection: async () => {
          if (config.tracker.kind !== 'github') return [];
          const security = await gh(git, ['api', 'repos/{owner}/{repo}'])
            .then((r) => (r.code === 0 ? JSON.parse(r.stdout)?.security_and_analysis : null))
            .catch(() => null);
          const states = ['secret_scanning', 'secret_scanning_push_protection'].map((key) => {
            const status: unknown = security?.[key]?.status;
            return status === 'enabled' || status === 'disabled' ? status : 'unknown';
          });
          return [
            states.includes('unknown')
              ? 'unknown'
              : states.every((s) => s === 'enabled') || 'warning',
            `secret scanning: ${states[0]}; push protection: ${states[1]}`,
          ];
        },
        land: () => landed(checks.local),
        ci: () => landed(checks.ci),
      };
      const rows: Record<'area' | 'state' | 'fix' | 'detail' | 'effort', string>[] = [];
      for (const id of Object.keys(doctorRows) as Id[]) {
        if (ci ? !onCi.includes(id) : id === 'ci') continue;
        const out = await probes[id]().catch((e) =>
            id === 'generated' ? Promise.reject(e) : settled(e),
          ),
          [area, description, command, effort] = doctorRows[id],
          list = out === undefined ? [] : !Array.isArray(out) ? [out] : out;
        for (const [state, detail, repair] of (Array.isArray(list[0]) || !list.length
          ? list
          : [list]) as Result[])
          rows.push({
            area: area!,
            effort: effort!,
            state: typeof state === 'string' ? state : state ? 'ok' : 'gap',
            detail: detail ?? description!,
            fix: (repair ?? command!).replace(/\{(\w+)\}/, (m, k: string) => fill[k] ?? m),
          });
      }
      const order = ['gap', 'unknown', 'warning', 'ok'],
        worst = (list: typeof rows) =>
          [...list].sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state))[0]!;
      const areas = [...new Set(rows.map((r) => r.area))].map((area) => {
        const w = worst(rows.filter((r) => r.area === area)),
          how = w.fix === 'adlc doctor --fix' ? 'auto' : 'manual';
        const [fix, effort] = w.state === 'ok' ? ['none', 'none'] : [how, w.effort];
        return { area, state: w.state, fix, effort };
      });
      const top = worst(rows.filter((row) => row.area !== 'security')),
        stop = ['gap', 'unknown'].includes(top.state) ? top : undefined,
        prose = !!stop && /^[A-Z]/.test(stop.fix);
      return {
        data: { rows, areas },
        code: !stop ? 0 : stop.state === 'gap' ? 3 : 7,
        next: {
          cmd: !stop ? 'adlc ticket new "First change"' : prose ? 'adlc doctor' : stop.fix,
          why: !stop ? 'Repository ready' : prose ? stop.fix : stop.detail,
        },
      };
    },
  };
  return [
    {
      ...commandInfo('setup.init'),
      synopsis: `[--tracker ${Object.keys(adapters).join('|')}] [--yes]`,

      async bootstrap(c) {
        const git = await repository(c.cwd, true),
          path = join(git.root, owned.config);
        refuse(await git.fetch(), 'init.offline', 'git fetch origin');
        const existing = await readFile(path, 'utf8').catch(() => '');
        let tracker = stringFlag(c.values, 'tracker') ?? 'markdown',
          merge = 'human',
          guides: string[] | undefined;
        if (!c.values.yes && !existing) {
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
        const known = Object.keys(adapters).join(', ');
        refuse(Object.hasOwn(adapters, tracker), 'init.tracker', 'adlc init --yes', known);
        let config: Config;
        if (existing) config = configSchema.parse(parse(existing));
        else {
          const scripts =
            JSON.parse(await readFile(join(git.root, 'package.json'), 'utf8').catch(() => '{}'))
              .scripts ?? {};
          const selected = Object.fromEntries(
            ['lint', 'test', 'typecheck', 'build', 'e2e']
              .filter((n) => scripts[n])
              .map((n) => [n, { run: ['npm', 'run', n] }]),
          );
          if (await proc.available('gitleaks', git.root))
            selected.secrets = { run: ['gitleaks', 'git', '--log-opts', '{base}..HEAD'] };
          const substitutions = {
            requires: JSON.stringify(pkg.version),
            tracker: JSON.stringify(tracker),
            checks: JSON.stringify({
              checks: selected,
              profiles: { full: Object.keys(selected) },
              rules: [],
              fallback: 'full',
            }),
          };
          const draft = parse(await template('adlc.yaml', substitutions)),
            proposed: Config['guides'] = parse(await template('guides.yaml'));
          draft.human.gates = merge === 'human' ? ['merge'] : [];
          draft.approval_repository = await git.exec(['remote', 'get-url', 'origin']);
          draft.guides = {};
          for (const [name, g] of Object.entries(proposed))
            if (
              g.skill &&
              (await installed(git.root, g.skill)).some((f) => f && !f.path.startsWith('~')) &&
              !g.when.stages!.every((stage) => draft.slots[slotFor(stage)] === g.skill)
            )
              draft.guides[name] = g;
          config = configSchema.parse(draft);
          guides = Object.keys(config.guides);
        }
        const base = await git.show(`origin/${git.branch}`, 'adlc.yaml');
        warnUnsigned(config);
        refuse(
          !base || configSchema.parse(parse(base)).tracker.kind === config.tracker.kind,
          'init.tracker-switch',
          'git restore -- adlc.yaml',
        );
        if (!existing) await writeFile(path, stringify(config), { flag: 'wx' });
        // With machines configured the clone id waits for adlc.machine, so both name one machine.
        if (!Object.keys(config.machines).length || (await machineName(git))) await identity(git);
        const wrote = [...(existing ? [] : [owned.config]), ...(await generate(git, config, true))];
        const precommit = await fallback(git, true);
        if (!base)
          return {
            data: { wrote, guides, precommit },
            code: 3,
            next: {
              cmd: 'git add -A && git commit -m "Configure ADLC" && git push -u origin HEAD && adlc doctor --fix',
              why: 'Publish generated config for gates, then run adlc doctor',
            },
          };
        await trackerBranch(git, config.tracker, true);
        const result = await doctor.bootstrap!({ ...c, values: { fix: false } });
        return { ...result, data: { ...(result.data as object), precommit } };
      },
    },
    doctor,
  ];
}
