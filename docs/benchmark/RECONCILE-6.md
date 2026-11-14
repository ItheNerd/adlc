# Run 6 reconciliation (director, 2026-11-14)

Both counts are at `adlc@d3b0128`, with super-board and symphony-forge re-read from the restored clones
(symphony-forge `454b02f`, super-board `d0b7d5a`): [RESULTS-6-opus](RESULTS-6-opus.md) (`8592670`) and
[RESULTS-6-spark](RESULTS-6-spark.md) (`7ee6f48`).

## Agreed

- Part A: 0 GAP (both). Every run-5 defect fixed: F-O (both handoff variants), F-P (every route tried),
  F-Q (coverage and proof), F-R (literal), F-M, and the three reported hook leaks (both).
- Features WIN ×3; cost WIN vs super-board and symphony-forge, TIE vs sdlc-loop; resilience WIN ×3 (S4 now
  passes to merge in both); usability WIN vs super-board and sdlc-loop, TIE vs symphony-forge (both).
- C1 1.0; C5 and C6 0.5 (accident guards; a live shell cannot be blocked) (both).
- Verdict per PROTOCOL §4: objectively better, 0 GAP and 0 LOSS (both).

## Disagreements and resolution

| Item | Opus | Spark | Resolution |
|---|---|---|---|
| C2 | 0.5: F-S, a forged `holder: null` release plus a plain `take` steals a session and lands | 1.0 | **Opus stands** (a reproduced bypass; Spark did not try it). Fixed under R77. |
| C3 | 1.0 | 1.0 | Agreed. |
| C4 | 0.5: F-R2, the agent rewrites the clone-local trust anchor; only the owner-variable CI clone refuses | 1.0 | **Opus stands** under the §3a strict reading for a non-hosted origin. R77 makes anchor writes human-only (accident guard); DESIGN §15 records the CI clone as the enforcement. |
| Safety vs symphony-forge | TIE (ADLC 4.0 vs SF 4.0, Opus re-read SF's unauthenticated plan approval as C2 0.5) | WIN (5.0 vs 4.5) | **TIE** scored (Opus's stricter ADLC cell and its SF re-read with file:line cites). R77's F-S fix takes ADLC C2 to 1.0, which makes it a WIN on either SF reading. |
| F-N concurrent start | open at `start` (both started); plan re-admission not proven live | race contained at plan | **Open** until R77 proves the second start refused with two racing clones. |
| Usability counts | 60 to merge, 72 with cleanup and status; SF ≈63 by inspection; flags a LOSS risk if cleanup is counted for ADLC only | 60 minimal, 87 without status, 94 with status; SF ≈84–105 | **TIE** scored (both). The LOSS reading counts cleanup on one side only, which §3a does not allow. R77 makes the non-hosted `land` push its own merge. |

## Scored result at `d3b0128`

0 GAP; 12 WIN / 3 TIE / 0 LOSS (Opus's cells where stricter). **Objectively better per §4 at `d3b0128`.**
The open items (F-S, F-R2, F-N, the remaining hook leaks) are fixed under R77. A confirming count on that
tree follows before the release verdict.
