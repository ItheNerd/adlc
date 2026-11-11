# ADR 0015: M4 fix pass: merge integrity, the CI witness, one-file tracker adapters

2026-11-11. Answers [m4-opus.md](../reviews/m4-opus.md) (F1–F17) and [m4-sol.md](../reviews/m4-sol.md)
(S01–S14). Supersedes ADR 0010 §3 and the lenient guard and doctor contract of §4. DESIGN.md is edited in
the same change: §2 (GitHub key, `x-*`), §9 (land invariant, steps 4–6, CI witness), §10 (doctor 15, 17,
`--ci`), §11 (composition), §15 (two rows), §16 (tracker adapter, ticket metadata).

## 1. The invariant

The merged commit is exactly the reviewed and verified head, merged into the intended base, with required
CI green on that exact head, and nothing is written to the session branch once the PR exists. Stated at the
top of `src/land.ts`. What holds each clause:

| Clause | Mechanism | Findings |
|---|---|---|
| Reviewed and verified head | The PR head must be the published tip, with no product change since `gates.verify.sha` **or** `review.sha`, and no open blocker or major. `doctor --ci` applies the same predicate | F9 |
| Intended base | `gh pr list --head adlc/<key> --state open`: exactly one PR, into the default branch, not cross-repository; any other is exit 5 `land.pr-stray` with `gh pr close <n>` | F1 |
| Integrated by land | An open PR whose head still holds `.adlc/evidence/<key>` or an unarchived plan was not opened by steps 1–3: land closes it and runs them | F2 |
| CI green on that head | One `gh pr checks` read after the head check, then `gh pr merge --match-head-commit` | — |
| Human stop | `merge` ∈ config `human` ∪ session `human`; a session edit cannot remove it. `status` derives the stop the same way | F5 |
| No writes after the PR | At land a change session's `integrity` refuses drift without writing (exit 4, NEXT regress material); `approve` runs it before merging. `regress`, `drop` and `approve --no` call `land.leave`, which reads the PRs strictly and closes every one before the write; the pre-sync guard refuses the other writers and reads strictly too | F3, F4, F6, S03 |

Deviations a reader should know:

- **Drift at land is two steps.** The scope-change stop cannot be written while a PR may be open, so the
  refusal names `adlc regress <key> grill --kind material`; the stop is written by the next command after
  the PR is closed. Before land nothing changes.
- **`regress` and `drop` validate first, then close the PR** (S03). The hook is one optional field,
  `leave`, on the `stages` extension, wired in `cli.ts`.
- **`take --steal` still refuses while the PR is open** (a claim commit would move the PR head). Its NEXT
  is now `adlc approve <key>`: a human merges, or refuses with `--no`, which closes the PR and frees the
  branch (F16).
- **`sync` still publishes a holder's local commits** before `land`, `next` or `regress` run. Those are the
  agent's own commits; a product change among them makes the head check fail, so nothing unverified merges.

## 2. The CI witness

`templates/ci.yml` is now a single job, `adlc`, on `pull_request_target`. GitHub runs that event from the
base branch's copy of the workflow, so a PR that edits or deletes the file does not change what judges it
(F8). The job checks the PR head out as data, reads `requires` from the base `adlc.yaml` (first token only,
validated: F17) and runs `npx … -C "$GITHUB_WORKSPACE" doctor --ci` from `runner.temp`, so npm never reads
an `.npmrc` from the PR. `doctor --ci` runs only the session check: checks 15 and 17 need `gh` and a token
the runner does not have, and used to turn every PR red (the rest of F7).

Project checks execute PR code, which must never run under `pull_request_target`, so they are no longer in
the template: they are the adopter's own `pull_request` workflow, shown as a comment (S09, F17).

What the tool cannot guarantee, and what it does instead (DESIGN §15 row added):

- Classic branch protection binds a required check to a **name**, not a workflow file. A PR could add a
  workflow reporting a check called `adlc`. Not verified against GitHub how two same-named runs are judged.
- Labels can be set by anyone with triage rights, including an agent's `gh` token.
- Therefore: doctor 17 requires the witness on `origin/<default>`, on `pull_request_target`, with its file
  under `protect.paths` (so the witness fails any PR touching workflows without `adlc-protected`); doctor 15
  and land refuse **agent merge** (exit 8) unless a witness job is among the required checks and the branch
  is strict or queued. Human merge stays the default and the last line.

`doctorChecks` is `{ local, ci }` instead of a positional array (S07); the check type stays one line in
`contracts.ts`.

## 3. Tracker adapters

