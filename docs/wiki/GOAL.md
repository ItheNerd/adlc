# ADLC goal prompt

Paste this to the director to resume, or point a subagent at it. Written 2026-11-11; the state section is
true as of `adlc@43f320a` on branch `bootstrap`.

## Goal

Finish **ADLC**: a software factory for agentic development, shipped as a TypeScript CLI (`adlc`) plus one
skill and per-stage cards, in the repo `C:\Users\Jay\.t3\projects\adlc`. It must be better than the sum
of its references and meet the base requirement in full:

- **Base requirement:** every factory capability B1–B32 of the Agent-Architects software-factory breakdown
  ([baseline note](../research/software-factory-baseline.md)); its technology opinions stay out.
- **References to beat:** super-board, symphony-forge, and the owner's `sdlc-loop` skill
  ([comparative report](../research/comparative-report.md)). Take every non-opinionated feature in its
  best form; no template generator, no forced stack.
- **Owner's requirements:** the 17 in [brief.md](brief.md).

## What ADLC is

Code runs the sequence, skills judge, git holds the truth, CI is the final witness.

- **Session** = one ticket through its whole lifecycle: `office-hours → gather → grill → plan → build →
  verify → land`. Stages are fixed; depth scales with ticket size; nothing is skipped.
- **Gates** are deterministic CLI checks, independent-review judgements, or human stops. Every refusal
  prints the exact next command. `adlc next` always says what to do.
- **State** is markdown with YAML frontmatter on the session branch `adlc/<key>`; the CLI is its only
  writer. A non-force push is the claim; an epoch fences stale holders; `handoff`/`take` move a session
  between machines. Many sessions run at once; `start` refuses overlap unless a human overrides.
- **One config**, `adlc.yaml`: skill slots (swap a skill by editing one line), roles and allowed models,
  human gates, verification checks and profiles, tracker adapter (markdown or GitHub), environment hooks
  and remote machines, land policy.
- **Existing skills are reused through slots**; the CLI checks a slot's output, never its method.

## Non-negotiables

1. The spec is [docs/design/DESIGN.md](../design/DESIGN.md); a spec change needs an ADR in `docs/adr/`.
2. Lean: runtime source ≤ 4,600 non-blank lines, shipped agent prose ≤ 900, both enforced by tests.
   Least code that fully does the job; delete before adding; no speculative abstraction.
3. Human-owned data can never be written from agent input, by construction. Data-safety and
   claim/proof/land correctness outrank leanness.
4. `npm test` stays green, including budgets, import layers, guardrails and the mutation tests.
5. Work on a branch, never on `main`. Nothing is pushed without the owner's say.
6. TypeScript, ESM, Node ≥ 24, Vite+ (`vp`); runtime deps `yaml`, `zod`, `cross-spawn`, bundled.
   Must work on Windows.

## How the work is run

- **Director** (Fable) decides and commits; all work is done by subagents with fresh context, briefed by
  pointers to files, not pasted content.
- **Council** for anything critical, best of N across providers: Sol (`gpt-6.1-sol`, high), Opus 5.5
  (medium), Spark (`muse-spark-1.3`, max), plus Fable 5.2 medium where it buys accuracy. Proposals are
  independent, then cross-attacked; the director rules and records the ruling.
- **Each milestone:** build → three independent reviews by models other than the author (correctness
  driven by hand, design and leanness, mutation testing) → fix with a regression test per finding →
  simplify → commit. Wayfinding and grilling are run synthetically between council members and recorded
  in `docs/wayfinder/`.
- **Parallelize** independent work in separate worktrees; finish series work before moving on.
- **Agents run long commands in the foreground** and hand back only when done. (On 2026-11-11 an agent
  that backgrounded its final test run stopped without committing.)
- **Records:** rulings and facts in `docs/wiki/` (dated, history not present tense); reviews in
  `docs/reviews/`; council in `docs/council/`; ADRs in `docs/adr/`.

## State as of `adlc@43f320a` (2026-11-11)

- Done: research, council rounds 1–4, spec v2, M0 (toolchain), M1 (local loop), M2 (many sessions and
  machines), fast test harness, guardrails, mutation suite (97.9% at `adlc@74c2205`), lock fix.
