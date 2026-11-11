# M5 "Environments and remote" — design and leanness review (Spark)

Scope: `m5` at `4f37542` vs `d6a0220`. Lane: program design, leanness, config surface, usability.
Method: read GOAL, CODING_STANDARDS, DESIGN §1/5/6/8/11/12, ADR 0011, `src/env.ts` (all 171 lines),
claim/proof diffs, cards, `test/m5-*.test.ts`; built the packed CLI in a scratchpad clone and ran the
M5 suites (11/11 green; `implement-A-final-test-B` needs >90 s on Windows, see T3); probed human output,
real-ssh `--` parsing (parses correctly, exit 255 on failure), the `ls-files` include pipeline semantics
(correct: include-listed ∩ gitignored), and `down --rm` from inside the worktree on Windows (fails, see D1).
No subagents; no dead or speculative code found in `env.ts`.

## Findings (0 major, 11 minor, 5 nits)

| ID | Sev | Where | Problem | Smallest change, prefer deletion |
|---|---|---|---|---|
| D1 | minor | `src/env.ts:102-105` | `down --rm` from inside the worktree (verified on Windows) deletes disposable files, then fails with exit 7 `git.failed Permission denied`, NEXT `git status` (dead; O1). ADR lists it "unverified" — now verified broken. | Refuse before any deletion when cwd is inside `cwd`: exit 3, NEXT ``cd "<main>" && adlc env down <key> --rm`` (~4 lines). Update the ADR line. |
| D2 | minor | `src/proof.ts:89-92` vs `src/env.ts:42` | Ready hook skips the `proc.available` check create/stop do: a typo in `hooks.ready[0]` exits 7 `input.invalid` with NEXT `adlc status` instead of exit 7 `env.hook-missing` with retry. | Mirror the one-line `available` check in `proof.ts`. Do NOT add a `proof → env` edge for this (layer churn costs more than 4 near-duplicate lines). |
| D3 | minor | `src/env.ts:35-36` + `src/proof.ts:90`; `src/env.ts:116,128` | Two second copies (M3/A1): the dotenv read (`readFile…catch→parseEnv`) and the agent-log path `join(<common>,adlc,logs,key,agent.log)`. | Move the dotenv read to `config.ts` (L1, no new edge) used by both; add a 2-line `agentLog(git,key)` helper in `env.ts`. Net ~0 lines, one home each. |
| D4 | minor | `src/env.ts:77-78,161-166` | Flag hygiene: `up --rm/--force` silently ignores both flags; `down --force` without `--rm` refuses exit 8 under `ADLC_AGENT=1` although `--force` is meaningless without `--rm`. | Refuse `up` with `rm`/`force` (exit 2); check `force` only when `remove` (~4 lines). Synopsis then reads honestly. |
| D5 | minor | `src/env.ts:74` | `env up` human output is a blank state line + NEXT (verified): `human()` finds no `key` in the returned vars (O3). Agent/human without `--json` sees no key, ports, or file. | Return `{ key, ...vars }` (1 line). Ports stay in `.adlc.env`/`--json` per O3. |
| D6 | minor | `src/proof.ts:89-92` | A selected `env: ready` check with no `.adlc.env` runs `hooks.ready` with `{}` env; a hook needing `ADLC_PORT_BASE` fails confusingly instead of routing to `env up`. Nothing except card prose tells an agent when to run `env up`. | When `hooks.ready` is non-empty and `.adlc.env` is missing, refuse exit 3 NEXT `adlc env up <key>` (2 lines + §8 line + test). Safe: default configs have empty `ready`. |
| D7 | minor | `src/env.ts:30-34` | `env up <typo>` refuses `env.no-worktree` with NEXT `adlc take <typo>`, which refuses again (O1 chain) — `take` is right only when the session exists elsewhere. | On miss, check `git.tip('origin/adlc/<key>')`: existing → `take`, else `adlc status` (+4 lines, refusal path only). |
| C1 | minor | `src/config.ts` (`env.hooks`, pre-M5 schema) | Minimal plain-worktree config must spell `hooks: {create: [], ready: [], stop: []}` — required-but-empty boilerplate; M5 makes this surface live. | `.default({create: [], ready: [], stop: []})` on `hooks` (1 line). Nothing distinguishes absent from empty. |
| T1 | minor | `test/m5-*.test.ts` (absent) | The two ADR 0011 deviations have no test: `env.unignored` refusal and `--rm` accepting a behind-origin clone (ancestor-or-equal). | Two CLI tests: `up` without `.adlc.env` ignored → exit 3 `env.unignored`; commit on another clone, no push here → `--rm` succeeds. |
| T2 | minor | `test/m5-*.test.ts` (absent) | Untested refusals/branches (verified by grep): `env.command`, `env.no-worktree`, `env.hook-missing`, `env.ports` (200-occupy loop), `env.stop-failed`, `handoff.ssh` (omit stub via `tools`), `handoff.remote` (stub nonzero), `spawned: false`, `~/` path, human `--force` success. | Add the refusal-table tests; each is one `run` + id assert. |
| T3 | minor | `test/m5-remote.test.ts:87` | `implement-A-final-test-B` runs 111 s on Windows vs the 90 s default timeout: red under parallel load (observed), green alone. A red `npm test` blocks everything. | Per-test timeout (e.g. `300_000`) on the two remote tests. |
| N1 | nit | `src/env.ts:124` | `handoff.machine` msg (`"<name> needs ssh and path"`) never lists valid machines; a typo'd `--to` gives no correction. | Append `(have: ${Object.keys(config.machines).join(', ')})` (1 line). |
| N2 | nit | `src/env.ts:112` | `start.agent` msg lost "in adlc.yaml" in the move from `claim.ts`; NEXT `adlc start <key>` re-refuses (pre-existing O1 loop, config faults are human-fixed). | Restore the three words. |
| N3 | nit | `src/claim.ts` handoff def | Purpose still `Release the claim`; `--help` scanners learn nothing of `--to`. | Purpose: `Release the claim; --to takes and spawns on a machine`. |
| N4 | nit | `docs/design/DESIGN.md` §1 | `disposable` (live since M5) has no glossary row (N1: new term enters the glossary in the same change). | One glossary row. Pre-existing schema debt; M5 gives it meaning. |
| N5 | nit | `src/env.ts:72` | `up` overwrites `.adlc.env`; a hook that appends custom vars loses them next run. Ownership unspecified. | One comment + docs line: `.adlc.env` is ADLC-owned, hooks must not append. |

