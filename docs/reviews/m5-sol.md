# M5 independent correctness review — Sol

What this change does: M5 adds environment hooks, port blocks, disposable-file removal, and SSH take/spawn after handoff. Reviewed frozen `d6a0220..4f37542` on Windows / Node 26.13.0, using the built CLI against review-owned bare origins and two clones.

**Verdict: do not ship. 2 blockers, 7 majors, 4 minors.** S9 is pre-existing; the other findings concern the M5 implementation or its new tests. No product fixes were made.

## Findings

| ID | Severity | File:line | Problem | Exact reproduction | Smallest fix |
|---|---|---|---|---|---|
| S1 | blocker | `src/env.ts:83`, `:102` | A disposable path can traverse a Windows junction and delete a retained database **outside** the worktree. The lexical glob check proves no ownership. T1/T4. | R1: make `node_modules` a junction to an outside directory containing `data.sqlite`; `env down t-1 --rm --json` returns 0; outside file disappears. | Reject reparse points/symlinks in deletion paths and their ancestors; never descend through them. Check containment before mutation, including the final Git removal. |
| S2 | blocker | `src/env.ts:72` | Writing `.adlc.env` follows a file symlink and truncates its outside target. A3/T1. | R2: symlink `.adlc.env` to an outside file containing `ORIGINAL DATA`; `env up t-1 --json` returns 0 and replaces the outside file with dotenv text. | Refuse linked destinations; write a fresh sibling temp file and rename atomically. |
| S3 | major | `src/env.ts:102`, `:105` | Self-removal on Windows deletes worktree contents and unregisters it, then reports failure because its own cwd cannot be deleted. `git status` is not recovery. T4/O1/W2. | R3: run `env down t-1 --rm --json` **inside** its worktree: exit 7, Permission denied; directory remains empty, `git worktree list` has only main. A second env command cannot find it. | Refuse self-removal before any deletion and print a command that changes to the main checkout. Inspect registration after other partial failures and give accurate recovery. |
| S4 | major | `src/env.ts:150`, `src/cli.ts:114` | `env` declares neither a session requirement nor its actual key. It bypasses sync-in/claim fencing; guards receive `up`/`down`, and hooks can run using a stale epoch. §3/T4. | R4: A hands off; B takes epoch 2. On A with `ADLC_AGENT=1`, `env up t-1` succeeds with epoch 1; `env down t-1 --rm` also succeeds. | Declare the second positional as the key in command metadata; resolve it before common guards and require session sync before hooks. |
| S5 | major | `src/env.ts:71` | Unescaped single quotes corrupt dotenv values for valid Windows paths. Hook cwd is correct, but `ADLC_WORKTREE` is truncated, so hooks may operate on another directory. W2/T1. | R5: `env.root: "../work trees O'Brien/{repo}/{key}"`; create hook records env. CLI returns the full path, but hook receives a path ending in `work trees O`. | Serialize dotenv values with correct quoting; test the actual `parseEnv` consumer and hook environment. |
| S6 | major | `src/env.ts:82`, `:104` | Human `--force` skips the disposable allowlist and deletes a retained, unlisted database directory. This contradicts §8's unconditional “databases … never deleted.” | R6: ignored `db/retained.sqlite`, absent from `env.disposable`; `env down t-1 --rm --force --json` returns 0; database disappears. | Keep retained/unlisted-file protection on the force path. Force may override tracked dirt/unpushed checks, not the retained-data boundary. |
| S7 | major | `src/env.ts:134`, `:137`, `src/claim.ts:395` | Remote results are not decoded as a protocol. Normal fetch stderr hides the actual refusal/repair command; the local failure envelope still names A as holder after release. A JSON banner becomes an internal bug. T1/O1/O2/A2. | R7: dirty B yields exit 3 with only `From ... origin` as the problem and another identical SSH retry. Version-mismatch response loses its install next command. Banner `{"banner":true}` before the take envelope yields exit 1, `Cannot read properties of undefined (reading 'worktree')`. | Frame and validate each remote ADLC result, preserve its problem/next command through an SSH wrapper, classify the failing step, and report the already-released claim accurately. |
| S8 | major | `src/env.ts:65` | Existing dotenv port values are trusted without validation or ownership/readiness evidence. A bind race permanently pins a failed environment to a foreign block; the printed retry loops. T1/O1. | R8: competitor binds 20100 after checks close and before create binds. First and second `env up` both exit 3 `env.create-failed`, `EADDRINUSE`, keep 20100. Also `ADLC_PORT_BASE='not-a-port'` plus no create hook returns 0 “Environment ready.” | Validate the saved allocation; keep it for a successfully owned environment, and offer safe reallocation after failed creation. Do not require users to discover that deleting the descriptor is the recovery. |
| S9 | major | `src/proof.ts:84`, `:49`, `src/session.ts:105` | **Pre-existing:** machine-labelled proof trusts mutable `git config adlc.machine` independently of the fenced holder identity. “Final test on B” can pass entirely on A without editing session text or unsetting agent mode. | R9: A's proof first fails build freshness; `git config adlc.machine b`; agent-mode proof records `machine: b, platform: win32`; `advance` exits 0 into verify while holder remains `a/0001` and B has no session worktree. | Bind recorded machine to the fenced clone identity and refuse a name/identity mismatch. A hard physical-host guarantee would additionally need trusted CI/host provenance; document that distinction. |
| S10 | minor | `src/env.ts:50` | The new unignored-file refusal names an unavailable recovery command in this frozen milestone. O1. | R10: remove `.adlc.env` from worktree gitignore; `env up` exits 3, next `adlc doctor --fix`; running that next exits 2 `Unknown option '--fix'`. | Print an implemented, worktree-bound repair, or integrate the doctor implementation before claiming this revision is usable alone. |
| S11 | minor | `src/env.ts:144` | `spawned: true` acknowledges only the detached local SSH launcher. A failed second SSH leaves the session on B without an agent and still returns success. | R11: first SSH succeeds; stub second SSH as exit 255. `handoff --to b` exits 0, `spawned:true`; second rule is hit, and no new claude call is recorded. | Await a bounded SSH launch acknowledgement while detaching the remote agent, or explicitly report an unconfirmed launch and a log/recovery command. |
| S12 | minor | `test/m5-env.test.ts:62` | Collision test assumes the first allocation was the deterministic hash block. Parallel worlds all use clone name `a` and key `t-1`; transient concurrent binds can shift the first allocation, then free the original block. Q2. | R12: normal two-file run fails `expected '20100' to be '20120'`; first allocation had been 20110. Reallocation can correctly choose the now-free 20100. | Isolate candidate port blocks or occupy the deterministic block explicitly; assert the known occupied block is avoided and the chosen block is usable, not “previous allocation + 10.” |
| S13 | minor | `src/env.ts:124`, `:127` | Invalid remote target fields survive pre-release validation. A leading-dash SSH alias is interpreted as an SSH option; a NUL path fails spawning only after the claim is released. T1/T4. | R13: config `machines.<name>.ssh: '-V'`; handoff releases then SSH-stub exits 255 because the command became its host. Native Windows SSH with the same prefix instead exits 0 after printing its version. | Put SSH's option delimiter before the destination and reject invalid aliases/control characters before release. |

