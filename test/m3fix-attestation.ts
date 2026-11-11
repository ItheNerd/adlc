import { exec } from './helpers/stubs.js';
import { packedCli } from './helpers/cli.js';

/** Ask the packed host hook for the same one-use receipt a reviewer would receive. */
export async function attest(at: string, stage = 'code') {
  const r = await exec([process.execPath, await packedCli(), 'hook', 'PreToolUse'], {
    cwd: at,
    input: JSON.stringify({
      tool_name: 'Bash',
      tool_input: { command: `adlc review t-1 --stage ${stage} --input -` },
      agent_type: 'adlc-reviewer',
    }),
  });
  if (r.code !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout).hookSpecificOutput.updatedInput.command.split(' ').at(-1) as string;
}
