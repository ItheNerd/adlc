# Whole-repo audit: design, leanness, performance (Spark)

Commit `38efd74` on `bootstrap`, read + measured from a private clone (built `dist/cli.js` there; no repo tests run — suite forbidden while implementers edit; behaviour verified by driving the packed CLI directly). Method: ponytail-audit (ultra) + codebase-design deep-module lens.

What this repo does: `adlc` is a TypeScript CLI that walks one ticket through fixed gated stages; git branches hold tickets/sessions, configured checks produce proof, hosts run agents, CI witnesses the merge. Load assumed: one human + a few agents, ≤100 live sessions, Windows, local-or-LAN origin.

## Ranked findings

ID | Sev | File:line | Problem in plain English | Smallest change
-- | --- | --------- | -------------------------- | ---------------
F1 | major | templates/problems.json, test/budget.test.ts:14 | The 192-line catalogue sits outside the 5,200 cap (only `src/**` counts), so the pass moved refusal lines out of the count too; 6 refused ids have no entry (`doctor.pr-workflow`, `land.base-moved/conflict`, `gh.head-moved/refused/failed`) and `handoff.remote` uses 6 codes though §5 says three ids keep a second code. | Count `templates/*.json` in the budget; add the 6 entries; document the `handoff.remote` passthrough in §5.
F2 | major | src/contracts.ts:193 | `ticket edit --body` accepts any text (even a file path) as the body; the failure only surfaces later at `start` ("missing Verification"). | Refuse when any of the four sections is empty.
F3 | major | src/config.ts:146 | Every command fetches origin first, so reads pay a network round-trip and start/take/handoff/approve refuse when offline. | Fetch only for commands that publish or fence; status/next read the last fetch.
F4 | major | src/host.ts:158 | No-match PreToolUse measured 333–486 ms against the 300 ms budget (ADR 0019's 299 ms "noise" reproduces worse); the perf test has no headroom and every agent edit pays it. | ADR the limit to 600 ms, then profile node startup on the hook path.
F5 | minor | docs/design/DESIGN.md §5, src/status.ts:214 | §5 lists `status --metrics` but no such flag exists (M6). | Mark it "(M6)" in the §5 table.
F6 | minor | src/stages.ts:83 | A terminal session gets id `human.wait` (exit 3, "Session is not running") though no stop is open. | Use `session.terminal` when there is no wait.
F7 | minor | src/land.ts:140, src/stages.ts:58 | `adlc land` at verify prints NEXT `adlc status` ("Verification implementation is pending") though `advance` makes progress (ADR 0019 admits). | Compose the gates into land's next.
F8 | minor | skills/adlc/SKILL.md:30 | "Verification and landing commands are pending" is stale (land built, verify folded into proof). | Delete the line.
F9 | minor | README.md:8 | README still describes M1 only ("loop ends at entry to verify", review/merge/hooks/env "arrive later"). | Rewrite the intro paragraph for M5.
F10 | minor | src/land.ts:291, src/setup.ts:227 | Doctor runs GitHub protection/witness checks always, so land rows stay unknown/gap without GitHub even for evidence-only repos. | Skip with a note when `gh` cannot see the repo and nothing is landing.
F11 | minor | src/config.ts:151 | `requires` is an exact pin: any CLI upgrade reds every command (exit 7) until adlc.yaml is bumped and pushed. | Document the upgrade sequence in the message; ADR minimum-version semantics.
F12 | minor | src/contracts.ts:278 | Tickets without `files` always conflict, so a second session will not start until the user learns `--files`. | Say so in the `start.admission` message.
F13 | minor | src/proc.ts:95 | `spawnDetached` reaches into cross-spawn's private `_parse` (the "pinned internals" failure the comparative report warns about). | Keep the exact pin; add a comment naming the upgrade check.
F14 | minor | src/stages.ts:419 | `milestone.boundary` cannot fire (cli always composes all 7 gates). | Delete the refuse line and the catalogue entry (-2 lines).
F15 | minor | src/config.ts:46 | All 10 slots must be listed even when every one is `builtin` (this repo's own config). | Default missing slots to `builtin`.
F16 | minor | src/host.ts:13 | Host imports `review.js` (`attest`) though §11 lists host → config, contracts, git, proc only. | Add the edge to the §11 diagram (no code change).
F17 | minor | src/cli.ts:115 | `-C` at a missing path fails with "spawn git ENOENT", id `input.invalid`, exit 7. | Refuse an unreadable `-C` with `git.repository` before spawning.
F18 | minor | test/ | m1–m5 vs m3fix–m5fix vs mutation-* vs guardrails, plus two non-test helpers (`m3fix-attestation.ts`, `m4-ready.ts`), are unexplained; test/README maps only infra. | One paragraph in test/README: where a new test goes.
F19 | minor | cards/gather.md, templates/examples.json | The gather example claims differ ("CLI exists" vs "Entry point exists"): two spellings of one example (M3). | Use one sentence in both.
F20 | minor | src/cli.ts:115, src/proof.ts:67 | Config `show` runs before `snapshot` could serve it from the batch; one proof costs 19 git spawns (3× status, 2× rev-parse HEAD, 2× config-get). | Snapshot first, read config from it; cache tip/identity per process.

Nits (unnumbered): `stale` means both "fetch failed" (`git.stale`) and "parked commits" (`refs/adlc-stale/`); three ref-movers (`update`/`adopt`/`refresh`) need decoding; no ADR index for 19 files. Omitted: nothing else found worth listing.

## Module depth (all 18, 4,836 lines)

Deep (small interface, real behaviour): proc, git, config, session, claim, proof, review, tracker/*, env, land, status, setup, cli. Shallow-by-construction: contracts (parsers + refusal machine + predicates + CLI types in one L0 home; the types live low because layers force them there — structural, keep), stages (563: gates + transitions + 6 commands; one concept, the lifecycle engine — keep), host (hook guards + a 37-line zero-spawn git-object reader; the duplication buys the 300 ms budget — keep + note). Concept spread: none serious — `slotFor` (stage→slot) sits in config, used by stages+status; `human()` (text renderer) sits in L0, used only by cli. Concept fusion: `lock` + `writeAtomic` in git.ts are fs tools, not git (move saves nothing; keep). Dependency graph matches §11 except undocumented-but-legal edges host→review (F16), land→{config,session,review}, setup→{session,proc}. Types: zero `any`; the risk is ~60 `!` non-nulls on regex matches (idiomatic, keep) and stringly `Flags`/`claim.holder` (acceptable at this size).

## Delete/merge list

- F14: `milestone.boundary` refuse + entry: -2 lines.
- Nothing else verified deletable: two simplification passes + the unused-export guardrail already took it; every remaining export, flag and config key has a caller, a test or a spec row.

Recoverable total: ~10 lines, 0 dependencies. The honest leanness story is F1 (cap boundary), not more deletions.

## Performance (packed CLI, Windows, local origin; medians, git/gh/node spawns)

Command | Small ms | Small spawns | 100-branch ms | 100-branch spawns
-- | --: | -- | --: | --
`--version` (node floor) | 309 | 0 | — | —
`status` | 2,078 | 7 git | 1,988 (warm; 3,867 cold) | 7 git
`status t-50` | 1,872 | 7 git | ~1,700 | 7 git
`next` (no key) | 1,805 | 8 git | ~2,100 | 8 git
`next t-1` | 1,523 | 6 git | ~1,500 | 6–7 git
`advance` (fresh office-hours) | 3,364 | 17 git | — | —
`proof t-1 quick` (check itself 118 ms) | 4,350 | 19 git + 1 node | — | —
`start` | 3,371 | 16 git | — | —
`hook PreToolUse` no-match | 351 | 0 | — | —
`doctor` | 2,436 | 5 git + 1 gh | ~1,890 | same

Where the time goes: ~290 ms node startup on every command + ~150–330 ms per git spawn (warm fetch 335 ms, for-each-ref 173 ms). Batching works: status over 100 branches costs the same 7 spawns as over 1 (one for-each-ref, one cat-file batch). Writes pay 5-spawn `commitFiles` + push + refresh.

Top three wins: (1) no fetch on read-only commands — ~335 ms warm-local, seconds on real networks, plus offline reads (F3); (2) run independent pre-sync git calls concurrently once the branch is known — ~400–600 ms off every command; (3) snapshot before loadConfig + cache tip/identity per process — 1–4 spawns, ~200–800 ms off (proof 19→~14). References give no per-step numbers (only Forge's 2h53 incident with 1h54 CI wait and super-board's GraphQL burn), so no head-to-head exists; ADLC's 2 s/100-ticket status on 7 git calls with fetch-only network is already the shape the failure lessons ask for.

## Extension points (§16: what a third party writes, core change?, real?)

Point | Third party writes | Core change? | Real?
-- | -- | -- | --
Skill slots | Installs any skill, sets `slots.<name>` | No | Yes — CLI checks the output contract only
Checks and profiles | argv + profiles + rules in `verify` | No | Yes, pure config
Env hooks (+gate/validate/archive/agent argv) | argv in `env.hooks`, etc. | No | Yes, pure config
Tracker adapters | One file extending MarkdownTracker (2 overrides) + 1 registry line | Yes, as documented | Yes — GithubTracker proves it
Host adapters | A generator in host.ts + setup.ts `generate` + settings schema | Yes, as documented | Partial — Claude-only today, no conformance suite artifact
Config versioning + migration | Nothing yet (v1) | Release does migration | Promise only — correct at v1, untestable
Guides (round 5) | — | — | Not promised in §16; budget reserved, unbuilt
`status --metrics` (§5) | — | — | Promised in §5, unbuilt (F5)

Policy (`risk`/`protect`/`human`/`roles`), intake sources, `x-*` passthrough and ticket `x-*` metadata are all real no-core-change seams.

## First-week risks

1. Every command fetches: a slow origin slows everything; an offline origin blocks start/take/handoff/approve outright.
2. Hook budget has no headroom (measured over the limit): flaky perf gate plus real per-edit latency on loaded machines.
3. Exact `requires` pin: the first CLI upgrade reds every command until adlc.yaml is bumped and pushed.
4. Tickets without `files` always conflict: the second session refuses to start until the user discovers `--files`.
5. Doctor cannot go green without GitHub (land unknown+gap rows); agents editing in the primary checkout hit the main-checkout deny.

## Scorecard (ADLC vs super-board / forge / sdlc-loop)

Axis | ADLC | Reason
-- | --: | --
Actual usability | 3 (2/2/2) | One CLI with exact NEXT everywhere, but 2–4 s per step and fetch-everything friction
Feature richness | 4 (4/5/3) | Full lifecycle incl. land + remote env + handoff; metrics + guides pending
Opinionation (high = fewer forced choices) | 4 (2/1/2) | No stack generator or forced tracker; stages fixed by design
Idea→implementation cleanliness | 4 (3/3/2) | One session = one ticket, code runs sequence; stages/contracts carry several jobs
Enforcement: code vs prose | 5 (3/4/1) | Gates, receipts, claim fence and CI witness all in code — strongest of the set
Records/lookups per work unit | 4 (2/1/2) | 221-line prose, JIT cards; per-ticket token cost still unmeasured (the reports' caveat applies here too)
Dependencies: offload vs own | 4 (2/1/2) | 3 bundled deps, git/gh/ssh reused; `_parse` reach + hook regexes are owned risk
Multi-session | 4 (4/3/1) | CAS claims, admission, cap; cap best-effort, admission O(n²) but negligible at 100
Multi-machine handoff | 4 (3/3/1) | Push-fenced epoch handoff/take/`--to`; local logs/locks still don't travel
Parallel environments | 3 (2/2/2) | Worktrees + port allocator + disposable + hooks; no CPU/RAM/DB isolation
Verification quality | 4 (4/3/2) | Named checks, freshness, head-pinning, witness CI; first-match selection is simple
Extensibility / config | 4 (3/2/2) | One YAML for skills/checks/hooks/policy; tracker/host need a documented core PR
Onboarding | 3 (3/3/2) | init + doctor + cards work; doctor noise, requires cliff, stale README, no wizard
Self-development hygiene | 5 (4/3/1) | Budgets, layers, guardrails, mutation tests, ADR trail; Windows CI

Lowest axes: usability, parallel environments, onboarding (3 each).

## Verdict

Healthy with sharp edges: take F1–F4 (cap honesty, body validation, fetch, hook budget) before release; the rest is polish. Lean: ~10 lines removable, 0 dependencies. Not checked: `scripts/`, full test suite (forbidden while implementers edit), Linux/macOS/Node 24/live GitHub (same as ADR 0019).
