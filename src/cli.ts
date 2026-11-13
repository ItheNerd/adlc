#!/usr/bin/env node
import policy from '../templates/cli.json' with { type: 'json' };
import { parseArgs } from 'node:util';
import { resolve } from 'node:path';
import { z } from 'zod';
import pkg from '../package.json' with { type: 'json' };
import { repository, snapshot, type Git } from './git.js';
import { loadConfig, type Config } from './config.js';
import { type Command, type ProblemId, parseKey, human, isAgent } from './contracts.js';
import { reason, refusal, refuse, flagOptions } from './contracts.js';

import type { Document } from './session.js';
import { commands as hostCommands } from './host.js';

const owners =
  process.argv[2] === 'hook'
    ? null
    : await Promise.all([
        import('./tracker/index.js'),
        import('./claim.js'),
        import('./stages.js'),
        import('./proof.js'),
        import('./status.js'),
        import('./review.js'),
        import('./land.js'),
        import('./env.js'),
        import('./setup.js'),
      ]);
const [tracker, claim, stage, proof, status, review, land, env, setup] = owners ?? [];
const definitions: Command<Git, Config, Document>[] = (
  owners
    ? [
        ...[tracker!, claim!, status!, review!, land!, env!].flatMap((m) => m.commands),
        ...proof!.commands,
        ...stage!.commands({
          gates: review!.gates,
          approvals: [...review!.approvals, ...land!.approvals],
          args: review!.approveArgs,
          leave: land!.leave,
        }),
        ...hostCommands,
        ...setup!.commands(land!.doctorChecks),
      ]
    : hostCommands
).sort((a, b) => a.name.localeCompare(b.name));
const commands = new Map(definitions.map((c) => [c.name, c]));
const globals = { ...flagOptions('boolean', 'json help version'), ...flagOptions('string', 'C') };
const purpose = (c: Command<Git, Config, Document>) =>
  `${c.humanOnly ? 'Human-only. ' : ''}${c.purpose}`;
const usage =
  policy.usage +
  definitions
    .map((c) => '  ' + (c.name + ' ' + c.synopsis).padEnd(100) + ' ' + purpose(c))
    .join('\n');