A third adapter is **one new file plus one registration line** (and its import) in
`src/tracker/index.ts`. Removed touchpoints: the `tracker.kind` enum in `config.ts` (now any non-empty
string, refused at the registry with exit 2 naming the registered kinds), the `init --tracker` list in
`setup.ts` (derived from the registry), the `kind === 'github'` branch in `land.ts` (now the adapter's
optional `closing`), the registry inside `github.ts`. The contract is the documented `Tracker` type (S05).
Keys stay `t-<n>` (ADR 0010 §2); native keys remain a core change.

- **S01.** The JSON-wide key rewrite is gone. Rules return `{ changed: Ticket[], result }`; each adapter
  persists that. GitHub remaps only `blocked_by` and the returned `key`/`children`.
- **S02.** `done` reads one listing of `.adlc/sessions/` on the default branch, and the snapshot batches
  session files by session branch instead of by markdown ticket. `status` on GitHub no longer spawns git
  per issue. Markdown `status` costs one more `ls-tree` (8 git spawns for 100 branches; the test allows 8).
- **R56 `x-*`.** Markdown frontmatter keeps and ignores `x-*` keys; GitHub reads and re-emits
  `x-<name>: <value>` body lines. Neither enters `ticket.rev`. Test `ticket.x-keys-preserved`.
- **F12, F13.** Labels may not start with `-`, and `gh label create` gets them after `--`. GitHub body lines are
  case-sensitive; a blocker or parent that is not `#<n>` makes the issue an invalid row.

## 4. Other findings

Fixed: F10/S11 (gh stderr classes: moved head 5, policy 3, auth; exit-7 NEXT is the retry), F11 (403 on the
strict flag is exit 7), F14 (cancelled → rerun; nothing reported → `adlc land`), S04 (PR table and
`ci.ui-cite` use `review.ac_confirmed` per AC, not text scraping), S06 (`stages.regressTo` is the one
regression transition and records its reason; `git.commitMessage` is the one trailer format), S08 (rules
read only when not strict; labels created once per mutation), S10 (card), S12 (this DESIGN sync), S13
(`ci.*` and `doctor.*` tests drive the packed `adlc doctor`), S14 (workflow events parsed structurally).

Skipped, with reasons:

- **F15** (markdown → GitHub switch reuses `t-<n>`): no signal says which tracker wrote a session file, and
  the check would live in `setup.ts`. Recorded as a DESIGN §15 limit.
- **S10, `land --help`**: needs a per-command help field in `contracts.ts` and `cli.ts`, both at their caps
  and outside this pass. `adlc next <key> --card` prints the land card.
- **S08, one protection read per invocation**: an agent merge on a fresh PR reads the branch twice (before
  the PR, and at the merge). One extra `gh` call on the rare path; threading it cost more lines.
- **S02, absent-object cache**: not needed once `done` uses the listing.

## 5. Sizes

Non-blank lines, before → after, and the caps in `test/budget.test.ts` (measured size rounded up to ten):

| Module | Before | After | Cap |
|---|---:|---:|---:|
| `land.ts` | 315 | 328 | 330 (was 320) |
| `tracker/github.ts` | 206 | 234 | 240 (was 210) |
| `tracker/index.ts` | 77 | 84 | 90 (was 80) |
| `tracker/markdown.ts` | 287 | 244 | 250 (was 290) |
| Runtime total | 4,925 | 4,945 | 4,950 (unchanged) |

`land.ts` misses the 260 target and `tracker/github.ts` the 190 target. `land.ts` still holds the doctor
checks (protection, witness, the `--ci` session check: about 75 lines) that DESIGN §11 counts under
`setup.ts`, which another pass owns; without them it is about 250. The fixes added the witness reader,
the stray-PR and leftover-PR rules, the gh error classes, the strict-flag read and `x-*` lines; the
deletions (typed mutation plan, shared regression and trailer helpers, the review record instead of
scraping, tables for CI states) paid for most of it.

## 6. Edits outside the M4 modules

`stages.ts` (frozen integrity at land, `regressTo`, the `leave` hook), `cli.ts` (wires `leave`),
`status.ts` (merge stop from config ∪ session; `ciRead` state), `git.ts` (`commitMessage`, snapshot keyed
by session branch), `config.ts` (`tracker.kind` any string), `contracts.ts` (`DoctorCheck` type),
`setup.ts` (check lists by name; `init --tracker` from the registry), `test/m3-setup.test.ts` (its doctor
fixture commits the witness workflow to main under `protect.paths`).

## 7. Not verified

Real GitHub: that `pull_request_target` check runs satisfy a required check named `adlc` on the PR head;
how same-named check runs from two workflows are judged; `gh pr list --head` against forks; the stderr
texts the error classes match; the 403/404 a non-admin token gets on the strict flag. `live.github-land`
stays opt-in and was not run.
