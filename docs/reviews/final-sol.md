# Final Sol sign-off — 196b7b1

Frozen commit `196b7b11bd9d6a3ef36a3366b624139a653ff679`, isolated clone on `review/final-sol`; Windows x64, Node 26.13.1. No main-checkout tests or source edits. The sole main-checkout write is this report. All commands ran in the foreground; mutants ran serially. No agents were delegated; no concurrent final sign-off report was read.
Read: [GOAL/Done means](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/docs/wiki/GOAL.md), [18 brief requirements](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/docs/wiki/brief.md), [mutation2](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/docs/reviews/mutation2.md), [first mutation method](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/docs/reviews/m1-fable-mutation.md), [ADR 0028](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/docs/adr/0028-simplification-pass-3.md), [traceability-2](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/docs/reviews/traceability-2.md), and the reference reports/matrix linked below. R59 dispositions and [ADR 0024](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/docs/adr/0024-closing-pass.md)/[ADR 0026](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/docs/adr/0026-review-freshness-and-doc-drift.md) remain binding.

## Evidence and limits

- `npm ci --ignore-scripts` and build passed in the clone. Final build and typecheck passed; typecheck includes the proposed regressions.
- Persisted unmutated baselines: **314/314** across the initial eight unit files; **138/138** selected checks across 22 files; final `test:fast`: **329/329**. Counts overlap and must not be added. Runtime **5198/5,200**; budget, layers and guardrails pass.
- The attempted full `npm test -- --maxWorkers=3` lost its harness process session before writing JSON; Windows then showed no matching process. **No complete full-suite result is credited.** The status benchmark printed 1,313 ms / five Git calls, but that is not a full performance-project pass.
- [Exact 120 edits and initial selections](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/audit-mutants.json); [every primary/recheck result and restoration hash](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/audit-results.jsonl); [focused baseline](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/audit-covering-base.json); [traceability receipts](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/audit-trace.json); [final fast lane](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/audit-fast.json); [proposed-test red/green receipts](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/audit-proposed-results.jsonl). Primary reports use ID filenames under the clone's audit-evidence directory; recheck/proposed paths are recorded in the ledger. Initial reports are retained.
- Tests use local bare origins and PATH stubs. Live GitHub/SSH, real Claude/Codex enforcement, hosted CI, Linux/macOS, Node 24 and npm publishing remain unverified owner follow-ups. The release version/tag was not changed. Supplied reference snapshots were read, not installed or executed.

## Mutation sample

**118/120 killed = 98.3%; two real survivors; zero equivalents.** These are 120 unique first-order edits, weighted toward the rewritten claim/contracts/session/status/Git paths and human authority, merge integrity, admission, freshness and data preservation. Each edit was reversed before the next; every captured/restored SHA-256 matches, and tracked source/tests finish unchanged.
The score uses frozen existing tests only. Initial surviving selections were expanded with additional existing tests before classification. This is a covering-test sample, not a full-suite execution per mutant. Build failures, timeouts and infrastructure failures do not count as kills; none remains unresolved. GI07, GI08, ST07, EN03 fail through behavioral test-body errors (missing refusal/stuck objects or removed retained lock), rather than assertion text; their unmutated baselines pass.

| Runtime module | IDs | Killed / sampled | Survivors |
|---|---|---:|---|
| [contracts.ts](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/src/contracts.ts) | CT01–CT12 | 11/12 | CT02 |
| [config.ts](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/src/config.ts) | CF01–CF06 | 6/6 | — |
| [session.ts](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/src/session.ts) | SE01–SE10 | 9/10 | SE04 |
| [claim.ts](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/src/claim.ts) | CL01–CL10 | 10/10 | — |
| [git.ts](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/src/git.ts) | GI01–GI08 | 8/8 | — |
| [stages.ts](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/src/stages.ts) | ST01–ST10 | 10/10 | — |
| [proof.ts](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/src/proof.ts) | PF01–PF08 | 8/8 | — |
| [review.ts](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/src/review.ts) | RV01–RV08 | 8/8 | — |
| [host.ts](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/src/host.ts) | HO01–HO10 | 10/10 | — |
| [land.ts](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/src/land.ts) | LA01–LA07 | 7/7 | — |
| [status.ts](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/src/status.ts) | SU01–SU05 | 5/5 | — |
| [setup.ts](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/src/setup.ts) | SUF01–SUF04 | 4/4 | — |
| [env.ts](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/src/env.ts) | EN01–EN04 | 4/4 | — |
| [proc.ts](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/src/proc.ts) | PR01–PR03 | 3/3 | — |
| [cli.ts](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/src/cli.ts) | CC01–CC03 | 3/3 | — |
| [tracker/github.ts](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/src/tracker/github.ts) | GH01–GH05 | 5/5 | — |
| [tracker/index.ts](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/src/tracker/index.ts) | TI01–TI03 | 3/3 | — |
| [tracker/markdown.ts](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/src/tracker/markdown.ts) | MD01–MD04 | 4/4 | — |

### Real gaps; current guards behave correctly