function help(c: Command<Git, Config, Document>) {
  let example = `adlc ${c.name} ${c.synopsis}`;
  while (example.includes('[')) example = example.replace(/\s*\[[^[\]]*\]/g, '');
  example = example.split(' | ')[0]!.replace(/\|[^\s"]+|\.\.\./g, '');
  example = example.replace(/\bkey\b/, 't-1');
  const flags = Object.entries(c.args ?? {}).map(
    ([n, o]) => `${n.length > 1 ? '--' : '-'}${n}${o.type === 'string' ? ' <value>' : ''}`,
  );
  const codes = policy.exits[c.name as keyof typeof policy.exits];
  const values: Record<string, string> = {
    synopsis: 'adlc ' + c.name + ' ' + c.synopsis,
    purpose: purpose(c),
    flags: [...flags, '--json', '-C <path>'].join(', '),
    exits: policy.meaning.filter((m) => codes.includes(m[0]!)).join(', '),
    example,
    help: c.help ?? '',
  };
  return policy.help.replace(/\{\{(\w+)\}\}/g, (_, key: string) => values[key]!);
}
let json = false;
let data: unknown = null;
let syncAge: number | null | undefined;
type Next = { cmd: string; why: string };
function emit(code: number, next: Next, problems: unknown[] = [], output?: string) {
  process.exitCode = code;
  if (output !== undefined) {
    process.stdout.write(output);
    return;
  }
  if (syncAge !== undefined && data && typeof data === 'object')
    data = { ...data, sync_age_ms: syncAge };
  const age = syncAge === null ? 'unknown' : Math.floor((syncAge ?? 0) / 1000) + 's ago';
  const note =
    syncAge === null || (syncAge ?? 0) > 60_000 ? `\nLast sync: ${age}; adlc status --sync` : '';
  console.log(
    json
      ? JSON.stringify({ ok: code === 0, code, data, next, problems })
      : `${data || !problems.length ? human(data) : (problems[0] as { id: string }).id}${note}\nNEXT: ${next.cmd}  # ${next.why}`,
  );
}
function requireHuman({ name, humanOnly }: { name: string; humanOnly?: boolean }, key: string) {
  const cmd = key ? `adlc next ${key}` : 'adlc status';
  if (humanOnly && isAgent()) throw refusal(`${name}.human` as ProblemId, cmd);
}
async function main() {
  const argv = process.argv.slice(2);
  const discovery = parseArgs({
    args: argv,
    options: Object.assign({}, globals, ...definitions.map((c) => c.args)),
    strict: false,
    allowPositionals: true,
  });
  json = !!discovery.values.json;
  const command = commands.get(discovery.positionals[0] ?? '');
  const {
    values: v,
    positionals: [, arg, ...rest],
  } = parseArgs({ args: argv, options: { ...globals, ...command?.args }, allowPositionals: true });
  if (v.version || v.help) {
    data = v.version ? pkg.version : command ? help(command).trim() : usage;
    if (json) emit(0, { cmd: 'adlc status', why: 'Inspect tickets' });
    else console.log(data);
    return;
  }
  refuse(command, 'usage.command', 'adlc status');
  refuse(
    command.positionals === 'many' || rest.length === (command.positionals ?? 0),
    'usage.args',
    'adlc status',
    'Unexpected positional arguments',
  );
  const cwd = resolve(typeof v.C === 'string' ? v.C : '.');
  if (command.bootstrap) {
    const key = command.key === 'required' || (arg && command.key) ? parseKey(arg) : (arg ?? '');
    requireHuman(command, key);
    const result = await command.bootstrap({ cwd, key, arg, rest, values: v });
    data = result.data;
    emit(result.code ?? 0, result.next, [], result.output);
    return;
  }
  const { loadSession } = await import('./session.js');
  const git = await repository(cwd);
  const readOnly =
    command.name === 'next' ||
    (command.name === 'status' && !('sync' in v && v.sync)) ||
    (command.name === 'ticket' && ['list', 'show'].includes(arg ?? ''));
  const { config, stale } = await loadConfig(git, pkg.version, pkg.name, !readOnly);
  await snapshot(git, config.tracker.branch);
  let key = [arg, ...rest][command.keyPosition ?? 0] ?? '';
  if (!key && command.key === 'cwd')
    key = (await git.exec(['branch', '--show-current'])).match(/^adlc\/(t-[1-9]\d*)$/)?.[1] ?? '';
  if (command.key === 'required' || (key && command.key)) key = parseKey(key);
  requireHuman(command, key);
  if (!readOnly) await (await import('./approval.js')).checkSigning(git, config, true);
  for (const guard of land?.beforeCommands ?? [])
    await guard({ git, config, key, command: command.name, values: v });
  let doc: Document | undefined;
  if (key && command.session) {
    const ref = `adlc/${key}`;
    if (command.session !== 'optional' || (await git.tip(ref)) || (await git.tip(`origin/${ref}`)))
      doc = readOnly
        ? await loadSession(git, key, `origin/${ref}`)
        : await claim!.sync(git, key, stale, command.session === 'human' || command.humanOnly);
  }
  if (doc) {
    if (!readOnly && (await tracker!.createTracker(git, config).done(key))) doc.meta.state = 'done';
    data = doc.meta;
  }
  const context = { cwd, git, config, key, stale, arg, rest, doc: doc!, values: v };
  if (readOnly) syncAge = await git.syncAge();
  let result = await command.run(context);
  const auto = doc?.meta.stage === 'verify' && doc.meta.findings.every((f) => f.status !== 'open');
  if (command.name === 'review' && !result.code && (v.advance || auto))
    result = await commands.get('advance')!.run!({ ...context, values: {} });
  if (command.name === 'env' && (result.data as { removed?: boolean })?.removed) {
    const status = await commands.get('status')!.run!({ ...context, values: {} });
    result.data = { ...(result.data as object), status: status.data };
  }
  if (command.name === 'ticket' && v.start) {
    result = await commands.get('start')!.run!({
      ...context,
      key: (result.data as { key: string }).key,
    });
    const started = result.data as { key: string; worktree: string };
    await stage!.begin(git, config, started.key, started.worktree);
  }
  data = result.data;
  emit(result.code ?? 0, result.next, [], result.output);
}
main().catch((error: unknown) => {
  const e = error as { code?: unknown; id?: string; message: string; cmd?: string; fix?: string };
  if ((error as { data?: unknown }).data !== undefined) data = (error as { data: unknown }).data;
  const code =
    typeof e.code === 'number'
      ? e.code
      : error instanceof z.ZodError ||
          e.code === 'ERR_PARSE_ARGS_UNKNOWN_OPTION' ||
          e.code === 'ERR_PARSE_ARGS_INVALID_OPTION_VALUE' ||
          (error as Error).name === 'YAMLParseError'
        ? 2
        : typeof e.code === 'string'
          ? 7
          : 1;
  const cmd = e.cmd ?? 'adlc status';
  const problem = e.id || code === 1 ? e : refusal('input.invalid', cmd, reason(error), code);
  emit(code, { cmd, why: problem.message }, [
    { id: problem.id ?? 'input.invalid', msg: problem.message, fix: problem.fix ?? cmd },
  ]);
});
