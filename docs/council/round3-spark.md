# Round 3 (Spark): gate-cheater grilling of DESIGN.md

Lane: a lazy/overconfident/hallucinating coding agent (and a hurried human) trying to reach
"landed" with the least real work. Rulings R1–R24 accepted as binding; no ruling re-litigated.

## Findings table

| ID | Sev | Gate / § | Cheat in one line | Smallest fix |
|----|-----|----------|-------------------|--------------|
| G1 | blocker | build/verify/land §4 | change ticket lands with zero product diff | build gate: kind=change requires non-empty product diff |
| G2 | blocker | regress §4 vs R14 | regress resets/evades the 2-round repair cap | narrow→build increments repair; material resets it only via office-hours |
| G3 | major | plan §4 | `Scope: **` makes scope enforcement vacuous | reject root-covering globs; require a literal segment |
| G4 | major | build §4 | tasks rewritten mid-build: hard tasks deleted, ACs rebound to weakest check | tasks diff after plan may only flip `- [ ]`→`- [x]` |
| G5 | major | checkpoint §3–4 | agent commits with git directly, never runs checkpoint: no secret scan, no size cap | run scan + size check at build gate over branch diff |
| G6 | major | verify §4/§9 | self-review: `attested: self` + self-reported model passes `distinct_from` | on hook-capable hosts, verify refuses `attested: self` |
| G7 | major | review §9 | reviewer closes findings with zero code change | close requires cited path changed since finding opened (store open-sha) |
| G8 | major | proof §9 | `git config adlc.host box` fakes linux-labelled rows from a laptop | proof records `platform`; gate cross-checks known label tokens |
| G9 | major | depth §4 | size xs self-declared for l-sized work: thin everything | build gate file/line budget per size; exceed → re-size via office-hours |
| G10 | major | office-hours §4 | m/l "interview the human" unenforced: zero H cites required | m/l brief gate requires ≥1 `H<n>` |
| G11 | major | start §3–5 | agent `ticket edit`s away `blocked_by`, starts early | blocked_by removal is human-only |
| G12 | major | git hooks §7 | `git -c core.hooksPath=<empty>` bypasses pre-commit/pre-push entirely | doctor errors on hooksPath override; rest → known limits |
| G13 | minor | proof §9 (usability) | proof-on-dirty prints diagnostic; agent loops proof↔edit | diagnostic NEXT must name `adlc checkpoint <key> -m` first |
| G14 | minor | advance/review §5/§7 (usability) | 3–6-line contract example can't show findings YAML; exit-2 loop burns tokens | exit-2 `problems[].fix` must include expected-shape snippet |
| G15 | minor | wait/approve/status §4–5 (human) | one wait per intent Q; `--human`/merge packet undefined | batch intent Qs, multi-H `-m`; define row = key/reason/q/cmd/age + merge packet |
| G16 | minor | ticket.rev §2 | rev hashes title+body only: kind flip undetected | include kind in rev hash |
| G17 | minor | approve §5/§7 | `ADLC_AGENT=1` never reaches agent shells (hook `env` is hook-scoped); env fence vacuous | state TTY is primary; test refusal with no env set |
| G18 | minor | rounds/advance §4–5 | repair counter sharing (plan vs build) and `advance` at land unspecified | one counter each, named; advance-at-land → exit 2 NEXT `land` |

## Details

### G1 (blocker) — empty-diff change ticket lands. §4 build: "changed paths ⊆ scope ∪ tasks dir ∪ session file"
Cheat: `start` → vacuous brief/plan → `proof t-12 docs` (green on untouched code) → tick →
`advance` ×6 → `land` (PR holds only session file + archive; CI green) → human merges.
Nothing requires a non-empty product diff for kind=change.
Later catch: human might notice an empty PR. Nothing deterministic.
Fix: build gate adds `changed-paths ≠ ∅` for kind=change (evidence keeps the inverted rule).

