// `gh` stub: a small in-memory GitHub kept in <stubDir>/gh.json. Covers what DESIGN §9/§12 use:
// pr create/view/list/checks/merge/edit/close, issue create/list/view/edit/close/reopen, `gh api`
// for branches and protection, repo view, auth status. With `origin` set to the bare repo,
// PR heads are read live from it and `pr merge` really advances the base branch there.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { fail, mutate, realEnv, run, stdin } from './core.mjs';

const BOOL = new Set(
  'required watch squash merge rebase auto delete-branch admin draft fill yes paginate web force'.split(
    ' ',
  ),
);
const SHORT = {
  t: 'title',
  b: 'body',
  F: 'body-file',
  l: 'label',
  B: 'base',
  H: 'head',
  s: 'state',
  L: 'limit',
  d: 'delete-branch',
  q: 'jq',
  S: 'search',
  X: 'method',
};
function parse(argv) {
  const flags = {};
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') {
      pos.push(...argv.slice(i + 1));
      break;
    }
    if (!a.startsWith('-') || a === '-') {
      pos.push(a);
      continue;
    }
    let [name, value] = a.startsWith('--')
      ? a.slice(2).split(/=(.*)/s)
      : [SHORT[a.slice(1)] ?? a.slice(1)];
    value ??= BOOL.has(name) ? true : argv[++i];
    (flags[name] ??= []).push(value);
  }
  if (flags.jq) throw fail('stub gh: --jq is not simulated; read the JSON');
  return { flags, pos, one: (name) => flags[name]?.at(-1) };
}
const ok = (stdout = '') => ({ stdout: stdout && stdout + '\n', code: 0 });
const json = (value) => ok(JSON.stringify(value));
function project(value, fields) {
  const pick = (v) =>
    Object.fromEntries(
      fields.split(',').map((f) => {
        if (!(f in v)) throw fail(`Unknown JSON field: "${f}"`);
        return [f, v[f]];
      }),
    );
  return json(Array.isArray(value) ? value.map(pick) : pick(value));
}
const text = (p) => {
  const path = p.one('body-file');
  return path === undefined
    ? (p.one('body') ?? '')
    : path === '-'
      ? stdin
      : fs.readFileSync(path, 'utf8');
};
const labels = (p, name) => (p.flags[name] ?? []).flatMap((l) => l.split(','));

