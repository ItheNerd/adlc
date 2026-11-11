# M1 review: program design, leanness, agent/human surface

Scope: `bootstrap` @ `c6e1248`, `src/` + `skills/` + `cards/` + README + tests vs `docs/design/DESIGN.md`.
Executed: full README loop to verify in a scratch repo, git-call tracing shim,
`tsc --noEmit` clean, 39 fast tests green (`contracts/layers/budget/proc`).

## Findings

- **D1 (major)** `src/cli.ts:27-34` — human output dumps the whole session (~45 lines JSON) on start/advance/approve. → non-JSON prints one line `key stage state (+wait reason)`; full data stays in `--json`.
- **D2 (major)** `src/contracts.ts:195-210` — `--help` lists bare synopses, no Purpose; DESIGN §5 says help is generated from the table that has one. A new human learns nothing. → add purpose strings to the command table.
- **D3 (major)** `src/stages.ts:139-336` — `advance()` is a ~200-line all-stage switch (Repeated Switches + Divergent Change); verify/review/land/drop/split all land here next. → extract one internal gate fn per stage; same tests.
- **D4 (major)** `src/status.ts:28-55`, `src/tracker/markdown.ts:44-68` — `status` re-lists all tickets per row (`warnings()` → `list()`), and `get()` re-shows every file: O(T²) git spawns (traced 16 at T=1). M2 `perf.status-100-branches` will fail. → one tracker per command, memoize `list()` per process.
- **D5 (minor)** `src/stages.ts:29-40` — `next()` at verify/land suggests `adlc advance`, which always refuses (`milestone.boundary`); observed. → return `adlc status <key>` there.
- **D6 (minor)** `src/session.ts:89`, `src/tracker/markdown.ts:22,73` — frontmatter-split regex ×3 (Duplicated Code). → one `splitDoc()` in `contracts.ts` (pure); ~4 net lines saved.
- **D7 (minor)** `src/cli.ts:25` — `argv.includes('--json')` misfires when `--json` is a value (e.g. `-m "--json"`). → use parsed `v.json`.
- **D8 (minor)** `src/tracker/markdown.ts:80-87` — `write()` fetches again milliseconds after `loadConfig` fetched. → delete the second fetch; saves 7 lines + 1 spawn.
- **D9 (minor)** `src/proof.ts:56-144`, `src/session.ts:117-183` — successful `proof` = 32 spawns incl. 4× `rev-parse adlc/t-1`, 3× `worktree list`, 2× show session, 2× `config adlc.id` (traced). → thread tip/identity through; cache identity per process.
- **D10 (minor)** `src/config.ts:94-99` — template check scans `JSON.stringify(config)`; false-positives on literal braces (e.g. `run: [node, -e, "x={a:1}"]`). → scan only template-bearing fields.
- **D11 (minor)** `src/contracts.ts:64-68` — `putSection` silently drops unknown sections/body content. → carry unknown sections through (or refuse).
- **D12 (minor)** `src/git.ts:26-29`, `src/config.ts:119-130` — ad-hoc `Object.assign(Error,…)` instead of `Refusal`, though `contracts` is already imported. → use `Refusal` consistently.
- **D13 (minor)** `src/cli.ts:36-43` — `statusHuman` argv surgery gives `--human` two meanings by sniffing positionals; clever, untested. → keep + one comment + one `status --human` test.
- **D14 (minor)** `skills/adlc/SKILL.md` — missing: keep `--input` files outside the worktree (README knows; an in-tree file turns the next proof diagnostic). → add one line.
- **D15 (minor)** `cards/office-hours.md:8` — brief example uses double-quoted `\n` flow string; `contracts.ts:188` uses block scalar. Same value, drift risk, harder to hand-write. → unify card on block scalar.
- **D16 (minor)** `src/stages.ts:477` — card packet `size:` reads the Brief only, so pre-brief cards say `unsized` on a sized ticket (observed). → fall back to `ticket.size`.
- **D17 (minor)** `src/cli.ts:89` — `ticket new` advertises `--title` then overwrites it with the positional. → `rest[0] ?? v.title`.
- **D18 (minor)** `src/claim.ts:85-91` — crash between push and `update-ref` leaves no CLI recovery (start: exists/5, sync: missing/3); §3 lost-ack adoption missing. → adopt when remote names this clone at epoch 1 (M2 `lost-ack.*` owns the tests).
- **D19 (minor)** `src/proof.ts:74-79` — cwd refusal NEXT is `adlc next <key>` though the worktree path is known. → NEXT `cd "<worktree>"`.
- **D20 (minor)** `src/git.ts:45-49`, `src/stages.ts:292-294` — diff uses two-dot; §9 says `base.sha...HEAD` (three-dot). Same on linear history, over-counts after base merges. → three-dot.
- **D21 (minor)** `README.md:92` — literal `git add src test …` fatals when no `test/` dir (observed). → `git add src openspec/…` + "add test if present".
- **D22 (minor)** `README.md:24-35` — fresh-repo gaps: no minimal `verify.checks` example (user must invent argv), and worktree `npm ci` is meaningless without a package.json. → 5-line example + "skip if N/A".
- **N1 (nit)** `src/stages.ts:472` — rung lookup `escalate[max(0,rung)-1] ?? base` needs one comment.
- **N2 (nit)** `src/stages.ts:64`, `src/proof.ts:11` — `stop`, `selected` exported but used only in-file. → unexport.
- **N3 (nit)** `test/proc.test.ts:58` — `console.log` noise in passing test. → delete.
- **N4 (nit)** `src/cli.ts:31` — unknown command prints literal `null` before NEXT (observed). → print usage when data is null.
- **N5 (nit)** `src/tracker/markdown.ts:126` — `Adlc-Epoch: 0` sentinel for ticket writes is undocumented. → one comment.
- **N6 (nit)** `src/stages.ts:417,438` — `approve()` calls `brief()` outside `parsed()`: ZodError exit 2 without a fix example. → wrap it.
- **N7 (nit)** `package.json:26`, root `adlc-loop-0.0.0.tgz` — `npm pack` drops the tarball in the repo root (gitignored but clutters). → `--pack-destination`.
- **N8 (nit)** `src/cli.ts:105-111` — keyless `next` outside a worktree is untested. → one test.

