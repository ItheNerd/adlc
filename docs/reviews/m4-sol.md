# M4 independent design and leanness review

Reviewed `d6a0220..8d3c82b`, using the latter's files, on 2026-11-11.
Lane: program design, leanness, extensibility, performance; ponytail **ultra**.
Read GOAL, CODING_STANDARDS, both requested local skills, DESIGN §§6/9/11/12/16,
ADR 0010, all requested implementation/card/tests, and their shared callers/helpers.
Only this report was written in the main checkout; no existing worktree was tested or changed.

## Findings

| ID | Severity | File:line at 8d3c82b | Problem | Smallest change, preferring deletion |
|---|---|---|---|---|
| S01 | major | `src/tracker/github.ts:178` | Generic `real<V>` rewrites **every quoted string** matching a temporary key, including titles/body/source data. Reproduced: existing issue 1, next GitHub number 7, split into `Child A` and `t-2`; issue 8 is silently titled `t-7`. The declared return type hides the mutation. M1: text and identity have become indistinguishable. | Delete JSON-wide replacement. Remap only typed `key`, `parent`, `blocked_by`, and returned child keys. Pass changed `Ticket` values between rules and persistence; remove the YAML encode/decode round trip. |
| S02 | major | `src/git.ts:291`; `src/status.ts:41`; `src/tracker/markdown.ts:123` | The new GitHub path cannot use the markdown-keyed session snapshot. Measured `status`: 10 issues = **14 git + 1 gh**; 100 = **104 git + 1 gh**, even with zero sessions. Existing sessions add repeated uncached reads. This exposes the pre-existing snapshot assumption through M4, violating P1/P2. | Seed the existing batch reader with tracker keys or discovered session refs, independently of `tickets/`. Include default-branch completion objects and absent objects in that snapshot. Reuse it for `done` and session loading. |
| S03 | major | `src/land.ts:122`; `src/land.ts:244`; `src/cli.ts:129` | The no-write protocol is split across a command-name list, a mutating integrity check, and sync. Reproduced: open a PR, change the issue body, run land; `integrity` pushes a scope-change session while the PR stays OPEN. Guards also interpret every gh error as no PR, and close PRs before regress/drop argument validation. T4/M1. | Establish strict PR state before any land-stage writer/sync. Refuse drift without writing while the PR exists; require the explicit close-and-regress path. Validate closers before closing. Keep leniency only outside the land-stage change path. |
| S04 | major | `src/land.ts:41`; `src/land.ts:71`; `src/land.ts:310` | `JSON.stringify(Document)` is being used as an evidence interface. Any mentioned evidence path counts, unrelated metadata counts, spaces truncate paths, and two `[ui]` ACs need only one arbitrary path. PR rows repeat task text rather than the actual per-AC witness; non-UI reviewer-only coverage is not represented. This loses relationships required by DESIGN §9. T1/M1/N1. | Delete document-wide scraping. Consume the explicit AC-to-cite result of M3's review/coverage logic in both CI and PR rendering; validate each cited image at `review.sha`. Settle that small typed handoff during M3 integration, without storing the fact twice. |
| S05 | minor | `src/tracker/index.ts:8`; `src/config.ts:40`; `src/tracker/github.ts:209` | The interface is a `Pick` of one storage implementation, and registration lives in another concrete adapter. A third adapter also fails the closed config enum. This is not the one-file-plus-registration seam promised by §16. Pre-existing composition debt, now concrete with two adapters. M1. | Declare the small tracker contract independently; put the static factory table in index. Accept a non-empty kind at the config boundary and reject unregistered kinds with a usage Refusal at factory resolution. Keep `t-N` keys. No plugin loader. |
| S06 | minor | `src/land.ts:48`; `src/stages.ts:544`; `src/land.ts:163`; `src/git.ts:110` | Land copies repair increment/cap/stop/verify invalidation from regress, but omits regress's recorded explanation. It also copies the claim trailer format. These are two policies with two maintainers. M3/A1. | Extract the small pure regression transition from stages, retaining the special verify re-entry, and record its reason. Share the trailer formatter in git. Do not replace the working-tree archive commit with plumbing that loses its deletions. |
| S07 | minor | `src/land.ts:255`; `src/contracts.ts:299`; `test/m4-ci.test.ts:17` | Doctor's contract is a positional array `[15,17,ci]`, `Promise<unknown>`, and a prose convention for warning versus gap. Position encodes execution mode; the consumer is still a stub at this commit. Clever wiring will need decoding during integration. M1. | Use a named descriptor/record for protection, workflow, and CI checks, with a typed warning-or-void result. Let setup select checks by name. Relocate their bodies into setup only when integrating its real implementation; account for the move once. |
| S08 | minor | `src/tracker/github.ts:72`; `src/tracker/github.ts:188` | Agent policy eagerly reads merge-queue rules even when strict checks already pass; fresh land rereads required-check policy. Split force-creates the same size/kind labels for each child. These are unnecessary network process spawns. P1/P2/L1. | Return contexts/strict from one protection read, query rules only if strict is false, and reuse the result within one invocation. Deduplicate label creation within a mutation; preserve fresh reads across separate invocations. |
| S09 | minor | `templates/ci.yml:38` | Unconditional `npm ci` and `npm test` impose the adopter's package manager/test stack; they also fail non-Node product repos. The comment says these are configured project checks, but nothing derives them from `verify.checks`. GOAL: no forced stack. | Replace them with a clearly named failing customization step and commented examples directing the adopter to wire its configured checks. Do not silently pass with project checks absent. Keep Node solely as the ADLC runtime, the base-version pin, full history, and the specified preview example. |
| S10 | minor | `src/land.ts:208`; `src/cli.ts:88`; `cards/land.md:6` | `land --help` prints the global command table, without the freeze rule or exits. The card says merge is always human, although `human: []` enables agent merge; it says only the CLI stops writing, so plain git remains an apparent next step. Exits 1/2/0 are not explained there. N1/O1. | Reuse the short land card as focused help. Say explicitly: after opening, no commits/pushes; close via regress/drop before repair. State conditional human/agent merge and actions for exits 0/1/2/3/4/5/7/8. Keep under 40 prose lines. |
| S11 | minor | `src/tracker/github.ts:19`; `src/tracker/github.ts:24` | Every gh failure becomes retryable `gh.failed` with `gh auth status`, including a permanently unsupported merge method or invalid issue operation. `reply` also ignores process status; the checks command's special nonzero statuses have leaked into a general parser. M4/O1/O2. | Separate command success from JSON decoding; explicitly allow documented checks statuses at `ciRead`. Preserve operation-specific actionable refusals for known policy/input errors; reserve 7 for unavailable external service/tool/auth. Do not add a generic retry loop. |
| S12 | minor | `docs/adr/0010-m4-land-and-github.md:3`; `docs/design/DESIGN.md:792` | ADR 0010 explicitly postpones DESIGN sync despite the repo rule. DESIGN still says `gh-N`, the old caps, and adapter methods `create/edit/isDone`, while code uses `t-N`, new caps, and `write/done`. An implementer following the extension instructions gets the wrong contract. N1/L3. | Include the small DESIGN updates with ADR 0010; document the actual canonical key and methods. Do not reintroduce `gh-N` solely to match stale prose. |
| S13 | minor | `test/m4-ready.ts:63`; `test/m4-ci.test.ts:17`; `test/m4-github.test.ts:150` | Verify records/stage and UI confirmation are written directly; doctor I/O checks are imported as functions. These are declared M3 seams, not proof that the packed `doctor --ci` or real verify-to-land path works. Q3/Q5; integration debt, not evidence of a currently broken M3 implementation. | When integrating M3, replace the synthetic verify transition with `review`/`advance` and invoke packed doctor. Keep direct tampering only for deliberate negative forgery cases. Add the S01/S03 reproductions and a two-UI-AC negative case. |
| S14 | minor | `src/land.ts:268` | Workflow discovery regexes serialized YAML, then searches named jobs across every workflow. A PR doctor workflow plus a push-only `preview` job passes doctor for `land.ci: [ci, preview]`, although preview will never witness the PR. The event regex also accepts `pull_request_target` as `pull_request`. M1/O1. | Inspect the parsed event's string/array/object forms explicitly; filter to exact pull_request workflows first, then inspect those jobs and their run steps. Keep this a small structural check, not a shell-command analyzer. |

