import { z } from 'zod';
import { createHash } from 'node:crypto';
import { inflateSync } from 'node:zlib';
import policy from '../templates/host.json' with { type: 'json' };
import { existsSync, statSync, readFileSync, realpathSync } from 'node:fs';
import { realpath } from 'node:fs/promises';
import { dirname, join, relative, resolve, posix } from 'node:path';
import { parse } from 'yaml';
import { type Config, command, configSchema } from './config.js';

import { repository, Git } from './git.js';
import { inScope, isAgent, within, commandMatches, refuse, refusal } from './contracts.js';
import { Refusal, type Command, type ProblemId } from './contracts.js';

import { proc } from './proc.js';

export const owned = policy.owned;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const fold = (s: string) => (['win32', 'darwin'].includes(process.platform) ? s.toLowerCase() : s);
const hookPayload = z.looseObject({
  tool_name: z.enum(['Bash', 'PowerShell', 'Edit', 'Write', 'MultiEdit', 'NotebookEdit']),
  tool_input: z.record(z.string(), z.unknown()),
  agent_type: z.string().optional(),
});

const read = (path: string) => readFileSync(path, 'utf8').trim();
const shellTools = ['Bash', 'PowerShell'],
  editTools = ['Edit', 'Write', 'MultiEdit', 'NotebookEdit'];