1. **Minor Q2 — malformed web cite (SE04).** [src/session.ts:94](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/src/session.ts:94). Replacing the whole-string URL check with a prefix check lets `https://example.com/spec trailing-text` advance gather. Existing selected cite cases miss it. Add the reject/valid-URL control below.
2. **Minor Q2 — bare Markdown heading (CT02).** [src/contracts.ts:76](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/src/contracts.ts:76). Removing the end-of-string alternative permits a bare `#` as section content. Other heading-injection cases still fail, so the existing selected tests stay green. Add the pure section-writer test below.

Both proposed cases pass on 196b7b1 and fail on their respective mutant. They were exercised only in the clone and are excluded from the mutation score. No blocking runtime defect was reproduced by this lens.

### Ready-to-paste regressions

New `test/final-signoff-unit.test.ts`:

```ts
import { expect, test } from 'vite-plus/test';
import { putSection } from '../src/contracts.js';

test('signoff.bare-heading-is-rejected', () => {
  expect(() => putSection('', 'Plan', '#')).toThrow('Section text cannot contain headings');
  expect(putSection('', 'Plan', 'Plain text')).toContain('Plain text');
});
```

New `test/final-signoff-cli.test.ts`:

```ts
import { expect, test } from 'vite-plus/test';
import { repo, toStage } from './helpers/repo.js';

test('signoff.web-cite-rejects-trailing-text', async () => {
  const r = await repo(),
    at = await toStage(r, 'gather');
  const submit = (cite: string) =>
    r.submit('t-1', { evidence: `E1 | Fact | ${cite} | verified` }, at);
  const bad = await submit('https://example.com/spec trailing-text');
  expect([bad.code, bad.problems[0]?.id]).toEqual([3, 'gather.cite']);
  const good = await submit('https://example.com/spec');
  expect([good.code, good.data.stage]).toEqual([0, 'grill']);
});
```

## Traceability recheck

This rechecks the seven requested open rows and 15 chosen MET rows, not the entire prior inventory. Recipes, judgments, cuts and owner-only implementations are not promoted to executed mechanisms.

| Open row | At 196b7b1 | Basis |
|---|---|---|
| C65 | MET, narrowed contract | `doctor.skill-readiness-current-host` passes both host controls; disabled invocation warns. ADR 0026/§7 no longer promise automatic human routing. |
| C67 | MET | `review.semantic-edit-after-reproof` refuses the old review; fresh review restores progress. |
| C96 | MET | `land.semantic-edit-after-reproof` refuses; task-box and byte-identical archive controls pass. PF04/PF05 also kill semantic-exemption weakening. |
| C128 | MET, narrowed contract | `gate.skill-stamp-current-host` passes; doctor uses current-host metadata. The lock comparison is explicitly name/presence-only, not content-lock drift. |
| C139 | MET, recorded execution | [RUN.md](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/docs/dogfood/RUN.md) records real t-2 through all stages, independent reviewer, local-bare landing, receipts and the pinned bootstrap exception; subsequent friction rerun is recorded. No new own-ticket run at 196b7b1 is claimed. |
| O9 | PARTIAL against the strict comparative goal | The five old mechanism/receipt gaps are closed within the ruled scope; this independent scorecard still has five ties. That prevents an unqualified “beats all three” claim. |
| O15 | MET locally; hosted conformance owner-only | Own dogfood configuration and `config.dogfood` pass; recorded own-ticket execution, toolchain, budgets and release guards exist. The interrupted full-suite attempt is not called green. |

**15/15 previously MET rows remain MET in these checks; no regression observed.**

| Prior row | Result | Passing named check |
|---|---|---|
| B2 | MET | `ticket.source-dedupe-returns-existing` |
| B5 | MET | `start.no-verification-refused` |
| B6 | MET | `admission.files-overlap-refused` |
| B8 | MET | `rank.p0-first` |
| B9 | MET | `split.children-unblock-parent` |
| B10 | MET | `cap.max-live-sessions` |
| B11 | MET | `loop.xs-to-build` |
| B12 | MET | `gate.nonzero-exit-7-nothing-stored` |
| B14 | MET | `hook.deny.main-checkout-edit` |
| B19 | MET | `hook.deny.protected-path` |
| B20 | MET | `hook.post-edit-feedback` |
| B21 | MET | `precommit.installed-when-absent` |
| B24 | MET | `land.requires-gh: exit 7 without gh on PATH` |
| B25 | MET | `land.refuses-without-required-checks: human merge mode too` |
| B30 | MET | `proof.freshness` |

## Independent 14-axis comparison

Scores are ordinal judgments for this brief: 1 weak, 5 strong; opinionation is inverted. Board = super-board d0b7d5a/v3.3.0; Forge = 454b02f/v1.2.35; Loop = the supplied 2026-11-11 snapshot. Reference scores are re-scored from the supplied research, excluding app generators and unbuilt sandboxes from factory breadth. Instruction sizes are not measured billed tokens per completed ticket. No overall average hides a safety weakness.
Sources: [Board](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/docs/research/super-board.md), [Forge](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/docs/research/symphony-forge.md), [Loop](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/docs/research/sdlc-loop.md), [comparative matrix](C:/Users/Jay/AppData/Local/Temp/claude/a36aa472041430e5/bcb3ccc5-b74e-41c5-9091-612d5be5ff7e/scratchpad/final-sol/docs/research/comparative-report.md).

