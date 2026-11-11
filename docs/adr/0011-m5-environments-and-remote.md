# ADR 0011: M5 environments and remote handoff

Accepted, 2026-11-11. M5 ships `adlc env up|down`, `handoff --to` and agent spawn as DESIGN §8
describes, with the deviations below. Runtime source: `env.ts` 4 → 168 (cap 170, unchanged),
`claim.ts` 409 → 398 (cap 410 → 400, ADR 0007 rule), `proof.ts` 161 → 164 (cap 170).

## Layering

`claim` (L3) calls `env` (L3): `handoff --to` and `start --spawn` live in `env.ts`, the only
handoff change in `claim.ts` is the `--to` flag and the call. This adds the explicit same-layer
edge `claim → env` to `test/layers.test.ts` (as `config → git`, `setup → host`). `env` also reads
`session` (L2) for the epoch and the machine name. DESIGN §11 lists both.

## Deviations from §8

- **`env up` refuses (exit 3, `env.unignored`, `NEXT: adlc doctor --fix`) unless `.adlc.env` is
  gitignored in the worktree.** An unignored file dirties the tree, turns every proof diagnostic and
  the proof's `git add -A` next command would commit it.
- **A rerun of `env up` keeps the port block in the existing `.adlc.env`.** The bind test would
  otherwise collide with the session's own running services and move them. Deleting `.adlc.env`
  reallocates (bind test, next block on collision).
- **`--rm` "local equals remote" is "local is an ancestor of or equal to `origin/adlc/<key>`":**
  the rule's purpose is that nothing is unpushed; a clone that is behind loses nothing.
- **Remote command.** `ssh -o BatchMode=yes <alias> -- 'cd <path> && git fetch origin && adlc take
  <key> --json && adlc env up <key> --json'`: `--json` gives the remote worktree path for the
  spawn; BatchMode stops a password prompt from hanging. `~/` paths stay unquoted for tilde
  expansion, everything else is single-quoted. Exit codes 2–5, 7, 8 of the remote `adlc` propagate;
  ssh (255), shell and git failures are exit 7 with the ssh command as `next`. The spawn runs
  `ADLC_AGENT=1 nohup <agent> > <log> 2>&1 < /dev/null &` after `mkdir -p` of the log directory;
  the local ssh launcher logs to the local `<common>/adlc/logs/<key>/agent.log`.
- **The `## Handoff` note gains a `To: <machine>` line** ("the note names box").
- **`hooks.ready` gets the `.adlc.env` variables and `{key}`/`{repo}` templates,** like create and
  stop (§6: "argv in the worktree with `ADLC_*` env").
- **Machine and ssh are checked before the release** (T4): an unknown or ssh-less machine is exit 3,
  a missing `ssh` binary exit 7, and the claim is unchanged.

## Limits

- git refuses a worktree whose own path passes MAX_PATH on Windows (`'$GIT_DIR' too big`) even with
  `core.longpaths`; `env.windows-long-root` proves a long root with files past 260 characters inside
  it. Doctor #13 already warns on long roots.
- `env down --rm` run from inside the worktree on Windows may fail to delete its own working
  directory (unverified); run it from the main checkout.
- `env` takes its key as the second positional, so `land.beforeCommands` guards see `up`/`down` as
  the key for this command. They must not treat it as a session.
- Verified against the ssh, claude PATH stubs and a POSIX `sh` (Git for Windows) only: no real
  remote machine, no real Docker Compose.
