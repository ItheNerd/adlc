import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { readSession, serialize, type Document } from '../src/session.js';
import { packedCli } from './helpers/cli.js';
import { built, repo, toStage, type Repo } from './helpers/repo.js';
import { exec, installStubs, pathKey } from './helpers/stubs.js';

/** Branch protection and CI as a repository ready to land has them. */
export const green = {
  protection: { required_status_checks: { strict: true, contexts: ['ci'] } },
  checks: [{ name: 'ci', bucket: 'pass' }],
};
type Options = {
  /** Edits the adlc.yaml on main; the session is rebased onto it with plain git. */
  // oxlint-disable-next-line typescript/no-explicit-any
  config?: (config: any) => void;
  /** Work committed in the session worktree before the proof. */
  before?: (r: Repo, at: string) => Promise<unknown>;
  /** More session state for the commit that records the verify gate; `head` is the verified HEAD. */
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
 * it through the build gate. M3 owns the verify gate, so its record (and the move to land) is
 * committed here with plain git: after M3 merges, replace that commit with `adlc review` and
 * `adlc advance`.
 */
export async function ready(o: Options = {}) {
  const r = await repo(),
    at = await toStage(r, 'build'),
    bin = await packedCli(),
    stubs = await installStubs(join(r.dir, 'stubs'));
  if (o.config) {
    // The snapshot's session started from the old base: merge the new config in and start there.
    const config = parse(await readFile(join(r.cwd, 'adlc.yaml'), 'utf8'));
    o.config(config);
    await writeFile(join(r.cwd, 'adlc.yaml'), stringify(config));
    await r.commit(r.cwd, 'config');
    await r.git(['fetch', '-q', 'origin'], at);
    await r.git(['merge', '-q', '--no-edit', 'origin/main'], at);
    const base = await r.git(['rev-parse', 'origin/main'], at);
    await rewrite(r, at, 'test: start from the new base', (doc) => {
      doc.meta.base.sha = base;
    });
  }
  await o.before?.(r, at);
  for (const result of [await built(r, at), await r.run(['advance', 't-1'], at)])
    if (!result.ok) throw new Error(JSON.stringify(result));
  const head = await r.git(['rev-parse', 'HEAD'], at);
  await rewrite(r, at, 'test: verify gate\n\nAdlc-By: human', (doc) => {
    doc.meta.stage = 'land';
    doc.meta.gates.verify = {
      at: doc.meta.claim.at,
      sha: head,
      by: 'cli',
      skill: 'builtin@00000000',
    };
    o.session?.(doc, head);
  });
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
      const result = await exec([process.execPath, bin, ...args, '--json'], {
        cwd,
        env: all,
        input,
      });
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
