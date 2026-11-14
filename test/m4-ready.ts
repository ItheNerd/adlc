import { attest } from './m3fix-attestation.js';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { readSession, serialize, type Document } from '../src/session.js';
import { reviewInput } from '../src/review.js';
import type { z } from 'zod';
import { packedCli } from './helpers/cli.js';
import { built, repo, toStage, type Repo } from './helpers/repo.js';
import { exec, installStubs, launcher, pathKey } from './helpers/stubs.js';
import { terminalArgs } from './helpers/terminal.js';

/** Branch protection and CI as a repository ready to land has them. */
export const green = {
  api: {
    'repos/acme/widgets/rules/branches/main': [
      {
        type: 'workflows',
        ruleset_id: 69,
        parameters: {
          workflows: [
            { path: '.github/workflows/adlc.yml', repository_id: 123, ref: 'refs/heads/main' },
          ],
        },
      },
    ],
    'repos/acme/widgets/rulesets/69': { enforcement: 'active', bypass_actors: [] },
  },
  protection: {
    required_status_checks: { strict: true, contexts: ['adlc', 'ci'] },
    enforce_admins: { enabled: true },
    required_pull_request_reviews: {
      bypass_pull_request_allowances: { users: [], teams: [], apps: [] },
    },
  },
  checks: [
    { name: 'ci', bucket: 'pass' },
    { name: 'adlc', bucket: 'pass' },
  ],
};
type Options = {
  base?: (r: Repo) => Promise<void>;
  prepare?: (r: Repo, at: string) => Promise<void>;
  /** Edits the adlc.yaml on main; the session is rebased onto it with plain git. */
  // oxlint-disable-next-line typescript/no-explicit-any
  config?: (config: any) => void;
  /** Work committed in the session worktree before the proof. */
  before?: (r: Repo, at: string) => Promise<unknown>;
  brief?: string;
  review?: z.input<typeof reviewInput>;
  /** The shipped witness workflow is on main, under `protect.paths`: what an agent merge needs. */
  witness?: boolean;
  /** Intentional post-verify mutations for negative fixtures and PR rendering cases. */
  session?: (doc: Document, head: string) => void;
};
const slash = (path: string) => path.replaceAll('\\', '/');

/** Rewrites the session file with plain git, as the CLI never would: `message` is the commit's. */
export async function rewrite(r: Repo, at: string, message: string, change: (d: Document) => void) {
  const path = join(at, '.adlc/sessions/t-1.md'),
    doc = readSession(await readFile(path, 'utf8'));
  change(doc);
  await writeFile(path, serialize(doc.meta, doc.body));
  await r.git(['commit', '-qam', message], at);
  await r.git(['push', '-q', 'origin', 'HEAD'], at);
}

/**
 * Ticket t-1 at the land stage with gh, openspec, ssh and claude stubbed on PATH. The CLI takes
 * it through build, independent review and the real verify gate.
 */
