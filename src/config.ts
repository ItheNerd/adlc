import { z } from 'zod';
import { parse } from 'yaml';
import { basename, resolve } from 'node:path';
import type { Git } from './git.js';
import { Refusal, requireThat } from './contracts.js';

const strings = z.array(z.string());
const argv = z.array(z.string().min(1));
const human = z.enum(['plan', 'verify', 'merge']);
const effort = z.enum(['low', 'medium', 'high', 'xhigh', 'max']);
const role = z
  .strictObject({
    models: strings.min(1),
    effort,
    escalate: z.array(z.strictObject({ model: z.string(), effort })).default([]),
    attest: z.enum(['hook', 'self']).optional(),
  })
  .refine(
    (r) => r.escalate.every((e) => r.models.includes(e.model)),
    'Escalation model outside allowlist',
  );
const check = z.strictObject({
  run: argv.min(1),
  timeout: z.number().positive().default(600),
  env: z.literal('ready').optional(),
  machines: strings.default([]),
});
const machine = z.strictObject({
  labels: strings,
  ssh: z.string().optional(),
  path: z.string().optional(),
  agent: argv.optional(),
});
export const configSchema = z
  .strictObject({
    requires: z
      .string()
      .regex(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/),
    tracker: z.strictObject({
      kind: z.enum(['markdown', 'github']),
      branch: z
        .string()
        .regex(/^[a-zA-Z0-9/_-]+$/)
        .default('adlc/tickets'),
      repo: z.string().optional(),
    }),
    slots: z.strictObject({
      triage: z.string(),
      'office-hours': z.string(),
      gather: z.string(),
      grill: z.string(),
      plan: z.string(),
      build: z.string(),
      debug: z.string(),
      review: z.string(),
    }),
    plan: z.strictObject({ tasks: z.string().min(1), validate: argv }),
    roles: z.strictObject({ explorer: role, builder: role, reviewer: role }),
    human: z.array(human).default(['merge']),
    risk: z
      .record(
        z.string(),
        z.strictObject({ paths: strings, human: z.array(z.enum(['verify', 'merge'])) }),
      )
      .default({}),
    rounds: z.strictObject({ cap: z.number().int().nonnegative() }),
    concurrency: z.strictObject({ max_live_sessions: z.number().int().positive() }),
    env: z.strictObject({
      root: z.string(),
      include: z.string().default('.worktreeinclude'),
      disposable: strings.default([]),
      hooks: z.strictObject({ create: argv, ready: argv, stop: argv }),
    }),
    machines: z.record(z.string(), machine).default({}),
    verify: z.strictObject({
      checks: z.record(z.string().regex(/^[a-zA-Z0-9_-]+$/), check),
      profiles: z.record(z.string(), strings),
      rules: z.array(z.strictObject({ paths: strings, profile: z.string() })),
      fallback: z.string().optional(),
    }),
    land: z.strictObject({
      method: z.enum(['squash', 'merge', 'rebase']),
      ci: z.union([z.literal('required'), strings]),
      archive: argv,
    }),
    features: z.strictObject({ codex_hooks: z.boolean() }),
  })
  .superRefine((c, ctx) => {
    const bad = (message: string) => ctx.addIssue({ code: 'custom', message });
    for (const names of Object.values(c.verify.profiles))
      if (names.some((n) => !c.verify.checks[n])) bad('Profile names unknown check');
    if (c.verify.fallback && !c.verify.profiles[c.verify.fallback]) bad('Unknown fallback');
    if (c.verify.rules.some((r) => !c.verify.profiles[r.profile]))
      bad('Rule names unknown profile');
    if (
      [
        c.plan.tasks,
        c.env.root,
        ...c.plan.validate,
        ...Object.values(c.verify.checks).flatMap((check) => check.run),
      ].some((value) =>
        [...value.matchAll(/\{([A-Za-z_]\w*)\}/g)].some(
          (m) => !['key', 'repo', 'base'].includes(m[1]!),
        ),
      )
    )
      bad('Unknown template');
    if (
      c.plan.tasks.startsWith('/') ||
      c.plan.tasks.includes('..') ||
      c.plan.tasks.includes('\\') ||
      /^[A-Za-z]:/.test(c.plan.tasks)
    )
      bad('Tasks path must be repository relative');
  });
export type Config = z.infer<typeof configSchema>;
export function template(value: string, key: string, root: string, base = '') {
  return value.replace(
    /\{(key|repo|base)\}/g,
    (_, name: string) => ({ key, repo: basename(root), base })[name]!,
  );
}
export async function loadConfig(git: Git, version: string, packageName: string) {
  const stale = !(await git.fetch());
  const text = await git.show(`origin/${git.branch}`, 'adlc.yaml');
  if (!text)
    throw new Refusal(
      3,
      'config.missing',
      'origin default branch needs adlc.yaml',
      'git push origin HEAD',
    );
  const raw = parse(text),
    required = configSchema.shape.requires.parse(raw?.requires);
  if (required !== version)
    throw new Refusal(
      7,
      'version.mismatch',
      `Requires adlc ${required}`,
      `npm i -g ${packageName}@${required}`,
    );
  const config = configSchema.parse(raw);
  return { config, stale };
}
export function worktreePath(config: Config, key: string, root: string) {
  const path = resolve(root, template(config.env.root, key, root));
  requireThat(
    !(path === root || path.startsWith(root + '/') || path.startsWith(root + '\\')),
    'config.env-root',
    'env.root must resolve outside the repository; edit and publish adlc.yaml',
    'git diff -- adlc.yaml',
    2,
  );
  return path;
}
