# Round 5 — Spark (review sub-agent)

Inputs: `GOAL.md`, round-4 dispositions (14 deferred), comparative-report §3, baseline §5, DESIGN.md, src skim (3,234 / 4,600 cap; M3–M6 ≈1,300 planned → ~66 src headroom; prose 540/900 → ~360 headroom).
Votes: BUILD NOW = ship in v1 (src counted; prose from headroom); RECIPE = README/CONTRIBUTING only; EXTENSION = documented seam, third party builds; CUT = out with reason. Zero-core delivery wins. No H below: round 4 already adopted the high-value items.

## 1. Disposition table

| # | Feature | Value to goal | Leanest form | Vote |
|---|---|---|---|---|
| D1 | Architecture review axis | M — completes the ADOPT verdict on distinct axes; structure findings now hide in spec/standards | (e) ~3: `architecture` in axis enum (contracts.ts) + 1 review-card line (in cap) | BUILD NOW |
| D2 | Independent hypotheses first | M — cheap review-independence gain; separate context exists via attested reviewer subagent | (b) 0 src: ordering rule in review card, ~2 prose (in cap) | BUILD NOW |
| D3 | Task `After:` deps | L — build loop is sequential, so task order already encodes deps; blocked_by covers cross-session | — | CUT — redundant; revisit if parallel task groups land |
| D4 | Full-suite green tag before release | M — ADOPT: bind full-suite result to the exact release commit | (d) 0 src: gate this repo's release.yml + publish the snippet as the consumer recipe | RECIPE |
| D5 | Allowlisted migration exec + receipt | M — allowlist, approval, receipt all exist (machines labels, human gate, proof row) | (a+d) 0 src: migration-as-gated-check recipe | RECIPE |
| D6 | Browser perf evidence | M — perf needs project-owned numbers and baselines, not factory code | (a+d) 0 src: perf-check convention recipe (baseline file + threshold argv in verify.checks) | RECIPE |
| D7 | Spotted findings → follow-up tickets | M — honest reviews without scope creep; B2 source dedupe makes filing idempotent | (b) 0 src: review-card line `ticket new --source adlc:<key>#R<n>`, ~2 prose | BUILD NOW |
| D8 | Human touches in metrics | M — intervention rate is the autonomy signal; data already in Adlc-By trailers | (e) ~12 status.ts: count human trailers per merged session into --metrics | BUILD NOW |
| D9 | Verification-only ticket path | L — QA-only work is real but rare; evidence kind + xs depth covers it | (d) 0 src: recipe (qa label → kind evidence, xs, tasks bind checks) | RECIPE |
| D10 | Stranded-session sweep | L — recovery exists (sync-in publish, freshness invalidation); only the nudge is missing | (b) 0 src: orchestrate-card rule "holder age >1d → ask human about take --steal" | BUILD NOW |
| D11 | Throwaway prototype path | L — gather permits evidence tools; proof clean-tree + scope rules already force removal | (d) 0 src: recipe (prototype outside scope in gather; gates enforce removal) | RECIPE |
| D12 | CI/queue wait split in metrics | M — separates factory slowness from CI slowness (the Forge 1h54 lesson) | (e) ~20 status.ts: stage-dwell from gates.at + proof ms + history; land-dwell ≈ CI wait; no gh (offline-safe) | BUILD NOW |
| D13 | Overlap-aware batch land | M — drive-to-finish composes existing transitions; admission already refuses overlaps | (d) 0 src: batch recipe (loop status --ready --json → land; re-run on verify re-entry) | RECIPE |
| D14 | Required finding axis | M — optional axis leaves holes in the B29 per-axis metrics; one-word schema change | (e) ~2 contracts.ts: axis? → axis (exit-2 path exists) + card example (in cap) | BUILD NOW |
| E1 | Dispute-triggered second opinion (ADAPT truth-check) | M — J gates exist but nothing re-checks a disputed or high-risk finding | (b) 0 src: review-card line (dispatch second reviewer with finding + evidence only) | BUILD NOW |
| E2 | Per-check resource demand (ADAPT declare demand) | M — gate argv cannot see which check will run; docker/CI need demand data | (c) 0 core: document x-demand key + gate-script contract; third party fills | EXTENSION |
| E3 | Optional generated projection / HTML report (ADAPT) | L — viewers want pictures; must never gate a transition | (c) 0 core: status --json is the seam; third party renders | EXTENSION |
| E4 | Cache-aware token totals per ticket (ADAPT measure) | M — the efficiency-caveat metric; but no host exposes usage to the CLI | — | CUT — no data source; revisit when a host contract exposes usage |
| E5 | Portable resume digest (ADAPT GOAL prompt) | L — handoff note + status --json + next already are the digest | (d) 0 src: recipe naming the digest | RECIPE |
| E6 | Local log retention (ADAPT telemetry with retention) | L — `<common>/adlc/logs` grows unbounded; CI holds authoritative output | (d) 0 src: host-scheduled prune recipe | RECIPE |
| E7 | Optional decision map on real fog (ADAPT map test) | L — maps help only under real fog, quota-free | (b) 0 src: grill-card line (expand map only when questions exceed evidence) | BUILD NOW |

Baseline §5: all 10 ideas already adopted via B-rows (B5/B2/B20/B19/B6/B15/B13–14/B29/B12/B32) — no new rows.

## 2. Budget

BUILD NOW src: D1 3 + D8 12 + D12 20 + D14 2 + card-only D2/D7/D10/E1/E7 0 = **37 ≤ ~66 headroom**. Prose ≈12 lines from ~360 headroom. No deletion or cap raise needed. Contingency if M3–M6 overrun: D12 drops to RECIPE first (manual gh timing; saves 20), then D8 (saves 12); the axes stay (5 lines, complete adopted verdicts).

## 3. Extensibility check

- Ticket frontmatter has no x- passthrough: any future field (After:, cost) needs contracts + tracker edits. Seam: preserve-and-ignore `x-` keys in ticket schema (~5 lines, tracker/*) — mirrors adlc.yaml x-*.
- Metrics dimensions are hardcoded in status.ts (D8, D12 each a core edit). No structural seam; confine by rule: derivations from trailers/history/gates only, one file. Acceptable, no cross-module edits.
- Finding axes/severities are closed enums (D1/D14 prove ~2 lines per value). Leave closed: config-defined axes would weaken review validation and B29 metrics for no gain.
- New lifecycle stages need core (stages.ts + gates + cards) — intentional (R10 fixed stages); the seam is slots within stages. No change.
- Tracker/host adapters need a core PR (§16) — intentional (conformance-gated); interface + one-line registration is already minimal. No change.

## 4. Top 5 BUILD NOW

1. D14 required axis — 2 (completes B29 metrics)
2. D1 architecture axis — 3 (completes ADOPT verdict)
3. D8 human touches — 12 (autonomy signal)
4. D12 wait split — 20 (bottleneck diagnosis)
5. D7 spotted → tickets — 0 src (honest reviews)

Total 37 src lines. Riders at 0 src: D2, D10, E1, E7 (card prose, in cap).
