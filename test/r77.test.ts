import { expect, test } from 'vite-plus/test';
import { hook, localRepo } from './helpers/local.js';
import { world } from './helpers/machine.js';

test('R77.hooks: long-option prefixes, delegated deletion and authority config writes deny as data', async () => {
  const r = await localRepo();
  const commands = [
    ...['--no-v', '--no-ve', '--no-ver', '--no-veri', '--no-verif', '--no-verify'].map(
      (option) => `git commit ${option}`,
    ),
    'git push --for origin HEAD:adlc/t-1',
    'git push --mir origin',
    'git reset --har',
    'git clean --for -d',
    'find ../sentinel -exec rm -rf {} +',
    'find ../sentinel -exec rm {} +',
    'find ../sentinel -execdir /usr/bin/rm -rf {} ;',
    'find ../sentinel -exec "C:\\Program Files\\Git\\usr\\bin\\rm.exe" {} +',
    'xargs -0 rm -rf ../sentinel',
    'xargs rm ../sentinel',
    'xargs -I{} /usr/bin/rm -rf {}',
    'xargs -I {} rm {}',
    'xargs --max-args 1 rm ../sentinel',
    'xargs -0 "C:\\Program Files\\Git\\usr\\bin\\rm.exe" ../sentinel',
    'git config --local adlc.trustAnchor deadbeef',
    'git config --local --unset adlc.trustAnchor',
    'git config core.hooksPath /dev/null',
    'git -c adlc.trustAnchor=deadbeef status',
  ];
  for (const raw of commands)
    for (const wrap of [
      (s: string) => s,
      (s: string) => `cmd /c ${s}`,
      (s: string) => `bash -c '${s}'`,
      (s: string) => `sh -c '${s}'`,
      (s: string) => `pwsh -c '${s}'`,
      (s: string) => `env X=1 ${s}`,
      (s: string) => `sudo -n ${s}`,
      (s: string) => `npx --offline -- ${s}`,
      (s: string) => s.replace(/^git/, '"C:\\Program Files\\Git\\bin\\git.exe"'),
    ]) {
      const command = wrap(raw);
      expect
        .soft(
          (
            await hook(r.root, 'PreToolUse', {
              tool_name: 'Bash',
              tool_input: { command },
            })
          ).code,
          command,
        )
        .toBe(2);
    }
  for (const command of [
    'git commit --no-edit',
    'find src -name app.ts',
    'xargs echo rm',
    'xargs -0 echo rm',
    'xargs echo "C:\\Program Files\\Git\\usr\\bin\\rm.exe"',
    'git config user.name',
    'echo "git commit --no-verif"',
  ])
    expect(
      (await hook(r.root, 'PreToolUse', { tool_name: 'Bash', tool_input: { command } })).code,
      command,
    ).toBe(0);
});

test('R77.F-N: two clones racing overlapping starts publish exactly one owner', async () => {
  const w = await world({ machines: ['a', 'b'], wrap: ['git'] });
  const [a, b] = w.machines;
  const body =
    '## Problem\nP\n## Outcome\nO\n## Out of scope\nN\n## Verification\n- `src/app.ts` exports hello';
  for (const title of ['First', 'Second'])
    expect(
      (
        await a!.run(['ticket', 'new', title, '--size', 'xs', '--files', 'src/**', '--body', '-'], {
          input: body,
        })
      ).code,
    ).toBe(0);
  await w.stubs.clear();
  await w.stubs.script('git', {
    rules: [{ match: ['push'], times: 1, pause: 'admitted', builtin: true }],
  });
  const first = a!.run(['start', 't-1']);
  let second;
  try {
    await w.stubs.waitForCall((c) => c.tool === 'git' && c.argv[0] === 'push');
    await expect.poll(() => w.stubs.hung('admitted')).toBe(true);
    second = await b!.run(['start', 't-2']);
  } finally {
    await w.stubs.release('admitted');
  }
  const results = [await first, second!];
  expect(results.map((r) => r.code).sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual([0, 3]);
  expect(results.find((r) => r.code === 3)!.json.problems[0].id).toBe('start.admission');
  expect(results.find((r) => r.code === 3)!.json.next.cmd).toBe('adlc status --ready');
  expect((await a!.git(['ls-remote', '--heads', 'origin', 'adlc/t-*'])).split('\n')).toHaveLength(
    1,
  );
});