const passed = { data: null, output: '', next: { cmd: 'adlc next', why: 'Guard passed' } };
const reviewing = (text: string) => /\badlc\s+review\b/i.test(text);
function guard(ok: unknown, id: ProblemId, cmd = 'adlc next'): asserts ok {
  refuse(ok, id, cmd);
}
function hookGit(cwd: string) {
  let root = resolve(cwd);
  while (!existsSync(join(root, '.git'))) {
    const parent = dirname(root);
    if (parent === root) return repository(cwd);
    root = parent;
  }
  try {
    const dir = gitDir(root);
    const common = realpathSync(
      resolve(dir, existsSync(join(dir, 'commondir')) ? read(join(dir, 'commondir')) : '.'),
    );
    const branch = read(join(common, 'refs/remotes/origin/HEAD')).replace(
      /^ref: refs\/remotes\/origin\//,
      '',
    );
    const git = new Git(root, common, branch),
      ref = `origin/${branch}`;
    const tip = read(join(common, 'refs/remotes', ref));
    if (!/^[a-f0-9]{40,64}$/.test(tip)) return repository(cwd);
    git.refs.set(ref, tip);
    return git;
  } catch {
    return repository(cwd);
  }
}
function gitDir(root: string) {
  const file = join(root, '.git');
  return statSync(file).isDirectory() ? file : resolve(root, read(file).replace(/^gitdir: /, ''));
}
const head = (git: Git) => read(join(gitDir(git.root), 'HEAD')).replace(/^ref: refs\/heads\//, '');
async function baseConfig(git: Git) {
  const ref = `origin/${git.branch}`,
    tip = git.refs.get(ref);
  try {
    if (!tip) return git.show(ref, owned.config);
    const object = (id: string) => {
      const raw = inflateSync(
        readFileSync(join(git.common, 'objects', id.slice(0, 2), id.slice(2))),
      );
      const algorithm = id.length === 40 ? 'sha1' : 'sha256';
      const digest = createHash(algorithm).update(raw).digest('hex');
      if (digest !== id) return Buffer.alloc(0);
      return raw.subarray(raw.indexOf(0) + 1);
    };
    const treeId = object(tip)
      .toString()
      .match(/^tree ([a-f0-9]+)\n/)![1]!;
    const tree = object(treeId);
    for (let i = 0; i < tree.length;) {
      const end = tree.indexOf(0, i),
        size = tip.length / 2;
      const name = tree.subarray(i, end).toString().split(' ')[1];
      const id = tree.subarray(end + 1, end + 1 + size).toString('hex');
      if (name === owned.config) return object(id).toString('utf8');
      i = end + 1 + size;
    }
    return null;
  } catch {
    return git.show(tip ?? ref, owned.config);
  }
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
  ([p, a, why]) => [new RegExp(p!, 'i'), new RegExp(a!, 'i'), why!] as const,
);
const wrapperValues = new RegExp(policy.wrapperValues, 'i');
function denied(words: string[], text: string) {
  for (const [p, a, why] of denies) if (p.source === '.*' && a.test(text)) return why;
  for (let i = 0; i < words.length; i++) {
    const word = words[i]!.replace(/^[({!]+/, ''),
      args = words
        .slice(i + 1)
        .join(' ')
        .replace(/[)}]+$/, '');
    if (!word) continue;
    for (const program of [word, word.replace(/^.*\//, '').replace(/\.(?:exe|cmd|bat|ps1)$/i, '')])
      for (const [p, a, why] of denies)
        if (p.test(program) && (a.test(args.replaceAll('/', '')) || a.test(args))) return why;
    if (!new RegExp(policy.wrappers, 'i').test(word)) return;
    while (words[i + 1]?.startsWith('-')) if (wrapperValues.test(`${word}:${words[++i]}`)) i++;
  }
}
function normalize(text: string) {
  return policy.normalize
    .reduce(
      (s, [pattern, flags, replacement]) => s.replace(new RegExp(pattern!, flags), replacement!),
      text,
    )
    .replace(/[^\s;&|,]+\/[^\s;&|,]*/g, (p) => posix.normalize(p))
    .trim();
}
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
          line = '',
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
            // A continuation joins its lines before anything splits them (`\` sh, backtick PowerShell).
            line = input.command.replace(tool === 'Bash' ? /\\\n/g : /`\r?\n/g, ' ');
            text = normalize(line.replace(/["'`]/g, ''));
            const unescaped = normalize(line.replaceAll('\\', ''));
            guard(!reviewing(unescaped) || reviewing(text), 'hook.review-command');
          } else path = await paths(input, cwd);
        }
        const git = await hookGit(cwd),
          raw = await baseConfig(git);
        if (event === 'pre-commit' && !raw) return unavailable();
        guard(raw, 'hook.config');
        const config = configSchema.parse(parse(raw));
        const metadata = new URL('../package.json', import.meta.url);
        const version = JSON.parse(readFileSync(metadata, 'utf8')).version as string;
        if (event === 'pre-commit' && config.requires !== version) return unavailable();
        guard(config.requires === version, 'hook.version', `npm i -g adlc-loop@${config.requires}`);
        const editable =
          !config.protect.main_checkout ||
          (/^adlc\/t-[1-9]\d*$/.test(head(git)) && resolve(git.root, '.git') !== git.common);
        const guardEdit = (name: string, next = 'adlc next') => {
          guard(!inScope(name, Object.values(owned).map(fold)), 'hook.managed');
          guard(!inScope(name, config.protect.paths.map(fold)), 'hook.protected');
          guard(editable, 'hook.main-checkout', next);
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
          if (!config.verify.on_edit.length) return passed;
          guard(within(git.root, path), 'hook.outside');
          await feedback(git, config, [relative(git.root, path).replaceAll('\\', '/')]);
        } else if (shellTools.includes(tool)) {
          const named = config.protect.commands.some((entry) => commandMatches(text, entry));
          refuse(!named, 'hook.deny', 'adlc next', 'protected command: ask a human');
          const segments = normalize(line).match(/(?:[^;&|\r\n"']|"[^"]*"|'[^']*')+/g) ?? [];
          for (const segment of segments) {
            const words = (segment.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) ?? []).map((s) =>
              s.replace(/["'`]/g, '').replace(/\s/g, '\u0001'),
            );
            const why = denied(words, line.replace(/[\\"'`]/g, ''));
            refuse(!why, 'hook.deny', 'adlc next', why);
            const writes = [...segment.matchAll(new RegExp(policy.writes, 'gi'))].flatMap((m) =>
              (m[3]?.match(/"[^"]*"|'[^']*'|\S+/g) ?? [m[1] ?? m[2]!]).map((s) =>
                s.replace(/["']/g, ''),
              ),
            );
            for (const target of writes) {
              const name = fold(relative(git.root, resolve(cwd, target)).replaceAll('\\', '/'));
              guard(!new RegExp(policy.managedShell, 'i').test(target), 'hook.managed');
              guardEdit(name);
            }
          }
          for (const push of text.matchAll(/\bgit push\b([^\r\n;&|]*)/gi))
            guard(
              !/--all|--mirror/i.test(push[1]!) &&
                !new RegExp(
                  `(?:^|[\\s:/])(?:${escape(git.branch)}|${escape(config.tracker.branch)})(?:$|\\s)`,
                  'i',
                ).test(push[1]!) &&
                (head(git) !== git.branch || /adlc\/t-[1-9]\d*/.test(push[1]!)),
              'hook.default',
            );
          if (reviewing(text)) {
            guard(payload.agent_type === 'adlc-reviewer', 'hook.attestation');
            const match =
              /^(?:(?:cat [\w./-]+|printf '%s\\n' '[^'`$<>;&|\r\n]*'|echo '[^'`$<>;&|\r\n]*') \| )?adlc review (t-[1-9]\d*) --stage (plan|code) --input (-|[\w./-]+)$/.exec(
                input.command as string,
              );
            guard(match, 'hook.review-command');
            const token = await (await import('./review.js')).attest(git, match[1]!, match[2]!);
            return {
              ...passed,
              output: JSON.stringify({
                hookSpecificOutput: {
                  hookEventName: 'PreToolUse',
                  permissionDecision: 'ask',
                  updatedInput: {
                    ...input,
                    command: `${input.command as string} --attest ${token}`,
                  },
                },
              }),
            };
          }
        } else {
          const name = fold(relative(git.root, path).replaceAll('\\', '/'));
          guard(within(git.root, path), 'hook.outside');
          guardEdit(name, 'adlc status --ready');
        }
        return passed;
      } catch (error) {
        if (event === 'pre-commit' && error instanceof Refusal && error.id === 'git.default')
          return unavailable();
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