## What the size increase actually buys

`land.ts` is **312 nonblank / 316 physical** lines; GitHub is **206 / 211**.
The frozen tree is 3,736 runtime lines. Another 924 nominal lines remain in review/host/setup/env
budgets; crediting 63 doctor lines already implemented gives about **4,597**, before further M6
growth. This is a forecast, not measured integrated size; three spare lines are not a reserve.

The 119-line overrun against 193 is partly legitimate scope relocation: doctor bodies occupy
about 63 lines. The remaining sequence has real archive, concurrency, re-entry and refusal work.
There is no polling implementation or merge-method switch to delete: CI is read once and method
is one validated flag. `gh --fill` cannot produce the specified evidence/Unverified/waiver body.

### Function-by-function disposition

| Function/block | Current lines, approximately | Concrete disposition / after estimate |
|---|---:|---|
| `narrow` | 2 | Keep: three callers, one next-command format; 2. |
| `blocking` | 2 | Keep one predicate shared with M3's bar once integrated; 0–2 here. No new policy table. |
| `cited` | 1 | Replace with typed review evidence consumption, not a broader regex; no honest LOC saving claimed. |
| `verified` | 4 + why | Keep record existence + tree freshness + bar; 4–5. `proof.fresh` also checks exit/machine/platform, so it is not a drop-in replacement. |
| `back` | 10 | Shared pure regression transition plus land-specific call, about 2 here; keep repair-cap and human-stop semantics. |
| `prBody` | 25 | Keep a pure renderer fed parsed Brief, typed coverage, links and findings; about 23–28. Neither a template engine nor gh body auto-fill helps. |
| `landed`, PR type | 5 | Keep, about 5: three returns share the cleanup next action. |
| `finish` | 20 | Keep pinned head, one checks read, conditional human stop, protected merge; about 18–20 with resolved policy passed down. |
| `land` | 95 | Keep explicit archive → commit → integrate → publish → create order; about 90–96. Reuse parsed ticket/Brief and shared trailer. This is a sequence, not a table of unrelated callbacks. |
| command, gates, `approveArgs` | 13 | Mostly existing composition contract; about 12–13. Do not design a second dispatcher to delete one marker function. |
| external approval | 17 | Keep finish reuse and explicit rejection path; about 15–18 after shared regression. Replace the comma-expression callback with an ordinary body. |
| before-command guard | 16 | Resolve once and enforce S03 centrally; about 14–20. Strict error handling may cost lines; do not remove the fence for budget. |
| doctor checks | 63 | Move to setup's already allocated responsibility at integration; 0 here, essentially the same 63 elsewhere. Use named check descriptors. |
| imports/narration | remainder | Remove imports made unnecessary by the doctor move and comments that only repeat the following operation. No formatting compression. |