## Performance (traced, 1 ticket / 1 session)

| Command | Git spawns | Notable repeats |
|---|---|---|
| `status t-1` | 16 | ticket list ×2, `rev-parse origin/adlc/t-1` ×2 |
| `next t-1` | 14 | `rev-parse adlc/t-1` ×3 |
| `proof t-1 unit` (write) | 32 | rev-parse ×4, worktree list ×3, show session ×2 |
| `advance t-1` (refused) | 13 | clean |

Baseline is 5/command (3 resolve + fetch + config show) and fine. The waste is
re-resolution, never the checks themselves. D4/D8/D9 cover it; M2 owns batching.

## Delete list (~13 lines)

- `src/tracker/markdown.ts:80-87` second fetch — 7 lines (D8).
- `test/proc.test.ts:58` log line — 1 line (N3).
- Frontmatter dedup to one helper — ~4 net (D6).
- Two `export` keywords (N2) — 0 lines, narrower interface.

## What is well designed, keep it

- `contracts.ts`: pure validators, zod enums for stage/kind/reason/size, `Refusal`/`requireThat` idiom used everywhere; syntax-vs-existence cite split keeps I/O out.
- Plumbing write (`commitFile` + index isolation + trailers) with `state-write.ignores-staged-files` proving staged work survives.
- Lock shared by tracker and session in `git.ts` (ADR 0002) without breaking layers; `layers.test.ts` enforces §11 and self-tests.
- Envelope + `NEXT:` discipline with a table-driven every-exit-has-next test; refusal messages observed all actionable.
- Tests run the packed binary against hermetic bare origins; names mirror M1 acceptance IDs 1:1 (all 30 covered, plus 4 extra).
- SKILL.md 28/100 lines, cards ≤17/40, near-zero filler; the repeated closer is justified (cards stand alone); budget tests pin it.
- Strict schemas (`strictObject`, state/wait refine, key match) and unknown-input rejection with complete examples in `problems[].fix`.
- Proof before/after guard with honest diagnostic discipline; `approve`/`--steal` human-only fence via `ADLC_AGENT` + exit 8.

## README quickstart (followed literally)

Passed end-to-end to verify: ticket → start → card → brief → approve → evidence →
decisions → tasks+scope → implement → proof → advance → status. Friction: D21
(fatal), D22 (invent checks, skip `npm ci`), literal `src/cli.ts:1` correctly
refused as warned, `start`/`advance` human dumps (D1), verify NEXT loop (D5).

## Scaffolding

`src/` + `tracker/` matches §11 names/budgets; `templates/`, `AGENTS.md`,
`CLAUDE.md` correctly absent pre-M3; flat `test/` is right at this size (no
premature `unit/` split); no stubs needed yet — all correct YAGNI. Workflows
(`ci`/`release`), `scripts/packed-bin.mjs`, `assets/icon.svg` present.

## Verdict

M1 is clean, lean, and honest: real depth in `contracts`/`git`/`session`,
no speculative modules, no dead code of note, specs covered test-for-test.
Fix D1/D2/D5 (cheap surface wins) and split `advance` (D3) before M2 grows it;
memoize the tracker (D4) before the M2 perf test. **Approve with follow-ups.**
