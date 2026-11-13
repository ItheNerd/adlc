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
