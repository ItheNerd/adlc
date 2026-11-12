import { z } from 'zod';
import policy from '../templates/host.json' with { type: 'json' };
import { existsSync, statSync, readFileSync } from 'node:fs';
import { realpath } from 'node:fs/promises';
import { dirname, relative, resolve } from 'node:path';
import { parse } from 'yaml';
import { type Config, command, configSchema } from './config.js';

import { repository, Git } from './git.js';
import { inScope, isAgent, within, commandMatches, refuse, refusal } from './contracts.js';
import { Refusal, type Command, type ProblemId } from './contracts.js';

import { proc } from './proc.js';

export const owned = policy.owned;
const fold = (s: string) => (['win32', 'darwin'].includes(process.platform) ? s.toLowerCase() : s);
const hookPayload = z.looseObject({
  tool_name: z.enum(['Bash', 'PowerShell', 'Edit', 'Write', 'MultiEdit', 'NotebookEdit']),
  tool_input: z.record(z.string(), z.unknown()),
});

const shellTools = ['Bash', 'PowerShell'],
  editTools = ['Edit', 'Write', 'MultiEdit', 'NotebookEdit'];
const passed = { data: null, output: '', next: { cmd: 'adlc next', why: 'Guard passed' } };
function guard(ok: unknown, id: ProblemId, cmd = 'adlc next'): asserts ok {
  refuse(ok, id, cmd);
}
async function paths(input: Record<string, unknown>, cwd: string) {
  const value = input.file_path ?? input.notebook_path;
  guard(typeof value === 'string' && value.trim() && !value.includes('\0'), 'hook.path');
  const path = resolve(cwd, value);
  let parent = path;
  while (!existsSync(parent)) parent = dirname(parent);
  const canonical = resolve(await realpath(parent), relative(parent, path));
  guard(!existsSync(path) || statSync(path).nlink === 1, 'hook.symlink');
  guard(!/:(?![\\/])/.test(path.slice(2)) && fold(canonical) === fold(path), 'hook.symlink');
  return canonical;
}
async function feedback(git: Git, config: Config, files: string[]) {
  for (const file of files)
    for (const rule of config.verify.on_edit)
      if (inScope(file, rule.paths)) {
        const r = await proc(
          command(rule.run, '', git.root).map((a) =>
            a.replaceAll('{file}', file.startsWith('-') ? `./${file}` : file),
          ) as [string, ...string[]],
          { cwd: git.root, timeoutMs: 60_000 },
        );
        if (r.code !== 0 || r.timedOut)
          throw refusal(
            'hook.feedback',
            'git diff HEAD',
            (r.stdout + r.stderr).split('\n').slice(-40).join('\n'),
          );
      }
}
const denies = policy.denies.map(
  ([p, a, why]) => [new RegExp(`(?:^|[;&|()])\\s*(?:${p})\\s+(?:${a})`, 'i'), why] as const,
);
function unavailable() {
  process.stderr.write(policy.unavailable);
  return passed;
}
export const commands: Command<Git, Config>[] = [
  {
    name: 'hook',
    synopsis: 'PreToolUse|PostToolUse|SessionStart|pre-commit|ci',
    purpose: 'Run fail-closed host guards and edit feedback; ci runs every configured check',
    help: 'No --json envelope: the host hook protocol (a decision on stdout or nothing, the reason and NEXT on stderr, exit 0 or 2).',
    async bootstrap({ cwd, arg: event }) {
      const deadline =
        event === 'PreToolUse'
          ? setTimeout(() => {
              process.stderr.write('Hook deadline exceeded; retry\nNEXT: adlc next\n');
              process.exit(2);
            }, 8_000).unref()
          : undefined;
      try {
        guard(
          ['PreToolUse', 'PostToolUse', 'SessionStart', 'pre-commit', 'ci'].includes(event ?? ''),
          'hook.event',
        );
        let payload: Record<string, unknown> = {},
          input: Record<string, unknown> = {},
          tool = '',
          text = '',
          path = '';
        if (event === 'PreToolUse' || event === 'PostToolUse') {
          const raw = await proc.stdin();
          guard(raw.length < 2_000_000, 'hook.payload');
          payload = hookPayload.parse(JSON.parse(raw));
          tool = payload.tool_name as string;
          input = payload.tool_input as Record<string, unknown>;
          guard(event !== 'PostToolUse' || editTools.includes(tool), 'hook.tool');
          if (shellTools.includes(tool)) {
            guard(
              typeof input.command === 'string' &&
                input.command.trim() &&
                !input.command.includes('\0'),
              'hook.command',
            );
            text = input.command;
          } else path = await paths(input, cwd);
        }
        const raw = (
          await proc(['git', 'show', `origin/HEAD:${owned.config}`], {
            cwd,
            tailChars: 16_000_000,
            env: { GIT_NO_REPLACE_OBJECTS: '1' },
          })
        ).stdout;
        if (event === 'pre-commit' && !raw) return unavailable();
        guard(raw, 'hook.config');
        const config = configSchema.parse(parse(raw));
        const metadata = new URL('../package.json', import.meta.url);
        const version = JSON.parse(readFileSync(metadata, 'utf8')).version as string;
        if (event === 'pre-commit' && config.requires !== version) return unavailable();
        guard(config.requires === version, 'hook.version', `npm i -g adlc-loop@${config.requires}`);
        const writes = [...text.matchAll(new RegExp(policy.writes, 'gi'))];
        if (event === 'PreToolUse' && shellTools.includes(tool)) {
          const named = config.protect.commands.some((entry) => commandMatches(text, entry));
          refuse(!named, 'hook.deny', 'adlc next', 'protected command: ask a human');
          for (const [pattern, why] of denies)
            refuse(!pattern.test(text), 'hook.deny', 'adlc next', why);
          if (!writes.length) return passed;
        }
        if (event === 'PostToolUse' && !config.verify.on_edit.length) return passed;
        const git = await repository(cwd);
        const editable = async () =>
          !config.protect.main_checkout ||
          (/^adlc\/t-[1-9]\d*$/.test(await git.exec(['branch', '--show-current'])) &&
            resolve(git.root, '.git') !== git.common);
        const guardEdit = async (name: string, next = 'adlc next') => {
          guard(!inScope(name, Object.values(owned).map(fold)), 'hook.managed');
          guard(!inScope(name, config.protect.paths.map(fold)), 'hook.protected');
          guard(await editable(), 'hook.main-checkout', next);
        };
        if (event === 'SessionStart') {
          const r = await proc([process.execPath, process.argv[1]!, 'next'], { cwd });
          const lines = r.stdout.split('\n'),
            at = lines.findIndex((l) => l.startsWith('guides'));
          const guides = lines.splice(at < 0 ? lines.length : at);
          return { ...passed, output: [...lines.slice(0, 15), ...guides].join('\n') };
        }
        if (event === 'pre-commit') {
          const files = (await git.exec(['diff', '--no-renames', '--cached', '--name-only', '-z']))
            .split('\0')
            .filter(Boolean);
          if (isAgent())
            for (const path of files.map(fold)) {
              guard(!inScope(path, [owned.sessions]), 'hook.managed');
              guard(!inScope(path, config.protect.paths.map(fold)), 'hook.protected');
            }
          await feedback(git, config, files);
        } else if (event === 'ci') {
          for (const [name, c] of Object.entries(config.verify.checks).filter(([, c]) => !c.env)) {
            const argv = command(c.run, '', git.root, `origin/${git.branch}`),
              onOutput = (chunk: string) => void process.stderr.write(chunk),
              r = await proc(argv, { cwd: git.root, timeoutMs: c.timeout * 1000, onOutput });
            refuse(r.code === 0 && !r.timedOut, 'hook.check', 'adlc hook ci', name);
          }
        } else if (event === 'PostToolUse') {
          guard(within(git.root, path), 'hook.outside');
          await feedback(git, config, [relative(git.root, path).replaceAll('\\', '/')]);
        } else if (shellTools.includes(tool)) {
          for (const target of writes) {
            const name = fold(
              relative(git.root, resolve(cwd, target[1] ?? target[2]!)).replaceAll('\\', '/'),
            );
            await guardEdit(name);
          }
        } else {
          const name = fold(relative(git.root, path).replaceAll('\\', '/'));
          guard(within(git.root, path), 'hook.outside');
          await guardEdit(name, 'adlc status --ready');
        }
        return passed;
      } catch (error) {
        const repair =
          event === 'pre-commit' &&
          (error instanceof z.ZodError || (error as Error).name === 'YAMLParseError');
        process.stderr.write(
          `${repair ? 'repair adlc.yaml, then push' : (error as Error).message}\nNEXT: ${repair ? 'git commit --no-verify' : error instanceof Refusal ? error.cmd : 'adlc doctor --fix'}\n`,
        );
        return { ...passed, code: 2 };
      } finally {
        clearTimeout(deadline);
      }
    },
  },
];