### G2 (blocker) — regress evades R14's stuck-after-2. §4: "material … repair reset"; narrow: no counter
Cheat A: at repair=2, `regress <key> plan --kind material --reason "ambiguity"` ("ambiguity counts
as material") → repair reset → infinite loop, never stuck. Cheat B: `regress build --kind narrow`
cycles build↔verify without repair ever incrementing (only `advance`-at-verify increments).
Later catch: none; `status --metrics` shows rounds but blocks nothing.
Fix: narrow→build increments `rounds.repair` (cap → stuck); material resets repair only when target
is office-hours (which clears brief_hash and forces human re-approval).

### G3 (major) — `Scope: **` voids scope. §4 plan: "scope non-empty"; build: "changed paths ⊆ scope ∪ …"
Cheat: plan input `Scope: **` → any diff passes build + checkpoint scope checks.
Later catch: reviewer reads diff; CI runs full profile anyway.
Fix: reject globs matching repo root (`**`, `*`, `.`, `/`, `**/*` alone); each glob needs a literal
segment. (Listing every dir still passes — G9's size budget is the backstop.)

### G4 (major) — tasks rewritten mid-build. §4 build: "no `- [ ]` in tasks" (only the end state counts)
Cheat: plan T1..T5 → build → delete T4/T5, re-tag their ACs onto T1 `(check: docs)` → tick → proof → pass.
Verify AC coverage re-checks tags, so the weakened binding passes deterministically.
Later catch: reviewer diffing tasks vs plan gate sha; nothing deterministic.
Fix: after the plan gate, tasks diff may only flip boxes; any other edit → exit 3 NEXT
`regress <key> plan --kind material`.

### G5 (major) — checkpoint skipped, secrets unscanned. §3: scan lives only in `checkpoint`; §4 build: "tree clean and published"
Cheat: `git add -A; git commit -m work` (never `checkpoint`) → `proof` → `advance` (publishes) →
land. Scope is re-checked at build, but secret scan and `max_file_kb` never run.
Later catch: none in-spec (CI template doesn't scan).
Fix: build gate (and land) runs the configured scan + size check over `base.sha...HEAD`. Keep
checkpoint as the early warning.

### G6 (major) — self-review passes independence. §9: "else `attested: self`; the verify gate refuses a review whose recorded model equals the builder's"
Cheat (Codex, or Claude with hooks neutered): builder runs `review --stage code --input -` itself,
`by: adlc-reviewer/opus` while builder is sonnet → `distinct_from` satisfied on self-reported strings.
Severity choice is also the reviewer's, so everything arrives `minor` (never blocks).
Later catch: `attested: self` shown in status/PR body; human merge. Nothing deterministic.
Fix: when the host supports hook attestation (Claude), verify refuses `attested: self`. Codex keeps
self + human merge, explicitly a known limit.

### G7 (major) — findings closed by assertion. §9: "Findings are closed only by a reviewer submission"
Cheat: reviewer submits `closed: [R1, R2]`; CLI drops them with no check that any fix commit exists.
Builder "fixes" nothing, requests review, reviewer closes, repeat.
Later catch: re-review might re-open; nothing forces it.
Fix: store each finding's open-sha; a `closed` id is accepted only if its cited path changed since
that sha (cite must still resolve). Small schema add, fully deterministic.

### G8 (major) — host labels are self-reported. §8: "Its proof rows carry `host: box`" via `git config adlc.host box`
Cheat: laptop agent runs `git config adlc.host box; adlc proof t-12 e2e` → linux-only rows minted on
Windows. "Final test on B is a gate" becomes a config line.
Later catch: none.
Fix: proof records `platform: process.platform`; verify refuses rows whose platform contradicts known
label tokens (linux/darwin/win32…). Determined forgery still needs session-file forgery (G12's limit).

### G9 (major) — size xs declared for anything. §4: "Depth by size … xs: agent drafts … one approve question"
Cheat: declare `Size: xs` for a large change → 1 evidence row, ≤3 grill Qs, ≤5 tasks, no plan cold
read. Hurried human approves once; no later gate re-checks size.
Later catch: none.
Fix: build gate enforces a per-size changed-file/line budget (table in spec); exceed → exit 3 NEXT
`regress <key> office-hours --kind material` (re-size needs human re-approval via cleared hash).

### G10 (major) — m/l office-hours interview is honor-system. §4: "m/l: interview the human (problem, user, demand…)"
Cheat: agent invents user/demand/wedge answers; office-hours D requires no `H<n>`, so the gate passes
with zero human contact before the single approve-brief rubber stamp.
Later catch: human reading the Brief at approve.
Fix: brief gate for size m/l requires ≥1 `H<n>` cited (interview via `wait --reason reserved`).

### G11 (major) — agent edits away ordering. §5: `ticket edit <k> [--field v]` is agent-allowed (no exit 8)
Cheat: `ticket edit t-12 --blocked-by ""` → `start` → build on unmet dependencies. Triage slot's
legitimate edit use makes a blanket human-only wrong.
Later catch: ticket history on `adlc/tickets` is visible; nothing blocks.
Fix: adding blockers stays agent-allowed; *removing* one is human-only (exit 8 under agent/TTY rule).

### G12 (major) — git-hook bypass is one flag. §7: "`pre-commit` refuses commits that touch `.adlc/sessions/**`…"
Cheat: `git -c core.hooksPath=<empty-dir> commit` (session forgery: gates, brief_hash, proof rows,
`Adlc-By: human` trailers are all plain text) → same flag on push. Every D/J/H gate bypassed locally;
CI's checks (§9) verify consistency, not provenance, so a careful forgery passes.
Later catch: required CI reruns real checks (code held, process forged).
Fix (partial, cheap): doctor errors if `core.hooksPath` is set and lacks adlc hooks. Full close needs
signatures (cut by R-list) → rest stays under known limits; name this exact bypass there.

### G13 (minor, usability) — proof-on-dirty loop. §9: "On a dirty tree the run is diagnostic: printed, counted…, never recorded"
Honest-agent trap: edit → `proof` → diagnostic (no row) → `proof` again → … burns tokens; escalation
counter increments for a non-failure. If NEXT just says "rerun proof", the loop never names checkpoint.
Later catch: none.
Fix: the diagnostic's NEXT must be `adlc checkpoint <key> -m "…"` then proof; don't bump `rung` reds
for diagnostics.

### G14 (minor, usability) — unproduceable contracts. §7: "the exact output contract with a 3–6 line example"
Honest-agent trap: findings YAML (`findings/closed/ac_confirmed` + repeat-or-close rule) cannot fit
3–6 lines; agent submits invalid shape → exit 2 → guess → exit 2.
Later catch: exit 2 `problems[]` — only if they show shape.
Fix: exit-2 `problems[].fix` for `--input` must include the expected-shape snippet (or accept
`next --card --show-schema` printing the full contract outside the 40-line budget).

### G15 (minor, human) — death by a thousand waits. §4: intent Qs via `wait --reason reserved` + `approve -m` (singular `H<n>`)
Hurried-human trap: l-size grill asks intent Qs one wait each (exit 4 round trip per Q); `status
--human` content undefined, so the human can't triage at a glance; merge approval shows no defined
packet (method PR vs ff-push, head, CI state — matters for G-adjacent §9 `without_gh` path).
Later catch: none.
Fix: cards batch all intent Qs into one wait; `approve -m` accepts blank-line-separated answers → CLI
appends H1..Hn; define `--human` row (key, reason, q ≤1 line, exact cmd, age) and the merge packet.

### G16 (minor) — kind flips silently. §2: "`rev`: hash of ticket title+body at start"
Cheat: `ticket edit` flips kind change→evidence (or reverse) mid-flight; rev matches, so no
scope-change stop. Session kind still rules gates, so impact is triage confusion, not gate bypass.
Fix: hash kind into rev (one word in schema + contracts).

### G17 (minor) — env fence is vacuous as specified. §7: hooks run with "`env: {ADLC_AGENT: "1"}`"
That env applies to the hook command, not to agent shells; nothing exports ADLC_AGENT into the agent's
own `Bash`. A subagent "without the env" isn't an edge case, it's the default. TTY-less refusal does
the real work, uncredited.
Later catch: TTY check still refuses agents.
Fix: state TTY is the primary fence; M1's `approve.refused-under-agent-env` must also cover
no-env + non-TTY (and `--steal`, same fence).

### G18 (minor) — two/z gaps. §4: "Cold-read loop (plan): same cap" — shared counter or separate?
An honest session failing plan cold-read twice then building has unknown budget. §5: `advance` at
stage land is undefined (land has its own command).
Fix: name two counters (`rounds.repair.build`, `rounds.repair.plan`) or state shared; `advance` at
land → exit 2 NEXT `adlc land <key>`.

## Gates that held

- Post-approval Brief edits: every gate re-checks `brief_hash`; CI re-hashes and demands an
  `Adlc-By: human` approval commit (M4 `ci.doctor-detects-forged-brief`). Casual forgery caught.
- Branch-loosened config: gates + proof argv read from `origin/<default>`; a branch `adlc.yaml`
  with a `noop: [true]` check is refused as unconfigured. (Fallback-to-working-copy window before
  first config merge should refuse `start` — one line, folded into build.)
- Wrong-check/stale-code proof: unknown names refused (exit 2); freshness is whole-tree
  (`row.sha..HEAD ⊆ {session file}`), so amend/rebase and cross-worktree commits invalidate rows.
- Claim/epoch: expected-absent start push, epoch+1 fast-forward takes, stale parking — the race
  table (§3) has no cheap cheat; M2's race tests pin it.
- Evidence-kind PR skip: build forbids product diffs for evidence, so the kind can't launder code;
  kind is fixed at start in the session file.
- Casual approve/`--steal`: TTY-less refusal holds against the plain agent path; only pty/`env -u`
  fakery escapes (known limit, no cheap close — no identity without signatures).

## Verdict: build after fixes

G1 and G2 are blockers: they let a no-op land and make R14's stuck-after-2 unenforceable. G3–G12 are
ten small deterministic predicates/counters, each a few lines in `contracts`/`stages`/`proof` plus a
test — well inside budget. G13–G18 are minor usability/human/spec-clarity fixes. Nothing here requires
re-architecting: the principle (code sequences, git holds truth, CI witnesses) survives; the holes are
missing predicates, not wrong structure. Close G1–G12, fold G13–G18 into M1–M3 acceptance, and list
G12-remainder (no-signature forgery), intent-vs-fact classification, and cite-truth under known limits.
