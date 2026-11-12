# Dogfood PLAN — one real ADLC ticket through ADLC itself, no external push

Base: this repo at the SHA recorded in `RUN.md`. All commands in Git Bash inside the scratchpad clone.
`A="node $PWD/dist/cli.js"`. Agent shells export `ADLC_AGENT=1`; ★ HUMAN steps run with it unset.

## 1. The ticket — input-refusal messages leak raw multi-error Zod strings

`reason()` in `src/contracts.ts:70-73` joins **all** Zod issues with `; ` into refusal `msg`
(seen via `cli.ts:193`, `session.ts:144,268`). [m6-spark.md](../reviews/m6-spark.md) item m2 is still
open at this tree: the message should carry the first issue only plus a pointer to the full shape.
Small (xs), useful on every agent turn, and in none of R59's "Close" rows (docs-table regen is item 20;
this is the code-side message). It exercises every stage: brief approval, evidence, grill decisions,
a plan with tasks, a code+test build, named-check proof, an independent reviewer subagent, land.

Ticket file content, exactly as `adlc ticket new` accepts it (four required sections):

```sh
$A ticket new "First-issue input refusal messages" --size xs \
  --files "src/contracts.ts" --files "test/contracts.test.ts" --body - <<'EOF'
## Problem
Input refusals print every Zod issue joined with `; `, leaking raw validator output into `msg`.
## Outcome
`reason()` returns the first issue message plus `; see fix for the full shape`.
## Out of scope
DESIGN §5 table regen and spec/code mismatch fixes (closing-pass item 20).
## Verification
- unit: `test/contracts.test.ts` asserts a two-issue ZodError yields only the first message plus the pointer; `npm run test:fast` green
EOF
```

## 2. Bootstrap — config for this repo, CLI without PATH (documented exception)

Exception (ledger item 5 allows it): the CLI is unreleased, so run it from this repo's own build as
`node <clone>/dist/cli.js`; pin the exact base SHA in `RUN.md` (`requires: 0.0.0` is vacuous at v0).
`origin` is a **local bare repo** — push mechanics (push-first writes, the non-force claim fence) are
real, but no byte leaves the scratchpad. That is the whole exception; everything else runs unmodified.

```sh
git clone C:\Users\Jay\.t3\projects\adlc <plan-dir>\dogfood
cd <plan-dir>\dogfood && git rev-parse HEAD  # BASE, record in RUN.md
npm ci --ignore-scripts && npm run build && node dist/cli.js --version  # must print 0.0.0
git init --bare ../dogfood-origin.git && git remote add origin ../dogfood-origin.git
git push -u origin HEAD:main
```

`adlc.yaml` changes after `init --yes` drafts it (commit + push to the local origin, then re-run `init`):

- `requires: 0.0.0` (matches built CLI) plus the BASE SHA recorded in `RUN.md`.
- `tracker: { kind: markdown, branch: adlc/tickets }` (unchanged; no GitHub).
- `slots`: all `builtin` (no external skills to install; the card is the method).
- `roles`: builder `{ models: [opus], effort: medium }`, reviewer `{ models: [gpt-6.1-sol], effort: high,
  attest: self }` — reviewer model differs from builder; `self` only because this host has no Claude
  hooks (recorded weakening, see §5).
- `human: [merge]` (brief approval is always on).
- `verify`: `checks: { check: { run: [npm, run, check] }, fast: { run: [npm, run, test:fast] } }`,
  `profiles: { code: [check, fast] }`, `rules: []`, `fallback: code` (`test:fast` covers
  `test/contracts.test.ts`, `test/guardrails.test.ts`, budgets and layers).
- `protect: { paths: [test/budget.test.ts, test/layers.test.ts, test/guardrails.test.ts, adlc.yaml],
  main_checkout: true }` — the agent cannot loosen budgets or gates to fit.
- `guides: { repo-standards: { file: CODING_STANDARDS.md, summary: "Line caps, import layers, guardrails",
  when: { paths: [src/**], stages: [plan, build, verify] } } }`.