| Axis | ADLC | Board | Forge | Loop | One-line comparative reason |
|---|---:|---:|---:|---:|---|
| Actual usability | 4 | 2 | 2 | 2 | ADLC has literal Windows onboarding/NEXT tests; Board needs a Bash/GitHub stack, Forge extra pinned helpers, Loop repeated interactive setup. |
| Feature richness | 4 | 4 | 4 | 3 | ADLC owns the complete lifecycle and handoff; Board has native waves/intake and Forge richer admission/telemetry; Loop ends before integration. Forge's app generators earn no factory credit. |
| Opinionation level | 5 | 2 | 1 | 2 | ADLC fixes stage/record contracts but permits stack, tracker, skill and merge choices; the references prescribe boards, application conventions or named planning dependencies. |
| Cleanliness of idea-to-implementation | 4 | 3 | 3 | 2 | ADLC has one ticket identity and stage-owner functions; Board starts after specs, Forge mixes product/factory domains, Loop overlays contradict dependencies. |
| Enforcement: deterministic vs prose | 4 | 3 | 4 | 1 | ADLC and Forge enforce transitions/base policy, but Forge records trusted host approval events; Board's strongest code is its merge gate; Loop is almost all prose. |
| Records/lookups: tokens per work unit | 4 | 2 | 1 | 2 | ADLC bounds shipped prose and emits current cards/guides; Board/Forge repeatedly load large lane/worker prompts and Loop reloads distributed records. Actual billed ticket totals remain unmeasured. |
| Dependencies: offload vs own; maintenance stress | 4 | 2 | 1 | 2 | ADLC bundles a small CLI and composes Git/project commands; Board has multiple runtimes and registries, Forge SDK internals, Loop dependency overlays. |
| Multi-session / multi-ticket | 4 | 4 | 3 | 1 | ADLC has stronger branch/epoch fencing and admission; Board ships executable parallel card chains. ADLC continuation is host-driven; Forge has coordinator lanes and Loop one writer. |
| Multi-machine handoff | 4 | 3 | 3 | 1 | ADLC tests publish/release/take/lost-ACK protocols; Board moves comments but not locks, Forge loses local logs and limits assignment, Loop relies on local scratch. Real SSH remains owner-only. |
| Parallel environments | 4 | 2 | 2 | 2 | ADLC supplies port reservations, scoped names, readiness and safe removal plus SSH hooks; Board/Forge mostly worktrees, Loop supplies a careful specification. Services/databases remain project-owned. |
| Verification quality | 4 | 4 | 3 | 2 | ADLC binds checks/reviews/history/CI and semantic freshness; Board additionally ships browser/runtime comparison tooling; Forge has related/full gates; Loop records hand-written proof. |
| Extensibility / config | 5 | 3 | 2 | 2 | ADLC swaps slots, models, checks and guides through one YAML; Board lane replacement touches several files, Forge owns generated methods, Loop names dependencies across overlays. |
| Onboarding | 4 | 3 | 3 | 2 | ADLC has packed fresh-init, printed-NEXT, preservation and Windows walkthrough tests; Board/Forge have broader but heavier setup, Loop an interactive dependency chain. |
| Self-development hygiene | 4 | 4 | 3 | 1 | ADLC has bounded source/prose, mutation tests, package smoke and recorded dogfood; Board also has behavioral skill evals, Forge extensive dogfood/matrix but no normal lint, Loop no lifecycle harness. |

ADLC leads on nine axes and ties on five; it does not yet beat all three on every axis. These are the single smallest changes I would require to rate each tied axis 5, above the reference maximum of 4. They are comparison targets, not claims of implementation or reversals of R59's explicit cuts.

| Tied axis | Smallest change to earn the strict lead |
|---|---|
| Feature richness | Ship one tested FIFO admission-hook example for concurrency.gate, with queue position and dead-owner recovery. |
| Enforcement: deterministic vs prose | Add a trusted-host approval receipt bound to the pending Brief digest and single-use event, through the existing approve path. |
| Multi-session / multi-ticket | Ship one tested host-native ready-ticket wave recipe that drives two independent sessions, stops only the affected chain and resumes from published state. |
| Verification quality | Ship one tested browser-verifier example that binds a GUI AC's screenshot plus console/HAR/performance result to an existing configured check. |
| Self-development hygiene | Add one real-host behavioral eval for a changed stage card and require its fresh receipt when that card changes. |

## Verdict

**Ship after fixes.** Add the two small regressions, obtain a completed final full-suite result, and finish the requested focused comparison pass before claiming the full GOAL is done. No runtime rewrite or cap increase is justified by this mutation sample. Owner-only conformance and publication remain explicitly pending.
