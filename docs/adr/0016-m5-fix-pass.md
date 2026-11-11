# ADR 0016: M5 fix pass — data safety, remote handoff failures, hidden consoles

Accepted, 2026-11-11. Fixes `docs/reviews/m5-sol.md` (2 blockers, 7 majors, 4 minors) and
`docs/reviews/m5-spark.md` (11 minors, 5 nits). Each fix has a test named for its behaviour in
`test/m5fix-env.test.ts`, `test/m5fix-remote.test.ts` or `test/m5fix-console.test.ts`. The
blocker, major and console tests were run against the previous source first, and all failed.

## Invariant (stated at the top of `src/env.ts`)

ADLC never deletes, truncates or overwrites anything outside the session's own worktree. Inside
it, ADLC removes only what is tracked and pushed, or what `env.disposable` lists. Links and reparse
points (symlinks, junctions) are never followed for deletion or writes. Anything else is refused
with the exact next command; only a human can `--force`, and `--force` never deletes an unlisted
file.

## Deviations from DESIGN §8 (DESIGN.md amended in this change)

- **Links.** Git for Windows reports the files behind a junction as if they were inside the tree
  (`!! node_modules/data.sqlite`). Each `--rm` entry is therefore checked for a link at or above it
  (`lstat`, cached per directory); the link replaces the entries behind it. A link is disposable
  when it, or anything below it, matches `env.disposable`. It is then unlinked; Node's recursive
  `rm` uses `lstat` and never enters a junction (checked by experiment). A tracked file behind a
  link is refused even with `--force`, because the final `git worktree remove` would otherwise
  act on data outside the tree. A linked worktree root is also refused.
- **`--force`** may discard tracked edits and unpushed commits, never an unlisted untracked or
  ignored file. This replaces "a human may add `--force`", which skipped the allowlist (S6).
- **`--rm` inside its own worktree** is refused before anything changes. NEXT is `cd "<main>" &&
  adlc env down <key> --rm`. Windows cannot delete a process's working directory (S3/D1). A delete
  or `git worktree remove` failure is exit 7 `env.rm-failed`. Its NEXT is the same retry; deletion
  is idempotent.
- **`.adlc.env` writes** go to a fresh sibling temp file (`wx`) that is renamed into place. Rename
  replaces a link and never writes through it. A link or directory at `.adlc.env` is refused
  first, with NEXT `rm "<path>"`. Include-file copies refuse a link in their destination path.
- **Quoting.** A value containing `'` is written backtick-quoted, which `parseEnv` reads literally.
  A value with a newline, or with both quote kinds, is refused as `env.value`. A backtick-quoted
  file is not sh-sourceable; this happens only for paths that contain `'` (S5).
- **Port block.** A saved `ADLC_PORT_BASE` is used only when it is valid: an integer in
  20000–29990 and a multiple of 10. It is kept if the environment came up (a `# up` first line,
  written after the create hook succeeds) or if the block is still free. `env down` drops the
  marker. A failed create therefore owns nothing, so a competitor on its block moves the rerun (S8).
- **Holder fence without sync.** `env up` refuses with exit 5 `claim.held` unless this clone holds
  the published claim. It reads origin's session and does not run the CLI `sync`. Sync would push
  a branch that is ahead, which ADR 0012 forbids while a PR is open (S4). `env down` stays local
  and unfenced: it writes no session and touches only this clone's compute and worktree.
  Considered: `session: 'human'`. Rejected because it pushed unpushed commits and broke
  `env.rm-refuses-unpushed`.
- **`env.unignored` NEXT** appends `.adlc.env` to `<common>/info/exclude`
  (`node -e "fs.appendFileSync(…)"`). That covers every worktree of the clone. `doctor --fix`
  fixed only the main checkout's `.gitignore`, and the worktree's branch never saw it (S10).
- **NEXT routing (D5/D6).** When hooks or `env: ready` checks exist, `start`/`take` print
  `cd "<wt>" && adlc env up <key>`; `env up` prints `adlc next <key> --card`. The build card names it.
  `env up` returns `key` (human output). `up --rm|--force` and `down --force` without `--rm` are exit
  2 `env.flags`. A miss is `env.no-worktree` with NEXT `take` only when the session is published.
  Otherwise NEXT is `status` (D4, D7).

## Remote handoff protocol (S7, S11, S13)

- ssh argv is `ssh -o BatchMode=yes -- <alias> <command>`. Before the release, the alias must not
  start with `-` and neither the alias nor the path may contain whitespace or control characters.
  The `handoff.machine` message lists the configured machines (N1).
- The remote stdout is decoded line by line. Only `{ok, code, …}` envelopes count, so a banner is
  ignored. The failing step (`ssh, cd or git fetch` / `take` / `env up`) and the remote's
  `problem id: msg` are reported. The remote's own NEXT runs via
  `ssh <alias> -- "cd <path> && <next>"`; its double quotes become single quotes, which a POSIX
  remote reads the same way for ADLC's paths. Remote exit codes 2–5, 7 and 8 propagate. Every
  other code is 7.
- **No stranded claim.** A failure after the release makes this clone `take` the claim back. If
  the machine (or anyone) already holds it, that take fails at the push fence and the holder stays.
  The error envelope's `data` is the published session after a fetch, so it shows the real holder.
  NEXT is the remote's fix, the handoff retry when there is none, or `adlc take <key>` if nobody
  holds it. `cli.ts` emits an error's `data` when one is attached (one line).
