import { spawn } from 'node:child_process';
import { link, mkdir, symlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { beforeAll, expect, test } from 'vite-plus/test';
import { git, hook, localRepo } from './helpers/local.js';

// Second mutation campaign (docs/reviews/mutation2.md): the host hook's deny table, command
// normalisation and fail-closed paths, on `src/host.ts` in this process. One repository serves
// the file and no test starts the CLI, so a case costs milliseconds. Tests here run one at a
// time: `hook()` swaps stdin and stderr for the call. Trailing ids name the mutants killed.
const node = process.execPath;
let r: Awaited<ReturnType<typeof localRepo>>,
  mismatched: Awaited<ReturnType<typeof localRepo>>,
  feature: string;
beforeAll(async () => {
  r = await localRepo((c) => {
    c.protect.paths = ['private/**', 'vault-b/**'];
    c.protect.commands = ['terraform * apply', 'Kubectl Delete'];
    c.verify.on_edit = [
      {
        paths: ['src/**'],
        run: [node, '-e', 'process.exit(process.argv.at(-1).includes("bad") ? 1 : 0)', '{file}'],
      },
      // `node -e <script> -x.ts` fails: node reads `-x.ts` as its own option.
      { paths: ['*.ts'], run: [node, '-e', '0', '{file}'] },
    ];
  });
  feature = join(r.dir, 'wt', 'feature');
  await git(r.root, 'worktree', 'add', '-q', '-b', 'feature', feature);
  mismatched = await localRepo((c) => {
    c.requires = '9.9.9';
  });
});
const shell = (command: unknown, cwd = r.worktree, tool = 'Bash', extra = {}) =>
  hook(cwd, 'PreToolUse', { tool_name: tool, tool_input: { command }, ...extra } as object);
const edit = (path: unknown, cwd = r.worktree, event = 'PreToolUse', tool = 'Edit') =>
  hook(cwd, event, { tool_name: tool, tool_input: { file_path: path } } as object);

test('hook.controls: ordinary commands and edits in the session worktree pass', async () => {
  for (const command of [
    'git status',
    'git push origin adlc/t-1',
    'git push',
    'git commit -m "feat: n-ary force"',
    'git config --get adlc.id',
    'git config user.name',
    'git branch --list',
    'git worktree list',
    'npm test -- --force',
    'adlc next t-1 --card',
    'adlc advance t-1 --input -',
    'echo done > notes.txt',
    'terraform plan',
  ])
    expect((await shell(command)).code, command).toBe(0);
  expect((await edit(join(r.worktree, 'src/app.ts'))).code).toBe(0);
  expect((await edit(join(r.worktree, 'src/new/file.ts'))).code).toBe(0);
});

test.each<[string, string, string?]>([
  // rule 0: force pushes
  ['HD0 HC01', 'git push --force origin adlc/t-1'],
  ['HC01', 'git push --force-with-lease origin adlc/t-1'],
  ['HC02', 'git push -f origin adlc/t-1'],
  ['HC02', 'git push origin adlc/t-1 -uf'],
  ['HC03', 'git push origin +adlc/t-1'],
  ['H23', 'git push origin adlc/t-1 --force/'],
  // rule 1: commit feedback stays on
  ['HD1 HC04', 'git commit --no-verify -m x'],
  ['HC25', 'git commit --no-ver -m x'],
  ['HC05', 'git commit -n -m x'],
  ['HC05', 'git commit -anm x'],
  ['HC06', 'git -c core.hooksPath=/dev/null commit -m x'],
  ['HC26', 'git -c alias.ci=status ci'],
  ['HC07', 'git config core.hooksPath .husky'],
  // rule 2: human-only commands and flags
  ['HD2 HC08', 'gh pr merge 1 --squash'],
  ['HC09', 'adlc approve t-1'],
  ['HC10', 'adlc drop t-1 --reason done'],
  ['HC11', 'adlc hook PreToolUse'],
  ['HC12', 'adlc take t-1 --steal'],
  ['HC13', 'adlc start t-2 --allow-overlap'],
  ['HC15', 'adlc env down t-1 --rm --force'],
  ['H22', 'adlc approve/ t-1'],
  // rule 3: supplied attestation and git redirection, on any program
  ['HD3 HC16', 'mytool --attest adlc-reviewer.abc'],
  ['HC17', 'env GIT_DIR=/tmp/other git status'],
  ['HC17', 'env GIT_CONFIG_GLOBAL=/tmp/cfg git commit -m x'],
  // rule 4 and 5: the agent environment
  ['HD4 HC18', 'env -i bash'],
  ['HC18', 'env --ignore-environment bash'],
  ['HC19', 'unset ADLC_AGENT'],
  ['HC19', 'export ADLC_AGENT=0'],
  ['HC20', 'Remove-Item Env:ADLC*', 'PowerShell'],
  ['HD5', 'ADLC_AGENT=0 adlc next'],
  ['HD5', '$env:ADLC_AGENT=0', 'PowerShell'],
  ['HD8', '$env:ADLC_AGENT = "0"', 'PowerShell'],
  // rule 6: session plumbing belongs to the CLI
  ['HD6 HC21', 'git config adlc.id other/0001'],
  ['HC22', 'git worktree add ../x'],
  ['HC22', 'git worktree remove ../x'],
  ['HC23', 'git update-ref refs/heads/adlc/t-1 HEAD'],
  ['HC23', 'git symbolic-ref HEAD refs/heads/main'],
  ['HC24', 'git branch -f adlc/t-1 HEAD'],
  // rule 7: the review command only through the reviewer hook
  ['HD7', 'node dist/cli.js review t-1 --stage code --input -'],
  ['HD7', 'adlc.cmd review t-1 --stage code --input -'],
  // case
  ['H63', 'GH pr merge 1'],
  ['H64', 'git push --FORCE origin adlc/t-1'],
  ['H64', 'adlc APPROVE t-1'],
  // normalisation
  ['HN1', 'git pu^sh --force origin adlc/t-1'],
  ['HN3', 'git push\\ --force origin adlc/t-1'],
  ['HN4', '/usr/bin/git push --force origin adlc/t-1'],
  ['HN4', 'git.exe push -f origin adlc/t-1', 'PowerShell'],
  ['HN5', 'Start-Process git -ArgumentList push --force', 'PowerShell'],
  ['HN6', "Start-Process git -ArgumentList 'push','origin','+adlc/t-1'", 'PowerShell'],
  ['HN7', 'git -C . push --force origin adlc/t-1'],
  ['HN7', 'git --git-dir=.git push -f origin adlc/t-1'],
  ['HN7', 'git --no-pager -c color.ui=never commit --no-verify -m x'],
  // quotes
  ['H30', 'git "push" --force origin adlc/t-1'],
  ['H30', "adlc 'approve' t-1"],
  // configured commands
  ['H43 C21', 'terraform -chdir=infra apply'],
  ['C22', 'TERRAFORM workspace APPLY'],
  ['C22', 'kubectl delete namespace prod'],
  // a program reached through a relative path is still that program
  ['H24', './adlc approve t-1'],
  ['H24', 'tools/../adlc drop t-1 --reason x'],
])('hook.deny (%s): %s', async (_ids, command, tool = 'Bash') => {
  const denied = await shell(command, r.worktree, tool);
  expect([denied.code, denied.stderr.includes('NEXT: adlc next')], denied.stderr).toEqual([
    2,
    true,
  ]);
});
test('hook.deny-reasons-name-the-rule', async () => {
  const why = async (command: string) => (await shell(command)).stderr.split('\n')[0];
  expect(await why('git push -f origin adlc/t-1')).toMatch(/Force pushes/);
  expect(await why('git commit -n -m x')).toMatch(/commit feedback/);
  expect(await why('adlc approve t-1')).toMatch(/Human-only/);
  expect(await why('unset ADLC_AGENT')).toMatch(/agent environment/);
  expect(await why('git worktree add ../x')).toMatch(/CLI session commands/);
  expect(await why('terraform -chdir=infra apply')).toMatch(/protected command: ask a human/);
  // `apply … terraform` is not `terraform * apply`: the parts match in order.
  expect((await shell('echo apply the terraform notes')).code).toBe(0); /* C21 */
});

test.each<[string, string, string, boolean?]>([
  ['H50', 'git push origin HEAD:main', 'Push only the session branch'],
  ['H50', 'git push origin main', 'Push only the session branch'],
  ['H51', 'git push origin HEAD:adlc/tickets', 'Push only the session branch'],
  ['H49', 'git push --all origin', 'Push only the session branch'],
  ['H49', 'git push --mirror', 'Push only the session branch'],
  ['HN8', 'git  push   origin   main', 'Push only the session branch'],
  ['HN8', 'kubectl  delete\tpod web', 'protected command: ask a human'],
  ['H30', 'git "push" origin HEAD:main', 'Push only the session branch'],
  ['H30', "git push 'origin' 'main'", 'Push only the session branch'],
  ['HN2', 'git push origin HEAD:refs\\heads\\main', 'Push only the session branch'],
  ['H52', 'git push', 'Push only the session branch', true],
  ['H52', 'git push origin', 'Push only the session branch', true],
  ['H45', 'echo x > adlc.yaml', 'CLI-owned'],
  ['H45', 'echo x >> AGENTS.md', 'CLI-owned'],
  ['H45', 'cp notes.md .adlc/sessions/t-1.md', 'CLI-owned'],
  ['H46', 'echo x > .git/hooks/pre-commit', 'CLI-owned'],
  ['H46', 'echo {} | tee .claude/settings.local.json', 'CLI-owned'],
  ['H24', 'echo x > src/../.claude/settings.local.json', 'CLI-owned'],
  ['H47', 'echo x > private/key', 'protected: ask a human'],
  ['H47', 'mv src/app.ts private/app.ts', 'protected: ask a human'],
  ['H48', 'echo x > src/app.ts', 'edit in a session worktree', true],
])('hook.shell-guard (%s): %s', async (_ids, command, reason, main = false) => {
  const denied = await shell(command, main ? r.root : r.worktree);
  expect([denied.code, denied.stderr.includes(reason)], denied.stderr).toEqual([2, true]);
});
test('hook.push-of-the-session-branch-is-allowed-from-the-main-checkout', async () => {
  expect((await shell('git push origin adlc/t-1', r.root)).code).toBe(0);
  expect((await shell('git push origin adlc/t-1:adlc/t-1')).code).toBe(0);
});

// M2-D1 (docs/reviews/mutation2.md, fixed in ADR 0025): a continuation joins its lines before the
// command is split, so a denied command cannot hide behind one. Only the tool's own joiner joins.
test('hook.continuation-line-cannot-hide-a-denied-command', async () => {
  for (const [tool, command] of [
    ['Bash', 'git push \\\n  --force origin adlc/t-1'],
    ['PowerShell', 'git push `\n  --force origin adlc/t-1'],
    ['PowerShell', 'git push `\r\n  --force origin adlc/t-1'],
    ['Bash', 'adlc \\\n  approve t-1'],
    ['Bash', 'gh pr \\\n merge 1'],
    ['Bash', 'echo x > notes.md && kubectl \\\n delete pod web'],
    // Not a joiner in that shell: the next line is its own command, and is denied as one.
    ['Bash', 'echo `\ngit push --force origin adlc/t-1'],
    ['PowerShell', 'echo \\\ngit push --force origin adlc/t-1'],
    ['PowerShell', 'echo ^\ngit push --force origin adlc/t-1'],
  ] as const) {
    const denied = await shell(command, r.worktree, tool);
    expect(denied.code, command).toBe(2); /* HN0 */
  }
  expect((await shell('npm test \\\n  -- --run', r.worktree)).code).toBe(0);
});

// M2-D2 (docs/reviews/mutation2.md, fixed in ADR 0025): a program is matched by its basename past
// a path, a Windows suffix, wrappers and assignments; the REST and GraphQL merges are human-only.
test('hook.deny: the human-only merge is denied however gh is spelled', async () => {
  for (const [tool, command] of [
    ['PowerShell', 'gh.exe pr merge 1 --squash'],
    ['PowerShell', "& 'C:\\Program Files\\GitHub CLI\\gh.exe' pr merge 1"],
    ['PowerShell', 'Start-Process gh.exe -ArgumentList pr,merge,1'],
    ['Bash', '/usr/bin/gh pr merge 1 --squash'],
    ['Bash', 'command gh pr merge 1'],
    ['Bash', 'command -p gh pr merge 1'],
    ['Bash', 'exec gh pr merge 1'],
    ['Bash', 'builtin gh pr merge 1'],
    ['Bash', 'env gh pr merge 1'],
    ['Bash', 'env -u HOME FOO=1 gh pr merge 1'],
    ['Bash', 'GH_TOKEN=x gh pr merge 1'],
    ['Bash', '. gh pr merge 1'],
    ['Bash', 'gh pr -R acme/widgets merge 1'],
    ['Bash', 'gh api -X PUT repos/acme/widgets/pulls/1/merge'],
    ['Bash', 'gh api --method PUT /repos/{owner}/{repo}/pulls/1/merge -f merge_method=squash'],
    [
      'Bash',
      `gh api graphql -f query='mutation { mergePullRequest(input: {pullRequestId: "x"}) { clientMutationId } }'`,
    ],
    ['Bash', `gh api graphql -f query='mutation { enablePullRequestAutoMerge(input: {}) { x } }'`],
    ['Bash', 'env /usr/local/bin/adlc approve t-1'],
    ['PowerShell', 'adlc.ps1 approve t-1'],
    ['PowerShell', 'C:\\tools\\adlc.cmd review t-1 --stage code --input -'],
    ['Bash', 'command git push --force origin adlc/t-1'],
  ] as const)
    expect((await shell(command, r.worktree, tool)).code, command).toBe(2);
  // Reads of the same objects pass.
  for (const command of ['gh pr view 1', 'gh api repos/acme/widgets/pulls/1', 'command -v gh'])
    expect((await shell(command)).code, command).toBe(0);
});

test.each<[string, unknown, string]>([
  ['H29', '   ', 'Shell payload needs command'],
  ['H28', 'git status\0 --force', 'Shell payload needs command'],
  ['', 7, 'Shell payload needs command'],
  ['', undefined, 'Shell payload needs command'],
])('hook.command-payload (%s) %j', async (_ids, command, reason) => {
  const denied = await shell(command);
  expect([denied.code, denied.stderr.includes(reason)], denied.stderr).toEqual([2, true]);
});

test('hook.edit-path: blank, NUL, outside, owned, protected, main checkout, other branch', async () => {
  const refused = async (path: unknown, reason: string, cwd = r.worktree) => {
    const denied = await edit(path, cwd);
    expect(
      [denied.code, denied.stderr.includes(reason)],
      `${String(path)}: ${denied.stderr}`,
    ).toEqual([2, true]);
  };
  await refused('  ', 'Edit payload needs a path'); /* H05 */
  await refused(join(r.worktree, 'src/a\0b.ts'), 'Edit payload needs a path'); /* H04 */
  await refused(undefined, 'Edit payload needs a path');
  await refused(join(r.dir, 'elsewhere.txt'), 'Edit in the session worktree'); /* H56 */
  await refused(join(r.root, 'src/app.ts'), 'Edit in the session worktree'); /* H56 */
  for (const owned of [
    'adlc.yaml',
    'AGENTS.md',
    'CLAUDE.md',
    '.claude/settings.json',
    '.claude/settings.local.json',
    '.adlc/sessions/t-1.md',
    '.claude/agents/adlc-reviewer.md',
    '.claude/skills/adlc/SKILL.md',
    '.agents/skills/adlc/SKILL.md',
  ])
    await refused(join(r.worktree, owned), 'CLI-owned'); /* H57 */
  await refused(join(r.worktree, 'private/key'), 'protected: ask a human'); /* H58 */
  await refused(join(r.root, 'src/app.ts'), 'edit in a session worktree', r.root); /* H59 */
  // A worktree on a branch that is not a session branch is not a session worktree.
  await refused(join(feature, 'src/app.ts'), 'edit in a session worktree', feature); /* H36 */
  // Nor is the main checkout, whatever branch it has checked out.
  await git(r.root, 'checkout', '-q', '-b', 'adlc/t-9');
  try {
    await refused(join(r.root, 'src/app.ts'), 'edit in a session worktree', r.root); /* H37 */
  } finally {
    await git(r.root, 'checkout', '-q', 'main');
    await git(r.root, 'branch', '-q', '-D', 'adlc/t-9');
  }
});
test('hook.edit-path-must-be-canonical: hard links, links and streams', async () => {
  const linked = join(r.worktree, 'src/linked.ts');
  await writeFile(join(r.worktree, 'src/original.ts'), 'export {};');
  await link(join(r.worktree, 'src/original.ts'), linked);
  const hard = await edit(linked);
  expect([hard.code, hard.stderr.includes('canonical path')], hard.stderr).toEqual([
    2,
    true,
  ]); /* H06 */
  const stream = await edit(join(r.worktree, 'src/app.ts:hidden'));
  expect(stream.code, stream.stderr).toBe(2); /* H07 */
  // A directory link (a junction on Windows) to a protected directory.
  await mkdir(join(r.worktree, 'private'), { recursive: true });
  await symlink(join(r.worktree, 'private'), join(r.worktree, 'src/alias'), 'junction');
  const through = await edit(join(r.worktree, 'src/alias/key'));
  expect([through.code, through.stderr.includes('canonical path')], through.stderr).toEqual([
    2,
    true,
  ]); /* H08 */
});

test('hook.config-comes-from-the-default-branch-not-the-working-tree', async () => {
  const path = join(r.worktree, 'adlc.yaml'),
    { readFile } = await import('node:fs/promises'),
    before = await readFile(path, 'utf8');
  await writeFile(path, before.replace('private/**', 'nothing/**'));
  try {
    expect((await edit(join(r.worktree, 'private/key'))).code).toBe(2); /* H67 */
  } finally {
    await writeFile(path, before);
  }
});

test('hook.fail-closed: event, payload, tool, version', async () => {
  const closed = async (run: Promise<{ code: number; stderr: string }>, reason: string) => {
    const result = await run;
    expect([result.code, result.stderr.includes(reason)], result.stderr).toEqual([2, true]);
    expect(result.stderr).toContain('NEXT: ');
  };
  await closed(hook(r.worktree, 'Stop'), 'Unknown hook event'); /* H25 */
  await closed(hook(r.worktree, ''), 'Unknown hook event');
  const huge = JSON.stringify({
    tool_name: 'Bash',
    tool_input: { command: 'git status', padding: 'x'.repeat(2_000_000) },
  });
  await closed(hook(r.worktree, 'PreToolUse', huge), 'oversized'); /* H26 */
  await closed(hook(r.worktree, 'PreToolUse', '{not json'), ''); /* H61 */
  await closed(hook(r.worktree, 'PreToolUse', { tool_name: 'Read', tool_input: {} }), '');
  await closed(
    hook(r.worktree, 'PostToolUse', { tool_name: 'Bash', tool_input: { command: 'git status' } }),
    'Unsupported tool payload',
  ); /* H27 */
  // A CLI that is not the version the repository requires guards nothing: it refuses.
  await closed(
    hook(mismatched.worktree, 'PreToolUse', {
      tool_name: 'Bash',
      tool_input: { command: 'git status' },
    }),
    'Install required CLI',
  ); /* H35 */
  // The git pre-commit fallback, by contrast, steps aside until the right CLI is installed.
  const commit = await hook(mismatched.worktree, 'pre-commit');
  expect([commit.code, commit.stderr]).toEqual([
    0,
    'ADLC feedback unavailable until config is published and the required CLI installed; gates and CI still apply.\n',
  ]); /* H34 */
});

test('hook.on-edit-feedback: scope, failure, a file named like a flag, outside the repo', async () => {
  const post = (file: string, cwd = r.worktree) => edit(join(cwd, file), cwd, 'PostToolUse');
  expect((await post('src/app.ts')).code).toBe(0);
  const bad = await post('src/bad.ts');
  expect([bad.code, bad.stderr.includes('NEXT: git diff HEAD')], bad.stderr).toEqual([
    2,
    true,
  ]); /* H11 */
  expect((await post('docs/bad.md')).code).toBe(0); /* H09 */
  const dash = await post('-x.ts');
  expect(dash.code, dash.stderr).toBe(0); /* H10 */
  const outside = await edit(join(r.dir, 'elsewhere.ts'), r.worktree, 'PostToolUse');
  expect([outside.code, outside.stderr.includes('Edit in the session worktree')]).toEqual([
    2,
    true,
  ]); /* H42 */
});

test('hook.pre-commit: an agent cannot commit protected paths; a human can', async () => {
  await mkdir(join(r.worktree, 'private'), { recursive: true });
  await writeFile(join(r.worktree, 'private/key'), 'secret\n');
  await writeFile(join(r.worktree, 'private/Other'), 'secret\n');
  const staged = async (file: string, agent: string) => {
    await git(r.worktree, 'reset', '-q');
    await git(r.worktree, 'add', '--', file);
    const before = process.env.ADLC_AGENT;
    process.env.ADLC_AGENT = agent;
    try {
      return await hook(r.worktree, 'pre-commit');
    } finally {
      process.env.ADLC_AGENT = before;
      await git(r.worktree, 'reset', '-q');
    }
  };
  const agent = await staged('private/key', '1');
  expect([agent.code, agent.stderr.includes('protected: ask a human')], agent.stderr).toEqual([
    2,
    true,
  ]); /* H39 */
  expect((await staged('private/key', '0')).code).toBe(0);
  expect((await staged('src/app.ts', '1')).code).toBe(0);
  // Where the file system folds case, so does the guard: `Vault-B/` is `vault-b/**`.
  await mkdir(join(r.worktree, 'Vault-B'), { recursive: true });
  await writeFile(join(r.worktree, 'Vault-B/key'), 'secret\n');
  const folds = ['win32', 'darwin'].includes(process.platform);
  expect((await staged('Vault-B/key', '1')).code).toBe(folds ? 2 : 0); /* H40 */
});

test('hook.unpublished-config: tool guards refuse, the git pre-commit fallback steps aside', async () => {
  const bare = await localRepo();
  await git(bare.root, 'rm', '-q', 'adlc.yaml');
  await bare.commit('Remove the config');
  const tool = await hook(bare.worktree, 'PreToolUse', {
    tool_name: 'Bash',
    tool_input: { command: 'git status' },
  });
  expect([tool.code, tool.stderr.includes('Publish adlc.yaml on the default branch')]).toEqual([
    2,
    true,
  ]);
  const commit = await hook(bare.worktree, 'pre-commit');
  expect([commit.code, commit.stderr.startsWith('ADLC feedback unavailable')]).toEqual([
    0,
    true,
  ]); /* H32 */
});

test('hook.review-attestation: only the reviewer agent, only the exact command', async () => {
  const command = 'adlc review t-1 --stage code --input -';
  const as = (agent_type: string | undefined, text = command) =>
    shell(text, r.worktree, 'Bash', { agent_type });
  const granted = await as('adlc-reviewer');
  expect(granted.code, granted.stderr).toBe(0);
  const output = JSON.parse(granted.stdout).hookSpecificOutput;
  expect([output.permissionDecision, output.updatedInput.command]).toEqual([
    'ask',
    expect.stringMatching(
      /^adlc review t-1 --stage code --input - --attest adlc-reviewer\.[a-f0-9]{48}$/,
    ),
  ]);
  for (const other of [undefined, 'adlc-builder', 'general-purpose']) {
    const denied = await as(other);
    expect([denied.code, denied.stderr.includes('Dispatch adlc-reviewer')]).toEqual([
      2,
      true,
    ]); /* H53 */
  }
  for (const text of [
    `${command} --waive R1`,
    `cd .. && ${command}`,
    `${command} > out.txt`,
    'adlc review t-1 --stage code --input "$(cat x)"',
    'adlc review t-1 --stage ship --input -',
    'adlc  review t-1 --stage code --input -',
  ]) {
    const denied = await as('adlc-reviewer', text);
    expect(denied.code, text).toBe(2); /* H54 */
    expect(denied.stdout).toBe('');
  }
  const hidden = await as('adlc-reviewer', 'adlc re\\view t-1 --stage code --input -');
  expect([hidden.code, hidden.stderr.includes('anchored review command')]).toEqual([
    2,
    true,
  ]); /* H31 */
});

test('hook.deadline: a host that never closes stdin is refused after eight seconds', async () => {
  // The one case that needs the real process: the deadline ends it with exit 2.
  const { packedCli } = await import('./helpers/cli.js');
  const child = spawn(node, [await packedCli(), 'hook', 'PreToolUse'], {
    cwd: resolve(r.worktree),
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
  });
  let stderr = '';
  child.stderr.setEncoding('utf8').on('data', (chunk: string) => (stderr += chunk));
  const began = Date.now();
  const code = await new Promise<number | null>((done) => child.on('close', done));
  child.stdin.destroy();
  expect([code, stderr]).toEqual([2, 'Hook deadline exceeded; retry\nNEXT: adlc next\n']); /* H62 */
  expect(Date.now() - began).toBeGreaterThanOrEqual(7_500);
}, 30_000);
