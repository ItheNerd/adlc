// Pass-through wrapper for a real tool (in practice `git`): records the call, and unless a rule
// answers, runs the next executable of that name on PATH with stdio inherited. A rule with
// `hang` makes any git step a kill point; `builtin: true` plus `code` runs the real command and
// then reports failure (a push that landed but was never acknowledged).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { realPath, run, tool } from './core.mjs';

const extensions = process.platform === 'win32' ? ['.exe', '.com', ''] : [''];
const real = realPath
  .split(path.delimiter)
  .flatMap((dir) => extensions.map((ext) => path.join(dir, tool + ext)))
  .find((candidate) => fs.statSync(candidate, { throwIfNoEntry: false })?.isFile());

await run(
  (argv) => {
    if (!real) return { code: 127, stderr: `stub wrap: no real ${tool} on PATH\n` };
    const result = spawnSync(real, argv, { stdio: 'inherit', windowsHide: true });
    if (result.error) throw result.error;
    return { code: result.status ?? 1 };
  },
  { stdin: false },
);