- In flight: the simplification pass (3,401 → about 3,234 lines), uncommitted at this commit.
- Remaining, in order:
  1. Commit the simplification.
  2. M3 (agents, hooks, review, `init`/`doctor --fix`), M4 (land, GitHub tracker, evidence tickets, CI
     template), M5 (environments, remote machines) — in parallel worktrees, each owning whole module files.
  3. Integrate; three-lens review of M3–M5; fix; simplify.
  4. M6 (onboarding, all doctor checks, metrics, Codex files, packed smoke test).
  5. Council ranks the 14 features deferred in round 4 against the measured line count; build the winners.
  6. Final pass: baseline B1–B32 traceability check test by test, whole-repo audit, docs and README
     polish, a dogfood run of one real ticket through ADLC itself, release notes.

## State as of `adlc@e8cb55d` (2026-11-12) — supersedes the state above

- Done since `43f320a`: simplification pass 1; M3, M4, M5 built in parallel, integrated, reviewed on two
  lenses each (3 blockers, 30 major found), fixed in three parallel passes and re-integrated; 629 tests,
  three end-to-end flow tests; council round 5 (deferred features, R56) and round 6 (guides spec grilled
  and revised, R57–R58); suite-speed pass 2 committed on `infra/suite-speed-2` (not yet merged).
- Source: 5,128 non-blank lines; hard cap 5,200 (R58). Requirement 18 (progressive disclosure, "guides")
  added by the owner on 2026-11-11.
- In flight at this commit: merge of `infra/suite-speed-2` then whole-repo simplification pass 2
  (target ≤ 4,850); independent re-verification of the M3/M4 and M5 fixes
  (`docs/reviews/reverify-*.md`).
- Remaining, in order:
  1. Commit simplification pass 2; fix whatever the re-verifications report.
  2. Build guides, the round-5 items and M6 together from
     [ADR 0013](../adr/0013-guides-and-round5-features.md) and DESIGN §12's M6 row.
  3. Three-lens review of step 2 (correctness, design, mutation); fix.
  4. Final pass: traceability check of B1–B32, B38–B48 and the 18 brief requirements test by test;
     whole-repo audit; fold ADRs 0013–0019 into DESIGN.md; README and docs polish; a dogfood run of one
     real ticket through ADLC in this repo; release notes; list of unverified items.
- Known environment hazards: sessions have been cut off twice; delegates resume as a second run. Claude
  subagents background long test runs and hand back early, then resume; check the worktree before
  replacing one.

## Note, 2026-11-12 ~12:00

