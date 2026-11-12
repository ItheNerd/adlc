# Coding standards

Read by the **reviewer**, not the implementer. These are judgement calls no linter can make; anything mechanical is
a test or lint rule instead. Cite a breach by rule ID and severity (`blocker | major | minor`), e.g. `T2 blocker`.
Each rule names the finding it came from: `C*` = [M1 correctness review](docs/reviews/m1-opus.md), `D*`/`N*` =
[M1 design review](docs/reviews/m1-spark.md). The spec ([DESIGN.md](docs/design/DESIGN.md)) outranks this file.

## Modules and boundaries

- **M1 A behaviour lands in the module DESIGN §11 assigns it, behind an interface smaller than its body (deep).**
  Why: shallow growth spreads one change across files. Good: `src/contracts.ts`, one pure validator per section.
- **M2 Per-stage logic is one gate function per stage reached from a table, not one more `case` in a shared switch.**
  Why: D3, `advance()` grew to ~200 lines that M2–M6 would all edit. Good: `inputSchemas`/`examples` in `src/contracts.ts`.
- **M3 One concept, one helper. A second copy of a parser, regex, example or format string is a finding.**
  Why: D6 (frontmatter split ×3) and D15 (two spellings of the Brief example) drift apart. Good: `refuse` and the problem catalogue (`templates/problems.json`).
- **M4 A user or config fault is a `Refusal` with an id and a next command; a plain `Error` means exit 1, a real bug.**
  Why: C12, C13, D12 turned user faults into "internal bug" or "retryable". Good: `guardFile` in `src/git.ts`.

## One writable authority per fact

- **A1 Each fact has one home and one writer; anything computable is derived on read, never stored twice.**
  Why: DESIGN §1 "one fact, one home"; D16 read size from one of two homes. Good: `writeSession` in `src/session.ts`.
- **A2 Where two records describe one thing (ticket vs Brief, local vs origin), the code names the winner and the
  refusal tells the human how to reconcile the loser.** Why: C17 put the human in an approve/stop loop.
- **A3 A file other processes read is written atomically (temp file, then link or rename).**
  Why: C11, a crash between `open('wx')` and write left a lock nobody could evict. Good: CAS `update` in `src/git.ts`.

## Trust boundaries

- **T1 Validate where data enters (`--input`, frontmatter, `adlc.yaml`, `gh` JSON, paths from git) with a strict
  schema, once, before use.** Why: validated data can be trusted downstream. Good: `keySchema` before any ref or path; `src/config.ts`.
- **T2 Agent text is data, never structure: refuse input a later parser would read as a heading, section, trailer
  or frontmatter.** Why: C1, a `## Answers` line inside `--input` evidence forged a human answer.
- **T3 Unknown content is refused or carried through, never silently dropped.** Why: D11 (`putSection`).
- **T4 Every check that can refuse runs before the first externally visible write (push, ref update, tracker commit).**
  Why: C6, `start` pushed then failed `worktree add`, stranding the session. Good: the before/after guard in `src/proof.ts`.
- **T5 Compatibility before shape: check the version with a minimal schema, then parse the full one.**
  Why: C9, a newer config key hid the version-mismatch exit 7 behind an exit 2.
- **T6 Aggregate reads isolate failures per record: one bad session or ticket is a problem row, not a crash.**
  Why: C7, one corrupt session took down `status` for every ticket.
- **T7 A command that judges repo state runs bound to the session worktree, as `proof` is.**
  Why: C10, `advance` validated cites against `main`. Good: the worktree check in `src/proof.ts`.

## Human-owned vs agent-owned data

- **H1 Human-owned data (answers, approvals, waivers, blockers, `needs-review`, waits) lives in fields or positions
  only human-only commands write; no agent channel can reach them by construction, not by convention.**
  Why: C1. Good: `blocked_by` removal guard in `src/tracker/markdown.ts`.
- **H2 Every path that clears a human stop or human-owned data refuses under `ADLC_AGENT=1` (exit 8) or while a
  wait is open (exit 4). Check every command, not only `approve`.** Why: C4, `regress` cleared an `irreversible` stop.
- **H3 A transition moves exactly where the spec says from every stage it can fire in; approval never skips a gate.**
  Why: C3, approving a scope-change jumped to grill, skipping gather and approve-brief.