## Delete list (honest: almost nothing — the module is already lean)

- No dead, speculative, or re-implemented code: ports via `node:net`, dotenv via `node:util.parseEnv`,
  hash via `node:crypto`, spawn via house `proc`/`spawnDetached`, templating via `command()`, globs via
  `inScope()`, identity via `machine()`. The claim→env move deletes 13 lines from `claim.ts` (net −11).
- Recommended: D3 only — net ~0 lines (dedup wash, drift removal).
- Available but NOT recommended: inlining single-use consts (`check` L54, `removal` L104, `ignored` L49,
  `found` L114/125, `status` L83, `valid` L159) saves ~7 lines and deletes meaningful names. Don't.

## Config-surface walkthroughs (exact user text)

(a) Plain worktree. User writes (defaults cover `include`, `disposable`, `machines`):
`env: {root: ../{repo}.wt/{key}, hooks: {create: [], ready: [], stop: []}}`.
`start`/`take` creates the worktree; `env up` copies `.worktreeinclude` files, allocates the block, writes
`.adlc.env`, skips empty hooks; `env down` succeeds trivially; post-merge `env down --rm` removes the tree.
Works. Only friction is C1's empty-hooks boilerplate.
(b) Owner's parallel Docker Compose (`parallel-development` skill). User writes:
`hooks: {create: [npm, run, env-up], ready: [npm, run, env-ready], stop: [npm, run, env-down]}` where the
scripts wrap `docker compose` (or call it directly). ADLC owns nothing compose: `COMPOSE_PROJECT_NAME`
arrives via hook env (unique per clone, verified `compose-name-per-clone`), ports come from the project's own
`${ADLC_PORT_BASE}` offsets in `compose.yaml`, `stop` = `compose down` without `-v` keeps volumes per spec,
`ready` gates `env: ready` proofs, rerun keeps the block so containers don't churn, missing `docker` refuses
exit 7 `env.hook-missing`. Works as specified. Notes, not gaps: deleting `.adlc.env` orphans running
containers (down first); hooks share the 600 s proc ceiling (no per-hook timeout knob — correctly omitted).
(c) Remote machine. User writes `machines: {box: {ssh: box, path: ~/src/adlc, labels: [linux, docker],
agent: [claude, -p, …]}}` plus one `git config adlc.machine box` on the remote. `handoff --to box` releases,
sshes `take` + `env up`, spawns the agent; coming back is the reverse entry. Minimal and sufficient: no
user/port/identity keys — the ssh alias owns transport. Verified the real-ssh `--` shape parses; BatchMode,
`~/` handling, and exit-code propagation are right. POSIX-only remote is spec'd (§8), stub-only verification
is declared in the ADR.

