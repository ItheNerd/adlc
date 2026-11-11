#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { resolve } from 'node:path';
import { z } from 'zod';
import pkg from '../package.json' with { type: 'json' };
import { repository } from './git.js';
import { loadConfig } from './config.js';
import { keySchema, requireThat, commands, options, usage, human } from './contracts.js';
import { MarkdownTracker } from './tracker/markdown.js';
import { start, sync, snapshot } from './claim.js';
import { advance, approve, integrity, next, regress, waitForHuman } from './stages.js';
import { readInput as text } from './session.js';
import { runProof } from './proof.js';
import { status, warnings, card, triage } from './status.js';

let json = false;
let data: unknown = null;
function emit(code: number, nextAction: { cmd: string; why: string }, problems: unknown[] = []) {
  console.log(
    json
      ? JSON.stringify({ ok: code === 0, code, data, next: nextAction, problems })
      : `${human(data)}\nNEXT: ${nextAction.cmd}  # ${nextAction.why}`,
  );
  process.exitCode = code;
}
async function main() {
  // --human is boolean only on status; start takes the named gate list.
  const argv = process.argv.slice(2),
    statusHuman = argv.includes('status') && argv.includes('--human');
  const parseOptions = {
    args: statusHuman ? argv.filter((a) => a !== '--human') : argv,
    options,
    allowPositionals: true,
  };
  // Parse refusals still need the requested envelope; string values are not flags.
  json = !!parseArgs({ ...parseOptions, strict: false }).values.json;
  const { values: v, positionals: p } = parseArgs(parseOptions);
  if (v.version || v.help) {
    data = v.version ? pkg.version : usage;
    if (json) emit(0, { cmd: 'adlc status', why: 'Inspect tickets' });
    else console.log(data);
    return;
  }
  const [command, arg, ...rest] = p;
  requireThat(
    command && Object.hasOwn(commands, command),
    'usage',
    'Choose a supported M1 command',
    'adlc --help',
    2,
  );
  requireThat(
    command === 'proof' ||
      (command === 'ticket' && arg === 'new' && v.title && !rest.length) ||
      rest.length === (['ticket', 'regress'].includes(command) ? 1 : 0),
    'usage.args',
    'Unexpected positional arguments',
    'adlc --help',
    2,
  );
  const git = await repository(resolve(v.C ?? '.')),
    { config, stale } = await loadConfig(git, pkg.version, pkg.name);
  await snapshot(git, config.tracker.branch);
  requireThat(
    !stale || command !== 'ticket',
    'tracker.offline',
    'Cannot fetch tracker',
    'adlc status',
    7,
  );
  requireThat(
    config.tracker.kind === 'markdown',
    'tracker.unsupported',
    'M1 supports the markdown tracker',
    'adlc --help',
    3,
  );
  const tracker = new MarkdownTracker(git, config);
  if (command === 'ticket') {
    requireThat(
      arg === 'new' || arg === 'edit',
      'ticket.usage',
      'Expected new or edit',
      'adlc --help',
      2,
    );
    const fields: Record<string, unknown> = {};
    for (const n of ['kind', 'size', 'title'] as const) if (v[n] !== undefined) fields[n] = v[n];
    if (v.priority !== undefined) fields.priority = Number(v.priority);
    if (v['blocked-by'])
      fields.blocked_by = v['blocked-by'].flatMap((s) => s.split(',').filter(Boolean));
    if (v.labels !== undefined) fields.labels = v.labels.split(',').filter(Boolean);
    if (arg === 'new') fields.title = rest[0] ?? v.title;
    const key = await tracker.write(
      arg === 'new' ? null : keySchema.parse(rest[0]),
      fields,
      v.body === undefined ? undefined : v.body === '-' ? await text('-') : v.body,
    );
    data = { key };
    emit(0, { cmd: `adlc start ${key}`, why: 'Start sized ticket' });
    return;
  }
  if (command === 'status') {
    data = { stale, rows: await status(git, config, arg, !!v.ready, statusHuman) };
    emit(0, { cmd: 'adlc next', why: 'Choose work' });
    return;
  }
  let key: string | undefined = arg;
  if (!key && command === 'next')
    key = (await git.exec(['branch', '--show-current'])).match(/^adlc\/(t-\d+)$/)?.[1];
  if (!key && command === 'next') {
    data = { stale, rows: await status(git, config, undefined, true) };
    emit(0, { cmd: 'adlc status --ready', why: 'Choose a ready ticket' });
    return;
  }
  key = keySchema.parse(key);
  if (command === 'next' && !(await git.tip(`adlc/${key}`))) {
    const result = await triage(git, config, key, !!v.card);
    data = result.data;
    emit(0, result.next);
    return;
  }
  if (command === 'start') {
    requireThat(!stale, 'start.offline', 'Origin unavailable', `adlc start ${key}`, 7);
    const ticket = await tracker.get(key);
    data = {
      ...(await start(
        git,
        config,
        key,
        ticket,
        z.array(z.enum(['plan', 'verify'])).parse(v.human ? v.human.split(',') : []),
      )),
      warnings: await warnings(git, config, ticket, tracker),
    };
    const path = (data as { worktree: string }).worktree;
    emit(0, {
      cmd: `cd "${path}" && adlc next ${key} --card`,
      why: 'Open one chat in the session worktree',
    });
    return;
  }
  const doc = await sync(git, key, stale, command === 'approve');
  data = doc.meta;
  if (command === 'next') {
    if (!stale) await integrity(git, config, doc);
    if (v.card) data = await card(git, config, doc, v.role);
    else data = { ...doc.meta, stale };
    emit(doc.meta.wait ? 4 : 0, next(doc));
    return;
  }
  if (command === 'advance') await advance(git, config, doc, v.input);
  if (command === 'regress') await regress(git, doc, rest[0] ?? '', v.kind ?? '', v.reason ?? '');
  if (command === 'proof') {
    const result = await runProof(git, config, doc, rest);
    data = result;
    emit(result.diagnostic || result.failed ? 3 : 0, result.next);
    return;
  }
  if (command === 'wait') {
    await waitForHuman(git, doc, v.reason ?? '', v.q ?? []);
    emit(4, next(doc));
    return;
  }
  if (command === 'approve') {
    requireThat(!stale, 'approve.offline', 'Origin unavailable', `adlc approve ${key}`, 7);
    await approve(git, config, doc, v.m ?? [], !!v.no);
  }
  data = doc.meta;
  emit(doc.meta.wait ? 4 : 0, next(doc));
}
main().catch((error: unknown) => {
  const e = error as { code?: unknown; id?: string; message: string; cmd?: string; fix?: string };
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
  const cmd = e.cmd ?? 'adlc --help';
  emit(code, { cmd, why: e.message }, [
    { id: e.id ?? 'input.invalid', msg: e.message, fix: e.fix ?? cmd },
  ]);
});
