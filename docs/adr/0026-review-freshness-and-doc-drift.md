# ADR 0026: Shared review freshness and verification documentation

Accepted, 2026-11-12. Fixes F1–F3 from [traceability-2](../reviews/traceability-2.md),
including C65, C128, D10.6, C67 and C96. This does not re-audit the separate dogfood
receipt or live-host conformance requirements.

## Decisions

- Proof, review and land use `proof.unchanged` for the same tree comparison. Only
  `.adlc/**`, configured task-box flips and byte-identical OpenSpec archive moves
  preserve freshness. Semantic spec edits require both fresh proof and fresh review.
  Land still checks the commits that introduced the verify gate and review round,
  so editing stored SHA fields cannot re-anchor their history.
- The explicit same-layer `review → proof` import shares the existing owner rather
  than introducing another module or comparison. DESIGN §11 and the layer test
  record the edge. No layer or line cap changes. Check selection no longer builds
  an intermediate Set: the final check-name Set already removes duplicates.
- A stale land receipt points to code review. Code review clears the prior verify
  gate; at land it returns to verify. The next advance records a new gate, making
  the printed recovery command actionable without accepting the old receipt.
- Doctor reads readiness metadata through the same current-host selection used by
  gate stamps, repository before home. Other detected hosts still get installation
  checks. Disabled invocation warns; there is no automatic human routing. Lock
  checking remains name-only, as allowed by ADR 0024; the warning text now agrees.
- DESIGN §§7,9,13 and the verify card describe PNG/JPEG decoding, check-command
  identity, narrowed freshness and the absence of this repo's own doctor PR witness.
  A decoded image proves a file, never an observed GUI step. Also reconcile the
  criteria mapping and packet descriptions noted alongside S6/S7/S10/S12.
- The existing documentation-drift file now imports runtime image extensions,
  task-box syntax and archive prefix constants. It checks §9 and the verify card,
  rejects the obsolete claims, and checks the §7/§13 limits. Constants also drive
  the runtime validators; they are not independent documentation-only declarations.

## Verification

`test/review-freshness.test.ts` drives the packed CLI: clean review → semantic spec
edit → re-proof → advance/land refusal with re-review NEXT; re-review then restores
progress. Task-box and archive controls retain the original review. Its two-host
doctor case checks disabled Codex metadata against an enabled Claude copy and the
Claude-host positive control. `docs.verification-contracts` extends the existing
command-table/config-example drift checks.

All commands ran in the foreground on Windows / Node 26.13.1. Local reports and
drivers are retained in `C:/tmp/a26/`; no branch push. The original full result is
preserved. The audit replaces only whole-file results with later complete reruns,
checks all current test files, and never discards individual failed assertions.

During verification, commit `332c7a4` added only `docs/dogfood/RUN.md` and
`docs/dogfood/change.patch`. It is preserved as this change's parent. Runtime,
tests, templates, cards and DESIGN are identical between the supplied `287e857`
and that parent; the dogfood receipt itself was not re-audited in this pass.

| Verification | Observed result |
| --- | --- |
| `npm run test:fast` on final runtime | 323 passed; budgets, layers and guardrails pass |
| Full suite once, `full.json` | 67 files, 1,035 tests: 1,023 passed, 11 failed, one live-GitHub skip; 3,074.42 s |
| Final targeted files, `target-final.json` | Three whole files, 61 passed; 97.26 s |
| Remaining repair files, `repair-final.json` | Six whole files, 58 passed and one live-GitHub skip; 738.88 s |
| Coverage audit, `verified.json` | **67/67 files; 1,034 passed, one skipped, zero failed or missing**; full run plus whole-file reruns, not a single green full-suite exit |
| Performance alone, `performance-final.json` | Four files, all five passed; 116.69 s. Status over 100 tickets: 1,413 ms / five Git calls; warm and PreToolUse no-match medians 237 / 242.5 ms; PostToolUse 238 ms |
| Contributor commands | `check`, `lint`, `fmt -- --check`, `typecheck`, `build`, `pack`, `smoke:packed-bin` pass; full `npm test` result and subsequent repairs are disclosed above |
| Direct built-CLI probes | All 14 observations passed outside Vitest; driver `hand-probes.mjs`, receipts below |

The five 240-second full-load timeouts passed unchanged in isolated file runs:
evidence-only land 51.9 s, UI-citation CI 57.5 s, and the three end-to-end flows
94.1 / 76.4 / 113.6 s. They were load failures; no deadline or assertion was raised.
The full-run hook timing test passed on its existing retry (414 → 253 ms); the
standalone run passed at 238 ms without retry.

The other failures exposed old blanket-OpenSpec assumptions and fixture context:
the base-integration case now requires re-review after re-proof, and the unit
bookkeeping control supplies actual task-box contents. The missing-skill positive
control installs both hosts; the disabled-home-skill case explicitly selects Codex.
The long-path warning fixture now chooses a long root rather than relying on the
scratch directory's length. An initially over-broad doctor edit was narrowed back
to current-host metadata only, preserving detected-host installation diagnostics;
the original guide-resolves assertions pass unchanged.

After writing its complete report, the full command left only its PowerShell
`Tee-Object` wrapper alive: npm and Node had exited. That owned wrapper was stopped
after inspection. Later runs omitted the pipe and exited normally. No running test
was stopped or counted as passing because of this wrapper cleanup.

## Direct CLI receipts

Retained repos, `transcript.jsonl` and `observations.json`:
`C:/tmp/a26/hand-x39YwS`. These use fresh local bare origins, the built `dist/cli.js`,
the supported `attest: self` configuration, and the repository's GitHub PATH stub.
Every command is synchronous and its actual response is retained; no session field
is forged. This proves CLI behavior, not hosted GitHub or actual agent execution.

| Finding | Hand observation |
| --- | --- |
| F1 | Clean review → semantic spec edit → re-proof → advance refuses `review.stale`, retains the old review SHA, and prints `adlc review t-1 --stage code --input -` |
| F1 | At land, a second semantic edit plus re-proof refuses `land.verify` with the same re-review NEXT; fresh review + advance restores the normal `land.merge` human prompt |
| F1 controls | Task-box flips and a byte-identical archive move both reach land with the original review SHA |
| F2 | With both hosts installed, disabled Codex metadata warns despite an enabled Claude copy; the Claude-host control resolves OK |
| F3 | Built verify card matches the image extensions and narrowed freshness rule. GIF/WebP extensions refuse `review.ui`; a 24-byte PNG header refuses `review.evidence`; decoded PNG/JPG/JPEG fixtures pass. These are file checks, not GUI observations |

## Measurements and limits

Measured against the Git objects at `287e857`: runtime **5,197 → 5,200 / 5,200**;
shipped agent prose **262 → 263 / 900**. Changed modules: contracts 437/440,
proof 231/240, review 216/220, land 324/330 and setup 513/520. No cap is raised.

The live-GitHub test remains skipped. Real hosts, hosted CI, SSH machines, Node 24,
Linux/macOS and an independent different-model review were not exercised here.
Dogfood status and the remaining owner-only conformance requirements were not
re-audited. Root `.agents/` and `.claude/` were neither edited nor staged.
