# Council round 5: Opus

Date: 2026-11-11. Inputs: [GOAL](../wiki/GOAL.md), [round-4 dispositions](round4-dispositions.md) (14 deferred),
[comparative report §3](../research/comparative-report.md), [baseline §5](../research/software-factory-baseline.md),
[DESIGN.md](../design/DESIGN.md) §§4–16, `src/` at `d6a0220`.

**Budget fact first.** §11 budgets: built 3,196 + unbuilt-module budgets 1,466 (review 118, github 327, env 170, land
193, host 274, setup 384) = **4,662**, which is **62 over the 4,600 cap** if M3–M6 spend their whole budgets. M6 metrics
also grow `status.ts`. Headroom exists only as under-spend. So my rule is: almost everything ships as configuration,
card prose or a recipe. Core code goes only to seams that turn later features into configuration. Prose is at 217/900
measured (540 at caps), so card lines are effectively free.

Legend for the form: (a) configured check/profile, (b) card or skill-slot line, (c) a seam a third party fills,
(d) a recipe using existing commands, (e) core code.

## 1. Every deferred feature, plus reference features still missing

| # | Feature | Value | Leanest form | Vote |
|---|---|---|---|---|
| 1 | Architecture review axis (matrix row "Distinct Standards/Spec/Architecture/Simplicity", ADOPT) | M: it is an ADOPT row and the only one of its four axes we lack | (e) one enum token in `session.ts:78`, 0 net lines; plus seam S1 makes axes configurable | **BUILD NOW** (0 src) |
| 2 | Required finding `axis` | M: the axis is how metrics group findings (§13 "by stage and axis"); an optional axis leaves holes | Stored schema already requires it (`session.ts:78`); only the review *input* contract in §7 has `axis?`. Make it required in the spec and in M3 `review.ts` (0 to −1 line). Reviewer card says it | **BUILD NOW** (0 src) |
| 3 | Independent hypotheses before builder summary | H: the cheapest review-quality gain in the references | (b) verify card, 2 lines: "Before reading `## Handoff` or commit messages, write 3–5 failure hypotheses from the Brief and diff; test each". The packet already lists paths, not summaries | **BUILD NOW** (prose) |
| 4 | Spotted out-of-scope findings → follow-up tickets | H: today they die in the PR body; the owner wants one deduplicated backlog | (b) verify and build cards: `adlc ticket new "<t>" --source adlc:<key>#spotted-<n> --label needs-review --body -`. Agents may run `ticket new`; source dedupe makes reruns idempotent; `needs-review` keeps them out of `--ready` until a human sees them. Same path as intake. 0 src | **BUILD NOW** (prose) |
| 5 | Human touches in metrics | H: autonomy is the factory's headline number; the data already exists | (e) `status.ts` metrics (M6): count `H<n>` in `## Answers` plus human approvals per merged session; ~4 lines. (d) works too (`git log --format=%(trailers:key=Adlc-By)`), but metrics is being written anyway | **BUILD NOW** (~4 src) |
| 6 | Stranded-session sweep | M: no TTL plus many machines means crashes strand work | (b) orchestrate card, 2 lines: "a session whose holder is not live and whose last commit is older than a day is stranded: list it for the human with `adlc take <k> --steal`". `status --json` already carries holder and age. Stealing stays human-only, which is the reference's own rule ("do not steal live ownership") | **RECIPE** (card) |
| 7 | Verification-only (QA-only) ticket path | M | (d) this *is* an evidence ticket: plan tasks are observations bound to checks, build forbids product paths, `[ui]` coverage applies, land writes `## Result`. Document "QA-only = `--kind evidence`" in the triage card and README | **RECIPE** (0) |
| 8 | Throwaway prototype path | M: the ADAPT row asks "isolate throwaway evidence" | (d) evidence ticket; the `gather`/`build` slot runs a prototype skill writing under `.adlc/proto/<key>/`. That path is not a product path, so the evidence build gate allows it; cites resolve at HEAD; evidence tickets open no PR, so it never reaches the default branch; the kept branch is the archive. The follow-up change ticket cites it | **RECIPE** (0) |
| 9 | Task `After:` dependencies | L: the build loop is sequential; parallel builders inside one session are rare | (b) build card, 1 line: "`(after: T<n>)` in a task line orders it; tasks with no unfinished `after` may go to parallel builder subagents". Plain text, so the contracts parser ignores it. Ticket-level dependencies already exist (`blocked_by`) | **RECIPE** (card) |
| 10 | Full-suite green tag before release | M for products, but it is the project's release pipeline, not a lifecycle stage | (d)+(a) README recipe: the release job `needs:` the full-profile CI on the tagged commit (`gh run list --commit <sha> --status success`). Strict/merge-queue protection (doctor 15) already makes every default-branch commit a tested head. For adlc itself: `release.yml` `needs: ci` | **RECIPE** |
| 11 | Allowlisted migration execution with receipt | M | (a) a configured check `migrate: {run: [...], env: ready, machines: [staging]}`. The proof row *is* the receipt: argv, exit code, sha, machine, epoch. The machine label *is* the allowlist. `risk.schema → human: [verify]` adds the human gate, `protect.paths` guards migration files. Seam S2 also denies the raw command to agents | **RECIPE** (0) + S2 |
| 12 | Browser performance evidence | M | (a) a `perf` check (any timing or heap tool) in a profile selected by `rules` on UI paths; or the `verify-ui` slot skill saves a trace under `.adlc/evidence/<key>/` and cites it | **RECIPE** (0) |
| 13 | CI/queue wait split in metrics | L | (d) CI time belongs to the host and the CLI writes nothing after the PR (by design). `gh pr checks <n> --json startedAt,completedAt` plus seam S3 (raw facts in `status --metrics --json`) lets an external script compute it | **EXTENSION** (S3) |
| 14 | Overlap-aware batch land | L | The host's merge queue is the best form: it batches and re-tests the combined head, which doctor 15 already accepts. Building our own would duplicate it and add a lock (R16 forbids one) | **CUT**: the host's merge queue does it better |
| 15 | Adversarial truth-check of a disputed finding (matrix ADAPT, missing) | M | (b) verify card, 1 line: "a blocker/major the builder disputes goes to one fresh reviewer subagent given only the finding and its cite". The withdrawal-cite rule and `--waive` already decide the outcome | **BUILD NOW** (prose) |
| 16 | Friction capture / post-run calibration (matrix ADAPT, partly missing) | M | (b) land card, 1 line: friction met during the session → `ticket new … --label factory-repair --source adlc:<key>#friction`. It feeds the §13 factory-repair share, which today has no producer except humans | **BUILD NOW** (prose) |
| 17 | Per-phase HTML report / visual recap (ADAPT) | L | (c) a viewer reading `status --json`; §16 "Tools around adlc" already names this seam | **EXTENSION** |
| 18 | Machine test-resource caps (ADAPT) | L | (c) wrap heavy checks' argv in a host semaphore, or use `concurrency.gate` for whole sessions | **EXTENSION** (recipe) |
| 19 | Behavioral evals of project slot skills (ADAPT) | L | Covered for adlc's own cards (`test:cards`); for project skills it is the skill's owner's job | **CUT**: belongs to the slot skill's owner |

