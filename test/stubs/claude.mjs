// `claude` stub: the agent host. It only records that it was launched (argv, cwd, env, stdin)
// and exits 0, which is all the spawn tests assert; script anything else with rules.
import { run } from './core.mjs';

await run((argv) =>
  argv[0] === '--version' || argv[0] === '-v'
    ? { stdout: '2.1.0 (Claude Code)\n' }
    : { stdout: 'claude stub: ok\n' },
);
