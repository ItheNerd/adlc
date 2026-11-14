import { z } from 'zod';
import { parse } from 'yaml';
import { basename, resolve } from 'node:path';
import { snapshot, type Git } from './git.js';
import { humanGates, literalGlobs, refuse, refusal, sizeSchema } from './contracts.js';
import { stages, within } from './contracts.js';
import approvalPolicy from '../templates/approval.json' with { type: 'json' };

const strings = z.array(z.string());
const argv = z.array(z.string().min(1));
const effort = z.enum(['low', 'medium', 'high', 'xhigh', 'max']);
const role = z
  .strictObject({
    models: strings.min(1),
    effort,
    escalate: z.array(z.strictObject({ model: z.string(), effort })).default([]),
    start: z.partialRecord(sizeSchema, z.number().int().nonnegative()).default({}),
    attest: z.enum(['hook', 'self']).optional(),
  })
  .refine(
    (r) =>
      r.escalate.every((e) => r.models.includes(e.model)) &&
      Object.values(r.start).every((n) => n <= r.escalate.length),
    'Escalation model outside allowlist, or a start rung past the last escalate entry',
  );
const check = z.strictObject({
  run: argv.min(1),
  timeout: z.number().positive().default(600),
  env: z.literal('ready').optional(),
  machines: strings.default([]),
});
const relative = z
  .string()
  .regex(/^(?![/\\]|[A-Za-z]:)(?!.*(\.\.|\\)).+$/, 'Repository-relative path');
const line = z.string().regex(/^[^\p{Cc}\p{Cf}]{1,80}$/u, 'One line of 1 to 80 characters');
const protectedCommand = z.string().check(z.minLength(2), z.maxLength(200), z.regex(/[^*\s]/));
const unique = (values: unknown[]) => new Set(values).size === values.length;
const some = <T extends z.ZodType>(item: T) =>
  z.optional(z.array(item).min(1).refine(unique, 'Duplicate value'));
const axis = z.string().regex(/^[a-z][a-z0-9-]{0,23}$/);
const guide = z
  .strictObject({
    summary: line,
    use: z.optional(line),
    when: z.strictObject({
      labels: some(z.string().min(1)),
      paths: some(z.string()),
      stages: some(z.enum(stages)),
      roles: some(z.enum(['orchestrator', 'intake', 'triage', 'explorer', 'builder', 'reviewer'])),
    }),
    skill: z.optional(z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/)),
    file: z.optional(relative),
  })
  .refine((g) => !g.skill !== !g.file, 'A guide names exactly one of skill or file')
  .refine(
    (g) => Object.keys(g.when).length && literalGlobs(g.when.paths ?? []),
    '`when` needs a key, and each path a literal segment',
  );
