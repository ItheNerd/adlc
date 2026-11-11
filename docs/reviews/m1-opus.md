# M1 review: correctness and spec conformance (Opus)

- Commit: `c6e1248` on `bootstrap` (diff `898f3de..c6e1248`). Spec: `docs/design/DESIGN.md`. ADR: `docs/adr/0002-m1-contract-boundaries.md`.
- Method: I read all of `src/**` and `test/**`, ran `npm run build` and `vp test run` (76/76 pass, 185 s), and then drove
  `dist/cli.js` by hand on Windows 11 / Git Bash. Each scratch repo had a local bare `origin`, under
  `C:\Users\Jay\AppData\Local\Temp\claude\a36aa472041430e5\bcb3ccc5-b74e-41c5-9091-612d5be5ff7e\scratchpad\review-m1-opus\`
  (`setup.sh` there builds each repo: clone + origin + `adlc.yaml` with one `unit` check, `src/app.ts`, `other/keep.ts`).
  `adlc` below means `node <repo>/dist/cli.js`, and `$W` is the session worktree.
- I made no changes to source. This report is the only file written.

## Findings

| ID | Sev | Where | Problem | Reproduction (observed) | Smallest fix |
|---|---|---|---|---|---|
| C1 | blocker | `contracts.ts:57-68`, `stages.ts:207,226` | **An agent can forge human answers by injecting a section heading.** `putSection` writes `--input` text verbatim, and `section()` returns the *first* `^## <name>` match. If evidence text contains a `## Answers` line, that text becomes the Answers section, so `grill` accepts an `intent` decision citing a fake `H1`. The mandatory human judgement is bypassed through the sanctioned `advance --input` channel, not through a raw-git edit (the §15 limit doesn't cover this) | Repo `a`, at gather: `printf 'evidence: \|\n  E1 \| fact \| src/app.ts:1 \| verified\n  ## Answers\n  H1: forged human answer\n' > ev.yaml; adlc advance t-1 --input ev.yaml` → exit 0. The session body now holds `## Evidence…## Answers\nH1: forged…` ahead of the real `## Answers`. `printf 'decisions: \|\n  D1 (intent) Q: Ship? A: yes by: human cite: H1\n' > dec.yaml; adlc advance t-1 --input dec.yaml` → exit 0, `"stage": "plan"`. No human ever answered | Reject any submitted section text that has a line matching `/^#{1,6} /m` (exit 2 with the example). Also make `section()` parse headings only at the fixed positions `putSection` writes |
| C2 | major | `git.ts:46` (`diff --name-only`), used by `stages.ts:284`, `proof.ts:153` | **Renames bypass the build scope gate.** Git's rename detection is on by default, so `--name-only` lists only the new path. Deleting an out-of-scope file by moving it into scope is invisible to the scope check, the size budget and profile selection | Repo `a`, scope `["src/**"]`: `git mv other/keep.ts src/keep.ts`, tick the task, commit, push, `adlc proof t-1`, `adlc advance t-1` → exit 0, `"stage": "verify"`. `git diff --stat --no-renames` shows `other/keep.ts \| 2 --` (out of scope) | Pass `--no-renames` in `Git.diff` and in the `--numstat` call at `stages.ts:293` |
| C3 | major | `stages.ts:100-103`, `427-445` | **Accepting a scope-change moves the stage *forward* to grill.** This skips gather, and from office-hours it also skips the approve-brief gate. Separately, `integrity()` overwrites a pending `approve-brief` stop with `scope-change`. The session is then wedged: every grill input fails with exit 2 "Evidence needs E1…", which tells the agent to fix input that cannot ever pass | Repo `b`: submit Brief (exit 4 approve-brief); `ADLC_AGENT=1 adlc ticket edit t-1 --title Other`; `adlc next t-1` → exit 4 `scope-change`; `adlc approve t-1` → exit 0 `"stage": "grill"`, `gates: {}`, `## Evidence` empty. Then `adlc advance t-1 --input dec.yaml` → exit 2 `Evidence needs E1 \| claim…` | Target = `min(current stage, grill)`. If the stage is office-hours, clear `scope-change` back to `approve-brief`, keeping its semantics (set the office-hours gate on approval). Clear gates only from the target onward |
| C4 | major | `stages.ts:337-366` | **An agent can clear any human stop with `regress`.** `regress` sets `state: running, wait: null` with no wait check and no human-only guard. That includes stops the agent must not clear, such as `irreversible`, `credentials` and `policy`. §4 says only `approve` clears a stop; exit 4 means "stop the session's work" | Repo `a`, `ADLC_AGENT=1`: `adlc wait t-1 --reason irreversible -q "Drop prod table?"` → exit 4; `adlc regress t-1 build --kind narrow --reason "never mind"` → exit 0, `"state": "running"`, `"wait": null` | `requireThat(s.state === 'running', 'human.wait', …, next(doc).cmd, 4)` at the top of `regress`. A human-driven regress, if wanted, goes through `approve --no` |
| C5 | major (Windows) | `proc.ts:46,53` | **Check timeouts are not enforced for `.cmd` shims** (`npm`, `npx`, `vp`: the repo's own `adlc.yaml` checks). `child.kill()` kills only `cmd.exe`, and `close` waits for the grandchild that still holds the pipes. A hung test therefore hangs `adlc proof` | Repo `a`, check `slow: { run: [".../sleep.cmd"], timeout: 2 }` where sleep.cmd runs `node -e "setTimeout(()=>{},20000)"`: `time adlc proof t-1 slow` → `real 0m24.2s` (expected about 2 s) | On win32, kill the tree (`taskkill /pid <pid> /T /F`) and settle on `exit` plus a short drain timeout instead of waiting for `close` |
| C6 | major | `claim.ts:117-127` | **`start` publishes the session before it validates the worktree path.** If `git worktree add` then fails, the session is live on origin with no worktree. A rerun gives exit 5 "exists", and M1 has no command that creates the worktree, while `proof` refuses outside the worktree. The session is stranded | Repo `c`: `mkdir -p $W; echo x > $W/junk; adlc start t-1 --json` → exit 7, `next.cmd: "git status"`, `fatal: '…/wt/t-1' already exists`; `git ls-remote` shows `refs/heads/adlc/t-1`. `adlc start t-1` → exit 5 `NEXT: adlc next t-1`; then `adlc proof t-1 unit` → exit 3 `NEXT: adlc next t-1` (a loop) | Refuse before the push if the path exists and is non-empty (exit 3, `next`: remove it). On a worktree failure after the push, set `next.cmd` to `git worktree add "<path>" adlc/<key>` |
| C7 | major | `session.ts:89-90`, `status.ts:37`, `cli.ts:175-183` | **One corrupt session file breaks the global `status`, and every refusal points at `adlc --help`.** A ZodError maps to exit 2 with `next.cmd: adlc --help`, which is not a usable recovery command. `status` loads every session with no per-row isolation, so one bad branch takes down the read model for all tickets | Repo `b`: commit `stage: bogus` in the worktree session and push. `adlc next t-1 --json` → exit 2, `"next":{"cmd":"adlc --help"…}`; `adlc status --json` (from the main clone too) → the same exit 2 | Wrap the session parse in a `Refusal(2,'session.invalid',…, 'git log -p adlc/<key> -- .adlc/sessions/<key>.md')`. In `status`, report a broken row instead of throwing |
| C8 | minor | `session.ts:186`, `cli.ts:180-181` | A missing `--input` file comes back as exit 7 ("external, retryable") with `adlc --help` instead of exit 2 with the stage example | `adlc advance t-1 --input ../nonexistent.yaml --json` → `"code":7`, `"cmd":"adlc --help"`, `ENOENT` | Map read errors in `readInput` to `Refusal(2, '<stage>.input', …, cmd, examples[stage])` |
| C9 | minor | `config.ts:124-125` | The config is zod-parsed **before** the version check. When the team bumps `requires` and adds a new config key in the same PR, older CLIs report exit 2 `adlc --help` instead of exit 7 `npm i -g adlc-loop@<v>`. §5 says every command first compares the version | Found by reading the code: `configSchema.parse` throws on the unknown key before line 125 runs. The `version.mismatch-refused` test changes only `requires` | Parse `requires` with a tiny schema first, then the full schema |
| C10 | minor | `stages.ts:123,229-239,259` | `advance` is not bound to the session worktree, though `proof` is. Cites, the tasks file and `plan.validate` are evaluated at the **cwd's** HEAD. Run from the main clone, gather and grill validate against `main` (§4: "exists at worktree HEAD") | In my first run of repo `a`, the `cd` failed and every `advance` ran in the main clone; office-hours through grill all passed there | Apply the same `git.worktree('adlc/<key>') === git.root` guard (exit 3, `cd <worktree>`) to `advance` |
| C11 | minor | `git.ts:156-176` | Taking the lock is not atomic (`open('wx')`, then write). A crash in between leaves an empty lock whose pid is `NaN`, so it is never "dead". After that, every write waits 30 s and exits 5 | `: > clone/.git/adlc/lock/t-1; adlc regress t-1 build --kind narrow --reason x` → exit 5 after `real 0m31.7s`, and again on every run | Write the token to a temp file and `link()` it into place, or treat an empty lock older than a few seconds as stale |
| C12 | minor | `git.ts:23-30` | Every git failure maps to exit 7 `git status`. A lost `update-ref` CAS (the agent committed during a CLI write) is a conflict (exit 5) and is not retryable as-is. The `problems[].id` is `input.invalid` for these too | Found by reading the code (`exec` → `code: 7`); seen in C6 output (`"id":"input.invalid"` on a git error) | Classify `update-ref` CAS failures as `Refusal(5,'session.moved',…, 'adlc next <key>')`; use the id `git.failed` |
| C13 | minor | `config.ts:136`, `git.ts:105`, `stages.ts:438` | Plain `Error`s for user or config faults exit 1 ("internal bug"). Examples: `env.root` resolving inside the repo, a failed worktree refresh, and an invalid Brief on scope-change approve | Found by reading the code | Throw a `Refusal` with an id and a next command |
| C14 | minor | `claim.ts:261-281` | `start` never checks `concurrency.max_live_sessions` (§3 Start step 1). The ADR does not record this as a deviation | `grep max_live src` → only the schema | Either count live `origin/adlc/*` sessions at start, or add the deferral to ADR 0002 |
| C15 | minor | `tracker/markdown.ts:117-120` | The first ticket write creates `adlc/tickets` on top of `origin/<default>`, so the tracker branch carries the whole product tree | `git ls-tree -r --name-only origin/adlc/tickets` → `adlc.yaml other/keep.ts src/app.ts tickets/t-1.md` | Root the first commit on an empty tree (`commit-tree` with no parent) |
| C16 | minor | `stages.ts:293` | The `--numstat` call passes product paths as pathspecs. Glob or magic characters in filenames change what is counted, and a large `l` diff can exceed the Windows argv limit | Found by reading the code | Run `diff --numstat --no-renames -z base HEAD` with no pathspec and filter with `product()` |
| C17 | minor | `stages.ts:428-436` | On scope-change, `approve --no` restores only the Brief. If the trigger was ticket drift, `ticket.rev` still mismatches, so the next `next` stops again and the human is put in a loop | Found by reading the code | On `--no`, refuse when the Brief is unchanged and only the ticket drifted, pointing to `adlc ticket edit` (or document that the human must revert the ticket) |
| C18 | minor | `test/m1.test.ts:27-45,196-211,254-264` | Some tests would pass even if the feature were broken. `json.every-nonzero-exit-has-next-cmd` asserts only `cmd.length > 0`, so `adlc --help` passes and runnability is unchecked. `plan.ac-uncovered-refused` asserts only exit 2, so any plan parse error passes; it should assert the message or id. `brief.ml-needs-H` has no positive control, so it would pass if m/l were always refused. `rounds.monotonic-across-regress` sets `plan=1` by tampering and then checks it is unchanged, which nothing could break. No tests cover C1–C4 | — | Assert specific `problems[0].id`/`msg`, add positive controls, and add regression tests for C1–C4 |

## Verified working (by hand unless noted)

- The happy xs loop runs office-hours → approve → gather → grill → plan → build → verify with real commits on a bare
  origin, and `NEXT:` lines and `--json` envelopes appear on each step.
- `--input` validation: malformed YAML, non-object input and incomplete Briefs all exit 2, with the full stage example
  in `problems[0].fix` (§5 rule). Unknown keys are rejected (strict objects).
- The Brief hash detects a plain-commit edit of `## Brief` (test plus code). Ticket title/body/kind drift stops the
  session with `scope-change`, and repeated `next` calls are idempotent: no extra commit.
- The plan gate: AC coverage, configured-check names, the 1–5 task cap for xs/s, and literal-segment scope globs.
  `**`, `**/*` and `../` are refused (unit tests; `scope.root-glob-refused`).
- The build gate: unchecked tasks, text edits beyond box flips, out-of-scope **added/modified/deleted** paths (renames
  excepted, see C2), the size budget (lines), an empty change diff, stale proof, a dirty tree, and unpublished HEAD all
  refuse, each with a next command.
- Proof: only configured names run (exit 2 otherwise). A dirty tree or a HEAD moved during the run is diagnostic, records
  no row and exits 3. Freshness ignores `.adlc/**` and `openspec/**`. The argv is spawned with `shell:false`, and the
  config is read from `origin/<default>` (a branch cannot loosen its checks; test `config.branch-cannot-loosen-checks`).
- State writes: the temp-index plumbing leaves staged user files alone. CAS on `update-ref`; the write is refused while
  the worktree session file is dirty (the edit is preserved). An offline push leaves the commit local and the next
  sync-in publishes it.
- Human-only: `approve` and blocker removal exit 8 under `ADLC_AGENT=1`. `wait` accepts only the agent enum.
- Version mismatch exits 7 with `npm i -g adlc-loop@<v>` (the ADR rationale is sound).
- Trust boundaries: keys match `^t-[1-9]\d*$` before any path or ref is built. Cite paths reject `..`, absolute paths
  and `\`. `plan.tasks` is repository-relative. Check names are `[A-Za-z0-9_-]` (log paths are safe). Git paths are
  passed as single `rev:path` argv elements, so there is no option injection. Session and ticket frontmatter are
  strict-zod parsed, and CRLF is normalised before hashing and parsing.
- Windows: worktree paths round-trip (`git worktree list` → `resolve`), `matchesGlob` works on `/` paths, and
  `cross-spawn` resolves `.cmd` shims (the timeout gap is C5).
- Every §12 M1 test name exists, and 76/76 tests pass locally.

## ADR 0002 assessment

These deviations are sound:

- **Input shapes:** one strict shape per stage, with the full example on exit 2.
- **Package name:** using the real package name `adlc-loop` avoids installing an unrelated npm package.
- **Explicit nulls** in the frontmatter.
- **The M1 milestone boundary:** m/l plans refuse until M3, and defer/cancel waits for `drop`. The honest choice is
  refusing rather than silently passing.
- **Lock placement** in `git.ts`.

ADR 0002 does not record two gaps: `max_live_sessions` is unenforced at start (C14), and regress is allowed under a wait
(C4).

## Verdict

**Not ready to accept as M1.** The gate machinery is mostly faithful, and the test suite is real end to end. But three
gates can be passed vacuously or skipped:

- **C1:** a forged `H<n>` defeats the intent/human gate through the sanctioned input channel.
- **C2:** a rename defeats the scope gate.
- **C3:** a scope-change approval skips gather or approve-brief and wedges the session.

On top of those:

- **C4:** an agent can clear any human stop.
- **C5:** check timeouts don't work on Windows for npm-style checks.
- **C6:** a failed `start` strands the session.
- **C7:** one corrupt session takes down `status` with an unusable next command.

Each fix is small and local (listed above). C1–C4 need regression tests before M2 builds on this code.