**Realistic target: roughly 240 lines (235–245) for land after doctor integration.**
Keeping doctor in land means roughly 300; 193 requires further relocation or sacrificing required
behavior. Neither moving a body nor raising its cap recovers runtime-budget lines.
Stage gates already use tables; a keyed doctor descriptor is useful, a land-step interpreter is not.
Claim sync and git helpers should remain the only claim/publish mechanisms. Stage/cwd/state checks
are not made redundant by input validation: the session schema does not encode those relationships.
Keep the second live PR read after creation and all external-data validation.

## Tracker seam and third-adapter touch list

Inheritance saved genuine duplicated human guards, source dedupe and idempotent splitting; keep
those rules single-owned. But GitHub is not markdown storage: its implementation fabricates markdown
paths, encodes YAML, decodes it again, then renumbers synthetic keys through arbitrary JSON.
That is the wrong internal interface. Prefer pure `write`/`split` mutation planners returning changed
`Ticket[]` plus a typed result; small persistence adapters encode only at their own external seam.
Keep shared cached list/get/completion behavior in one place. No adapter class hierarchy is needed.
Do this incrementally in the existing tracker files, not by adding a generic repository framework.
Budget a modest 14–22 net lines recovered from this change; pure functions alone do not guarantee size.

Today a third adapter retaining canonical `t-N` keys needs:

1. A new `src/tracker/<name>.ts` implementing the actual six-member contract, including `invalid`.
2. `src/tracker/github.ts`: its exported registry needs the import and factory registration today.
   Alternatively move registration into index; then index is the one composition edit instead.
3. `src/config.ts:39`: extend the kind enum; adapter-specific settings also need schema decisions.
4. `docs/design/DESIGN.md` and an ADR: assign its file budget; `test/budget.test.ts` if overriding it.
   `test/layers.test.ts` already classifies every tracker file together: no new layer edit is needed.
5. A conformance test file. Existing consumers need not change if the interface/key contract holds.

Important qualifications:

- `src/setup.ts` is six lines and its commands are empty at this commit: **there is no implemented
  tracker doctor check or init enum to update yet**. DESIGN §10 check 5 requires a future per-adapter
  health check. Put that check beside the adapter and expose it in the factory descriptor when built.
- Native Linear keys such as `ENG-12` would additionally touch `contracts.ts:15`, `git.ts:291`,
  `claim.ts:79`, `cli.ts:116`, `land.ts:291`, and the numeric allocation/file rules in markdown,
  plus corresponding fixtures/docs. Keep canonical `t-N` instead; widening all keys is not M4 work.
- `land.ts:79` deliberately owns GitHub's closing footer. Basic third-adapter operation needs no edit
  there; native tracker auto-close would require it today. Add a small adapter-owned closing reference
  only when that behavior is requested, not a speculative lifecycle-hook system now.
- `status.ts:144` and `stages.ts:357` already print markdown-specific ticket locations/fixes for GitHub.
  A third adapter inherits that debt; expose a ticket location/repair command once for both consumers.

Smallest immediate improvement: independent interface + index registry + registered-kind validation.
That removes the config enum and GitHub-file edits from ordinary adapter registration. It does not
remove deliberate budget/spec/test work, and requires no runtime loading or schema registry.