- The agent-launch ssh is awaited (60 s): `nohup … &` with redirected stdio returns at once, so
  exit 0 acknowledges the launch. A failure is exit 7 `handoff.spawn`; NEXT is the launch command,
  POSIX-quoted, and the machine keeps the claim. The local launcher log is gone.

## Console windows on Windows (owner report)

Cause, found by experiment (a PowerShell probe asking `IsWindowVisible(GetConsoleWindow())`): libuv
starts a `detached` child with `DETACHED_PROCESS`, so it has no console. `windowsHide` only sets
`SW_HIDE`, and `CREATE_NO_WINDOW` is not set when an fd is inherited. When that child is `cmd.exe`
running a `.cmd` shim (cross-spawn), the console program it starts (node, powershell) gets a
**new visible console**. Every `start --spawn` and every remote launch in the tests went through
`proc.spawnDetached` → `claude.cmd`/`ssh.cmd`. Measured: detached `.cmd` → `visible=True`; piped or
inherited non-detached `.cmd` → no console window; a detached node launcher that starts the shim
with `windowsHide` → `visible=False`.

Fix in `proc.ts`: on Windows, `spawnDetached` starts `node -e <launcher>` detached. The launcher
gets the command already resolved by cross-spawn's `_parse` (shim → `cmd.exe /d /s /c …`,
verbatim args). It spawns that command with `windowsHide` and inherited stdio, so the tree shares
one hidden console, and waits for it. libuv's job object would kill a non-detached child when the
launcher exits. POSIX is unchanged. The remote launch no longer uses `spawnDetached` (above).
`test/m5fix-console.test.ts` asserts `visible=False`; the old code gives `visible=True`.

Other spawns checked: `proc()` (piped, `windowsHide` → `CREATE_NO_WINDOW`), taskkill (`ignore`),
`test/stubs/ssh.mjs` (inherits its parent's hidden console) and `test/helpers/stubs.ts` `exec`
(piped) open no window. Outside this pass's files: `test/stubs/wrap.mjs` uses `spawnSync` with
inherited stdio; it is safe only while its parent has a console, which holds today.

## Not fixed here (owned by other passes), with the exact fix

- **S9** (`proof.ts`/`session.ts`, M3 pass): the proof's `machine` must come from the fenced
  holder identity. Refuse when `git config adlc.machine` disagrees with the machine part of
  `claim.holder` (`<machine>/<hex>`), and document that a physical-host guarantee needs CI
  provenance (§15).
- **D2** (`proof.ts`): before the ready hook, add
  `requireThat(await proc.available(cmd[0], cwd), 'env.hook-missing', cmd[0], retry, 7)`.
- **D6 refusal half** (`proof.ts`): when `hooks.ready` is non-empty and `.adlc.env` is missing,
  refuse with exit 3 and NEXT `adlc env up <key>`. The routing half (NEXT, card) is done here.
- **D3**: the dotenv read is still duplicated in `proof.ts`. Move it once both files are free.
- **T2 rest**: `env.ports`, `env.stop-failed`, `handoff.ssh` and the `~/` path stay without a
  dedicated test. Each is a one-line branch, and its world costs about 30 s. `env.hook-missing`,
  `env.command`, `env.flags`, `env.no-worktree`, `handoff.remote`, `spawned: false` and human
  `--force` success are now tested.
- **T3** and **S12** were already fixed by ADR 0012 (240 s deadline; collision test's own clone
  name).

## Leanness and caps

`claim.ts`: `start` and `take` share one `admit()` for the cap and admission checks (−13 lines).
`take`'s admission message now names the conflicting key; both cap NEXT commands are unchanged. The handoff reclaim and NEXT routing are new lines.

| Module | Before | After | Cap before → after |
|---|---:|---:|---:|
| env.ts | 182 | 306 | 190 → 310 |
| claim.ts | 398 | 392 | 410 → 400 |
| proc.ts | 104 | 116 | 110 → 120 |
| cli.ts | 166 | 167 | 170 (unchanged) |
| config.ts | 178 | 180 | 180 (unchanged) |
| **Total src** | 4,925 | 5,057 | 4,950 → **5,100** (TEMPORARY) |

Safety outranks line count. `env.ts` grew because the link checks, atomic writes, the port
ownership marker, the self-removal refusal and the remote protocol decoding are each required by a
blocker or a major. The total ceiling follows ADR 0012's rule: the next multiple of 50 above the
measured total. It stays pending the director's simplification ruling.

## Verification (Windows, Node 26; machine shared with three other agents' suites)

All 37 test files ran on this tree, in seven groups: 551 passed and 1 was skipped (`live.github-land`).
`m3-performance` first missed its 300 ms limit (333 ms, CPU 59% from other work) and passed when
re-run alone. `m1`, `m1-review`, `mutation-claim`, `m2-followups` and `m2-protocol` ran before the
final `admit()` edit, which restored each command's original cap NEXT; the two cap tests that pin
those NEXT commands were re-run afterwards. check, lint, `fmt -- --check`, typecheck, build, pack
and `smoke:packed-bin` all exit 0. No real ssh, Linux or macOS run was made.
