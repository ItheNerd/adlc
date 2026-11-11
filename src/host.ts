import { existsSync, statSync, readFileSync, realpathSync } from 'node:fs';
import { realpath, mkdir, writeFile, rename } from 'node:fs/promises';
import { dirname, join, relative, resolve, isAbsolute } from 'node:path';
import { parse } from 'yaml';
import { command, configSchema, type Config } from './config.js';
import { repository, Git } from './git.js';
import { inScope, requireThat, Refusal, type Command } from './contracts.js';
import { proc } from './proc.js';

const owned = ['.claude/agents/', '.claude/skills/adlc/', '.agents/skills/adlc/'];
function hookGit(cwd: string) {
  let root = resolve(cwd);
  while (!existsSync(join(root, '.git'))) {
    const parent = dirname(root);
    if (parent === root) return repository(cwd);
    root = parent;
  }
  try {
    const entry = join(root, '.git');
    const dir = statSync(entry).isDirectory()
      ? entry
      : resolve(
          root,
          readFileSync(entry, 'utf8')
            .trim()
            .replace(/^gitdir: /, ''),
        );
    const commonFile = join(dir, 'commondir');
    const common = realpathSync(
      resolve(dir, existsSync(commonFile) ? readFileSync(commonFile, 'utf8').trim() : '.'),
    );
    const branch = readFileSync(join(common, 'refs/remotes/origin/HEAD'), 'utf8')
      .trim()
      .replace(/^ref: refs\/remotes\/origin\//, '');
    const git = new Git(root, common, branch),
      refFile = join(common, 'refs/remotes/origin', branch);
    if (existsSync(refFile)) {
      const tip = readFileSync(refFile, 'utf8').trim();
      if (/^[a-f0-9]{40,64}$/.test(tip)) git.refs.set(`origin/${branch}`, tip);
    }
    return git;
  } catch {
    return repository(cwd);
  }
}
function guard(ok: unknown, id: string, msg: string): asserts ok {
  requireThat(ok, `hook.${id}`, msg, 'adlc next', 2);
}
const shellTools = ['Bash', 'PowerShell'];
const editTools = ['Edit', 'Write', 'MultiEdit', 'NotebookEdit'];
const inside = (root: string, path: string) => {
  const p = relative(root, path);
  return (
    !isAbsolute(p) && p !== '..' && !p.startsWith(`..${process.platform === 'win32' ? '\\' : '/'}`)
  );
};
const managed = (path: string) =>
  path === 'adlc.yaml' ||
  path === 'AGENTS.md' ||
  path === 'CLAUDE.md' ||
  path === '.claude/settings.json' ||
  path.startsWith('.adlc/sessions/') ||
  owned.some((p) => path.startsWith(p));
async function paths(input: Record<string, unknown>, cwd: string) {
  const value = input.file_path ?? input.notebook_path;
  guard(typeof value === 'string' && value.length, 'path', 'Edit payload needs a path');
  const path = resolve(cwd, value);
  const parent = await realpath(dirname(path)).catch(() => dirname(path));
  guard(parent === dirname(path), 'symlink', 'Edit through the canonical path');
  return path;
}
async function feedback(git: Git, config: Config, files: string[]) {
  for (const file of files)
    for (const rule of config.verify.on_edit)
      if (inScope(file, rule.paths)) {
        const r = await proc(
          command(rule.run, '', git.root).map((a) => a.replaceAll('{file}', file)) as [
            string,
            ...string[],
          ],
          { cwd: git.root, timeoutMs: 60_000 },
        );
        requireThat(
          r.code === 0 && !r.timedOut,
          'hook.feedback',
          (r.stdout + r.stderr).split('\n').slice(-40).join('\n'),
          'git diff HEAD',
          2,
        );
      }
}
export const commands: Command<Git, Config>[] = [
  {
    name: 'hook',
    synopsis: 'event',
    purpose: 'Run fail-closed host guards and edit feedback',
    async bootstrap({ cwd, arg: event }) {
      try {
        const git = await hookGit(cwd),
          ref = `origin/${git.branch}`,
          tip = git.refs.get(ref);
        const cache = tip ? join(git.common, 'adlc', 'host', `${tip}.yaml`) : '';
        const cached = cache && existsSync(cache) ? readFileSync(cache, 'utf8') : '';
        const raw = cached || (await git.show(tip ?? ref, 'adlc.yaml'));
        requireThat(
          raw,
          'hook.config',
          'Publish adlc.yaml on the default branch',
          'git push origin HEAD',
          2,
        );
        const config = configSchema.parse(parse(raw));
        const pkg = JSON.parse(
          readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
        ) as { version: string };
        requireThat(
          config.requires === pkg.version,
          'hook.version',
          'Install required CLI',
          `npm i -g adlc-loop@${config.requires}`,
          2,
        );
        if (cache && !cached) {
          await mkdir(dirname(cache), { recursive: true });
          const tmp = `${cache}.${process.pid}.tmp`;
          await writeFile(tmp, raw);
          await rename(tmp, cache);
        }
        if (event === 'pre-commit') {
          const files = (await git.exec(['diff', '--no-renames', '--cached', '--name-only', '-z']))
            .split('\0')
            .filter(Boolean);
          requireThat(
            process.env.ADLC_AGENT !== '1' || !files.some((p) => inScope(p, config.protect.paths)),
            'hook.protected',
            'protected: ask a human',
            'git diff --cached',
            2,
          );
          await feedback(git, config, files);
        } else if (event === 'SessionStart') {
          const r = await proc([process.execPath, process.argv[1]!, 'next'], { cwd });
          return {
            data: null,
            output: r.stdout.split('\n').slice(0, 15).join('\n'),
            code: r.code ?? 2,
            next: { cmd: 'adlc next', why: 'Resume' },
          };
        } else {
          const payload = JSON.parse(await proc.stdin()) as Record<string, unknown>;
          guard(
            payload &&
              typeof payload === 'object' &&
              typeof payload.tool_name === 'string' &&
              payload.tool_input &&
              typeof payload.tool_input === 'object' &&
              !Array.isArray(payload.tool_input),
            'payload',
            'Invalid hook payload',
          );
          const tool = payload.tool_name,
            input = payload.tool_input as Record<string, unknown>;
          guard(
            shellTools.includes(tool) || editTools.includes(tool),
            'tool',
            'Unsupported tool payload',
          );
          if (event === 'PreToolUse') {
            if (shellTools.includes(tool)) {
              guard(
                typeof input.command === 'string' && input.command.trim(),
                'command',
                'Shell payload needs command',
              );
              const text = input.command;
              const deny =
                /--force(?:\b|-)|(?:^|\s)-f(?:\s|$)|--no-verify|\bgh\s+pr\s+merge\b|\badlc\s+(?:approve|drop)\b|\btake\b[^\r\n]*--steal\b|--allow-overlap\b|--attest\b|ADLC_AGENT|\bgit\s+config\b[^\r\n]*adlc\.|\bgit\s+worktree\s+(?:add|remove)\b|\bgit\s+push\b[^\r\n]*\s\+\S+/i;
              guard(!deny.test(text), 'deny', 'Agent command denied; use the session workflow');
              const normalized = text.replaceAll('\\', '/');
              guard(
                !/\.adlc\/sessions\/|adlc\.yaml|\.claude\/(?:settings\.json|agents\/|skills\/adlc\/)|\.agents\/skills\/adlc\/|AGENTS\.md|CLAUDE\.md/i.test(
                  normalized,
                ),
                'managed',
                'Generated and session files are CLI-owned',
              );
              const push = text.match(/\bgit\s+push\b([^\r\n]*)/i);
              if (push)
                guard(
                  !/--all|--mirror/.test(push[1]!) &&
                    ((await git.exec(['branch', '--show-current'])) !== git.branch ||
                      /adlc\/t-[1-9]\d*/.test(push[1]!)),
                  'default',
                  'Push only the session branch',
                );
              requireThat(
                !push ||
                  !new RegExp(
                    `(?:^|[\\s:/])${git.branch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|[\\s;])`,
                  ).test(push[1]!),
                'hook.default',
                'Push only the session branch',
                'adlc next',
                2,
              );
              if (/\badlc\s+review\b/.test(text)) {
                requireThat(
                  payload.agent_type === 'adlc-reviewer',
                  'hook.attestation',
                  'Dispatch adlc-reviewer',
                  'adlc next --card',
                  2,
                );
                requireThat(
                  /\badlc\s+review\b[^\r\n;&|`<>]*$/.test(text) && !/\$\(/.test(text),
                  'hook.review-command',
                  'Run review last in the pipeline',
                  'adlc next --card',
                  2,
                );
                return {
                  data: null,
                  output: JSON.stringify({
                    hookSpecificOutput: {
                      hookEventName: 'PreToolUse',
                      permissionDecision: 'allow',
                      updatedInput: { ...input, command: `${text} --attest adlc-reviewer` },
                    },
                  }),
                  next: { cmd: 'adlc next', why: 'Attested' },
                };
              }
            } else {
              const path = await paths(input, cwd),
                name = relative(git.root, path).replaceAll('\\', '/');
              guard(inside(git.root, path), 'outside', 'Edit in the session worktree');
              guard(!managed(name), 'managed', 'Session and generated files are CLI-owned');
              guard(!inScope(name, config.protect.paths), 'protected', 'protected: ask a human');
              const branch = await git.exec(['branch', '--show-current']);
              requireThat(
                !config.protect.main_checkout ||
                  (/^adlc\/t-[1-9]\d*$/.test(branch) && resolve(git.root, '.git') !== git.common),
                'hook.primary',
                'edit in a session worktree',
                'adlc status --ready',
                2,
              );
            }
          } else if (event === 'PostToolUse') {
            guard(editTools.includes(tool), 'tool', 'PostToolUse needs an edit tool');
            const path = await paths(input, cwd);
            guard(inside(git.root, path), 'outside', 'Edit in the session worktree');
            await feedback(git, config, [relative(git.root, path).replaceAll('\\', '/')]);
          } else throw new Refusal(2, 'hook.event', 'Unknown hook event', 'adlc next');
        }
        return { data: null, output: '', next: { cmd: 'adlc next', why: 'Guard passed' } };
      } catch (error) {
        const e = error as Error;
        process.stderr.write(
          `${e.message}\nNEXT: ${error instanceof Refusal ? error.cmd : 'adlc doctor --fix'}\n`,
        );
        return {
          data: null,
          output: '',
          code: 2,
          next: { cmd: 'adlc doctor --fix', why: 'Repair hook setup' },
        };
      }
    },
  },
];