## 3. The run — literal sequence, stopping at the GitHub boundary

```sh
$A init --yes && $A doctor            # green except documented hosted-CI rows
$A ticket new ...                     # §1; note the key, e.g. t-1
$A ticket show t-1 && $A start t-1    # cd to the printed worktree; all below runs there
$A next --card                        # office-hours: produce the brief, submit:
$A advance t-1 --input - <<'EOF'
brief: |
  Problem: Refusals print every Zod issue joined with '; '
  Outcome: First issue plus a pointer to the full shape
  Non-goals: §5 table regen (closing item 20)
  AC1: [V1] `test/contracts.test.ts` asserts first-issue-only message with pointer
  Size: xs
  Disposition: proceed
EOF
★ HUMAN: $A approve t-1               # brief approval; agent stops with exit 4
$A advance t-1 --input - <<'EOF'      # gather
evidence: |
  E1 | reason() joins all issues | src/contracts.ts:70-73 | verified
EOF
$A advance t-1 --input - <<'EOF'      # grill
decisions: |
  D1 (fact) Q: Where is the message built? A: reason(), used by cli/session/review/tracker. by: agent cite: E1
EOF
                                      # plan: write openspec/changes/t-1/tasks.md, commit, push
$A advance t-1 --input - <<'EOF'
scope: ["src/contracts.ts", "test/contracts.test.ts"]
EOF
                                      # build: edit reason() + regression test, commit, push
$A proof t-1 && $A advance t-1        # build gate: scope, size, tasks, fresh green proof
                                      # reviewer: FRESH subagent, model gpt-6.1-sol, given only the worktree
                                      # path and `adlc next t-1 --card --role reviewer` (pointers, no pasted code)
$A review t-1 --stage code --input - <<'EOF'
findings: []
ac_confirmed: [{ ac: AC1, cite: "test/contracts.test.ts:<line>" }]
EOF
$A advance t-1                        # verify gate
$A land t-1                           # STOPS at the GitHub boundary: record exit + NEXT, do not execute it
```

★ HUMAN steps (director, on the owner's standing authority): the two `approve` runs above, plus any
`adlc wait` answer. Acceptable for a dogfood record because the tested property — work stops at exit 4
until a human approves — still holds, every approval lands as a `by: human` gate row with trailers, and
`RUN.md` discloses who clicked. Review independence is untouched: a separate model in fresh context.

## 4. Evidence to keep

Session file `.adlc/sessions/t-1.md` on branch `adlc/t-1` (kept, never deleted) and the local bare
origin holding every pushed write; proof rows in frontmatter; review findings + gate commits with
`Adlc-*` trailers. Afterwards write `docs/dogfood/RUN.md`: date, BASE SHA, `adlc --version`, ticket key,
per-stage commit SHAs, proof outputs, reviewer model + attestation, land's exact exit + NEXT, and every
friction point — each as a candidate follow-up ticket (`adlc ticket new ... --label factory-repair`).

## 5. Risks that could mislead, and avoidances

- Windows shells: heredocs fail in PowerShell — Git Bash only; the mandated scratchpad path is very
  long, so expect long-path friction (M5 `windows-long-root`) and record it rather than working around it.
- Suite length: full `npm test` takes minutes — proof uses `test:fast`; run the full suite once pre-land,
  in the foreground.
- T3 host has no Claude hooks: `protect.*` and `ADLC_AGENT` are agent discipline here, reviewer
  attestation is `self` — say so in `RUN.md`; do not claim hook enforcement.
- Two implementers are editing the main checkout and a worktree: never run tests or edits there; verify
  the clone's `git status` is clean and `HEAD` equals BASE before `start`, or the dogfood proves nothing.
- `requires: 0.0.0` pins nothing — the BASE SHA is the real pin; no GitHub means `land` stopping early
  is the expected boundary, not a failure (note the X1 trap if writes exit 7 instead of 3).
