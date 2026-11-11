# Round 4 dispositions

Date: 2026-11-11. Author: design sub-agent, under the director's [round-4 rulings](../wiki/decisions/2026-11-11-director-rulings.md#rulings-after-the-baseline-reference-round-4)
(R37–R49). Inputs: [baseline B1–B37, C1–C5](../research/software-factory-baseline.md), votes [Sol](round4-sol.md),
[Opus](round4-opus.md), [Spark](round4-spark.md). Spec: [DESIGN.next.md](../design/DESIGN.next.md) (swapped in for
DESIGN.md by the director once the M1 implementer is clear).

Rule applied to every row (R45): a mechanism two or more members agree on wins; where all three differ, the leanest one
that truly meets the requirement, preferring a deterministic check or delegation to the host, `gh`, CI or a configured
check over owned code. Costs are incremental, in non-blank lines: **src** = runtime TypeScript, **prose** = shipped agent
prose counted at card caps.

**Result: B1–B32 all MET by a named mechanism and test (§14 of the spec).** Before: MET 13, PARTIAL 13, MISSING 5, cut 1.
B33–B37 stay out (technology opinions).

## Gap rows and conflicts

| Item | Sol | Opus | Spark | Decision | DESIGN § | src / prose |
|---|---|---|---|---|---|---|
| B1 intake (MISSING) | Slot + card + host scheduler; host-held cursor; doctor checks schedule | Slot + ≤25-line card; host scheduler; no cursor (B2 makes reruns idempotent); `needs-review` label, human-only removal | Slot + ≤40-line card; host scheduler; `since:` stamp | Slot `intake`, `cards/intake.md`, `intake.sources` hints, host scheduler (3–0). No cursor (Opus: leanest; idempotence replaces state). `needs-review` preview (Sol+Opus) | §4 cards, §6, §10 recipe | 8 / 40 |
| B2 dedupe (PARTIAL) | Upsert appending new observations | Exact `sources` match → exit 0 `merged_into`, no write; `--add-source` for other links | Exact match → exit 5 refusal | Opus: success not refusal (Sol+Opus agree it must merge, not refuse); `--add-source` is the merge; no body append (would drift `ticket.rev`) | §2, §5 `ticket` | 15 / 0 |
| B4 template (PARTIAL) | `source`, `files`, `resources`, P0–P3, four sections | `sources`, `files`, priority 0..3, skeleton constant | `source`, `files`, template file | `sources`, `files`, priority 0..3, four-heading skeleton (3–0 on core). Shared contracts via `risk` tags, not `resources` (Opus+Spark) | §2 ticket file | 14 / 0 |
| B5 criteria first (PARTIAL) | Required for all kinds; seeds ACs | Required for all kinds; seeds ACs | Change only | All kinds (Sol+Opus); `start` and `--ready` refuse; office-hours seeds ACs | §1 Ready, §3 Start 1, §4 | 10 / 0 (in card caps) |
| B6 parallel safety (PARTIAL, cut) | Mandatory refusal, host arbiter, no override | Refuse on `files`/`scope` prefix overlap, shared `risk` tag, no `files` while live; human `--allow-overlap` | Warn only | Refuse by default with human-only override (R38, Opus+Sol). Literal-prefix comparison. Host arbiter not adopted: no existing host provides one; the race is a §15 limit like the cap | §3 Admission | 28 / 0 |
| B7 runs alone (MISSING) | `solo` label + `risk.<tag>.solo` | `solo` label, refuse both directions | `solo` label, warn | `solo` label, refused both directions (3–0 on label; refusal per R38). Triage card marks migrations, upgrades, refactors | §3 Admission, §4 triage | in B6 / 0 |
| B8 P0 first (PARTIAL) | Host pause with acknowledgement | Ranking P0 first; P0 at cap → `NEXT: handoff` lowest-ranked; fence enforces | `status` prints the handoff NEXT | Opus+Spark: printed `handoff` NEXT; the released claim makes the worker's next command exit 5 | §3 Start 1, §4 Ranking | 8 / 0 |
| B12 usage (MISSING) | Gate with grant/wait/unknown, mandatory | `concurrency.gate` argv, once per start, exit 7 | Same as Opus | `concurrency.gate` (R39, 3–0 on the argv) | §3 Usage gate, §6 | 12 / 0 |
| B13 orchestrator (PARTIAL) | Orchestrator card via `--role` | Card + `start --spawn` reusing spawn code | Card only | Card + `start --spawn` (R42) | §3 Start 4, §4 cards | 6 / 40 |
| B14 no code (PARTIAL) | Host tool policy | PreToolUse denies edits in the primary checkout | One skill line | Hook deny (R42) + skill line | §7 PreToolUse, §6 `protect.main_checkout` | 9 / 0 |
| B18 how-to-run (PARTIAL) | Generated block + doctor checks human run/map section | Block from `verify.checks` + `env up` line, cap 20 | Block from checks, cap 8 | Opus (block from config, run-the-app line, ≤20 lines). "Where things live" stays human text (not in B18's wording) | §7 artifacts | 10 / 5 |
| B19 protected files (PARTIAL) | `protect` + shell-write broker | `protect.{paths, main_checkout}` + CI `adlc-protected` label backstop | `protect` list | `protect` (3–0) + Opus's CI backstop (covers shells and Codex) | §6, §7, §9 CI | 26 / 0 |
| B20 edit feedback (MISSING) | `on_edit` names checks; broker | `on_edit: [{paths, run}]`, PostToolUse, exit 2 | Same as Opus | Opus+Spark | §6 `verify.on_edit`, §7 PostToolUse | 28 / 0 |
| B21 git fallback (cut) | Chaining wrapper with authorization | Never chain; skip when a hook exists; diagnostic | Keep cut | R40: `init` installs only when no hook; feedback, never authority | §2, §7 git fallback | 18 / 0 |
| B23 GUI verify (MISSING) | Provider receipts, artifact digests | `[ui]` covered only by reviewer cite of a committed PNG; land removes evidence before PR | `[ui]` cite of `.adlc/evidence` files | Opus+Spark; Opus's commit/removal details | §7 verify card, §9 coverage, §2 | 24 / 0 (in card cap) |
| B25 no red merge (PARTIAL) | `start`/`land` refuse without protection, any mode | Doctor 15 warns any mode | Same as Opus | Detection in every merge mode (3–0), raised to a `land` refusal before the PR so it truly meets "nothing merges red" (Sol's form, leanest that meets) | §9 Land 3, §10 #15 | 10 / 0 |
| B28 preview (PARTIAL) | Active required deploy check | Commented job + `land.ci` | Same as Opus | Opus+Spark: deploy stays the pipeline's; naming it in `land.ci` makes it required | §9 CI | 0 / 0 (+template) |
| B29 evolution (PARTIAL) | Metrics + weekly host task + rule-to-code ticket | Top reasons + `NEXT: ticket new "promote rule"` + gate skill stamp | Top reasons + CONTRIBUTING rule | Opus (deterministic NEXT and stamp) + weekly rule (Spark, Sol) as a host-scheduled recipe | §13, §2 gates | 22 / 0 |
| B32 audit (PARTIAL) | Area/state/gap/fix/effort table | Areas, `unknown`, table with fix auto/manual, check 17 | Check 17 + `unknown` | Opus (areas, `unknown`, table, #17); effort shown as auto/manual | §10 doctor | 20 / 0 |
| Extensibility (R49) | — | — | — | §16 extension points; config `version` + migration via `doctor --fix`; `x-*` keys ignored | §6, §16 | 4 / 0 |
| B15, B24, B26, B27 (MET) | Qualify: list unverified; no no-PR land; real secret scan; full pipeline | Delete no-`gh` land | — | `Unverified:` PR line (+3); no-`gh` land deleted (R43); `init` drafts `build`; secrets check unchanged | §9, §10 | 3 / 0 |
| C1 | Refuse, no override | Refuse, human override | Warn | Refuse, human-only `--allow-overlap` (R38, 2–1) | §3 | in B6 |
| C2 | Gate, mandatory | Gate | Gate | `concurrency.gate`, nothing stored (R39, 3–0) | §3 | in B12 |
| C3 | Restore, chaining | Restore, never chain | Keep cut | Restore narrowly (R40, 2–1) | §7 | in B21 |
| C4 | Host scheduler | Host scheduler | Host scheduler | Host scheduler, no daemon (R44, 3–0) | §4 | in B1 |
| C5 | Criteria required; Brief maps each | Required; seeds Brief | Required; seeds Brief | Required before `start`; seeded one-to-one, refined, never silently dropped; Brief hash is the authority after approval (R41) | §4 office-hours | 0 |

## Features from vote section 3

| Feature | Listed by | Decision | Form | src / prose |
|---|---|---|---|---|
| Spec success measures / check-back | Sol, Opus, Spark | **Adopted** | Optional Brief `Measure:`; `land` files an evidence ticket `--source adlc:<key>#measure --blocked-by <key>` (idempotent by B2) | 8 / 0 |
| Skill pin / freshness | Sol, Opus, Spark | **Adopted** | Gate `skill: <slot>@<sha8>` stamp (Opus) + doctor warns on installer-lock drift (Sol, Spark); no owned lock format | 8 / 0 (stamp in B29) |
| Model-free UI checks at desktop/mobile | Opus, Spark | **Adopted** | Verify card: desktop and 375 px widths, console clean | 0 / 0 (in card cap) |
| Evidence-based dismissal / accepted risk | Sol (withdrawal cite), Opus (`--waive`) | **Adopted** | `withdrawn` needs a resolving `cite`; accepted risk is human `approve --waive R<n> -m` | 16 / 0 |
| Multi-source intake with preview | Sol, Opus | **Adopted** (inside B1) | `needs-review` label, human-only removal | in B1 |
| Unknown ≠ success | Sol, Opus | **Adopted** (inside B32, B12) | Doctor `unknown`; gate failure queues | in B32 |
| Architecture review axis | Sol | Deferred | One vote; the `spec`/`standards` axes cover it until findings show a gap | — |
| Independent hypotheses before builder summary | Sol | Deferred | One vote; reviewer card wording can change later with no code | — |
| Task `After:` dependencies | Sol | Deferred | One vote; adds a scheduler inside build | — |
| Full-suite green tag before release | Sol | Deferred | One vote; this repo's `release.yml` concern, not a factory feature | — |
| Allowlisted migration execution with receipt | Sol | Deferred | One vote; `irreversible` stop + `risk` gate cover it | — |
| Browser performance evidence | Sol | Deferred | One vote; a project can add a `verify.checks` argv | — |
| Spotted out-of-scope findings as follow-up tickets | Opus | Deferred | One vote; minors already reach the PR body | — |
| Human touches in metrics | Opus | Deferred | One vote; `Adlc-By: human` trailers keep the data | — |
| Verification-only ticket path | Spark | Deferred | One vote; evidence tickets cover observation-only work | — |
| Stranded-session sweep | Spark | Deferred | One vote; `status` shows holder age | — |
| Throwaway prototype path | Spark | Deferred | One vote | — |
| CI/queue wait split in metrics | Spark | Deferred | One vote; gate timestamps keep the data | — |
| Overlap-aware batch land | Spark | Deferred | One vote; the orchestrate loop does it per ticket | — |
| Required finding `axis` | Spark | Deferred | One vote | — |

## Deletions that pay for it

| Deleted | Proposed by | Why safe | src saved |
|---|---|---|---|
| Land without `gh` (scratch merge, ff-push) | Sol, Opus (ruled, R43) | Merges with no PR or CI; violates B24/B25 | 45 |
| Owned `land --watch` loop | Sol, Spark | `land` reads CI once; NEXT is `gh pr checks --watch && adlc land` | 20 |
| Codex hook/agent generation and `features` | Sol, Opus, Spark | Off until a conformance run; git fallback covers hookless hosts | 32 |
| Jaccard duplicate warning | Sol, Opus | Replaced by source dedupe and intake judgement | 15 |
| Shared-label overlap warning | Sol, Opus | Replaced by admission refusal | 8 |
| Doctor 10 folded into 7 (number reused for the git fallback) | Opus | One check per tool | 6 |
| **Total** | | | **126** |

Not taken: Sol's card-example trim (prose is far under its cap).

## Final per-module lines

| Module | Before | Change | After |
|---|---:|---|---:|
| `proc.ts` | 70 | +10 `spawnDetached` moved in | 80 |
| `contracts.ts` | 290 | +22 ticket sections, `files`, prefix overlap, `[ui]`, `Measure:` | 312 |
| `git.ts` | 240 | +6 multi-file plumbing write | 246 |
| `config.ts` | 190 | +18 new keys, `version`, `x-*`; −2 `features` | 206 |
| `session.ts` | 210 | 0 | 210 |
| `claim.ts` | 220 | +43 readiness, admission, gate, P0 NEXT, `--spawn` | 263 |
| `proof.ts` | 190 | +8 `[ui]` coverage | 198 |
| `review.ts` | 110 | +8 withdrawal cite, waive | 118 |
| `tracker/*` | 300 | +27 sources, skeleton, `needs-review` | 327 |
| `stages.ts` | 520 | +16 ticket-level cards, skill stamp, waive | 536 |
| `env.ts` | 180 | −10 spawn moved to `proc` | 170 |
| `land.ts` | 240 | −65 no-`gh`, watch; +18 protection, evidence, `Unverified:`, measure | 193 |
| `status.ts` | 170 | +25 ready, ranking, metrics; −23 Jaccard, labels | 172 |
| `host.ts` | 240 | +64 protect, main checkout, post-edit, pre-commit, block; −30 Codex | 274 |
| `setup.ts` | 340 | +50 CI backstop, pre-commit, #15, audit, skill lock; −6 doctor 10 | 384 |
| `cli.ts` | 190 | +2 human-only flag | 192 |
| **Runtime total** | **3,700** | **+307 − 126** | **3,881 / 4,000** |
| **Agent prose** | **455** | +2 cards × 40, AGENTS block 15 → 20 | **540 / 900** |
