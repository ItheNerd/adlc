#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { resolve } from 'node:path';
import { z } from 'zod';
import pkg from '../package.json' with { type: 'json' };
import { repository, snapshot } from './git.js';
import { loadConfig } from './config.js';
import { parseKey, requireThat, human, type Command } from './contracts.js';
import type { Git } from './git.js';
import type { Config } from './config.js';
import type { Document } from './session.js';
import { commands as trackerCommands } from './tracker/index.js';
import { commands as claimCommands, sync } from './claim.js';
import { commands as stageCommands } from './stages.js';
import { commands as proofCommands } from './proof.js';
import { commands as statusCommands } from './status.js';
import * as review from './review.js';
import * as land from './land.js';
import { commands as envCommands } from './env.js';
import { commands as hostCommands } from './host.js';
import { commands as setupCommands } from './setup.js';

const definitions: Command<Git, Config, Document>[] = [
  ...trackerCommands,
  ...claimCommands,
  ...proofCommands,
  ...statusCommands({ ...review.gates, ...land.gates }),
  ...stageCommands({
    gates: { ...review.gates, ...land.gates },
    approvals: [...review.approvals, ...land.approvals],
    args: review.approveArgs,
    leave: land.leave,
  }),
  ...review.commands,
  ...land.commands,
  ...envCommands,
  ...hostCommands,
  ...setupCommands(land.doctorChecks),
].sort((a, b) => a.name.localeCompare(b.name));
const commands = new Map(definitions.map((c) => [c.name, c]));
const globals = {
  json: { type: 'boolean' },
  C: { type: 'string' },
  help: { type: 'boolean' },
  version: { type: 'boolean' },
} as const;
const usage =
  'Usage: adlc <command> [--json] [-C <path>]\n\n  Command / arguments                                            Purpose\n' +
  definitions
    .map(
      (c) =>
        `  ${`${c.name} ${c.synopsis}`.padEnd(100)} ${c.humanOnly ? 'Human-only. ' : ''}${c.purpose}`,
    )
    .join('\n');
let json = false;
let data: unknown = null;
function emit(code: number, next: { cmd: string; why: string }, problems: unknown[] = []) {
  console.log(
    json
      ? JSON.stringify({ ok: code === 0, code, data, next, problems })
      : `${human(data)}\nNEXT: ${next.cmd}  # ${next.why}`,
  );
  process.exitCode = code;
}
function requireHuman(command: { name: string; humanOnly?: boolean }, key: string) {
  requireThat(
    !command.humanOnly || process.env.ADLC_AGENT !== '1',
    `${command.name}.human`,
    `${command.name} is human-only`,
    key ? `adlc next ${key}` : 'adlc status',
    8,
  );
}
async function main() {
  const argv = process.argv.slice(2);
  // Discover the command without treating an option value as a command.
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
    data = v.version
      ? pkg.version
      : command?.help
        ? `${command.name} ${command.synopsis}\n${command.help}`
        : usage;
    if (json) emit(0, { cmd: 'adlc status', why: 'Inspect tickets' });
    else console.log(data);
    return;
  }
  requireThat(command, 'usage.command', 'Choose a supported command', 'adlc status', 2);
  requireThat(
    command.positionals === 'many' || rest.length === (command.positionals ?? 0),
    'usage.args',
    'Unexpected positional arguments',
    'adlc status',
    2,
  );
  const cwd = resolve(typeof v.C === 'string' ? v.C : '.');
  if (command.bootstrap) {
    const key = command.key === 'required' || (arg && command.key) ? parseKey(arg) : (arg ?? '');
    requireHuman(command, key);
    const result = await command.bootstrap({ cwd, key, arg, rest, values: v });
    if (result.output !== undefined) {
      process.stdout.write(result.output);
      process.exitCode = result.code ?? 0;
      return;
    }
    data = result.data;
    emit(result.code ?? 0, result.next);
    return;
  }
  const git = await repository(cwd);
  const { config, stale } = await loadConfig(git, pkg.version, pkg.name);
  await snapshot(git, config.tracker.branch);
  let key = [arg, ...rest][command.keyPosition ?? 0] ?? '';
  if (!key && command.key === 'cwd')
    key = (await git.exec(['branch', '--show-current'])).match(/^adlc\/(t-[1-9]\d*)$/)?.[1] ?? '';
  if (command.key === 'required' || (key && command.key)) key = parseKey(key);
  requireHuman(command, key);
  for (const guard of land.beforeCommands)
    await guard({ git, config, key, command: command.name, values: v });
  let doc: Document | undefined;
  if (
    key &&
    command.session &&
    (command.session !== 'optional' ||
      (await git.tip(`adlc/${key}`)) ||
      (await git.tip(`origin/adlc/${key}`)))
  )
    doc = await sync(git, key, stale, command.session === 'human');
  if (doc) data = doc.meta;
  const result = await command.run({
    cwd,
    git,
    config,
    key,
    stale,
    arg,
    rest,
    doc: doc!,
    values: v,
  });
  data = result.data;
  emit(result.code ?? 0, result.next);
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
  emit(code, { cmd, why: e.message }, [
    { id: e.id ?? 'input.invalid', msg: e.message, fix: e.fix ?? cmd },
  ]);
});
