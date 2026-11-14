import { z } from 'zod';
import policy from '../templates/host.json' with { type: 'json' };
import { existsSync, statSync } from 'node:fs';
import pkg from '../package.json' with { type: 'json' };
import { realpath } from 'node:fs/promises';
import { dirname, relative, resolve } from 'node:path';
import { parse } from 'yaml';
import { type Config, command, configSchema, warnUnsigned } from './config.js';

import { repository, Git } from './git.js';
import { inScope, isAgent, within, commandMatches, refuse, refusal } from './contracts.js';
import { Refusal, type Command } from './contracts.js';

import { proc } from './proc.js';

export const owned = policy.owned;
const { shellTools, readTools, editTools } = policy;
const fold = (s: string) => (['win32', 'darwin'].includes(process.platform) ? s.toLowerCase() : s);
const hookPayload = z.looseObject({
  tool_name: z.enum([...shellTools, ...readTools, ...editTools]),
  tool_input: z.record(z.string(), z.unknown()),
});

const passed = { data: null, output: '', next: { cmd: 'adlc next', why: 'Guard passed' } };
const deny = (text: string, pattern: string, why: string) =>
  refuse(!new RegExp(pattern, 'i').test(text), 'hook.deny', 'adlc next', why);
// shortcut: bounded literal shell parsing; computed programs and arbitrary scripts need host isolation.
function shellCommands(text: string, depth = 0): string[] {
  if (depth > 4) return [];
  const chunks = text.replaceAll('`', '(').match(/(?:"[^"]*"|'[^']*'|[^;&|()\n])+/g) ?? [];
  const result: string[] = [];
  const program = (s = '') => s.replace(/^(?!\w+=).*[/\\]|\.(exe|cmd|bat)$/gi, '').toLowerCase();
  for (const chunk of chunks) {
    const words = (chunk.match(/(?:[^\s"']|"[^"]*"|'[^']*')+/g) ?? []).map((t) =>
      t.replace(/(["'])(.*?)\1/g, '$2'),
    );
    for (const word of words)
      if (word.includes('$(')) result.push(...shellCommands(word, depth + 1));
    while (/^(\w+=|env$|sudo$|command$|exec$|nohup$|npx$)/.test(program(words[0]))) {
      words.shift();
      while (words[0]?.startsWith('-')) {
        const option = words.shift()!;
        if (/^(-[ugUa]|--(user|group|unset|argv0))$/.test(option)) words.shift();
      }
    }
    if (!words.length) continue;
    words[0] = program(words[0]);
    if (words[0] === 'git')
      for (let i = 1; i < words.length; i++)
        for (const [prefix, option] of policy.gitOptions)
          if (words[i]!.startsWith(prefix) && option!.startsWith(words[i]!)) words[i] = option!;
    const shell = /^(bash|sh|zsh|dash|ksh|cmd|pwsh|powershell|eval)$/.test(words[0]!);
    const at =
      words[0] === 'eval' ? 0 : words.findIndex((w) => /^(-[a-z]*c|\/c|-command)$/i.test(w));
    if (shell && at >= 0) result.push(...shellCommands(words.slice(at + 1).join(' '), depth + 1));
    result.push(words.map((w) => (/\s/.test(w) ? JSON.stringify(w) : w)).join(' '));
  }
  return result;
}
async function paths(input: Record<string, unknown>, cwd: string) {
  const value = input.file_path ?? input.notebook_path;
  refuse(typeof value === 'string' && value.trim() && !value.includes('\0'), 'hook.path');
  const path = resolve(cwd, value);
  let parent = path;
  while (!existsSync(parent)) parent = dirname(parent);
  const canonical = resolve(await realpath(parent), relative(parent, path));
  refuse(!existsSync(path) || statSync(path).nlink === 1, 'hook.symlink');
  refuse(!/:(?![\\/])/.test(path.slice(2)) && fold(canonical) === fold(path), 'hook.symlink');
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
async function repair(cwd: string) {
  try {
    const git = await repository(cwd);
    if ((await git.exec(['diff', '--cached', '--no-renames', '--name-only'])) !== owned.config)
      return false;
    configSchema.parse(parse(await git.exec(['show', `:${owned.config}`])));
    return true;
  } catch {
    return false;
  }
}
function unavailable() {
  process.stderr.write(policy.unavailable);
  return passed;
}
export const commands: Command<Git, Config>[] = [
  {
    ...policy.command,
    async bootstrap({ cwd, arg: event }) {
      const pre = event === 'PreToolUse';
      const deadline = pre
        ? setTimeout(() => {
            process.stderr.write('Hook deadline exceeded; retry\nNEXT: adlc next\n');
            process.exit(2);
          }, 8_000).unref()
        : undefined;
      try {
        refuse(policy.events.includes(event ?? ''), 'hook.event');
        let input: Record<string, unknown> = {},
          tool = '',
          text = '',
          path = '';
        if (pre || event === 'PostToolUse') {
          const raw = await proc.stdin();
          refuse(raw.length < 2_000_000, 'hook.payload');
          const payload = hookPayload.parse(JSON.parse(raw));
          tool = payload.tool_name;
          input = payload.tool_input;
          refuse(event !== 'PostToolUse' || editTools.includes(tool), 'hook.tool');
          if (shellTools.includes(tool)) {
            refuse(
              typeof input.command === 'string' &&
                input.command.trim() &&
                !input.command.includes('\0'),
              'hook.command',
            );
            text = input.command;
          } else if (readTools.includes(tool)) {
            text = [input.file_path, input.path, input.glob]
              .filter((s) => typeof s === 'string')
              .join(' ');
            refuse(text.trim() && !text.includes('\0'), 'hook.path');
          } else path = await paths(input, cwd);
        }
        if (pre) {
          deny(text || path, policy.secretFiles, policy.secretReason);
          deny(JSON.stringify(input).replaceAll('\\"', '"'), policy.keyLiterals, policy.keyReason);
        }
        const raw = (
          await proc(['git', 'show', `origin/HEAD:${owned.config}`], {
            cwd,
            tailChars: 16_000_000,
            env: { GIT_NO_REPLACE_OBJECTS: '1' },
          })
        ).stdout;
        if (event === 'pre-commit' && !raw) return unavailable();
        refuse(raw, 'hook.config');
        const config = configSchema.parse(parse(raw));
        warnUnsigned(config);
        if (event === 'pre-commit' && config.requires !== pkg.version) return unavailable();
        refuse(
          config.requires === pkg.version,
          'hook.version',
          `npm i -g adlc-loop@${config.requires}`,
        );
        if (readTools.includes(tool)) return passed;
        const writes = [...text.matchAll(new RegExp(policy.writes, 'gi'))];
        if (pre && shellTools.includes(tool)) {
          const named = config.protect.commands.some((entry) => commandMatches(text, entry));
          refuse(!named, 'hook.deny', 'adlc next', 'protected command: ask a human');
          const git = /\bpush\b/.test(text) ? await repository(cwd) : null,
            base = git?.branch ?? 'main';
          const escaped = base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const commands = [text, ...shellCommands(text)];
          for (const [pattern, why] of policy.denies)
            for (const command of commands)
              deny(command, pattern.replaceAll('{base}', escaped), why);
          if (git && (await git.exec(['branch', '--show-current'])) === base)
            for (const command of commands) deny(command, policy.implicitPush, policy.pushReason);
          if (!writes.length) return passed;
        }
        if (event === 'PostToolUse' && !config.verify.on_edit.length) return passed;
        const git = await repository(cwd);
        const editable = async () =>
          !config.protect.main_checkout ||
          (/^adlc\/t-[1-9]\d*$/.test(await git.exec(['branch', '--show-current'])) &&
            resolve(git.root, '.git') !== git.common);
        const guardEdit = async (name: string, next = 'adlc next') => {
          refuse(!inScope(name, Object.values(owned).map(fold)), 'hook.managed');
          refuse(!inScope(name, config.protect.paths.map(fold)), 'hook.protected');
          refuse(await editable(), 'hook.main-checkout', next);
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
              refuse(!inScope(path, [owned.sessions]), 'hook.managed');
              refuse(!inScope(path, config.protect.paths.map(fold)), 'hook.protected');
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
          refuse(within(git.root, path), 'hook.outside');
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
          refuse(within(git.root, path), 'hook.outside');
          await guardEdit(name, 'adlc status --ready');
        }
        return passed;
      } catch (error) {
        const repairing =
          event === 'pre-commit' &&
          (error instanceof z.ZodError || (error as Error).name === 'YAMLParseError') &&
          (await repair(cwd));
        if (repairing) return passed;
        process.stderr.write(
          `${(error as Error).message}\nNEXT: ${error instanceof Refusal ? error.cmd : 'adlc doctor --fix'}\n`,
        );
        return { ...passed, code: 2 };
      } finally {
        clearTimeout(deadline);
      }
    },
  },
];