## Layer edge `claim → env` (both L3): keep

Direction is right: orchestration (start/handoff routing) depends on mechanism (ports/env/ssh/spawn), the same
shape as `claim → git/proc`, with precedent (`config → git`, `setup → host`). Inverting would drag session-write
machinery into `env` and burst its 170-line cap; §11 ownership already assigns handoff routing to `claim`.
Do not extend the pattern to `proof → env` for D2 — mirror one line instead.

## Usability (agent and human)

Discovery works: build card ("Run `adlc env up` before `env: ready` checks…"), orchestrate card (`--to`,
post-merge `--rm`), AGENTS.md block. `adlc env --help` prints the whole table (pre-existing CLI-wide design;
the new rows read well except N3 and the `[--rm [--force]]`-on-`up` implication, see D4). Refusals are precise
Next.cmds except D1/D7/N1. Gaps: D5 (blank state line), D6 (no deterministic route to `env up`), and ports are
visible only via `.adlc.env`/`--json` — `status` shows no worktrees/ports despite the §11 phrase (pre-existing,
not M5's to build; noted for M6).

## Performance (process spawns)

`env up`: ~6 git (1 cached `worktree list`, `check-ignore` ×2, `ls-files`, tip+show for epoch, 1 config-get)
+ 0–1 hook + 10–200 localhost binds (no processes). `env down`: ~1 git + 0–1 hook; `--rm` adds ~5 git
(status, 2 tips, merge-base, remove). `handoff --to`: +1 ssh (remote fetch + take + env up) + 0–1 detached ssh.
No per-row spawns, no O(N²) (P1); worktree list cached, single `machine()` call (P2). Fine.

## Tests

Readable, behaviour-named, all 11 carry §12 ids (Q1); specific `problems[0].id` asserts with positive controls
throughout (Q2: rm ×2, hook-fail, collision rerun/keep, compose A/B, implement-A gate-refuse-then-pass);
CLI-driven, no rule-mirroring (Q3); packed-CLI + PATH stubs (Q5). Gaps are T1–T3 only. Pre-existing M2 tests
(`start.agent`, `start.agent-missing`) still cover the moved `agent()`.

## Extensibility: yes, hooks + machines suffice

Devcontainer: `create: [devcontainer, up, --workspace-folder, .]`, `stop`, `ready` poll — pure config.
Cloud sandbox: `create` provisions with `ADLC_*` + `{key}`, `ready` polls async, `labels` gate checks.
Limits (acceptable): hooks run locally only (remote needs `handoff --to`); 600 s ceiling; `{key}`/`{repo}`
templates only (rest via env); `.adlc.env` is the sole ADLC-written file (see N5).

## Well designed, keep

- `agent()`/`remote()` check-now-run-later closures: T4 without splitting orchestration; the pair is env's
  deep seam, and moving spawn out of `claim.ts` (−11) is correct locality.
- `ls-files --others --ignored --exclude-from` piped to `check-ignore --stdin`: the include filter in 2 git
  calls, empirically exactly "listed ∩ gitignored".
- Rerun keeps the port block; delete `.adlc.env` to reallocate; `(hash+tries)%1000` block walk; span-10 base.
- `env.unignored` refusal (protects proof diagnostics), and keeping worktree + `.adlc.env` on create-fail.
- `--rm` triple gate (disposable-only via `-z` porcelain + ancestor-or-equal + implied clean), branch and
  volumes never touched, `--force` human-only; remote spawn `nohup…&` with stdio detached and logs outside
  both trees; `BatchMode` + adlc-exit propagation; `COMPOSE_PROJECT_NAME` per-clone hash + sanitization;
  single-quoted dotenv surviving Windows `\` and spaces (green on Windows here).

## Integration notes (not findings)

- `env.unignored` NEXT `adlc doctor --fix` dangles until M3 lands `doctor` (absent at `4f37542`); correct
  post-integration, dead pointer today.
- `land.beforeCommands` sees `up`/`down` as key (ADR'd): M4's guards must special-case `command === 'env'`.
- D6's refusal (if taken) needs a §8 line and must not break M3's `verify.*` tests.

## Verdict

Ship after the minors. No major: the module is deep (168 lines behind 1 command + 2 functions), the
`claim → env` edge points the right way, the config surface drives all three setups without ADLC owning their
logic, and ~0 lines are recoverable without harming readability. Top actions: D1 (verified Windows failure +
dead NEXT), T1 (untested ADR deviations), D5/D6 (agent routing to `env up`), C1 (1-line hooks default).
Not checked: real Docker Compose and real remote machine runs (stub-verified only, as the ADR declares).