export async function ready(o: Options = {}) {
  // Snapshots: `build` when something changes before the proof, `verify` when only the review
  // differs, else `land`. The steps after the chosen snapshot run through the CLI.
  const from =
    o.config || o.witness || o.brief || o.before ? 'build' : o.review ? 'verify' : 'land';
  const r = await repo(),
    at = await toStage(r, from),
    bin = await packedCli(),
    stubs = await installStubs(join(r.dir, 'stubs'));
  // As in world(): the generated host hooks call `adlc` from PATH, and doctor checks it (ADR 0027).
  await launcher(stubs.bin, 'adlc', [process.execPath.replaceAll('\\', '/'), bin]);
  if (o.config || o.witness || o.base) {
    // The snapshot's session started from the old base: merge the new config in and start there.
    const config = parse(await readFile(join(r.cwd, 'adlc.yaml'), 'utf8'));
    o.config?.(config);
    if (o.witness) {
      config.protect.paths = [...config.protect.paths, '.github/workflows/**'];
      await mkdir(join(r.cwd, '.github/workflows'), { recursive: true });
      const flow = await readFile('templates/ci.yml', 'utf8');
      await writeFile(join(r.cwd, '.github/workflows/adlc.yml'), flow);
    }
    await o.base?.(r);
    await writeFile(join(r.cwd, 'adlc.yaml'), stringify(config));
    await r.commit(r.cwd, 'config');
    await r.git(['fetch', '-q', 'origin'], at);
    await r.git(['merge', '-q', '--no-edit', 'origin/main'], at);
    const base = await r.git(['rev-parse', 'origin/main'], at);
    await rewrite(r, at, 'test: start from the new base', (doc) => {
      doc.meta.base.sha = base;
    });
  }
  await o.prepare?.(r, at);
  if (o.brief) {
    for (const [result, code] of [
      [
        await r.run(
          ['regress', 't-1', 'office-hours', '--kind', 'material', '--reason', 'UI requirement'],
          at,
        ),
        0,
      ],
      [await r.submit('t-1', { brief: o.brief }, at), 4],
      [await r.run(['approve', 't-1'], at), 0],
      [await r.submit('t-1', { evidence: 'E1 | App | src/app.ts:1 | verified' }, at), 0],
      [
        await r.submit('t-1', { decisions: 'D1 (fact) Q: Entry? A: App. by: agent cite: E1' }, at),
        0,
      ],
      [await r.submit('t-1', { scope: ['src/**', 'test/**'] }, at), 0],
    ] as const)
      if (result.code !== code) throw new Error(JSON.stringify(result));
  }
  await o.before?.(r, at);
  if (from === 'build')
    for (const result of [await built(r, at), await r.run(['advance', 't-1'], at)])
      if (!result.ok) throw new Error(JSON.stringify(result));
  if (from !== 'land') {
    const input = join(r.dir, 'review.yaml');
    await writeFile(
      input,
      stringify({ findings: [], ac_confirmed: [{ ac: 'AC1', cite: 'src/app.ts:1' }], ...o.review }),
    );
    for (const result of [
      await r.run(
        ['review', 't-1', '--stage', 'code', '--attest', await attest(at), '--input', input],
        at,
      ),
    ])
      if (!result.ok) throw new Error(JSON.stringify(result));
  }
  const head = (await r.session(at)).meta.review!.sha;
  if (o.session) await rewrite(r, at, 'test: post-verify fixture', (doc) => o.session!(doc, head));
  type Run = { at?: string; env?: NodeJS.ProcessEnv; input?: string };
  return {
    r,
    at,
    stubs,
    head,
    /** The published session tip once the stage is land. */
    tip: await r.git(['rev-parse', 'HEAD'], at),
    /** The CLI with the stubs first on PATH; returns the JSON envelope. */
    async run(args: string[], { at: cwd = at, env, input }: Run = {}) {
      const all = { ADLC_AGENT: '0', [pathKey]: stubs.path(), ...env };
      const result = await exec(
        [process.execPath, ...terminalArgs(args, env), bin, ...args, '--json'],
        {
          cwd,
          env: all,
          input,
        },
      );
      try {
        return JSON.parse(result.stdout);
      } catch {
        throw new Error(result.stdout + result.stderr);
      }
    },
    /** Merge `state` into the stubbed GitHub (PRs and issues made so far are kept). */
    async github(state: Record<string, unknown>) {
      const base = { origin: slash(r.bare), repo: 'acme/widgets', defaultBranch: 'main' };
      await stubs.script('gh', { ...base, ...(await stubs.read('gh')), rules: [], ...state });
    },
    gh: async () => (await stubs.calls('gh')).map((call) => call.argv),
    /** Tip of a branch on origin. */
    origin: (branch: string) => r.git(['rev-parse', `refs/heads/${branch}`], r.bare),
    session: () => r.session(at),
  };
}
export type Ready = Awaited<ReturnType<typeof ready>>;