function github(s, argv) {
  s.repo ??= 'acme/widgets';
  s.defaultBranch ??= 'main';
  s.prs ??= [];
  s.issues ??= [];
  s.checks ??= [];
  s.next ??= 1;
  const web = `https://github.com/${s.repo}`;
  const git = (...a) =>
    execFileSync('git', ['--git-dir', s.origin, ...a], {
      encoding: 'utf8',
      env: realEnv(),
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  const tip = (branch) => {
    if (!s.origin) return null;
    try {
      return git('rev-parse', '--verify', '-q', `refs/heads/${branch}^{commit}`);
    } catch {
      return null;
    }
  };
  // An open PR follows its branch, as on GitHub; a merged or closed one keeps its last head.
  const live = (pr) => ({
    isCrossRepository: false,
    ...pr,
    ...(pr.state === 'OPEN' ? { headRefOid: tip(pr.headRefName) ?? pr.headRefOid } : {}),
  });
  const number = (ref) => Number(/(\d+)$/.exec(ref ?? '')?.[1]);
  function findPr(ref) {
    ref ??= execFileSync('git', ['branch', '--show-current'], {
      encoding: 'utf8',
      env: realEnv(),
    }).trim();
    const pr = /^\d+$|^https:/.test(ref)
      ? s.prs.find((p) => p.number === number(ref))
      : (s.prs.findLast((p) => p.headRefName === ref && p.state === 'OPEN') ??
        s.prs.findLast((p) => p.headRefName === ref));
    if (!pr) throw fail(`no pull requests found for branch "${ref}"`);
    return pr;
  }
  function findIssue(ref) {
    const issue = s.issues.find((i) => i.number === number(ref));
    if (!issue)
      throw fail(
        `GraphQL: Could not resolve to an Issue with the number of ${ref}. (repository.issue)`,
      );
    return issue;
  }

  const [group, verb, ...rest] = argv;
  const p = parse(rest);
  if (group === '--version' || group === 'version') return ok('gh version 2.98.0 (stub)');
  if (group === 'auth' && verb === 'status')
    return ok('github.com\n  Logged in to github.com account stub (GH_TOKEN)');
  if (group === 'repo' && verb === 'view') {
    const [owner, name] = s.repo.split('/');
    const repo = {
      name,
      nameWithOwner: s.repo,
      owner: { login: owner },
      url: web,
      defaultBranchRef: { name: s.defaultBranch },
      deleteBranchOnMerge: Boolean(s.deleteBranchOnMerge),
    };
    return p.one('json') ? project(repo, p.one('json')) : ok(s.repo);
  }

  if (group === 'pr' && verb === 'create') {
    const head = p.one('head');
    const base = p.one('base') ?? s.defaultBranch;
    if (!head) throw fail('stub gh: pr create needs --head');
    const open = s.prs.find((x) => x.headRefName === head && x.state === 'OPEN');
    if (open)
      throw fail(
        `a pull request for branch "${head}" into branch "${open.baseRefName}" already exists:\n${open.url}`,
      );
    const headRefOid = tip(head);
    if (s.origin && !headRefOid)
      throw fail("GraphQL: Head sha can't be blank, Head ref must be a branch (createPullRequest)");
    const n = s.next++;
    s.prs.push({
      number: n,
      state: 'OPEN',
      title: p.one('title') ?? '',
      body: text(p),
      baseRefName: base,
      headRefName: head,
      headRefOid,
      isDraft: Boolean(p.one('draft')),
      labels: labels(p, 'label').map((name) => ({ name })),
      url: `${web}/pull/${n}`,
      mergedAt: null,
      mergeCommit: null,
    });
    return ok(`${web}/pull/${n}`);
  }
  if (group === 'pr' && verb === 'view') {
    const pr = live(findPr(p.pos[0]));
    return p.one('json')
      ? project(pr, p.one('json'))
      : ok(`${pr.title} #${pr.number}\n${pr.state}\n${pr.url}`);
  }
  if (group === 'pr' && verb === 'list') {
    const state = (p.one('state') ?? 'open').toUpperCase();
    const head = p.one('head');
    const rows = s.prs
      .filter((x) => (state === 'ALL' || x.state === state) && (!head || x.headRefName === head))
      .map(live);
    return p.one('json')
      ? project(rows, p.one('json'))
      : ok(rows.map((x) => `${x.number}\t${x.title}\t${x.headRefName}\t${x.state}`).join('\n'));
  }
  if (group === 'pr' && verb === 'checks') {
    const pr = live(findPr(p.pos[0]));
    // A check with a `sha` reported on that head only: CI on an older head is not this head's.
    const rows = s.checks.filter(
      (c) => (!p.one('required') || c.required !== false) && (!c.sha || c.sha === pr.headRefOid),
    );
    if (!rows.length)
      throw fail(
        `no ${p.one('required') ? 'required ' : ''}checks reported on the '${pr.headRefName}' branch`,
      );
    const state = { pass: 'SUCCESS', fail: 'FAILURE', pending: 'PENDING', cancel: 'CANCELLED' };
    if (p.one('json'))
      return project(
        rows.map((c) => ({
          name: c.name,
          bucket: c.bucket,
          state: state[c.bucket],
          link: `${web}/actions/runs/${c.run ?? 1}/job/1`,
        })),
        p.one('json'),
      );
    // Exit codes as gh: 0 all passed, 1 any failed, 8 still pending.
    return {
      stdout: rows.map((c) => `${c.name}\t${c.bucket}\t0\t${web}/actions\t\n`).join(''),
      code: rows.some((c) => c.bucket === 'fail')
        ? 1
        : rows.some((c) => c.bucket === 'pending')
          ? 8
          : 0,
    };
  }
  if (group === 'pr' && verb === 'merge') {
    const pr = findPr(p.pos[0]);
    if (pr.state === 'MERGED')
      return ok(`! Pull request ${s.repo}#${pr.number} was already merged`);
    if (pr.state !== 'OPEN') throw fail(`Pull request ${s.repo}#${pr.number} is closed`);
    const method = ['squash', 'merge', 'rebase'].find((m) => p.one(m));
    if (!method)
      throw fail('--merge, --rebase, or --squash required when not running interactively');
    const head = live(pr).headRefOid;
    const want = p.one('match-head-commit');
    if (want && want !== head)
      throw fail(
        'GraphQL: Head branch was modified. Review and try the merge again. (mergePullRequest)',
      );
    if (s.origin) {
      const base = tip(pr.baseRefName);
      let tree;
      try {
        tree = git('merge-tree', '--write-tree', base, head).split('\n')[0];
      } catch {
        throw fail(`Pull request ${s.repo}#${pr.number} is not mergeable: conflicts with the base`);
      }
      const who = ['-c', 'user.name=gh-stub', '-c', 'user.email=gh-stub@example.invalid'];
      const parents = method === 'merge' ? ['-p', base, '-p', head] : ['-p', base];
      const message = `${pr.title} (#${pr.number})`;
      const commit = git(...who, 'commit-tree', tree, ...parents, '-m', message);
      git('update-ref', `refs/heads/${pr.baseRefName}`, commit, base);
      pr.mergeCommit = { oid: commit };
      if (p.one('delete-branch')) git('update-ref', '-d', `refs/heads/${pr.headRefName}`);
    }
    Object.assign(pr, { state: 'MERGED', headRefOid: head, mergedAt: new Date().toISOString() });
    return ok(`Merged pull request ${s.repo}#${pr.number} (${pr.title})`);
  }
  if (group === 'pr' && verb === 'edit') {
    const pr = findPr(p.pos[0]);
    if (p.one('base')) pr.baseRefName = p.one('base');
    return ok(pr.url);
  }
  if (group === 'pr' && verb === 'close') {
    const pr = findPr(p.pos[0]);
    if (pr.state === 'OPEN')
      Object.assign(pr, { headRefOid: live(pr).headRefOid, state: 'CLOSED' });
    return ok(`Closed pull request ${s.repo}#${pr.number} (${pr.title})`);
  }

  if (group === 'issue' && verb === 'create') {
    const n = s.next++;
    s.issues.push({
      number: n,
      state: 'OPEN',
      title: p.one('title') ?? '',
      body: text(p),
      labels: labels(p, 'label').map((name) => ({ name })),
      url: `${web}/issues/${n}`,
      createdAt: new Date().toISOString(),
    });
    return ok(`${web}/issues/${n}`);
  }
  if (group === 'issue' && verb === 'list') {
    const state = (p.one('state') ?? 'open').toUpperCase();
    const want = labels(p, 'label');
    // Search: every bare word or "quoted phrase" must occur; qualifiers (in:body) are ignored.
    const terms = ((p.one('search') ?? '').match(/"[^"]*"|\S+/g) ?? [])
      .filter((t) => !/^[a-z-]+:/.test(t))
      .map((t) => t.replaceAll('"', '').toLowerCase());
    const rows = s.issues
      .filter(
        (i) =>
          (state === 'ALL' || i.state === state) &&
          want.every((l) => i.labels.some((x) => x.name === l)) &&
          terms.every((t) => `${i.title}\n${i.body}`.toLowerCase().includes(t)),
      )
      .toReversed()
      .slice(0, Number(p.one('limit') ?? 30)); // gh's default page is 30, newest first
    return p.one('json')
      ? project(rows, p.one('json'))
      : ok(rows.map((i) => `${i.number}\t${i.state}\t${i.title}`).join('\n'));
  }
  if (group === 'issue' && verb === 'view') {
    const issue = findIssue(p.pos[0]);
    return p.one('json')
      ? project(issue, p.one('json'))
      : ok(`${issue.title} #${issue.number}\n${issue.state}\n\n${issue.body}`);
  }
  if (group === 'issue' && verb === 'edit') {
    const issue = findIssue(p.pos[0]);
    if (p.one('title') !== undefined) issue.title = p.one('title');
    if (p.one('body') !== undefined || p.one('body-file') !== undefined) issue.body = text(p);
    const drop = labels(p, 'remove-label');
    const names = issue.labels.map((l) => l.name).filter((l) => !drop.includes(l));
    issue.labels = [...new Set([...names, ...labels(p, 'add-label')])].map((name) => ({ name }));
    return ok(issue.url);
  }
  if (group === 'issue' && (verb === 'close' || verb === 'reopen')) {
    const issue = findIssue(p.pos[0]);
    issue.state = verb === 'close' ? 'CLOSED' : 'OPEN';
    return ok(`${verb === 'close' ? 'Closed' : 'Reopened'} issue ${s.repo}#${issue.number}`);
  }

  if (group === 'label' && verb === 'create') return ok();

  if (group === 'api') {
    const q = parse([verb, ...rest]);
    if ((q.one('method') ?? 'GET').toUpperCase() !== 'GET') return undefined;
    const path = q.pos[0].replace(/^\//, '').replace(/\{owner\}\/\{repo\}|:owner\/:repo/, s.repo);
    const missing = (message) =>
      fail(
        `gh: ${message} (HTTP 404)`,
        1,
        JSON.stringify({
          message,
          documentation_url: 'https://docs.github.com/rest',
          status: '404',
        }),
      );
    if (s.api && path in s.api) return json(s.api[path]);
    if (path === `repos/${s.repo}`) return json({ id: 123 });
    const m =
      /^repos\/([^/]+\/[^/]+)\/branches\/(.+?)(\/protection(\/required_status_checks)?)?$/.exec(
        path,
      );
    if (!m || m[1] !== s.repo) throw missing('Not Found');
    const rule = m[2] === s.defaultBranch ? (s.protection ?? null) : null;
    const required = rule?.required_status_checks ?? null;
    if (m[4]) {
      if (!required) throw missing('Required status checks not enabled');
      return json(required);
    }
    if (m[3]) {
      if (!rule) throw missing('Branch not protected');
      return json(rule);
    }
    if (s.origin && !tip(m[2])) throw missing('Branch not found');
    const contexts = required?.contexts ?? [];
    return json({
      name: m[2],
      commit: { sha: tip(m[2]) },
      protected: Boolean(rule),
      protection: {
        enabled: Boolean(rule),
        required_status_checks: {
          enforcement_level: required ? 'non_admins' : 'off',
          contexts,
          checks: contexts.map((context) => ({ context, app_id: null })),
        },
      },
    });
  }
  return undefined;
}

// A refusal (throw) or an unhandled call saves nothing: only a successful built-in commits.
await run((argv) =>
  mutate((state) => {
    const draft = structuredClone(state);
    const out = github(draft, argv);
    if (out) Object.assign(state, draft);
    return out;
  }),
);