All other ADOPT/ADAPT rows in §3 map to an existing §4–§10 mechanism; the only new ones I found are rows 15–19.

## 2. Paying for it

BUILD NOW core code: about 4 lines (row 5), plus seams S1–S4 at about 14 lines, **≈18 src in all**, and about 9 card
lines. This fits, but only if M3–M6 under-spend their budgets, and they are already 62 lines over the cap on paper. I
would not raise the cap. If integration measures over 4,600:
1. **First:** tighten the `tracker/github.ts` budget from 327 to 300. It should reuse the markdown adapter's ticket
   zod schema and its skeleton/ranking code; 327 assumes duplication.
2. **Second:** delete the git pre-commit fallback (R40, a contested 2–1 ruling; about 18 lines across `host.ts` and
   `setup.ts` plus doctor #10). It is feedback only and never authority, PostToolUse covers Claude, and CI is the
   witness. The cost is losing pre-commit feedback on Codex, which is listed as unverified anyway.
3. Only after both, an ADR raising the cap to **4,700**, naming these seams as what it buys.

## 3. Extensibility check: where a later feature would force a core edit

| Place | Why it forces core | Smallest seam | Lines |
|---|---|---|---|
| S1 Review `axis` closed enum (`session.ts:78`) | An accessibility, performance or architecture axis needs a schema edit and a release | `review: {axes: [...]}` in `adlc.yaml`; default `[spec, standards, architecture, simplicity, security]`. Session schema → `z.string()`, `review.ts` checks membership | ~4 (config 2, review 2) |
| S2 Deny list hard-coded in `host.ts` | A project can protect paths but not *commands* (`prisma migrate deploy`, `terraform apply`, `kubectl`); "migration only via the receipt-writing check" needs core | `protect.commands: [regex]` fed into the same PreToolUse matcher; zod compiles each regex | ~5 (config 2, host 3) |
| S3 Metrics fixed in `status.ts` | Every new metric (CI wait split, cost, cycle time) is a core PR | `status --metrics --json` emits the per-session raw facts it aggregates from: gate timestamps, waits, rounds, findings by axis, H count. New metrics become external scripts | ~2 if M6 computes from a facts array |
| S4 Cards load only from the package (`stages.ts:53`) | Project-specific method (house review rules, the card lines in rows 3/4/6/15/16 tuned per repo) needs a fork or a whole slot skill | `cardText` reads `<repo>/.adlc/cards/<name>.md` first, falling back to the package. Safe: gates check outputs, never method. Doctor #11 warns when an override exists, so it does not silently go stale | ~3 |
| Ticket `kind`, stage list, stop enum | Closed on purpose (R10, R15, R22); rows 7–8 show the evidence kind covers the new paths | None: keep them closed | 0 |
| Tracker and host adapters | Code by design (§16, no plugin loader) | None | 0 |

No other place I checked needs a seam: checks, gates-as-argv, slots, risk, roles, machines and `x-*` keys are already
configuration.

## 4. Ranked top-5 BUILD NOW

| Rank | Item | Cost |
|---|---|---|
| 1 | Spotted findings + friction → `needs-review` follow-up tickets (rows 4, 16) | 0 src, ~4 prose |
| 2 | Independent hypotheses + disputed-finding second opinion in the verify card (rows 3, 15) | 0 src, ~3 prose |
| 3 | Review axes: required `axis`, add `architecture`, configurable via S1 (rows 1, 2) | ~4 src |
| 4 | Human touches in metrics + raw-facts JSON (row 5, S3) | ~6 src |
| 5 | `protect.commands` (S2): turns migration receipts (row 11) into enforced configuration | ~5 src |
| — | Next in line if lines allow: project card override (S4) | ~3 src |

**Total: ≈15 src (18 with S4), ≈7 prose lines.** Every other deferred feature is a recipe or extension at zero core cost
(rows 6–13, 17–18), or is cut (14, 19). The README gets a "Recipes" section, about 30 lines, which is outside the
agent-prose cap.
