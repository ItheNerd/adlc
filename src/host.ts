import { z } from 'zod';
import policy from '../templates/host.json' with { type: 'json' };
import { existsSync, statSync, readFileSync, realpathSync } from 'node:fs';
import { realpath } from 'node:fs/promises';
import { dirname, join, relative, resolve, posix } from 'node:path';
import { createHash } from 'node:crypto';
import { inflateSync } from 'node:zlib';
import { parse } from 'yaml';
import { command, configSchema, type Config } from './config.js';
import { repository, Git } from './git.js';
import { inScope, isAgent, refuse, refusal, Refusal, within } from './contracts.js';
import type { Command, ProblemId } from './contracts.js';
import { attest } from './review.js';
import { proc } from './proc.js';

export const owned = policy.owned;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const managed = new RegExp(
  Object.values(owned)
    .map((p) => escape(p).replaceAll('\\*', '[^\\s]*'))
    .join('|'),
  'i',
);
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
    if (!tip) return await git.show(ref, owned.config);
    const object = (id: string) => {
      const raw = inflateSync(
        readFileSync(join(git.common, 'objects', id.slice(0, 2), id.slice(2))),
      );
      if (
        createHash(id.length === 40 ? 'sha1' : 'sha256')
          .update(raw)
          .digest('hex') !== id
      )
        return null;
      return raw.subarray(raw.indexOf(0) + 1);
    };
    const tree = object(tip)
      ?.toString()
      .match(/^tree ([a-f0-9]+)\n/)?.[1];
    const entries = tree && object(tree);
    if (!entries) return await git.show(tip, owned.config);
    for (let i = 0; i < entries.length;) {
      const end = entries.indexOf(0, i),
        size = tip.length / 2;
      if (end < 0) break;
      const name = entries.subarray(i, end).toString().split(' ')[1];
      const id = entries.subarray(end + 1, end + 1 + size).toString('hex');
      if (name === owned.config)
        return object(id)?.toString('utf8') ?? (await git.show(tip, owned.config));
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
  const path = resolve(cwd, value),
    canonical = await realpath(path).catch(async () => {
      let parent = dirname(path);
      while (!existsSync(parent)) parent = dirname(parent);
      return resolve(await realpath(parent), relative(parent, path));
    });
  guard(fold(canonical) === fold(path), 'hook.symlink');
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
const denies = policy.denies.map(([pattern, why]) => [new RegExp(pattern!, 'i'), why!] as const);
function normalize(text: string) {
  return text
    .replace(/["'`^]/g, '')
    .replace(/\\(?=[\w-])/g, '/')
    .replace(/\\(?=\s)/g, '')
    .replace(/(?:[^\s;&|]*\/)?git(?:\.exe|\.cmd)?\b/gi, 'git')
    .replace(
      /\bStart-Process\s+git\s+-ArgumentList\s+([^\r\n;&|]+)/gi,
      (_, args: string) => 'git ' + args.replaceAll(',', ' '),
    )
    .replace(/\bgit\s+((?:-(?:c|C)\s+\S+\s+)+)/g, 'git ')
    .replace(/[^\s;&|,]+\/[^\s;&|,]*/g, (p) => posix.normalize(p))
    .replace(/[^\S\r\n]+/g, ' ')
    .trim();
}
function unavailable() {
  process.stderr.write(
    'ADLC feedback unavailable until config is published and the required CLI installed; gates and CI still apply.\n',
  );
  return passed;
}
export const commands: Command<Git, Config>[] = [
  {
    name: 'hook',
    synopsis: 'event',
    purpose: 'Run fail-closed host guards and edit feedback',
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
          ['PreToolUse', 'PostToolUse', 'SessionStart', 'pre-commit'].includes(event ?? ''),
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
            text = normalize(input.command);
            const unescaped = normalize(input.command.replaceAll('\\', ''));
            guard(
              !/\badlc\s+review\b/i.test(unescaped) || /\badlc\s+review\b/i.test(text),
              'hook.review-command',
            );
            for (const [pattern, why] of denies)
              refuse(
                ![text, unescaped, input.command].some((s) => pattern.test(s)),
                'hook.deny',
                'adlc next',
                why,
              );
            guard(!managed.test(text), 'hook.managed');
          } else path = await paths(input, cwd);
        }
        const git = await hookGit(cwd),
          raw = await baseConfig(git);
        if (event === 'pre-commit' && !raw) return unavailable();
        guard(raw, 'hook.config');
        const config = configSchema.parse(parse(raw));
        const pkg = JSON.parse(
          readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
        ) as { version: string };
        if (event === 'pre-commit' && config.requires !== pkg.version) return unavailable();
        guard(
          config.requires === pkg.version,
          'hook.version',
          `npm i -g adlc-loop@${config.requires}`,
        );
        if (event === 'SessionStart') {
          const r = await proc([process.execPath, process.argv[1]!, 'next'], { cwd });
          const lines = r.stdout.split('\n'),
            at = lines.findIndex((l) => l.startsWith('guides ('));
          // 15 lines of state, then the whole guide list and NEXT (ADR 0013 A3).
          const guides = lines.splice(at < 0 ? lines.length : at);
          return { ...passed, output: [...lines.slice(0, 15), ...guides].join('\n') };
        }
        if (event === 'pre-commit') {
          const files = (await git.exec(['diff', '--no-renames', '--cached', '--name-only', '-z']))
            .split('\0')
            .filter(Boolean);
          guard(
            !isAgent() || !files.some((p) => inScope(fold(p), config.protect.paths.map(fold))),
            'hook.protected',
          );
          await feedback(git, config, files);
        } else if (event === 'PostToolUse') {
          if (!config.verify.on_edit.length) return passed;
          guard(within(git.root, path), 'hook.outside');
          await feedback(git, config, [relative(git.root, path).replaceAll('\\', '/')]);
        } else if (shellTools.includes(tool)) {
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
          if (/\badlc\s+review\b/i.test(text)) {
            guard(payload.agent_type === 'adlc-reviewer', 'hook.attestation');
            const match =
              /^(?:(?:cat [\w./-]+|printf '%s\\n' '[^'`$<>;&|\r\n]*'|echo '[^'`$<>;&|\r\n]*') \| )?adlc review (t-[1-9]\d*) --stage (plan|code) --input (-|[\w./-]+)$/.exec(
                input.command as string,
              );
            guard(match, 'hook.review-command');
            const token = await attest(git, match[1]!, match[2]!);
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
          guard(!inScope(name, Object.values(owned).map(fold)), 'hook.managed');
          guard(!inScope(name, config.protect.paths.map(fold)), 'hook.protected');
          guard(
            !config.protect.main_checkout ||
              (/^adlc\/t-[1-9]\d*$/.test(head(git)) && resolve(git.root, '.git') !== git.common),
            'hook.main-checkout',
            'adlc status --ready',
          );
        }
        return passed;
      } catch (error) {
        if (event === 'pre-commit' && error instanceof Refusal && error.id === 'git.default')
          return unavailable();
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
