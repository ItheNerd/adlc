import { execFileSync, spawnSync, type SpawnSyncReturns } from 'node:child_process';
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { compileFunction } from 'node:vm';
import { parse } from 'yaml';
import { expect, test } from 'vite-plus/test';
import { section } from '../src/contracts.js';

function sandbox(
  run: (
    dir: string,
    invoke: (script: string, ...args: string[]) => SpawnSyncReturns<string>,
  ) => void,
) {
  const parent = process.env.ADLC_TEST_TMPDIR ?? resolve('.scratch');
  mkdirSync(parent, { recursive: true });
  const dir = mkdtempSync(join(parent, 'adopt-'));
  try {
    const cli = join(dir, 'cli.mjs');
    writeFileSync(
      cli,
      `
      import { existsSync, readFileSync, writeFileSync } from 'node:fs';
      const argv = process.argv.slice(2), path = process.env.TICKETS;
      const rows = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : [];
      if (argv[0] === 'status') {
        process.stdout.write(JSON.stringify({ data: { rows: rows.map((r, i) => ({ key: 't-' + (i + 1), stage: r.stage ?? 'triage', state: r.done ? 'done' : 'open' })) } })); process.exit(0);
      }
      if (argv[0] === 'ticket' && argv[1] === 'list') {
        process.stdout.write(JSON.stringify({ data: { rows: rows.map((r, i) => ({ ...r, key: 't-' + (i + 1), status: r.status ?? 'open', sources: [r.source], labels: r.labels ?? ['needs-review'] })) } })); process.exit(0);
      }
      if (argv[0] === 'ticket' && argv[1] === 'edit') {
        const row = rows[Number(argv[2].slice(2)) - 1];
        row.body = readFileSync(0, 'utf8');
        row.labels = argv.filter(a => a.startsWith('--label=')).map(a => a.slice(8));
        row.edits = (row.edits ?? 0) + 1;
        writeFileSync(path, JSON.stringify(rows));
        process.stdout.write(JSON.stringify({ data: { key: argv[2] } })); process.exit(0);
      }
      if (argv[0] !== 'ticket' || argv[1] !== 'new') throw Error('unexpected command');
      const source = argv[argv.indexOf('--source') + 1];
      if (!source || !argv.includes('--body')) throw Error('missing source/body');
      if (argv[argv.indexOf('--label') + 1] !== 'needs-review') throw Error('missing review label');
      const body = readFileSync(0, 'utf8');
      if (existsSync(path + '.refuse')) {
        process.stdout.write(JSON.stringify({ problems: [{ id: 'config.missing' }], next: { cmd: 'git push origin main' } }));
        process.exit(3);
      }
      if (!argv[2].startsWith('--title=')) throw Error('missing title');
      if (!rows.some(row => row.source === source)) rows.push({ source, title: argv[2].slice(8), body });
      if (existsSync(path + '.fail') && readFileSync(path + '.fail', 'utf8') === source) process.exit(7);
      writeFileSync(path, JSON.stringify(rows));
      process.stdout.write(JSON.stringify({ ok: true }));
    `,
    );
    run(dir, (script, ...args) =>
      spawnSync(process.execPath, [resolve(script), ...args], {
        encoding: 'utf8',
        windowsHide: true,
        env: { ...process.env, ADLC_CLI: cli, TICKETS: join(dir, 'tickets.json') },
      }),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('adopt.import: JSON, gh exports and quoted CRLF CSV rerun by stable source without shell evaluation', () => {
  sandbox((dir, invoke) => {
    const json = join(dir, 'issues.json'),
      csv = join(dir, 'issues.csv');
    writeFileSync(
      json,
      JSON.stringify([
        {
          title: '--flag "quotes" $(echo unsafe)',
          url: 'https://example.org/1',
          body: 'Original\nbody',
        },
      ]),
    );
    writeFileSync(
      csv,
      '\uFEFFtitle,source,body\r\n"--flag ""quotes"" $(echo unsafe)",https://example.org/1,duplicate\r\n"CSV, issue",https://example.org/2,"two\r\nlines"\r\n',
    );
    for (const file of [json, csv, json, csv]) {
      const result = invoke('examples/import/import.mjs', '--file', file);
      expect(result.status, result.stderr).toBe(0);
    }
    expect(JSON.parse(readFileSync(join(dir, 'tickets.json'), 'utf8'))).toEqual([
      {
        source: 'https://example.org/1',
        title: '--flag "quotes" $(echo unsafe)',
        body: 'Original\nbody',
      },
      { source: 'https://example.org/2', title: 'CSV, issue', body: 'two\nlines' },
    ]);
  });
});

test.each([
  '[{"title":"valid","url":"https://example.org/1"},{}]',
  'title,url\n"unclosed,x',
  'title,url\nx,https://example.org/1,extra',
  '[{"title":"x","url":"not a URL"}]',
])('adopt.import: validates the entire export before ticket creation (%s)', (input) => {
  sandbox((dir, invoke) => {
    const file = join(dir, input.startsWith('[') ? 'bad.json' : 'bad.csv');
    writeFileSync(file, input);
    const result = invoke('examples/import/import.mjs', '--file', file);
    expect(result.status, result.stderr).toBe(2);
    expect(result.stderr).toMatch(/row|CSV|URL/i);
    expect(() => readFileSync(join(dir, 'tickets.json'))).toThrow();
  });
});

test('adopt.maintenance: npm outdated intake is rerun-safe, with conservative minor-only filtering', () => {
  sandbox((dir, invoke) => {
    const file = join(dir, 'outdated.json');
    writeFileSync(
      file,
      JSON.stringify({
        alpha: { current: '1.0.0', wanted: '1.2.0', latest: '1.2.0' },
        '@scope/beta': { current: '1.0.0', wanted: '1.0.0', latest: '2.0.0' },
        unknown: { latest: '3.0.0' },
      }),
    );
    for (const args of [['--minor-only'], [], []]) {
      const result = invoke('examples/maintenance/outdated.mjs', '--file', file, ...args);
      expect(result.status, result.stderr).toBe(0);
      const rows = JSON.parse(readFileSync(join(dir, 'tickets.json'), 'utf8'));
      expect(rows).toHaveLength(args.length ? 1 : 3);
      expect(rows[0].body).toContain('1.0.0');
      expect(rows[0].body).toContain('1.2.0');
    }
    expect(
      JSON.parse(readFileSync(join(dir, 'tickets.json'), 'utf8')).map(
        (r: { source: string }) => r.source,
      ),
    ).toEqual([
      'adlc:outdated:alpha:1.2.0',
      'adlc:outdated:@scope/beta:2.0.0',
      'adlc:outdated:unknown:3.0.0',
    ]);
    writeFileSync(file, '{"new-package":{"current":"1","latest":"2"},"bad":{}}');
    expect(invoke('examples/maintenance/outdated.mjs', '--file', file).status).toBe(2);
    expect(JSON.parse(readFileSync(join(dir, 'tickets.json'), 'utf8'))).toHaveLength(3);
  });
});

test('adopt.intake: partial CLI failure exits nonzero and a rerun reuses the completed sources', () => {
  sandbox((dir, invoke) => {
    const file = join(dir, 'issues.json'),
      failure = join(dir, 'tickets.json.fail');
    writeFileSync(
      file,
      JSON.stringify([1, 2].map((n) => ({ title: `Issue ${n}`, url: `https://example.org/${n}` }))),
    );
    writeFileSync(failure, 'https://example.org/2');
    expect(invoke('examples/import/import.mjs', '--file', file).status).toBe(7);
    expect(JSON.parse(readFileSync(join(dir, 'tickets.json'), 'utf8'))).toHaveLength(1);
    rmSync(failure);
    expect(invoke('examples/import/import.mjs', '--file', file).status).toBe(0);
    expect(JSON.parse(readFileSync(join(dir, 'tickets.json'), 'utf8'))).toHaveLength(2);
    writeFileSync(file, '{}');
    expect(invoke('examples/maintenance/outdated.mjs', '--file', file).status).toBe(0);
    expect(JSON.parse(readFileSync(join(dir, 'tickets.json'), 'utf8'))).toHaveLength(2);
  });
});

test('adopt.templates: YAML parses; release waits for named checks on the resolved tag commit', async () => {
  const checks = parse(readFileSync('templates/checks.yml', 'utf8'));
  expect(checks.on).toHaveProperty('pull_request');
  expect(checks.jobs.checks).toHaveProperty('steps');
  const release = parse(readFileSync('templates/release.yml', 'utf8'));
  expect(release.on.push.tags).toEqual(['v*']);
  expect(release.jobs.release.needs).toBe('required-checks');
  expect(release.jobs.release.steps[0].run).toContain('gh release create');
  expect(release.jobs.release.steps[0].run).toContain('--generate-notes');
  expect(release.jobs.release.steps[0].run).toContain('--verify-tag');
  const gate = release.jobs['required-checks'];
  const script = gate.steps[0].with.script;
  const execute = compileFunction(`return (async () => { ${script} })()`, [
    'github',
    'context',
    'core',
    'process',
  ]);
  for (const state of [
    'success',
    'failure',
    'pending',
    'skipped',
    'neutral',
    'missing',
    'missing-other',
    'old-success',
    'status-collision',
    'status-success',
    'status-failure',
    'empty',
  ]) {
    const api = { getCommit: 'commit', listForRef: 'checks', listCommitStatusesForRef: 'statuses' };
    const github = {
      rest: { repos: api, checks: api },
      paginate: async (endpoint: string, params: { ref: string }) => {
        expect(params.ref).toBe('peeled-tag-sha');
        if (endpoint === 'statuses' && state === 'status-collision')
          return [{ context: 'checks', state: 'success' }];
        if (endpoint === 'statuses')
          return state.startsWith('status-') ? [{ context: 'checks', state: state.slice(7) }] : [];
        const control =
          state === 'missing-other'
            ? []
            : [{ id: 3, name: 'adlc', status: 'completed', conclusion: 'success' }];
        if (state === 'missing' || (state.startsWith('status-') && state !== 'status-collision'))
          return control;
        return [
          ...control,
          { id: 1, name: 'checks', status: 'completed', conclusion: 'success' },
          {
            id: 2,
            name: 'checks',
            status: state === 'pending' ? 'in_progress' : 'completed',
            conclusion: ['old-success', 'status-collision'].includes(state)
              ? 'failure'
              : state === 'missing-other'
                ? 'success'
                : state,
          },
        ];
      },
    };
    const fullGithub = {
      ...github,
      rest: {
        ...github.rest,
        repos: {
          ...api,
          getCommit: async (params: { ref: string }) => {
            expect(params.ref).toBe('refs/tags/v1');
            return { data: { sha: 'peeled-tag-sha' } };
          },
        },
      },
    };
    const result = execute(
      fullGithub,
      { repo: { owner: 'o', repo: 'r' }, ref: 'refs/tags/v1' },
      {
        setFailed: (message: string) => {
          throw new Error(message);
        },
      },
      { env: { REQUIRED_CHECKS: state === 'empty' ? '' : 'checks\nadlc' } },
    );
    if (['success', 'status-success'].includes(state))
      await expect(result).resolves.toBeUndefined();
    else await expect(result).rejects.toThrow(/required|green|checks/i);
  }
});

test('adopt.maintenance.targets: a newer target creates a ticket after the old one is done; identical targets dedupe', () => {
  sandbox((dir, invoke) => {
    const file = join(dir, 'outdated.json'),
      tickets = join(dir, 'tickets.json');
    for (const version of ['1.2.0', '1.2.0', '1.3.0', '1.3.0']) {
      writeFileSync(
        file,
        '\uFEFF' + JSON.stringify({ zed: { current: '1.0.0', latest: version } }),
      );
      const result = invoke('examples/maintenance/outdated.mjs', '--file', file);
      expect(result.status, result.stderr).toBe(0);
      const rows = JSON.parse(readFileSync(tickets, 'utf8'));
      expect(rows).toHaveLength(version === '1.2.0' ? 1 : 2);
      rows[0].done = true;
      writeFileSync(tickets, JSON.stringify(rows));
    }
    expect(
      JSON.parse(readFileSync(tickets, 'utf8')).map((r: { source: string }) => r.source),
    ).toEqual(['adlc:outdated:zed:1.2.0', 'adlc:outdated:zed:1.3.0']);
  });
});

test('adopt.maintenance.zero-major: minor-only permits 0.x patches but refuses 0.x minor breaks', () => {
  sandbox((dir, invoke) => {
    const file = join(dir, 'outdated.json');
    writeFileSync(
      file,
      JSON.stringify({
        breaking: { current: '0.1.0', latest: '0.2.0' },
        patch: { current: '0.1.0', latest: '0.1.1' },
      }),
    );
    expect(invoke('examples/maintenance/outdated.mjs', '--file', file, '--minor-only').status).toBe(
      0,
    );
    expect(
      JSON.parse(readFileSync(join(dir, 'tickets.json'), 'utf8')).map(
        (r: { title: string }) => r.title,
      ),
    ).toEqual(['Update patch from 0.1.0 to 0.1.1']);
  });
});

test('adopt.maintenance.workspaces: per-package arrays dedupe the same target across locations', () => {
  sandbox((dir, invoke) => {
    const file = join(dir, 'outdated.json');
    writeFileSync(
      file,
      JSON.stringify({
        zed: [
          { current: '1.0.0', latest: '1.2.0', location: 'packages/a/node_modules/zed' },
          { current: '1.1.0', latest: '1.2.0', location: 'packages/b/node_modules/zed' },
        ],
      }),
    );
    for (let i = 0; i < 2; i++)
      expect(invoke('examples/maintenance/outdated.mjs', '--file', file).status).toBe(0);
    expect(JSON.parse(readFileSync(join(dir, 'tickets.json'), 'utf8'))).toHaveLength(1);
  });
});

test('adopt.intake.diagnostics: delegated refusal preserves its JSON, recovery command and exit status', () => {
  sandbox((dir, invoke) => {
    writeFileSync(join(dir, 'tickets.json.refuse'), '');
    const file = join(dir, 'issues.json');
    writeFileSync(file, JSON.stringify([{ title: 'Issue', url: 'https://example.org/1' }]));
    const result = invoke('examples/import/import.mjs', '--file', file);
    expect(result.status).toBe(3);
    expect(result.stdout).toContain('config.missing');
    expect(result.stdout).toContain('git push origin main');
    expect(result.stderr).not.toContain('--help');
  });
});

const bash =
  process.platform === 'win32'
    ? resolve(
        execFileSync('git', ['--exec-path'], { encoding: 'utf8', windowsHide: true }).trim(),
        '../../../bin/bash.exe',
      )
    : 'bash';
function shell(script: string, env: NodeJS.ProcessEnv) {
  return spawnSync(bash, ['-e', '-o', 'pipefail', '-c', script], {
    encoding: 'utf8',
    windowsHide: true,
    env: { ...process.env, ...env },
  });
}

test.each(['squash', 'merge'])(
  'adopt.release.merge-sha: %s creates commit checks and releases only their green SHA through stubbed gh',
  async (method) => {
    const checks = parse(readFileSync('templates/checks.yml', 'utf8'));
    expect(checks.on.push?.branches).toContain('main');
    const release = parse(readFileSync('templates/release.yml', 'utf8'));
    const parent = process.env.ADLC_TEST_TMPDIR ?? resolve('.scratch');
    const dir = mkdtempSync(join(parent, 'release-'));
    try {
      const fixture = join(dir, 'checks.json'),
        log = join(dir, 'gh.jsonl'),
        stub = join(dir, 'gh.mjs');
      const sha = `${method}-commit-sha`;
      writeFileSync(
        fixture,
        JSON.stringify({
          'pr-head-sha': [{ id: 1, name: 'checks', status: 'completed', conclusion: 'success' }],
        }),
      );
      writeFileSync(
        stub,
        `
      import { appendFileSync, readFileSync } from 'node:fs';
      const a = process.argv.slice(2), env = process.env;
      appendFileSync(env.GH_LOG, JSON.stringify(a) + '\\n');
      const rows = JSON.parse(readFileSync(env.CHECKS_FILE, 'utf8'));
      if (a[0] === 'api') process.stdout.write(JSON.stringify(a[1].endsWith('/commits/v1') ? { sha: env.MERGE_SHA } : a[1].endsWith('/check-runs') ? (rows[env.MERGE_SHA] ?? []) : []));
    `,
      );
      const env = {
        ADOPT_NODE: process.execPath.replaceAll('\\', '/'),
        GH_STUB: stub.replaceAll('\\', '/'),
        GH_LOG: log,
        CHECKS_FILE: fixture,
        MERGE_SHA: sha,
        GITHUB_BASE_REF: '',
        GITHUB_REF_NAME: 'main',
        GITHUB_SHA: sha,
        GH_REPO: 'owner/repo',
        RELEASE_TAG: 'v1',
      };
      const ghApi = (ref: string) =>
        JSON.parse(
          execFileSync(process.execPath, [stub, 'api', `repos/owner/repo/commits/${ref}`], {
            encoding: 'utf8',
            windowsHide: true,
            env: { ...process.env, ...env },
          }),
        );
      const github = {
        rest: {
          repos: {
            getCommit: async () => ({ data: ghApi('v1') }),
            listCommitStatusesForRef: 'statuses',
          },
          checks: { listForRef: 'checks' },
        },
        paginate: async (endpoint: string, params: { ref: string }) => {
          expect(params.ref).toBe(sha);
          return ghApi(`${params.ref}/${endpoint === 'checks' ? 'check-runs' : 'statuses'}`);
        },
      };
      const gate = () =>
        compileFunction(
          `return (async () => { ${release.jobs['required-checks'].steps[0].with.script} })()`,
          ['github', 'context', 'core', 'process'],
        )(
          github,
          { repo: { owner: 'owner', repo: 'repo' }, ref: 'refs/tags/v1' },
          {
            setFailed: (message: string) => {
              throw new Error(message);
            },
          },
          { env: release.jobs['required-checks'].env },
        );
      await expect(gate()).rejects.toThrow(/not green/);
      const ci = join(dir, 'ci.mjs');
      writeFileSync(
        ci,
        `import { writeFileSync } from 'node:fs'; writeFileSync(process.env.CHECKS_FILE, JSON.stringify({ [process.env.GITHUB_SHA]: [{ id: 1, name: 'checks', status: 'completed', conclusion: 'success' }] }));`,
      );
      const ciResult = shell(
        `git() { if [ "$1" = show ]; then [ "$2" = origin/main:adlc.yaml ] || return 1; printf 'requires: 0.0.0\\n'; fi; }\nnpx() { "$ADOPT_NODE" "$CI_STUB"; }\n${checks.jobs.checks.steps.at(-1).run}`,
        { ...env, CI_STUB: ci.replaceAll('\\', '/') },
      );
      expect(ciResult.status, ciResult.stderr).toBe(0);
      await expect(gate()).resolves.toBeUndefined();
      const result = shell(
        `gh() { "$ADOPT_NODE" "$GH_STUB" "$@"; }\n${release.jobs.release.steps[0].run}`,
        env,
      );
      expect(result.status, result.stderr).toBe(0);
      expect(readFileSync(log, 'utf8')).toContain(`commits/${sha}/check-runs`);
      expect(readFileSync(log, 'utf8')).toContain(
        '["release","create","v1","--verify-tag","--generate-notes"]',
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },
);

test('adopt.release.prerelease: SemVer RC tags pass --prerelease to gh', () => {
  const release = parse(readFileSync('templates/release.yml', 'utf8'));
  const result = shell(`gh() { printf '%s\\n' "$@"; }\n${release.jobs.release.steps[0].run}`, {
    RELEASE_TAG: 'v1.0.0-rc.1',
  });
  expect(result.status, result.stderr).toBe(0);
  expect(result.stdout).toContain('--prerelease');
});

test.each([undefined, 'previous-cli.js'])(
  'adopt.recipes: literal PowerShell preserves ADLC_CLI=%s from an adopter directory',
  (previous) => {
    sandbox((dir) => {
      const checkout = join(dir, 'ADLC checkout'),
        adopter = join(dir, 'adopter');
      mkdirSync(join(checkout, 'dist'), { recursive: true });
      mkdirSync(adopter);
      writeFileSync(join(checkout, 'package.json'), '{"type":"module"}');
      copyFileSync(join(dir, 'cli.mjs'), join(checkout, 'dist/cli.js'));
      for (const sub of ['templates', 'examples/import', 'examples/maintenance'])
        cpSync(resolve(sub), join(checkout, sub), { recursive: true });
      const readme = readFileSync('README.md', 'utf8')
        .replaceAll('\r\n', '\n')
        .split('**Green-tag release.**')[1]!
        .split('**Batch land.**')[0]!;
      const blocks = [...readme.matchAll(/```powershell\n([\s\S]*?)\n```/g)].map((m) => m[1]);
      const script = join(dir, 'recipes.ps1');
      writeFileSync(
        script,
        `$ErrorActionPreference = 'Stop'
function Read-Host { $env:ADOPT_CHECKOUT }
function gh { '[{"title":"Imported","url":"https://example.org/1"}]'; $global:LASTEXITCODE = 0 }
function npm { if ($args[0] -eq 'outdated') { '{"zed":{"current":"1.0.0","latest":"1.2.0"}}'; $global:LASTEXITCODE = 1 } else { $global:LASTEXITCODE = 0 } }
function git { $global:LASTEXITCODE = 0 }
${blocks.map((block) => block + '\nif ([string]$env:ADLC_CLI -ne [string]$env:ADOPT_PREVIOUS_CLI) { throw "ADLC_CLI leaked outside the command" }').join('\n')}
`,
      );
      const result = spawnSync('pwsh', ['-NoProfile', '-File', script], {
        cwd: adopter,
        encoding: 'utf8',
        windowsHide: true,
        env: {
          ...process.env,
          ADOPT_CHECKOUT: checkout,
          TICKETS: join(dir, 'tickets.json'),
          ADLC_CLI: previous,
          ADOPT_PREVIOUS_CLI: previous ?? '',
        },
      });
      expect(result.status, result.stderr).toBe(0);
      expect(existsSync(join(adopter, '.github/workflows/release.yml'))).toBe(true);
      expect(existsSync(join(adopter, '.github/workflows/adlc-checks.yml'))).toBe(true);
      expect(JSON.parse(readFileSync(join(dir, 'tickets.json'), 'utf8'))).toHaveLength(2);
      for (const file of ['issues.json', 'outdated.json'])
        expect(existsSync(join(adopter, '.scratch', file))).toBe(false);
    });
  },
);

test('adopt.checks.bootstrap: first-policy PR passes without running head policy, while a policy-less push refuses', () => {
  const run = parse(readFileSync('templates/checks.yml', 'utf8')).jobs.checks.steps.at(-1).run;
  for (const base of ['main', '']) {
    const result = shell(
      `git() { return 1; }\nnpx() { echo UNTRUSTED_POLICY_EXECUTED; return 99; }\n${run}`,
      { GITHUB_BASE_REF: base, GITHUB_REF_NAME: 'main' },
    );
    expect(result.status, result.stdout + result.stderr).toBe(base ? 0 : 1);
    expect(result.stdout).not.toContain('UNTRUSTED_POLICY_EXECUTED');
  }
});

test('adopt.maintenance.supersedes: newer intake blocks and notes older pending work exactly once, preserving done and unrelated tickets', () => {
  sandbox((dir, invoke) => {
    const file = join(dir, 'outdated.json'),
      tickets = join(dir, 'tickets.json');
    const intake = (version: string) => {
      writeFileSync(file, JSON.stringify({ zed: { current: '1.0.0', latest: version } }));
      const result = invoke('examples/maintenance/outdated.mjs', '--file', file);
      expect(result.status, result.stderr).toBe(0);
    };
    intake('1.1.0');
    const initial = JSON.parse(readFileSync(tickets, 'utf8'));
    initial[0].labels = ['team-owned']; // Already triaged: supersession must make this unready again.
    const done = {
      source: 'adlc:outdated:zed:1.0.1',
      title: 'Done',
      body: 'Historical work',
      done: true,
    };
    const unrelated = {
      source: 'https://example.org/1',
      title: 'Other',
      body: 'Keep me',
      labels: ['custom'],
    };
    writeFileSync(tickets, JSON.stringify([...initial, done, unrelated]));
    intake('1.2.0');
    const updated = JSON.parse(readFileSync(tickets, 'utf8'));
    expect(updated[0].labels).toEqual(
      expect.arrayContaining(['team-owned', 'needs-review', 'superseded']),
    );
    expect(updated[0].body).toContain('t-4');
    expect(updated[0].body).toContain('1.2.0');
    expect(section(updated[0].body, 'Verification')).toBe(section(initial[0].body, 'Verification'));
    expect(updated[1]).toEqual(done);
    expect(updated[2]).toEqual(unrelated);
    expect(updated[3].labels ?? ['needs-review']).not.toContain('superseded');
    intake('1.2.0');
    intake('1.1.0'); // Replaying an older export must not make it actionable or supersede the newest.
    expect(JSON.parse(readFileSync(tickets, 'utf8'))).toEqual(updated);
  });
});
