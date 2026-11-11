# ADR 0009: M3 review records, hook latency and measured module ceilings

2026-11-11. Implementation decision; independent milestone review remains pending.
The 4,600-line total and every import layer remain unchanged.

M3 keeps findings merge, attestation, repair and waiver semantics in review rather than
spreading those behaviours across command composition. Its original 118-line estimate
was insufficient for the complete contract. Ceilings become review 280 (was 118), session
360 (was 290), and proof 200 (was 170). These are explicit budget deviations, implemented
in the ADR override table in test/budget.test.ts. Generation lives in setup within its
384-line allowance; host remains within 274. No runtime dependency is added.
The assigned docs boundary permits only this ADR; DESIGN's descriptive ceiling rows
are left for the integrator to sync rather than editing their document concurrently.

The review row gains optional stage and ac_confirmed fields; findings gain optional ac
and resolution {why,cite}. Optional fields preserve existing session documents.
Only review can supply AC confirmations; finding status, SHA, round and resolution are
absent from its strict input schema. Waivers append a human answer and preserve an
existing stop. The CLI's generic bootstrap output field carries the native hook JSON
without wrapping it in the command envelope. Doctor extensions accept an optional
{ci} context and return one row or an array.

Evidence needs a resolvable commit SHA rather than a self-referential commit hash.
Within one locked write and one ref CAS, review creates an evidence-only parent commit,
then the session commit referencing that parent's SHA, and publishes both. User index
entries never enter either commit. Evidence uses hash-object and plumbing as binary
blobs, and is refreshed into the index after publication. Missing or symlink evidence
refuses before moving the branch. Git.files now omits an empty pathspec.

stages.verifyGate(context, reviewGate) composes review, all build predicates, selected
profiles and risk gates. M4 must use this exported evaluator when rechecking verify;
review.gates.verify is its review-only component. Plan composes its existing deterministic
predicates with review's cold-read predicate. Clean stable red proof runs update escalation;
diagnostic runs do not. The build gate already proves task AC coverage and named checks,
so the verify profile evaluator does not duplicate those predicates.

The hook's no-match target includes installed CLI startup. Isolated Windows measurements
were 390-661 ms with git config reads, including 199-262 ms of CLI startup and about
190 ms for git show. The hook now reads Git's normal loose origin HEAD/ref files, with
repository() fallback for other layouts. It caches base YAML under the common git dir,
keyed by the exact immutable base commit SHA; cache misses use git show on that SHA.
This is an explicit derived-cache exception to the no-stored-derived-data guideline,
needed for the measured hook latency. No agent input populates it. A changed ref selects
a different cache; packed refs use the conservative git path. The normal SessionStart
primes it, and the no-match acceptance measures the subsequent PostToolUse (251 ms).
No persistent process or background job is added. Cold first-hook latency is not <300 ms.

Generated hooks select shell: bash explicitly and keep `adlc hook <event> || exit 2`.
This works with npm's Windows cmd shim through Git Bash and refuses a missing binary
with exit 2 in the shell conformance test. Claude's documented shell/exec distinction:
https://code.claude.com/docs/en/hooks.md#exec-form-and-shell-form . Real Claude payloads,
subagent identity propagation and host blocking remain unverified; the PATH stub is
not a live host. Git Bash is required for these generated hooks.

M6 still owns the remaining onboarding detection/audit work and M4 owns CI session checks.
No land, tracker/github, env, claim, status, config or skill file is edited by this change.

## Final verification and integration handoff

Windows, Node 26. npm ci --ignore-scripts exited 0. check, lint, fmt -- --check,
typecheck, build, pack and smoke:packed-bin each exited 0 on the final source.
Smoke installed the tarball offline, ran its Windows cmd bin and reported PASS
packed-bin (LF shebang, zero install-time dependencies, templates included).
Guardrails, layers and budgets: 59/59 pass. Source: 4,196/4,600 non-blank lines;
review 264/280, host 270/274, setup 325/384. A deletion pass removed duplicate
AC coverage evaluation (build already proves it), duplicate cite resolution and
the obsolete M1/M2 verify boundary. No threshold or assertion was weakened.

The single full run used --testTimeout=300000 --hookTimeout=300000 --maxWorkers=3
--maxConcurrency=2: 25 files, 470 tests, 448 passed, 4 failed, 18 skipped, 1,397 s.
Two failures were obsolete M1/M2 boundary expectations, now updated to exercise
review.stale. Their targeted reruns each pass 1/1. The 18 skips were a 30-second
beforeAll timeout; that shared fixture now uses the harness setupTimeout helper.
The final hook file passes 20/20, including implicit default pushes, piped review
stdin, cached-base invalidation and all original hook acceptance cases.
The final waiver/stop-refusal regression passes 1/1. All other M3 review (10),
proof (6) and setup (7) cases passed in the full run. These counts overlap reruns.
The final no-match hook passes the unchanged 300 ms target at 266 ms; small Git
metadata/cache/package reads are synchronous in the one-shot hook process.

Status's unchanged 5-second assertion failed under the full run (8,767 ms), then
isolated at 6,277 and 6,950 ms; its query-count assertions passed throughout.
A temporary git archive of the assigned bootstrap d6a0220 was built against the
same pinned dependencies, without changing this checkout. Consecutive control
runs: bootstrap 3,602 ms / seven git invocations; final installed M3 tarball
3,505 ms / seven invocations, both PASS. Neither the threshold nor status.ts was
changed. A whole-suite rerun after the focused corrections was not performed.
All 30 M3 acceptance IDs have an observed passing test; the warm-hook qualification
and live-host/other-OS limitations above remain explicit. Independent milestone
review and live Claude Code conformance remain for the integrator.

Changes outside the assigned modules/templates/review-card text/new M3 tests:

| File | Added/deleted lines | Reason |
|---|---:|---|
| src/cli.ts | +5/-0 | Native bootstrap hook stdout, without an envelope |
| src/contracts.ts | +7/-2 | Bootstrap output and optional doctor CI context |
| src/git.ts | +6/-1 | Binary blob plumbing; valid all-path tree listing |
| src/session.ts | +70/-3 | Strict review boundary, binary evidence publication, shared cite resolver |
| src/proof.ts | +40/-1 | Clean-run escalation and selected-profile verify predicate |
| src/stages.ts | +18/-18 | Compose cold-read/full verify gates, risk/policy; reuse cite resolver |
| package.json | +1/-0 | Include templates in the npm artifact |
| test/budget.test.ts | +4/-2 | ADR 0009 ceiling overrides |
| test/guardrails.test.ts | +2/-2 | Enforce all M3 acceptance IDs, including nested hook IDs |
| test/m1-minor.test.ts | +4/-2 | Replace obsolete M1 boundary with executable M3 action/refusal |
| test/mutation-gates.test.ts | +2/-2 | Keep the mutation assertion at the implemented verify boundary |
| vite.config.ts | +9/-1 | Run multiple timing files serially |

No push was made. The baseline archive and packed smoke directory were retained
under the Windows temp directory for inspection; no worktree, ref or source checkout
was created or switched for the baseline measurement.
