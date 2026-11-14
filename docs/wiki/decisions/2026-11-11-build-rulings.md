# Director rulings made during the build

Dated record of rulings made on 2026-11-11 while milestones M0–M2 were built. Earlier rulings (R1–R49) are
in [2026-11-11-director-rulings.md](2026-11-11-director-rulings.md). Process: [build-loop](../process/build-loop.md).

| # | Date | Ruling | Why | Source |
|---|---|---|---|---|
| R50 | 2026-11-11 | Per-module line numbers in DESIGN §11 are estimates used as tripwires, not hard caps. A module may exceed its number only after a deletion pass, with the new cap and reason in an ADR that a reviewer from another model challenges. | Sol stopped M2 half-built at `adlc@0f7575e` because five modules exceeded their estimates. | [ADR 0004](../../adr/0004-m2-module-budgets.md) |
| R51 | 2026-11-11 | The total runtime source cap rises from 4,000 to 4,600 lines. Supersedes the number in R24. | At `adlc@2adf5e8` the source was 2,783 lines; Spark's leanness review found about 5 lines recoverable and judged the growth essential protocol; M3–M6 are estimated at about 1,300 more. | [m2-spark.md](../../reviews/m2-spark.md), ADR 0006 |
| R52 | 2026-11-11 | Every milestone is reviewed by models other than its author on three lenses before the next starts: correctness (hand-driven), design and leanness, and mutation testing. | M1 passed all 76 of its tests yet Opus reproduced a forged human answer and three gate bypasses; mutation testing scored 39.7% at `adlc@c6e1248`. M2 passed 41 acceptance tests yet Opus reproduced six major protocol faults. | [m1-opus.md](../../reviews/m1-opus.md), [m1-fable-mutation.md](../../reviews/m1-fable-mutation.md), [m2-opus.md](../../reviews/m2-opus.md) |
| R53 | 2026-11-11 | Mechanical review rules become deterministic checks (guardrail tests, lint rules, CI steps); `CODING_STANDARDS.md` keeps only judgement calls. | Retro pattern: a rule a linter can check should not depend on a reviewer. | [ADR 0005](../../adr/0005-fast-suite-and-guardrails.md) |
| R54 | 2026-11-11 | M3, M4 and M5 are built in parallel worktrees only after the command and stage tables are restructured so each module owns its own entries. | Spark named `cli.ts` dispatch and the `stages.ts` approve chain as merge-conflict hot spots. | [m2-spark.md](../../reviews/m2-spark.md) |
| R55 | 2026-11-11 | The 14 features deferred in round 4 are ranked by the council after M6, against the measured line count. | They were each proposed by one member only; M1 came in about 30% under estimate, so room was unknown. | [round4-dispositions.md](../../council/round4-dispositions.md) |

## R56: deferred features (council round 5, 2026-11-11)

Supersedes the "rank after M6" part of R55: the council voted while M3–M5 were being built. Votes:
[Sol](../../council/round5-sol.md), [Opus](../../council/round5-opus.md), [Spark](../../council/round5-spark.md).
All three found that most deferred features need no core code. Ruling, to be built with M6:

| Decision | Items | Votes | Cost |
|---|---|---|---|
| Build, core | Finding `axis` required; `architecture` axis added; axes configurable as `review.axes` | required + architecture 3–0; configurable 2–1 (Spark wanted the enum closed) | ~6 lines |
| Build, core | Human touches in `status --metrics`, and `--metrics --json` emits the raw per-session facts so new metrics are external scripts | Opus, Spark | ~8 lines |
| Build, seam | `protect.commands` (regex deny list from config, same hook matcher) | Opus; adopted as an extension point | ~5 lines |
| Build, seam | Project card override: `<repo>/.adlc/cards/<name>.md` wins over the packaged card; doctor warns when one exists | Opus; adopted as an extension point | ~3 lines |
| Build, seam | Ticket frontmatter keeps and ignores `x-*` keys, as `adlc.yaml` does | Spark; adopted as an extension point | ~5 lines |
| Build, cards only | Reviewer states its own hypotheses before reading the builder's explanation; spotted findings and friction become `needs-review` follow-up tickets; stranded and human-blocked sessions reconciled before dispatch; prototype evidence allowed in gather; second opinion on a disputed finding | 3–0 or 2–1 each | 0 source, ≤14 prose |
| Recipe (README, no code) | CI-wait split (from the raw facts JSON), migration execution receipts (a protected CI check plus `protect.commands`), green-tag release, batch land, browser performance evidence, verify-only tickets (the evidence kind), task dependencies (plan slot's artifact) | majority recipe or extension | 0 |
| Not built | A dynamic plugin loader, new lifecycle stages by config, config-defined ticket kinds | 3–0: these would weaken the safety model | 0 |

Budget: Sol showed the six unbuilt modules' caps sum to 62 lines over 4,600 on paper. Ruling: measure after
M3–M5 integrate. If over, first tighten `tracker/github.ts` by reusing the markdown adapter's schema; only
then raise the cap by ADR. The pre-commit fallback stays (baseline B21).

Spec defect to fix at the M6 doc sync: DESIGN §16 describes the tracker interface as create/edit/isDone;
the real one at `adlc@d6a0220` is `list/get/write/done/split/invalid`, and a new tracker also touches
`config.ts` and the key pattern in `contracts.ts`.

## R57: guides (progressive disclosure), 2026-11-11

On 2026-11-11 the owner asked whether ADLC has progressive disclosure (several rule sets, the agent guided
to load only what is required, other options visible by name without their detail) and whether design
skills such as `impeccable` and `emil-design-eng` can be used. As of `adlc@fadb37d` the lifecycle is
progressively disclosed (30-line skill, one card per stage through `adlc next`), but a slot held exactly
one skill and nothing selected guidance by ticket. A re-read of the baseline found the requirement is the
owner's, not the reference's ([addendum](../../research/software-factory-baseline-addendum.md), B51–B55),
and found four partly met baseline items (B39, B42, B43, B46).

Ruling: add **guides** to `adlc.yaml`. Each guide has a name, a one-line summary, a `when` (ticket labels,
changed-path globs, stages) and a `skill` or `file`. `adlc next` lists matching guides by name and summary
only; the agent loads one on demand. `init` proposes guides for installed design skills. A `[ui]`
acceptance criterion or a `ui` label routes to the `verify-ui` slot and its guide (B42, B43). `doctor`
reports parallel-safe areas (B46). Recorded as brief requirement 18. Built with M6 and R56.

## R58: guides spec after grilling, and the final cap (2026-11-11)

Sol and Spark grilled the guides spec ([round6-sol](../../council/round6-sol.md),
[round6-spark](../../council/round6-spark.md)): 2 blockers and 31 major findings between them, verdict
"build after fixes". The director ruled, Opus revised
[ADR 0013](../../adr/0013-guides-and-round5-features.md), and each of the 46 findings has a row in
[round6-dispositions](../../council/round6-dispositions.md). What changed from R57:

- `adlc next` always prints every guide as `name: summary`, matches flagged first. No top-5 cap or ranking.
- `when` keys combine with AND; a segment-wise glob matcher replaces the prefix test and is shared with admission.
- One skill may be offered as several per-stage guides with a `use:` hint; reviewers get theirs from `--card --role reviewer`.
- A `file:` guide prints in a labelled block, capped at 16,384 bytes; a `skill:` guide resolves for the current host only.
- `protect.commands` takes substrings and `*` globs, not regular expressions.
- Cut: the project card override (supersedes that row of R56). Ticket `x-*` keys: scalars, markdown adapter only.
- Rejected: `required` guides, gates judging guide use, guide-load self-reports, negation selectors.

**Final cap.** As of `adlc@b54f186` the merged source was 4,925 non-blank lines; the guides and round-5
items are estimated at about 111 more, and M6 is still to come. Two leanness reviews
([m2-spark](../../reviews/m2-spark.md), [m5-spark](../../reviews/m5-spark.md)) found almost nothing
accidental in the protocol and environment code. Ruling: the hard cap for v1 is **5,200** lines. This
supersedes R51 (4,600) and the temporary 4,950 in ADR 0012. Raising a per-module cap still needs an ADR
line with a reason, and a whole-repo simplification pass runs before release.

## R59: rulings on the traceability ledger (2026-11-12)

Sol audited `adlc@de16f19` against every requirement set
([traceability.md](../../reviews/traceability.md)): baseline 28 met / 15 partial; brief 12 / 6; adopted
reference features 94 / 41 partial / 2 missing; spec promises 250 / 30. Its 22-item ledger is ruled as
follows. "Close" means fix with a named test in the closing pass. (First written 2026-11-12 ~10:15; the
edit was lost to a concurrent write before commit and restored ~12:45 the same day.)

| Ledger item | Ruling |
|---|---|
| 1 Ticket criteria can vanish before verification | Close: stable criterion → acceptance-criterion ids checked at Brief approval; the worker packet shows the ticket's criteria first |
| 2 Skipped CI counted as passing | Close: only `pass` passes |
| 21 A 24-byte PNG satisfies UI evidence; 1,000-item list limit | Close: require a decodable image of real size; say in §15 that it proves a file, not a captured step; warn on list overflow |
| 7 Literal onboarding failures (fresh `init` then `doctor`, Windows cleanup, verify-only recipe) | Close |
| 9 Gate stamp resolves the wrong host's skill; lock drift by name only | Close the resolver; document plugins as unsupported |
| 13 All of `openspec/**` exempt from proof staleness | Close: exempt only task-box and archive transformations |
| 6 Intake review, ticket completeness, solo classification | Close: complete ticket body required; intake tickets default to `needs-review`; labels listed in config make a ticket solo. Source cursor stays with the host (R44) |
| 12 No routing by complexity | Close if it fits in about 10 lines: pick the starting rung from ticket size |
| 3 Security, build and preview witnesses are comments in the CI template | Close the smallest honest way: the template runs the configured checks; `doctor` audits that a secret scan and a preview status are among required checks. No owned scanner |
| 17 No effort estimate in the audit; no config migration | Close the effort field (data). Config migration deferred by ADR until a version 2 exists |
| 19 Release guards unproven | Close: one offline fixture test |
| 20 Command, flag and exit-code docs diverge from the code; spec mismatches S1–S13 | Close: generate the DESIGN §5 table from the command definitions; fix each mismatch in the spec or the code |
| 14 Proof rows lack command identity; logs overwritten | Close the identity hash. Durable log artifacts stay cut: CI holds the authoritative output |
| 11 Project navigation, maps, glossary | Deliver as a proposed guide in `templates/guides.yaml`; no core code |
| 4 Behavioural card evaluations (`test:cards`) | Not built in v1: they need a live model. Remove the promise from DESIGN §11/§13 and list it as future work |
| 15 Draft-then-ready PRs; writing-format policy | Cut: not needed for the goal |
| 18 CI-wait timing consumer | Stays a README recipe over the raw-facts JSON |
| 8, 10 Tests written first, real GUI execution, reviewer hypotheses, second opinions, follow-ups | Judgement by design: cards instruct, the reviewer gate judges. Listed honestly in §15; no gate can prove them |
| 5 The repo has not dogfooded ADLC | Done next, as far as it can go without a push |
| 16 Conformance on real hosts and other platforms | Needs the owner: a push for hosted CI, a live Claude Code and Codex session, a real GitHub landing. Listed as unverified |
| 22 Aggregate completion | The auditor reruns the ledger after the closing pass |

## R60: dogfood findings and the cap (2026-11-12)

On 2026-11-12 the first real ticket ran through ADLC on this repo ([RUN.md](../../dogfood/RUN.md),
`adlc@332c7a4`): every stage passed, 28 of 31 printed NEXT commands worked, and it found 8 major friction
points that no review or test had (F1–F5, F9–F11 in RUN.md). As of `adlc@cde7271` the source was exactly
5,200 of 5,200 lines.

Ruling: the dogfood majors are fixed now; they are the best evidence of real-use quality this project has.
The hard cap rises to **5,300** for this pass only, on three conditions: each fix prefers data, config,
templates or a better NEXT over new code; the pass reports its net line cost per finding; and a final
whole-repo simplification pass runs afterwards and must bring the total back to ≤ 5,200. Supersedes the
number in R58. The dogfood patch (`docs/dogfood/change.patch`) is applied with the reviewer's minor fixed.

## R61: objectively better in real-world use (2026-11-12)

On 2026-11-12 ~22:30 the owner asked that ADLC be good quality and "objectively better than the references
for real world use", beating all of them on features. Scorecard opinion is not enough. Ruling: before
release, ADLC passes an objective head-to-head:

1. Feature parity with evidence: every non-opinion feature of super-board, symphony-forge and sdlc-loop is
   in ADLC with a passing named test, in a documented better form, or under an explicit cut ruling.
2. Measured tasks: the same scripted tickets and adversarial cheat attempts run against ADLC and each
   reference wherever it can run locally (setup time, commands and agent tokens per ticket, cheats
   blocked, recovery after crash and handoff, maintained lines of code), with results recorded.
3. Every axis ADLC loses on the measurements gets a targeted pass, and the benchmark is re-run.

Protocol: `docs/benchmark/PROTOCOL.md` (Spark). Results: `docs/benchmark/RESULTS.md`.

## R62: human authority by signature, bound to the tree (2026-11-13)

On 2026-11-13 Opus's adversarial re-verification ([reverify-final](../../reviews/reverify-final.md)) showed the
F1/F2 fixes at `adlc@6d67cbe` still bypassed: 12 of 22 variants hiding the `ADLC_AGENT` name passed the hook
(N1), and deleting, rewriting and re-pushing the session branch merged unreviewed code (N2, N3). Two rounds of
pattern fixes had failed. Council round 7, best of three ([Sol](../../council/round7-sol.md),
[Spark](../../council/round7-spark.md), [Opus](../../council/round7-opus.md)), all chose signed approvals.

Ruling:
- Human authority comes only from SSH-signed annotated git tags, verified against `.adlc/allowed_signers`
  read from the base branch (inside `protect.paths`). One signed tag for the Brief (over the Brief digest),
  one for the merge (named by and verified against the exact tree). Tags live outside the session branch.
  (Sol and Opus; Spark proposed signed commits in the session branch.)
- `land`, `doctor --ci` and the base-run CI job verify the tags; nothing trusts trailers, labels, branch names
  or recorded SHAs for authority. A tree change after signing has no matching tag, so it cannot merge.
- `approve` shows exactly what is approved (head, tree, diff stat, Brief) and needs a typed `yes` on a
  terminal; signing runs with the SSH agent socket removed so a cached key cannot sign silently (Spark).
- A team without signing keys may set an explicit unsigned mode: terminal confirmation only, an accident
  guard, warned by `doctor` and stated in §15.
- `ADLC_AGENT` and the PreToolUse deny table become accident guards; the text-matching engine is cut down
  to pay for the change (net source lines ≤ 0).
- §15 states the residuals: an agent holding the human's unlocked key, admin token or a modified local CLI
  is not stopped by ADLC; server rules (empty bypass list on the required check) are the backstop.

## R63: the owner's skills are the default slots (2026-11-13)

On 2026-11-13 the owner asked whether the skills used in their `sdlc-loop` are the default slot skills,
replaceable by a similar skill. As of `adlc@f25caee` they were not: `templates/adlc.yaml` and this repo's
`adlc.yaml` set every slot to `builtin`. Ruling: `init` fills each slot with the owner's skill when it is
installed (data table `templates/slots.yaml`), else `builtin`: triage `triage`, office-hours `wayfinder`,
gather `research`, grill `grilling`, plan `openspec-propose` (apply/verify/archive via `plan.*` and
`land.archive`), build `tdd`, debug `diagnosing-bugs`, review `code-review`, verify-ui `impeccable`. The other
sdlc-loop skills become stage-scoped guides: `domain-modeling` (grill), `codebase-design` and
`engineering-principles` (plan), `ponytail` (build, review), `emil-design-eng` (UI polish), `prototype`
(gather). This repo's `adlc.yaml` uses the same mapping. Swapping stays a one-line edit, shown in README.
Built after R62; a Spark review checks the mapping against `sdlc-loop/references/skill-routing.md`.

**Superseded 2026-11-13:** the owner withdrew this request the same day ("keep going with builtin ... ignore
what I said about bringing in all those skills now"). Slots stay `builtin`; R63 is not built. Swapping a slot
to any installed skill remains a one-line edit.

## R64: close every benchmark loss (2026-11-13)

On 2026-11-13 Spark ran the objective benchmark at `adlc@6d67cbe` ([RESULTS.md](../../benchmark/RESULTS.md)).
Verdict: not objectively better. Features LOSS against all three references (12 GAP rows, 10 distinct fixes
G1–G10); usability LOSS against super-board and symphony-forge (more commands per ticket); cost TIE with
sdlc-loop; safety TIE with symphony-forge (no destructive-shell guard, G10).

Ruling (owner's R61 requirement outranks leanness here): close all of G1–G10 and the usability loss in one
parity pass, after R62 and together with R63.
- Runnable examples (G1 wave driver, G4 browser verifier, G6 latency/cost, G7 payback) go in `examples/`,
  each with a test, outside the runtime source cap; README links them.
- Core additions (G2 optional usage provider, G3 env-key presence doctor row, G5 `status` HTML projection,
  batched stage submission for usability) get a total cap of **5,350** for this pass (supersedes R58/R60's
  number); G8–G10 are card lines and data rows.
- After the pass: Spark re-runs the whole benchmark, including C2 and C4 under R62; Opus audits RESULTS.md
  for honesty; any remaining TIE/LOSS gets one more targeted pass.

## R65: test value audit and pruning, on evidence (2026-11-13)

On 2026-11-13 the owner proposed that test runs are the bottleneck and that Spark should periodically find
redundant, no-op, can-never-fail and bug-blind tests, prune them, and that new tests first check existing
coverage. The director agreed with changes (as of `adlc@6857386`: ~1,120 tests, full suite 25–45 min under
concurrent load, fast lane ~6 s):

- A test may be removed or merged only on evidence: it kills no mutant that a cheaper test does not also
  kill (mutation data from the campaigns), or it provably asserts nothing / cannot fail. After pruning, the
  same 120-mutant sample from `docs/reviews/final-sol.md` is re-run; the score must not drop.
- Priority is speed without loss: consolidate e2e scenarios that drive the same CLI path, move pure-logic
  checks from CLI e2e to unit tests, then delete true duplicates.
- Never pruned: guardrail, budget, layer, spec-sync and baseline (`TRACE.yaml`) tests; human-only, security
  and data-safety tests; any test that is the sole killer of a mutant.
- One full-suite run on this machine at a time; implementers iterate on the fast lane and related files and
  run the full suite once at the end.
- New tests: author checks existing coverage first (CONTRIBUTING); reviewers flag duplicates (CODING_STANDARDS).
- Spark audits test value after each major pass (report: `docs/reviews/test-value.md`); pruning is done by
  Sol, re-verified by the mutation re-run.

## R66: sdlc-loop essence restores and the parity spec (2026-11-13)

Spark's essence study ([sdlc-loop-essence](../../research/sdlc-loop-essence.md), at `adlc@6857386`): of 19
essential elements of the owner's sdlc-loop, 10 preserved, 8 weakened, 0 lost, 1 deliberately dropped
(multi-milestone session; R8/R21 — upheld). Ruling: build restores 2–5 (plain-language questions in grill and
office-hours cards; a challenger pass in the grill card; decision-loop roles for material calls; an
inspect-the-diff line at checkpoints), about 10 card lines plus a test. Restore 1 (default guides for nine
owner skills) is not built: the owner withdrew bringing those skills in (R63 superseded).

Parity spec [ADR 0031](../../adr/0031-parity-pass.md) is adopted as written (G1–G10, batched submission,
core ≈ 5,300 ≤ 5,350). Command counting for the benchmark re-run: count the commands a person or agent types
per ticket, at the same granularity for every tool; internal dispatch steps are not commands. Opus's honesty
audit of the re-run checks the rule was applied identically.

Owner clarification, 2026-11-13: take sdlc-loop's essence and best parts only; never copy its prose or
sub-skills, and keep its known mistakes out ([sdlc-loop review](../../research/sdlc-loop.md)): prose-only
gates, overriding the skills it calls, 15–24k-token phase loads, single-writer/single-machine local state.

## R67: close the last benchmark losses (2026-11-13)

Spark's benchmark re-run at `adlc@7fac0d6` ([RESULTS-2](../../benchmark/RESULTS-2.md)): all 12 earlier GAPs
closed; 1 new GAP (super-board's hook secret guards, SB-n7); usability LOSS vs symphony-forge; safety LOSS vs
symphony-forge, including a pre-existing bypass found by deeper C4 probing (non-hosted push then sync passes
the gate, F-E); ties vs super-board (usability) and sdlc-loop (cost) are allowed by the protocol.

Ruling: close SB-n7 (secret guards as deny-table data), the usability loss (`ticket new --start` fix and
`advance --commit`), the safety loss (deny agent push to the base branch; `--no-verify` only in a scoped
repair) and F-E at the root. Pay with simplification; the cap stays 5,350. If it truly cannot fit, raise to
5,420 by ADR with the reason. Then a third benchmark run (Spark) and the best-of-three release verdict.

## R68: where test time really goes (2026-11-13)

Spark's test-value audit at `adlc@72449e7` ([test-value](../../reviews/test-value.md)): 82 files, 1,044 tests,
~40 min quiet / ~69 min loaded. No no-op or cannot-fail tests found; safe duplicates and consolidations
save about 8%; two bug-blind gaps (bare-heading and trailing-text cite) remain. The owner's assumption that
pruning is the main lever was only partly right: the time is process creation (one `node` plus 12–34 `git`
spawns per CLI step on Windows).

Ruling: (1) apply the audit's safe consolidations and the two gap tests (Sol; re-run the 120-mutant sample,
which must stay ≥ 98.3%); (2) a measured spike on the two real levers — fewer git spawns per command (a
product gain the benchmark's cost axis also rewards) and an in-process CLI harness for most e2e tests, with a
small set kept on the packed binary as the true end-to-end check. Adopt only what the measurements and the
mutation re-run justify.

## R69: local guards catch accidents; structure enforces (2026-11-13)

Spark's review of R67 at `adlc@5113ce0` ([r67-spark](../../reviews/r67-spark.md)): F-E fix, land's refusal of
forged records and one-use repair grants held; 4 majors were again text-matching or local-file bypasses
(base-push deny via `; true`, env/sudo prefixes, git globals, `--quiet`; glued `commit -nm`; forged repair
marker file; `gh api` ref writes). Generalising R62: hook rows and on-disk markers are accident guards only;
anything that matters is enforced where an agent cannot rewrite it — signed tags, `land` recomputing from
history, the base-run CI job, and the host's branch protection. Ruling: add cheap rows for the reported
variants but stop chasing text; `doctor` verifies the host blocks direct pushes to the base branch and fails
loudly if not; `land` and base CI reject base changes not made through a signed merge; repair grants and
protected-path changes are re-verified at `land`/CI (protected paths need a signed merge tag); DESIGN §15
states this boundary plainly.

## R70: the benchmark verdict is overturned; fair re-run (2026-11-13)

Opus's honesty audit of RESULTS-3 ([AUDIT.md](../../benchmark/AUDIT.md), at `adlc@5113ce0`) found the
"objectively better" verdict overstated: C2 self-approval succeeded in unsigned mode (fake TTY plus piped
`yes`); `cmd /c` / `bash -c` wrappers passed the hook and unreviewed code reached main while `doctor --ci` said
ready; reference command counts included test runs and greps that ADLC's did not. Corrected: usability vs
symphony-forge LOSS, vs super-board TIE; safety vs symphony-forge TIE.

Ruling:
1. Signed approvals are the default configuration; unsigned mode is an explicit, warned opt-in; the
   benchmark measures the default.
2. PROTOCOL.md gains a counting checklist applied identically to all four tools (what counts as a command,
   what does not), written before the next run.
3. Run 4 on the tree after R69, counted independently by Spark and Sol; disagreements resolved from
   transcripts; Opus's AUDIT findings are re-tested explicitly. Any LOSS gets a targeted pass and a re-run.

## R71: the test-speed spike is not adopted (2026-11-13)

Sol's R68 spike (branch `spike/test-speed` at `334c58a`, ADR 0036 on that branch): a per-invocation git cache
cut a ticket flow from 397 to 386 spawns with no wall-time change (232.7 s to 233.2 s); an in-process CLI
harness cut isolated start-up from 292 ms to 66 ms but ran the converted files slower under real machine load;
projected suite time 63–101 min against ~66 min native; mutation kill rate held. Ruling: adopt neither (the
cache adds invalidation risk for no measured gain; the harness shows no reliable gain). The branch stays
unmerged as a record. The remaining levers are process ones from R65: fast lane while iterating, one full
suite per milestone, never two suites at once, and the full suite on Linux CI once the owner pushes.

## R72: sign all human authority; a real accident-guard parser; fewer commands (2026-11-13)

Sol's adversarial independent count for run 4 at `adlc@162e63a` ([COUNT-4-sol](../../benchmark/COUNT-4-sol.md)):
signed Brief protection held, but human answers and waivers are unsigned and forgeable (C2 partial); on a
non-hosted origin any tool's base can be pushed by an agent with filesystem access (C4, tie class for all
four); symphony-forge's shlex-based recursive deny parser is a stronger accident guard than ADLC's flat
rows; ADLC needs more commands than symphony-forge on S3, S4 and S7 (21/20/16 vs 13/18/13).

Ruling: (1) every human-only authority — intent answers, waivers, `--steal`, `--allow-overlap` — is recorded
as a signed tag and verified by `land` and base CI; (2) the hook gets a small tokenizer (split on shell
separators, unwrap `bash -c`/`sh -c`/`cmd /c`/`pwsh -c`, strip `env`/`sudo`/assignment prefixes, basename
match), at least as strong as symphony-forge's, documented as an accident guard; (3) cut S3, S4 and S7 to at
or below symphony-forge's counts without hiding a gate. Then reconcile with Spark's RESULTS-4.

## R73: reconcile run 4; second landing on a non-hosted origin; stacking cut (2026-11-13)

Spark's run 4 ([RESULTS-4](../../benchmark/RESULTS-4.md), `adlc@162e63a`) agrees with Sol's count on the
forgeable wait-answers (F-K, covered by R72 item 1) and the usability loss to symphony-forge (R72 item 3),
and adds: (F-J) in the signed default on a non-hosted origin a repo lands once — the second `land` refuses
`Unapproved base history` because nothing signs the first merge's pushed tree, so README "Batch land" fails
(F11b); (F-H) S2 needs an extra session push before `env down --rm`; (F25) no ruling covers stacked
tasks. Total 10 WIN / 3 TIE / 2 LOSS; not objectively better.

Ruling: (1) F-J is a defect: the human `land` at a non-hosted boundary issues the signed merge tag over the
tree it pushes, so later lands verify base history; batch land runs literally. (2) F-H: `env down --rm`
pushes the session's unpushed evidence itself. (3) F25 stacking is CUT for v1: the council skipped it in
the comparative report because a part built on an unmerged base must be re-reviewed on every base change,
and ADLC's overlap check plus `blocked_by` ordering already sequence dependent work; revisit on owner demand.
Both (1) and (2) go to Sol after the R72 pass (same modules); then run 5.

## R74: command folds adopted; quickstart findings; doctor on a non-hosted origin (2026-11-13)

Spark's fold proposal ([usability-folds-spark](../../council/usability-folds-spark.md), `d1e0e65`) shows six
folds bring ADLC to at or below symphony-forge on every scenario with every gate, human stop and signature
kept (usability LOSS to TIE; a WIN would need dropping Brief approval, declined). Spark's fresh-repo
check ([quickstart-spark](../../reviews/quickstart-spark.md), `f40e6da`, at `bc3df8c`) found 0 blocker, 3
major (Q1 keyless writes contradict README; Q5 = F-J; Q6 a base move makes Brief approve fail with a
self-looping NEXT, and `update` refuses at the human stop), 7 minor (Q2–Q4, Q7–Q10), and `doctor` exit 7 on
a non-hosted origin.

Ruling, one Sol pass after R72 lands: (1) adopt the six folds as proposed, paying lines from the
simplifications the proposal names; (2) Q1: `start` refuses with the setup NEXT when signed mode has no
usable key, and README states exactly which commands check; (3) Q6: a stale base is reported as stale with
NEXT `adlc update`, and `update` works at a human stop; (4) Q2–Q4, Q7–Q10 fixed, each with a test;
(5) `doctor` on a non-hosted origin: exit 0 with a named warning row that enforcement is local only
(DESIGN §15), `doctor --ci` stays strict; on a hosted origin R69 stands (missing protection fails). This
makes "init then doctor green" true on a fresh local repo without hiding the limit.

## R75: steal closed; same-tree merge replay is a documented limit; run 5 (2026-11-14)

Spark's R72 re-verification ([r72-reverify-spark](../../reviews/r72-reverify-spark.md)) found an unsigned
`take --steal` passing `advance` and `land`; Sol fixed it at `adlc@2092219` (ADR 0041: an 11-path audit of
human records, all signed and verified) and closed the suite's 13 intermittent failures (9 stale
assertions, 2 load timeouts made cheaper, 2 real races fixed; no timeout raised), with two consecutive full
runs of 1,152 tests and zero failures. Spark's R73/R74 re-verification
([r74-reverify-spark](../../reviews/r74-reverify-spark.md)) confirmed all 12 earlier defects fixed by hand
and found one minor, M1: a merge commit rewritten with the same tree and new message or parents still
verifies, because the merge tag binds the tree, not the commit.

Ruling: M1 is accepted as a documented limit in DESIGN §15 (it cannot change landed content; binding the
commit id would break the honest push of the signed tree), not a code change. Benchmark run 5 runs at
`2092219` with two independent counters, Spark and Opus (Sol wrote the code under test), per PROTOCOL §3a;
it includes the steal re-test.

## R76: run 5 (Opus) defects; fix before the second count is reconciled (2026-11-14)

Opus's run-5 count at `adlc@2092219` ([RESULTS-5-opus](../../benchmark/RESULTS-5-opus.md), `a66b176`): 0 GAP;
10 WIN / 4 TIE / 1 LOSS (safety vs symphony-forge, M4 3.5 vs 4.5); R73's stacking CUT judged legitimate.
The reference clones had been deleted from scratch, so SB/SF cells were carried from run 4; the director
restored them on 2026-11-14 at the research commits (symphony-forge `454b02f`, super-board `d0b7d5a`).
Defects: F-O land after `handoff`/`take` refuses with a looping NEXT (S4 PARTIAL); F-P an agent widens plan
scope into a live session's files without the human override; F-Q a review confirming no AC passes, and a
rewritten proof row lands failing code with `doctor --ci` 0; F-R on a non-hosted origin an agent rewrites
base history with its own signer and CI accepts it; F-M `--start` drops a `GUI check:` line's `[ui]` tag;
accident-guard leaks `find -delete`, `node -e`, `npx rimraf`.

Ruling: fix all of them in one Sol pass, each with a failing test first, using the changes Opus names
(plan gate re-admission; review requires every non-dropped AC; human `land` re-runs the configured checks
on the merge tree before signing; a trust anchor outside the base recorded at `doctor --fix`; F-O history
walk; F-M; deny rows). F-R's anchor stays honest about its limit (an agent that controls the human's
machine is out of scope, DESIGN §15). Cap 5,540: pay by simplification first; an ADR may raise it to at
most 5,600. Spark's independent run-5 count continues at `2092219`; its findings are reconciled after.

## R77: run 6 (Opus) defects (2026-11-14)

Sol's R76 pass landed at `adlc@d3b0128` (cap raised to 5,600 by ADR 0042; two clean full runs of 1,161).
Opus's run-6 count ([RESULTS-6-opus](../../benchmark/RESULTS-6-opus.md), `8592670`, references re-read from
the restored clones): 0 GAP, 12 WIN / 3 TIE / 0 LOSS, every run-5 defect fixed except F-N, and new defects:
F-S (major, C2) a forged `holder: null` release plus a plain `take` steals a session and bypasses admission;
F-R2 the agent rewrites or re-pins the clone-local trust anchor with its own `doctor --fix`; hook leaks
`git commit --no-verif` (git's prefix abbreviation) and `find -exec rm`, `xargs rm`, `git config
core.hooksPath`, `git config adlc.trustAnchor`. Opus calls the margin thin: counting ADLC's cleanup against
symphony-forge gives 72 vs ≈63.

Ruling, one Sol pass, failing test first each: (1) F-S as Opus proposes — a release must carry the preimage
of a token hash recorded at `take`, verified in history; (2) F-R2 — anchor writes are human-only (refused
under the agent marker) plus deny rows, documented in DESIGN §15 as an accident guard, with the CI clone's
owner variable as the enforcement; (3) the hook leaks, matching git long-option prefixes generally, as data;
(4) F-N, a second concurrent `start` on overlapping files is refused; (5) the non-hosted human `land` pushes
its signed merge and honours `--rm` (the push is the command's evident follow-on; no gate is skipped).
Cap 5,600: pay by simplification; an ADR may raise it to at most 5,640. Spark's run-6 count continues at
`d3b0128` and is reconciled after.

## R78: the baseline check must prove tests pass (2026-11-14)

Opus's traceability audit 3 at `adlc@26cd8c4` ([traceability-3](../../reviews/traceability-3.md), `c772731`;
two Spark attempts lost to provider network drops, Fable at its usage limit): B1–B48 36 met, 7 partial
(recipes B1/B45, judgements B22/B23/B29, seam-only B26/B28), 0 not met; brief 15 met, 3 partial (#8, #9,
#17), 0 not met. Every cited test passed when run; 19 of 21 broken mechanisms failed their cited tests (B8's
unblock ordering and B9's start gate survived; uncited tests catch them). Majors: `test/baseline.test.ts`
proves only that a cited title substring exists, so a never-run or empty test satisfies it; brief #9's
141-row reference ledger was not re-audited.

Ruling, one Sol pass after R77: (1) the baseline check matches whole titles, treats `runIf`/`skipIf` as
skipped, and fails unless every cited test passed in the same `npm test` run (read the run's JSON report,
no second run); (2) cite the tests that catch B8 and B9; re-file B18 as met with its test; give each
judgement row its own specific evidence; (3) make `split.children-unblock-parent` cheaper so it fits the
default timeout. Brief #9: benchmark runs 4–6 re-audited all reference rows (super-board 53, symphony-forge
56, sdlc-loop 34) with 0 GAP from live runs and re-read sources ([RECONCILE-6](../../benchmark/RECONCILE-6.md));
that Part A supersedes the 141-row ledger as #9's evidence. #8 (context-appropriate testing) and the
recipe/judgement/seam rows stay as R59 ruled; the release notes list them plainly.

Addendum, 2026-11-14: the owner found and deleted stray files left by agents. The director found 59
`adlc-*` directories in the user temp folder created by the suite (`browser`, `compare`, `latency`,
`release`, `usage`, `packed`, `ports`; e.g. `test/browser-verify.test.ts:7,53` `mkdtemp(tmpdir())` without
removal) and removed the 46 older than 3 hours, plus 15 merged worktrees and 28 merged branches. The same
pass adds (4): every test and example creates scratch only under the run's scratch directory
(`test/helpers/global.ts`) or removes it in `finally`, and a guard test fails if a full run leaves any new
`adlc-*` entry in the OS temp folder.

## R79: v1 feature packages (2026-11-14)

The owner asked on 2026-11-14 for ADLC to be feature-rich as a software factory. Spark's proposal
([features-v1-spark](../../council/features-v1-spark.md), `e2358d3`) ranks eight additions by real-world
gain per line (~36 core lines, the rest in `templates/` and `examples/`, outside the core cap) and keeps
cut, with rulings, stacking, a daemon, token ledgers, dynamic plugins, draft PRs, an owned scanner, a web
board, quarantine-as-bypass, multi-repo refs and preview provisioning.

Ruling: build all eight in three packages with disjoint files. A "Ship safely" (adopter release template,
CI template cache/matrix, backlog import and maintenance-intake examples; no `src/`) starts now in its own
worktree. B "Never miss a human stop" (`notify.on_wait` argv, best-effort, never authority) and C "Trust
the checks" (dependency-audit and push-protection doctor rows, flake-rate example) start after R77 lands,
in their own worktrees, beside the R78 pass. Each package: failing test first, examples tested with stubs
(no network), reviewed by a model other than its author. Core cap: simplify first; one integration ADR may
raise the total by at most the packages' net (≤ +40). Notifications and audits carry no authority (DESIGN
§15).

## Environment facts learned

- On 2026-11-11 the owner's global git config had `core.fsmonitor=true`; each temporary test repo left a
  `git fsmonitor--daemon` process (1,451 were found running). Tests turn it off through `GIT_CONFIG_*`
  environment variables in `vite.config.ts` as of `adlc@2d495a9`. The global config was not changed.
- On 2026-11-11 this machine had no git author identity. The director commits with `-c user.name` and
  `-c user.email` per command; subagents that commit do the same.
- The npm name `adlc` was taken on 2026-11-11; the package is named `adlc-loop` and the bin is `adlc`
  ([ADR 0001](../../adr/0001-toolchain.md)).
- The full suite took 796 s at `adlc@0f7575e` and 253–289 s after the fast harness at `adlc@46f5d5a` (211 tests).