const machine = z.strictObject({
  labels: strings,
  ssh: z.string().optional(),
  path: z.string().optional(),
  agent: argv.optional(),
});
const configObject = z.strictObject({
  version: z.literal(1),
  requires: z
    .string()
    .regex(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/),
  tracker: z.strictObject({
    kind: z.string().min(1), // any registered adapter: src/tracker/index.ts refuses the rest
    branch: z
      .string()
      .regex(/^[a-zA-Z0-9/_-]+$/)
      .default('adlc/tickets'),
    repo: z.string().optional(),
  }),
  slots: z
    .record(
      z.enum(['intake', 'verify-ui', 'triage', ...stages.slice(0, 5), 'debug', 'review']),
      z.string().default('builtin'),
    )
    .prefault({}),
  intake: z.strictObject({ sources: strings }).default({ sources: [] }),
  notify: z.strictObject({ on_wait: argv.default([]) }).prefault({}),
  protect: z.strictObject({
    paths: strings,
    main_checkout: z.boolean(),
    commands: z.array(protectedCommand).max(32).default([]),
  }),
  plan: z.strictObject({ tasks: relative, validate: argv }),
  review: z
    .strictObject({ axes: some(axis).unwrap().max(12) })
    .default({ axes: ['spec', 'standards', 'architecture', 'simplicity', 'security'] }),
  guides: z
    .record(z.string().regex(/^[a-z][a-z0-9-]{0,31}$/), guide)
    .refine((guides) => Object.keys(guides).length <= 16, 'At most 16 guides')
    .default({}),
  roles: z.strictObject({ explorer: role, builder: role, reviewer: role }),
  approval_repository: z.string().default(''),
  human: z
    .strictObject({
      gates: z.array(humanGates).default(['merge']),
      key: z.string().min(1).optional(),
      unsigned: z.boolean().default(false),
    })
    .prefault({}),
  risk: z
    .record(
      z.string(),
      z.strictObject({ paths: strings, human: z.array(z.enum(['verify', 'merge'])) }),
    )
    .default({}),
  rounds: z.strictObject({ cap: z.number().int().nonnegative() }),
  concurrency: z.strictObject({
    max_live_sessions: z.number().int().positive(),
    gate: argv.default([]),
  }),
  admission: z
    .strictObject({ solo_labels: strings.default(['migration', 'upgrade', 'refactor']) })
    .prefault({}),
  env: z.strictObject({
    root: z.string(),
    required: z.array(z.string().regex(/^[A-Z][A-Z0-9_]*$/)).default([]),
    include: z.string().default('.worktreeinclude'),
    disposable: strings.default([]),
    hooks: z
      .strictObject({ create: argv, ready: argv, stop: argv })
      .default({ create: [], ready: [], stop: [] }),
  }),
  machines: z.record(z.string(), machine).default({}),
  verify: z.strictObject({
    checks: z.record(z.string().regex(/^[a-zA-Z0-9_-]+$/), check),
    profiles: z.record(z.string(), strings),
    rules: z.array(z.strictObject({ paths: strings, profile: z.string() })),
    fallback: z.string().optional(),
    on_edit: z.array(z.strictObject({ paths: strings, run: argv.min(1) })).default([]),
  }),
  land: z.strictObject({
    method: z.enum(['squash', 'merge', 'rebase']),
    ci: z.union([z.literal('required'), strings]),
    archive: argv,
  }),
});
export const configSchema = configObject.catchall(z.unknown()).superRefine((c, ctx) => {
  const bad = (message: string) => ctx.addIssue({ code: 'custom', message });
  for (const key of Object.keys(c))
    if (!Object.hasOwn(configObject.shape, key) && !key.startsWith('x-'))
      bad(`Unknown key: ${key}`);
  if (!literalGlobs(c.protect.paths)) bad('Protected paths need a literal segment');
  if (!c.human.unsigned && c.land.method === 'rebase')
    bad('Signed approvals require squash or merge');
  for (const names of Object.values(c.verify.profiles))
    if (names.some((n) => !c.verify.checks[n])) bad('Profile names unknown check');
  if (c.verify.fallback && !c.verify.profiles[c.verify.fallback]) bad('Unknown fallback');
  if (c.verify.rules.some((r) => !c.verify.profiles[r.profile])) bad('Rule names unknown profile');
  const templates = ['key', 'repo', 'base'];
  const unknownTemplate = (values: string[], known: string[]) =>
    values.some((v) => [...v.matchAll(/\{([A-Za-z_]\w*)\}/g)].some((m) => !known.includes(m[1]!)));
  const templated = [
    c.plan.tasks,
    c.env.root,
    ...c.plan.validate,
    ...c.concurrency.gate,
    ...Object.values(c.env.hooks).flat(),
    ...c.land.archive,
    ...Object.values(c.machines).flatMap((m) => m.agent ?? []),
    ...Object.values(c.verify.checks).flatMap((check) => check.run),
  ];
  if (unknownTemplate(templated, templates)) bad('Unknown template');
  if (c.verify.on_edit.some((r) => unknownTemplate(r.run, [...templates, 'file'])))
    bad('Unknown on_edit template');
  if (unknownTemplate(c.notify.on_wait, ['key', 'stage', 'reason'])) bad('Unknown notify template');
});
export type Config = z.infer<typeof configSchema>;
let warnedUnsigned = false;
export function warnUnsigned(config: Config) {
  if (config.human.unsigned && !warnedUnsigned) {
    process.stderr.write(`WARNING: ${approvalPolicy.unsigned}\n`);
    warnedUnsigned = true;
  }
  return config;
}
export function template(value: string, key: string, root: string, base = '') {
  return value.replace(
    /\{(key|repo|base)\}/g,
    (_, name: string) => ({ key, repo: basename(root), base })[name]!,
  );
}
export const command = (argv: string[], key: string, root: string, base = '') =>
  argv.map((a) => template(a, key, root, base)) as [string, ...string[]];
export async function loadConfig(git: Git, version: string, packageName: string, refresh = true) {
  const stale = refresh && !(await git.fetch());
  await snapshot(git, 'adlc/tickets');
  const text = await git.show(`origin/${git.branch}`, 'adlc.yaml');
  if (!text) throw refusal('config.missing', 'git push origin HEAD');
  const raw = parse(text),
    required = configSchema.shape.requires.parse(raw?.requires);
  if (required !== version)
    throw refusal('version.mismatch', `npm i -g ${packageName}@${required}`, required);
  return { config: warnUnsigned(configSchema.parse(raw)), stale };
}
export function worktreePath(config: Config, key: string, root: string) {
  const path = resolve(root, template(config.env.root, key, root));
  refuse(!within(root, path), 'config.env-root', 'git diff -- adlc.yaml');
  return path;
}

export const slotFor = (stage: (typeof stages)[number]) =>
  stage === 'verify' || stage === 'land' ? 'review' : stage;