## Refusals and output

- **O1 `next.cmd` is the command that makes progress from this state, runnable as printed with real key and quoted
  path. `adlc --help`, a command that refuses again, or a loop is a finding.**
  Why: C6, C7, C8, D5, D19 all sent agents round in circles. Good: `guardFile` → `git diff HEAD -- <path>`.
  Exception: at a stage whose input must be produced first, NEXT is the card (`adlc next <key> --card`) and `why`
  names the submitting `advance` (Spark M6 m12).
- **O2 The exit code matches its DESIGN §5 class; 7 only when a retry can succeed.**
  Why: C8 (missing file was 7, should be 2) and C12 (lost CAS was 7, should be 5).
- **O3 Human output is one line of state plus `NEXT:`; full data only under `--json`.** Why: D1, D2, N4.

## Naming

- **N1 One concept, one name across CLI flags, `adlc.yaml` keys, frontmatter fields, section headings, problem ids
  and the DESIGN §1 glossary. A new term enters the glossary in the same change.**
  Why: strict schemas refuse the synonym an agent guessed. Good: `stages`, `reasons` enums in `src/contracts.ts`.
- **N2 One flag, one meaning; a positional and a flag never both set the same field.** Why: D13 (`--human`), D17 (`--title`).

## Git semantics

- **G1 Gate inputs state their git semantics explicitly: `--no-renames`, `base...HEAD` (three-dot), `-z` for paths,
  no unbounded pathspec lists in argv.** Why: C2 (a rename slipped the scope gate), D20, C16 (Windows argv limit).

## Tests

- **Q1 A test is named for the behaviour, using the DESIGN §12 acceptance id where one exists.** Good: `test/m1.test.ts`.
- **Q2 A test fails if the feature breaks: assert the specific `problems[0].id` or message, and give every refusal
  test a positive control.** Why: C18, `plan.ac-uncovered-refused` passed on any parse error; `brief.ml-needs-H`
  would pass if m/l always refused.
- **Q3 No rule-mirroring: reach the state through the CLI, never by writing it and asserting it back.**
  Why: C18, `rounds.monotonic-across-regress` tampered `plan=1` and checked it was still 1.
- **Q4 Every fixed blocker or major ships the review's reproduction as a regression test.** Why: C18, none for C1–C4.
- **Q5 End-to-end tests drive the packed CLI against a bare origin; unit tests only for pure modules (DESIGN §13).**
  Good: `test/helpers/`.

## Leanness

- **L1 Speculative code is a finding: code for a later milestone, a flag, option or config key no spec row or test
  needs, an abstraction with one caller, a second fetch "to be safe".** Why: D8, N2; Spark's M1 verdict credits the
  absence of these. Delete it.
- **L2 Use what exists: a house helper, then the standard library, then a bundled dependency. A new dependency
  needs an ADR.** Why: R3 bundles exactly `yaml`, `zod`, `cross-spawn`.
- **L3 A spec deviation is an ADR line; a known limit is a `shortcut: <limit>, <when to upgrade>` comment.**
  Why: C14, `max_live_sessions` went unenforced and unrecorded.
- **L4 Comments are one line of _why_ the code cannot show.** Why: N1, N5 needed one; most lines need none.

## Windows safety

- **W1 A timeout or kill works on `.cmd` shims: kill the process tree, settle on `exit` plus a drain timeout.**
  Why: C5, `adlc proof` waited 24 s for a 2 s timeout on `npm`/`vp` checks.
- **W2 Paths are built with `path.join`/`resolve`, compared after `resolve`, turned into `/` only for git and
  globs, and quoted in printed commands.** Why: spaces and `\` break copied next commands (DESIGN M5 tests).
- **W3 Text is CRLF-normalised before hashing or parsing.** Why: a Windows checkout must not drift a Brief hash.

## Performance

- **P1 Count git spawns per command: batch (`cat-file --batch`, one `for-each-ref`, one `fetch`), never per-row
  spawns, never O(N²).** Why: D4 (`status` re-listed tickets per row), M2 `perf.status-100-branches` (< 5 s).
- **P2 Resolve once, pass down: tip SHA, identity, worktree path and the tracker travel as arguments.**
  Why: D8, D9, one `proof` made 32 git spawns, 4 of them the same `rev-parse`.
