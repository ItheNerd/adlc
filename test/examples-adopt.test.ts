import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { compileFunction } from 'node:vm';
import { parse } from 'yaml';
import { expect, test } from 'vite-plus/test';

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
      if (argv[0] !== 'ticket' || argv[1] !== 'new') throw Error('unexpected command');
      const source = argv[argv.indexOf('--source') + 1];
      if (!source || !argv.includes('--body')) throw Error('missing source/body');
      if (argv[argv.indexOf('--label') + 1] !== 'needs-review') throw Error('missing review label');
      const body = readFileSync(0, 'utf8');
      const rows = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : [];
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
    ).toEqual(['adlc:outdated:alpha', 'adlc:outdated:@scope/beta', 'adlc:outdated:unknown']);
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
    'status-success',
    'status-failure',
    'empty',
  ]) {
    const api = { getCommit: 'commit', listForRef: 'checks', listCommitStatusesForRef: 'statuses' };
    const github = {
      rest: { repos: api, checks: api },
      paginate: async (endpoint: string, params: { ref: string }) => {
        expect(params.ref).toBe('peeled-tag-sha');
        if (endpoint === 'statuses')
          return state.startsWith('status-') ? [{ context: 'checks', state: state.slice(7) }] : [];
        const control =
          state === 'missing-other'
            ? []
            : [{ id: 3, name: 'adlc', status: 'completed', conclusion: 'success' }];
        if (state === 'missing' || state.startsWith('status-')) return control;
        return [
          ...control,
          {
            id: 2,
            name: 'checks',
            status: state === 'pending' ? 'in_progress' : 'completed',
            conclusion:
              state === 'old-success' ? 'failure' : state === 'missing-other' ? 'success' : state,
          },
          { id: 1, name: 'checks', status: 'completed', conclusion: 'success' },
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
      { env: { REQUIRED_CHECKS: state === 'empty' ? '' : gate.env.REQUIRED_CHECKS } },
    );
    if (['success', 'status-success'].includes(state))
      await expect(result).resolves.toBeUndefined();
    else await expect(result).rejects.toThrow(/required|green|checks/i);
  }
});