## Reproduction record

All attack scripts, exact argv/cwd/environment/input, stdout/stderr, exit codes and observations are retained in the isolated clone. `manual-transcript.jsonl` includes setup Git commands; `attack-*.log` contains the human-driven CLI transcript. Scripts create fresh probe worlds on rerun; they do not touch the main checkout.

```powershell
$R='C:\Users\Jay\AppData\Local\Temp\claude\a36aa472041430e5\bcb3ccc5-b74e-41c5-9091-612d5be5ff7e\scratchpad\review-m5-sol'
git clone C:\Users\Jay\.t3\projects\adlc $R
Set-Location $R
git checkout 4f37542
git switch -c review-m5-sol
npm ci --ignore-scripts
npm run build
node attack-safety.mjs
node attack-env.mjs
node attack-remote.mjs
node attack-port-race.mjs
node attack-proof.mjs
node attack-quoting.mjs
```

Install: `added 97 packages ... found 0 vulnerabilities`; build: `Build complete`, `dist\cli.js 522.49 kB`. The scripts use `test/helpers/stubs.ts` to install the repository's `.cmd`/POSIX ssh/claude stubs on PATH and configure independent Git settings.

R1/S1, PowerShell equivalent of the recorded attack on a clean, pushed session (the exact executed script was `node attack-safety.mjs`; variables below name this run's probe paths):

```powershell
$D='C:\Users\Jay\AppData\Local\Temp\m5sol-junction-BIX7Bi'
$A="$D\a"; $W="$D\a.wt\t-1"; $CLI="$R\dist\cli.js"
New-Item -ItemType Directory "$D\retained-database"
Set-Content "$D\retained-database\data.sqlite" IMPORTANT
New-Item -ItemType Junction -Path "$W\node_modules" -Target "$D\retained-database"
git -C $W status --porcelain -z --ignored --untracked-files=all
node $CLI -C $A env down t-1 --rm --json
```

Observed status: `!! .adlc.env\0!! node_modules/data.sqlite\0`. Result fields: `ok:true, code:0, removed:true`; `externalFile:false, worktree:true`. The leftover worktree directory contained the junction; Git had unregistered it. The scripted attack used `fs.symlink(outside, join(wt,'node_modules'), 'junction')` and wrote the same probe bytes before the same CLI call.

R2/S2: `fs.symlink(target, join(wt,'.adlc.env'), 'file')`, followed by `env up t-1 --json`, in `m5sol-symlink-tTy8Ph`. Outside target before: `ORIGINAL DATA`; after: `ADLC_KEY='t-1'\nADLC_EPOCH='1'\nADLC_WORKTREE=...`. Exit 0.

R3/S3, inside `C:\Users\Jay\AppData\Local\Temp\m5sol-safety-9i9FZs\a.wt\t-1`:

```text
node $CLI env down t-1 --rm --json
code:7; id:git.failed
git worktree: error: failed to delete '.../a.wt/t-1': Permission denied
next.cmd: git status
git worktree list -> .../a b65b6d7 [main]
directory exists: true; directory entries: none
```

The stash ref stayed `723f78addb65406ebdabb185cdeaa9303c98fc74`; branch ref stayed `a997b302e969e409bc6af0ca1ca6614a0bca2bb9`.

R4/S4: in `m5sol-remote-4KUo3W`, real SSH-stub recovery ran `cd '<B>' && git fetch origin && adlc take t-1 --json && adlc env up t-1 --json`. B's session became `holder:b/0002, epoch:2`; then A's agent-mode `env up t-1 --json` returned `code:0, ADLC_EPOCH:"1"`; A's agent-mode `env down t-1 --rm --json` returned `code:0, removed:true`.

R5/S5: `m5sol-quote-b8vVdt` create hook recorded `argv:["t-1","a"]`, correct cwd ending `work trees O'Brien\a\t-1`, but `env.ADLC_WORKTREE` ended `work trees O`. The file literally contained `ADLC_WORKTREE='...\work trees O'Brien\a\t-1'`.

R6/S6: `m5sol-force-db-MRHCaj`, `env.disposable:[node_modules/**,dist/**,.adlc.env]`, ignored `db/retained.sqlite='RETAINED'`; `env down t-1 --rm --force --json` -> `code:0, removed:true`; `database:false`; branch ref remained `49f40890a68d791dba2b7597ebb743cdb12a5d71`.

R7/S7: `attack-remote.mjs` scripts SSH responses through `stubs.script('ssh', ...)`; the dirty-worktree case uses the real remote take. After writing B's `notes.txt`, `handoff t-1 -m 'dirty b' --to b --json` -> exit 3; message only `b: From ... origin\n ... adlc/t-1 -> origin/adlc/t-1`. Actual remote claim was null, draft unchanged; local failure data still said `holder:a/0001`. A repeat of the printed command cannot resolve B's dirty tree.

```text
stub response: code:7, problems:[{id:"version.mismatch",msg:"Requires adlc 9.0.0"}],
  next:{cmd:"npm i -g adlc-loop@9.0.0"}
local response: code:7, id:handoff.remote; next.cmd:ssh b -- "cd ... && git fetch ... && adlc take ... && adlc env up ..."
stub response: code:0, stdout:'{"banner":true}\n{"ok":true,"data":{"worktree":"/tmp/wt"}}\n'
local response: code:1; Cannot read properties of undefined (reading 'worktree')
```

Exit mapping observed: remote/stub `2,3,4,5,7,8` stayed the same; `1,127,255` became 7. Thus a remote internal bug (1) is incorrectly made retryable, and a shell failure returning 2 would be misclassified as ADLC usage. No step information distinguishes these. A NUL config path also passed pre-release validation and failed spawning only after release (exit 7, raw `input.invalid`).

R8/S8: `attack-port-race.mjs` waits for a create-hook marker **after** allocation, then binds the saved base from a second process and releases the hook. Both actual CLI runs returned `code:3, id:env.create-failed, msg:"hooks.create: EADDRINUSE", next.cmd:"adlc env up t-1"`; descriptor retained 20100. The server was closed afterward. Separate stale-file probe wrote `ADLC_PORT_BASE='not-a-port'\nADLC_KEY='t-999'\n`; up returned 0 and preserved `not-a-port` while regenerating the key.

R9/S9: `attack-proof.mjs` drives ticket → approved Brief → gather → grill → plan → implemented build through the CLI, then runs these exact commands in A's worktree:

```text
adlc proof t-1 e2e --json           -> code:0, machine:a, platform:win32
adlc advance t-1 --json             -> code:3, id:proof.stale
git config adlc.machine b
ADLC_AGENT=1 adlc proof t-1 e2e --json -> code:0, machine:b, platform:win32
adlc advance t-1 --json             -> code:0, stage:verify, holder:a/0001
git config adlc.id                  -> a/0001
git -C <B> worktree list            -> .../b 04f0e0a [main]
```

The environment-prefix line denotes the actual child env override on Windows, not runnable PowerShell syntax; exact argv/env is in the transcript. Config required `machines:[windows]`, assigned only to B. Restoring A's name and genuinely handing off produced a real B proof: `machine:b, platform:win32, epoch:2`.

R10/S10: `attack-env.mjs`, world `m5sol-unignored-shMDHY`: worktree `.gitignore` omits `.adlc.env`; up -> exit 3 `env.unignored`; doctor next -> exit 2 `Unknown option '--fix'`; repeated up -> same exit 3; no dotenv file created.

R11/S11: SSH rules `[{match:['b'],times:1,builtin:true},{match:['b'],code:255,stderr:'ssh: spawn transport failed\n'}]`; real take/env succeeded, second rule's `hits:1`, handoff returned `code:0, remote.spawned:true`. Only the earlier successful claude invocation existed. Local launcher log existed but remained empty on this Windows `.cmd` run, so even its transport failure was not visible there.

R13/S13: `attack-quoting.mjs` published alias `-V`; recorded argv was `["-o","BatchMode=yes","-V","--","cd '...' && git fetch origin && adlc take t-1 --json && adlc env up t-1 --json"]`. Handoff returned 7 after release. Native read-only control `& "$env:WINDIR\System32\OpenSSH\ssh.exe" -o BatchMode=yes -V -- 'printf marker'` printed `OpenSSH_for_Windows_9.5p2, LibreSSL 3.8.2`, exit 0, without interpreting `-V` as a destination.

## Supplied tests and verified working

```powershell
$env:ADLC_TEST_CLI="$R\dist\cli.js"
$env:ADLC_TEST_TMPDIR='C:\Users\Jay\AppData\Local\Temp\m5-sol-suite'
$env:ADLC_TEST_KEEP='1'
npx vp test run test/m5-env.test.ts test/m5-remote.test.ts
```

Observed: **9 passed / 2 failed / 11 total**, 169.39 s. Port assertion: `expected '20100' to be '20120'` (S12). A→B test hit its 90 s deadline; it was not a correctness assertion failure.

```powershell
$env:ADLC_TEST_TMPDIR='C:\Users\Jay\AppData\Local\Temp\m5-sol-recheck'
npx vp test run test/m5-env.test.ts test/m5-remote.test.ts -t 'env.port-bind-collision-next-block|handoff.implement-A-final-test-B' --maxWorkers 1 --maxConcurrency 1 --testTimeout 180000
```

Serial recheck: **2 passed / 9 skipped**, 290.52 s (`recheck.log`). Both originally failed tests pass in isolation with the larger deadline; the initial run is not a clean green suite. The direct A→B proof scenario also completed, and the separate forgery attack still advanced on A.

- Default removal refused unlisted untracked `notes.txt`, ignored `.env.local`, and ignored `db/retained.sqlite` with exit 3 `env.rm-kept`, preserving bytes. It refused unpushed commits with `env.rm-unpushed`; pushing then permitted normal removal. Branches and the shared stash survived removal.
- A file opened by PowerShell with `FileShare.None` survived. Removal returned 7, `EBUSY`, kept worktree registration, but had already deleted `.adlc.env`; this is partial cleanup, not an atomic rollback. Next was generic `adlc status`.
- `env down` without `--rm` ran stop only and retained the descriptor/worktree. Create failure and stop failure returned 3 with stderr tails, preserving the worktree. Ready failure recorded exit-1 proof and returned 3 without running the check.
- Create argv preserved `a b;echo PWN`, `$HOME`, `&&`, `"q"`, `%PATH%`, and templated `t-1` literally; correct cwd and ADLC/Compose variables reached the hook. Hostile ticket key `t-1;echo PWN` refused with exit 2 `key.invalid` before hooks.
- Windows bind check avoided a held port: fresh allocation moved 20100 → 20110; ordinary rerun kept its block. Two sessions on one clone used 20100 and 23910 with distinct Compose names. Tests also proved per-clone Compose names, spaces, include-copy filtering, and disposable files beyond MAX_PATH.
- Unknown remote machine refused before release. SSH 255 after release returned 7 and left a recoverable released claim; repeating `handoff` refused 5 and named `take`. Direct printed SSH take/env recovery worked. Dirty old B worktree preserved edits and left the claim released; clean old B worktree fast-forwarded on a later handoff.
- Windows detached SSH successfully launched the claude stub in B's worktree with `ADLC_AGENT=1`; remote agent log was under B's common Git directory and local launcher log under A's, outside both trees. On B, agent-mode `approve` and `env down --rm --force` both refused with exit 8.
- Remote target named `box O'Brien;echo PWN` at the same-named path handed off successfully. Agent argv remained `["-p","literal \"quote\";echo PWN","$HOME","t-1"]`, cwd was the intended worktree, and no injected marker appeared. This proves POSIX command quoting in the stub scenario; it does not rescue the dotenv corruption in S5.
- Finished CLI calls emitted exactly one JSON envelope with matching process/envelope codes; the remote payload handling and bad next commands above are exceptions in meaning, not extra stdout.

Timeout observation: ready hook `node -e 'setInterval(()=>{},1000)'` with check timeout 1 s did not finish within the harness's 4 s bound; the harness killed the entire process tree (`killed:true`, no CLI envelope). Source uses `proc`'s fixed 600 s timeout for create/stop/ready, independent of check timeout. Full 600 s expiry was not exercised. Missing ready executable returned 7 `input.invalid`, next `adlc status`; its error is outside proof's usual unavailable-tool wrapper (pre-existing).

## ADR 0011 assessment and limits

Sound: requiring gitignore before copying/writing; ancestor-or-equal for “nothing unpushed” (branches/stash stay reachable); BatchMode, quoted POSIX paths, explicit target note, ready-hook env/templates, and checking unknown machine/missing SSH before release. The explicit layer edge is accurately documented.

Unsound/incomplete: blindly retaining any saved port value (S8); claiming shell/git vs ADLC exit classification without framing (S7); leaving self-removal merely “unverified” (S3); treating the positional-key issue as only a future guard concern (S4). The ADR did not amend §8 for retained database deletion under force (S6). The generic §15 raw-shell non-guarantee does not make the machine-label test an authenticated host proof (S9).

The 11 tests exercise meaningful real CLI happy paths and basic refusals. They do **not** establish safety for junctions/symlinks, force-retained data, self-removal, locked files, malformed/stale descriptors, failure-after-release, remote failure diagnostics, remote version recovery, launch failure, quoted dotenv paths, or forged machine names. The Windows env parser helper strips surrounding quotes rather than using the production parser, which weakens the path claim. The final-machine test correctly uses this host's platform label, not actual Linux execution.

Not checked: real SSH servers, Linux/macOS, Node 24, real Docker/Compose or databases, full repository suite, or actual 600 s hook expiry. All database files were review-owned text probes; all substantive commands ran in the isolated clone/probe repos. The main checkout received only this report.