## Process cost and performance

Foreground probes used the frozen built CLI, PATH-recorded git/gh, a bare origin and isolated fixtures.
Counts are CLI launches, excluding real git processes internal to the gh simulator and shell wrappers.

| GitHub-tracker operation | Observed git | Observed gh |
|---|---:|---:|
| status, 10 issues, no sessions | 14 | 1 |
| status, 100 issues, no sessions | 104 | 1 |
| first land, no archive/evidence/Measure/base movement, human merge | 20 | 6 |
| repeat land, same open PR | 10 | 3 |

Issue listing is already one `gh issue list --json` call: no per-ticket gh reads to replace.
The O(tickets) work is git completion/session reads. There is no `ticket list` command: §5 folds it
into status. A real archive commit adds one git commit; publishing changed state adds about ten
git launches through `writeSession`, and a base merge adds another merge process.
On the automatic-merge path, source tracing adds three policy gh calls and one merge to the human
path; strict short-circuiting saves the queue call, and policy reuse avoids redundant same-run reads.
Evidence links add one repo-view call. Measure adds tracker persistence work and potentially another
issue-list refresh before the title read. Resolve the ticket/title once before that mutation (P2).
GitHub mutation cost is one fresh list + one edit/create per changed ticket + one create per added
label occurrence. Index existing tickets by key instead of repeatedly `find`ing for large splits;
batch label knowledge, not dependent issue writes. Preserve child-before-parent retry ordering.

## Delete/merge ledger

Estimates are nonblank runtime lines, net of replacement helpers, before unimplemented safety fixes.
Ranges exclude formatting tricks and do not count moving code as deletion.

| Item | Before → after, approximately | Runtime lines saved |
|---|---|---:|
| Typed ticket mutation plan; delete YAML/file-plan and JSON-wide remapping scaffolding | affected plumbing 40–48 → 26 | 14–22 |
| One regression transition for land and stages | affected transition bodies/calls 20 → 12–16 | 4–8 |
| Empty GitHub command export and index's empty command spread | 2 → 0 | 2 |
| Consolidate branch/strict reply schemas and policy flow | affected policy plumbing 27 → 22–24 | 3–5 |
| Delete nine narration-only comments, e.g. github 21/23/33/40/99/147/169, land 87/219 | 9 → 0 | 9 |
| Label deduplication bookkeeping allowance | 0 → 2–4 | -4 to -2 |
| **Total recoverable estimate** | excludes relocation and corrective additions | **28–44** |
| Relocate doctor bodies into setup | land -63, setup +63 | **0** |
| Replace executable npm examples in template | explicit failing customization step and adopter guidance | **0 runtime** |

The trailer formatter and batch snapshot may add a few lines; S03/S04 fixes are intentionally not
claimed as savings. Check the formatted integrated diff before promising the total or a lower cap.

## Well designed, keep

- One live PR head and `--match-head-commit`; no local merge lock, polling loop, force push or rebase.
- `gh pr checks --watch` owns waiting; JSON buckets support both required and explicitly named jobs.
- Branch retention and derived completion; evidence removed from PR head but linked at review SHA.
- Idempotent archive detection, source-keyed Measure follow-up, child-before-parent split retry.
- Body via stdin; centralized process launching; one cached issue list per adapter read phase.
- Shared human-only ticket guards and corrupt-ticket isolation; do not duplicate them in adapters.
- Tests generally name behavior/acceptance IDs, assert refusal IDs and use positive controls. Negative
  forgery tests should tamper state; that is not rule-mirroring. Small bucket/exit matrices suit tables.

## Verification and verdict

Scratch clone: the exact requested `review-m4-sol` path, detached at `8d3c82b`; npm ci with scripts
disabled and build succeeded. The three M4 files completed: **28 passed, 2 timed out at 90 seconds,
1 live-GitHub test skipped**. Timeouts: `tracker.github.stubbed: issues are tickets...` and
`land.no-writes-after-pr`. Both passed a serial rerun with `--maxWorkers 1 --maxConcurrency 1`:
**all 30 non-live M4 tests have observed passes**. Initial timeouts remain recorded; no assertion
failure was observed. These runs do not establish a wall-time performance threshold.
Isolated probes reproduced S01/S02/S03; the land fixture injects the M4 verify seam, like m4-ready,
and is not evidence that M3 verification works. Other findings are source/design review.

**Request changes: 4 major, 10 minor.** The sequence mostly earns its code; the dangerous shortcuts
are data encoded as structure and a protocol enforced in several places. Recover roughly 28–44
runtime lines, move doctor once, and target land around 240. Do not trade verification for 193.
No full-suite, hosted GitHub/CI, or integrated M3 run was performed; those remain unverified.