Both Fable 5.2 delegates (closing pass, mutation campaign 2) stopped on the Claude API rate limit,
leaving uncommitted work. The closing pass was handed to Sol and the mutation campaign to Opus, each
told to finish from the uncommitted state rather than restart. The director now runs on Opus 5.5
(owner's `/model` change). Prefer Sol and Opus for long implementation runs until Fable limits reset.

On 2026-11-12 the owner noticed delegates' questions going unanswered: `t3_thread_wait` does not return
when a delegate asks a question, so a Sol delegate sat blocked. Rule: while any delegate runs, check
`t3_pending_request list` on each running delegate's thread at every wait (waits of ≤ 10 minutes), and
answer from the rulings. Also on 2026-11-12, ruling R59 was lost to a concurrent write by another agent
before the director's commit; commit director edits to shared docs immediately, alone.

## State as of `adlc@a484927` (2026-11-12 ~17:10) — supersedes the states above

- Done since `de16f19`: final fix-and-trim pass; closing pass on the R59 ledger (`cc0bd7f`); mutation
  campaign 2 (98.7%) merged and its two hook defects fixed (`287e857`); traceability re-audit
  ([traceability-2](../reviews/traceability-2.md): baseline B1–B48 all met, recipe or judgement; brief
  15/18 met + 2 partial + 1 judgement; reference features 102 met, 4 partial, 1 missing); its three
  findings fixed (`cde7271`); first real dogfood run, ticket t-2 to done
  ([RUN.md](../dogfood/RUN.md)), which found 8 major usability faults. 1,034 tests.
- In flight: dogfood fix pass under R60 (cap 5,300 for this pass).
- Remaining, in order:
  1. Commit the dogfood fixes; re-run the dogfood bootstrap.
  2. Final whole-repo simplification back to ≤ 5,200 lines (R60).
  3. Final sign-off: three-lens review of the final tree (Opus correctness, Spark design, mutation sample)
     and each council member's scorecard of ADLC against super-board, symphony-forge and sdlc-loop on the
     14 axes; one targeted pass on any axis where ADLC does not beat all three.
  4. Release notes, wiki lint, and the plain list of owner-only items (push, hosted CI, live Claude Code and
     Codex sessions, a real GitHub landing, Linux/macOS/Node 24, npm publish under `adlc-loop`).

## Owner preference, 2026-11-12 ~17:05

The owner asked for more Codex (Sol, `gpt-6.1-sol`) and Muse (Spark, `muse-spark-1.3`, provider id
`muse`) subagents than Claude ones. From then on: implementation and fixing go to Sol by default; design,
leanness, experience review and planning go to Spark; Claude models (Opus, Fable) only where a step
needs a Claude-native capability (for example spawning a reviewer subagent inside a Claude host) or as
the third independent lens when the other two have already looked.

## Owner rules on subagents, 2026-11-12 ~22:45 (supersede the preference above where stricter)

- Use Muse Spark (`muse` / `muse-spark-1.3`) and Codex Sol (`codex` / `gpt-6.1-sol`) for most work. Use
  Claude models only when required (a Claude-host capability) or for best-of-N on critical calls.
- Reviews and fixes must be unbiased and critical:
  1. A reviewer never reviews code its own model wrote in the change under review; when the author is Sol,
     the reviewers are Spark and (if a third lens is needed) Claude, and vice versa.
  2. A fixer is never the reviewer of the same findings; re-verification of a fix is done by a model
     other than the fixer, preferably the one that found the issue.
  3. Every review brief asks the reviewer to try to break the claim (adversarial), to reproduce by hand,
     and to report "not proven" rather than assume; no brief tells a reviewer what verdict is expected.
  4. Best of N (two or three providers independently) for verdicts that gate release.

## Owner direction, 2026-11-13 ~02:50

- Claude weekly limit is getting low: use Opus only when required. Run more work in parallel on Sol
  (`codex` / `gpt-6.1-sol`, high) and Spark (`muse` / `muse-spark-1.3`, max), including deeper reviews.
  Where a third review lens was Opus, use a second Spark or Sol lens instead, never the author's model.
- `sdlc-loop` is ADLC's direct, field-tested predecessor (written by the director). Its skills and flows
  worked; capture their essence in ADLC, not only its feature list.
- The software-factory definition (Agent-Architects breakdown, B1–B48) must always hold: enforce it with an
  automated check, not only periodic audits.

## Incident, 2026-11-13: agent wrote to the owner's home

On 2026-11-13 at 01:38 an agent (during the R62 signed-approval build) generated an unencrypted SSH key at
`C:/Users/Jay/.ssh/adlc_approve(.pub)` on the owner's machine, following the README setup literally. The
repo's `.adlc/allowed_signers` trusts no key, so it carries no authority. Left in place for the owner to
remove. Rule from then on: every brief that may run key, credential or git-config commands sets `HOME`,
`USERPROFILE` and `GIT_CONFIG_GLOBAL` to a scratch directory first; nothing writes outside the repo,
worktrees or scratch.

## Done means

All B1–B32 and all 17 brief requirements are met by a mechanism with a passing named test; every §12
acceptance test exists and passes; budgets hold; the three review lenses report no blocker or major on
the final tree; `init --yes` on a fresh repo ends with `doctor` green; the README quickstart works
literally; and the remaining unverified items (Linux, macOS, Node 24, live Claude Code hooks, hosted CI,
npm publish) are listed plainly for the owner.

## State as of `adlc@bc3df8c` (2026-11-13) — supersedes the states above

- Done since `a484927`: dogfood fixes under R60 (`a748f7e` own fixture config for F1;
  `2334651` friction F2–F5, F7–F16, F18, F21; ADR 0027 at `c8bfcd9`; re-run `fdb745d`),
  then simplification pass 3 back to 5,198/5,200 (`196b7b1`, ADR 0028) and draft release
  notes (`8390308`).
- Final sign-off at `196b7b1`: Opus hand-driven correctness (`3b91913`, 2 major gate
  bypasses F1/F2), Spark design (`508d876`, minors only), Sol mutation sample (`e0d2ca5`,
  118/120 = 98.3%); fixes at `6d67cbe` (ADR 0029); Opus adversarial re-verification
  (`1c15bbc`) showed both majors still reachable (12 of 22 shell variants, two non-force
  push sequences) → council round 7 and R62.
- R62 signed approvals (`f25caee`, `4ddab11`, ADR 0030): human authority only from
  SSH-signed tags over the Brief digest / exact tree; verified (`976231b`), adversarially
  reviewed (Opus `d22ece4`, Spark, Astra independent), hardened with the baseline trace
  merged (`e6b784b`, ADR 0033). The build generated a key in the owner's home at 01:38;
  the scratch-HOME rule was recorded (`d5a19b7`, `51340af`).
- R63 (owner skills as default slots) was ruled (`ed2f7f5`) then superseded the same day
  at the owner's request (`6153555`); slots stay `builtin`.
- R61 objective benchmark (protocol `23be793`): run 1 at `6d67cbe` (`d9051ee`) — NOT
  objectively better: 12 GAP rows (G1–G10), usability LOSS vs super-board and
  symphony-forge. R64 parity pass: spec ADR 0031 (`cf29955`), examples `38b0e8f`,
  protocols/usability `7fac0d6` (ADR 0032); Spark parity review (`10be3c1`, 1 blocker +
  2 majors) fixed (`3543c94`, ADR 0034).
- sdlc-loop essence study (`cf29955`): 19 elements, 10 preserved / 8 weakened / 1
  deliberately dropped; R66 restores 2–5 (`540b6eb`, `ef41264`); owner: essence only,
  never prose.
- Baseline traceability made permanent: `d8e2382` checks `docs/baseline/TRACE.yaml` in
  the suite.
- R65 test-value audit (`6c8d33f`); audit at `72449e7` (`8b36972`, R68): 82 files / 1,044
  tests, ~40 min quiet / ~69 loaded, no no-ops, ~8% safe savings; the time is process
  creation. The R68 speed spike measured no gain and was not adopted, branch unmerged
  (R71, `fb19f86`).
- Benchmark run 2 at `7fac0d6` (`72449e7`, R67): 12 GAPs closed, 1 new GAP (SB-n7
  secret guards), usability LOSS and safety LOSS vs symphony-forge including the F-E
  push-then-sync bypass. R67 fixes at `5113ce0` (ADR 0035; cap 5,420 authorized); Spark's
  R67 review (`d8d9389`) led to R69 structural enforcement (`a9cacae`, ADR 0037):
  hooks and rows are accident guards; `land`, base CI and host protection enforce.
- Benchmark run 3 at `5113ce0` (`f8651bf`): "objectively better by protocol" — overturned
  by Opus's honesty audit (`cf0ade6`, AUDIT.md): C2 self-approval in unsigned mode,
  `cmd`/`bash -c` wrappers passed the hook, unreviewed code reached main, uneven command
  counting; corrected to usability LOSS vs symphony-forge / TIE vs super-board, safety TIE
  vs symphony-forge. R70 (`f6d611f`): signed approvals the default (`162e63a`, ADR 0038),
  a counting checklist in PROTOCOL.md, run 4 with two independent counters.
- Benchmark run 4 at `162e63a`: Sol's independent count (`9966f08`) and Spark's results
  (`4176f73`): 10 WIN / 3 TIE / 2 LOSS — not objectively better. Forgeable wait-answers
  (F-K) and the S3/S4/S7 command gap went to R72 (`5cd6645`, in flight at this commit);
  F-J second landing on a non-hosted origin, F-H env-down push, and the F25 stacking CUT
  went to R73 (`dc57570`, `bc3df8c`).
- Measured caps at this commit (read from `test/budget.test.ts` on 2026-11-13, suite not
  run): runtime source ≤ 5,420 (R67, ADR 0035); shipped agent prose ≤ 900; per-module
  ceilings equal measured size rounded up to ten (DESIGN §11 + ADR 0037 overrides);
  `problems.json` ≤ 303; skill ≤ 100 lines, cards ≤ 40 each; AGENTS.md ≤ 25,
  CONTRIBUTING.md ≤ 80.
- In flight at this commit: R72 fix pass (sign all human authority; a tokenizer
  accident-guard parser; cut S3/S4/S7 to at or below symphony-forge).
- Remaining, in order:
  1. Land the R72 pass; reconcile with RESULTS-4.
  2. R73 fixes (Sol, same modules, after R72): F-J second landing on a non-hosted
     origin (human `land` issues the signed merge tag over the tree it pushes; batch
     land runs literally); F-H `env down --rm` pushes the session's unpushed evidence
     itself.
  3. Re-verification of both passes by models other than the fixers (owner rules of
     2026-11-12 ~22:45).
  4. Benchmark run 5 with two counters; repeat targeted passes until zero GAP and zero
     LOSS.
  5. Best-of-three release verdict (Spark, Opus, Fable).
  6. Release notes `docs/release/0.1.0.md` (the `<<SHA>>`/`<<TESTS>>`/`<<LINES>>`
     placeholders are still open).
  7. Owner-only list: push, hosted CI, live Claude Code and Codex sessions, a real
     GitHub landing, Linux/macOS/Node 24, npm publish under `adlc-loop`.

## Note, 2026-11-13 at `adlc@bc3df8c`: "Done means" baseline is B1–B48 and 18 requirements

The older text above is kept as written; these numbers supersede it. "Done" is measured
against baseline B1–B48 and all 18 brief requirements (traceability-2 at `cc0bd7f`,
GOAL state at `a484927` on 2026-11-12), not the B1–B32 / 17 baseline written 2026-11-11.
The runtime source cap is 5,420, via R58 (5,200, superseding R51's 4,600) → R60 (5,300
for the dogfood pass, back to 5,200 after) → R64 (5,350 for the parity pass) → R67
(5,420, ADR 0035); the 4,600 in "Non-negotiables" item 2 is stale history.

## State as of `adlc@8b77a64` (2026-11-15) — supersedes the states above

### Done since 03a3231

- R72 (`ff69662`): every human-only authority signed and verified by land/CI, a tokenizer accident-guard hook parser, S3/S4/S7 cut toward symphony-forge; Spark re-verified (`1564db7` recount 80 vs 83, `0a15d28` security: 1 major steal bypass → R75).
- R73 (`4d09abb`, with R74): F-J human land issues the signed merge tag over the pushed tree (batch land works), F-H `env down --rm` pushes unpushed evidence, F25 stacking CUT for v1.
- R74 (`4d09abb`; ruling `bf72b95`): six usability folds adopted (`d1e0e65`); quickstart findings fixed (`f40e6da`: Q1/Q5/Q6 majors, Q2–Q4/Q7–Q10 minors); doctor exits 0 with a named warning on non-hosted origins; Spark re-verified all 12 fixed with 1 minor M1 (`e421520`).
- R75 (`2092219`; ruling `9372b65`): unsigned `take --steal` closed (11-path audit, ADR 0041) and the 13 intermittent suite failures fixed; two clean full runs of 1,152 tests.
- R76 (`d3b0128`; ruling `bbc974b`): all run-5 defects fixed (F-O/F-P/F-Q/F-R/F-M, hook leaks); cap raised to 5,600 (ADR 0042); two clean full runs of 1,161 tests.
- R77 (`575beab`; ruling `5dfb3e4`): run-6 defects fixed (F-S token-bound release, F-R2 human-only anchor writes, hook prefix leaks, F-N admission, land push + `--rm`); cap 5,640 (ADR 0043).
- R78 (ruling `3dd73b8`, addendum `055eb41`; fix in flight, uncommitted): the baseline check must prove every cited test passed in the same run; scratch ownership guard for tests/examples.
- R79 (ruling `7c6f637`): eight v1 features in three packages (`e2358d3`); package A "Ship safely" merged (`e8e5646`); packages B and C in flight.

### Benchmark

- Run 5 at `2092219` ([RECONCILE-5](../benchmark/RECONCILE-5.md), `7649e51`; Opus `a66b176`, Spark `63f6f95`): 0 GAP; scored usability TIE vs symphony-forge, safety LOSS (M4 3.5 vs 4.5), resilience TIEs — NOT objectively better; R76 fixes every item.
- Run 6 at `d3b0128` ([RECONCILE-6](../benchmark/RECONCILE-6.md), `26cd8c4`; Opus `8592670`, Spark `7ee6f48`): 0 GAP; 12 WIN / 3 TIE / 0 LOSS — objectively better per §4; F-S/F-R2/F-N and hook leaks fixed under R77 with a confirming count to follow.

### Audits

- Traceability audit 3 ([traceability-3](../reviews/traceability-3.md), `c772731`) at `26cd8c4` (code-identical to `d3b0128`): baseline B1–B48 36 met / 7 partial (recipes B1/B45, judgements B22/B23/B29, seams B26/B28) / 0 not met; brief 15 met / 3 partial (#8, #9, #17); 19 of 21 broken mechanisms failed their cited tests. Two majors: `test/baseline.test.ts` proves only that cited names exist (a never-run or vacuous test satisfies it), and brief #9's 141-row ledger was not re-audited → R78.

### Budget

- Runtime source cap 5,640 non-blank lines (R77, ADR 0043), read from `test/budget.test.ts` on 2026-11-15; shipped agent prose ≤ 900; per-module ceilings equal measured size rounded up to ten.

### Remaining, in order

1. Land the R78 pass (in flight, uncommitted at this commit).
2. Packages B ("Never miss a human stop") and C ("Trust the checks") (R79, in flight in their own worktrees beside R78).
3. Independent reviews of R78/B/C by models other than the authors; merge.
4. One confirming two-counter benchmark on the merged tree.
5. Three-model release verdict.
6. Release notes `docs/release/0.1.0.md` (fill the `<<SHA>>`/`<<TESTS>>`/`<<LINES>>` placeholders).
7. Owner items in `docs/release/owner-items.md` (`8b77a64`): remove the stray key, create the real approval key, push `bootstrap` and open the PR, hosted CI with branch protection and the trust-anchor variable, live Claude Code and Codex sessions, one real GitHub landing, live SSH handoff, `npm publish` as `adlc-loop`.

## Pause for a machine restart, 2026-11-15 ~02:45 IST (at `adlc@ecadd39`)

On 2026-11-15 the owner paused work to restart the machine. State at the pause:

- Committed on `bootstrap`: R77 (`575beab`), package A merged (`e8e5646`), owner items
  ([owner-items](../release/owner-items.md), `8b77a64`), wiki state (`ecadd39`).
- In flight, each told to stop at a safe point and write a resume note:
  - R78 (Sol, main checkout, uncommitted): note at scratchpad `r78/RESUME.md`.
  - Package B notify (Sol, worktree `feat/notify`) and package C trust-checks (Sol, worktree
    `feat/trust-checks`): `RESUME.md` in each worktree root; may hold a `wip:` commit.
  - R77 live re-verification (Spark, scratch `rv77`, partial report `docs/reviews/r77-reverify-spark.md`)
    and R77 code review (Spark, partial `docs/reviews/r77-code-spark.md`), both uncommitted.
- Resume order: (1) re-send each in-flight agent to its own thread to continue from its note; (2) Spark
  reviews package B and C (scoped), fixes by the author, merge, remove worktrees; (3) R78's two clean full
  runs on the merged tree; (4) confirming two-counter benchmark (Spark plus one other) on the final tree;
  (5) three-model release verdict; (6) Spark fills `docs/release/0.1.0.md`; (7) remind the owner of
  [owner-items](../release/owner-items.md). Estimate on 2026-11-15: 14–18 hours of work from here if no
  new major finding.
- Owner preferences in force: Muse Spark for well-scoped tasks and second opinions; minimal commentary;
  clean up worktrees, branches, scratch and temp leftovers.
