# R77 code review (Spark) — PAUSED — partial

Commit `575beab` ("fix: enforce R77 release and admission boundaries").
Paused for machine restart. Do not treat as final.

## Step status (steps 1–5)

- Step 1 (clone 575beab to S\repo, checkout, npm ci, npm run build): DONE. Build passes.
- Step 2 (map 5 ADR fixes to hunks): DONE (table below; line numbers at 575beab in S\repo).
- Step 3 (three questions per fix): DONE (draft answers below).
- Step 4 (mutation-test each fix): PARTIAL. Mutation 1 (hooks) run once: R77.hooks FAILED
  (kill), but R77.F-N also failed with harness error "No matching stub call was recorded"
  (cause not yet attributed — baseline run was started to check, then terminated for
  restart). Mutations 2–5 (F-N, F-S, F-R2, land) REMAIN, plus a clean baseline of
  test/r77.test.ts. S\repo working tree was reverted (git status check was queued in the
  terminated command — re-verify on resume).
- Step 5 (budget/layers tests): REMAINS.

## Mutations remaining

1. hooks (src/host.ts:51 `words[i] = option!` → `words[i] = words[i]!`): re-run after
   baseline to confirm clean kill of R77.hooks only.
2. F-N: src/claim.ts:235 drop `, true` from `git.accepted(sha, ref, true)`; run
   test/r77.test.ts, expect R77.F-N FAIL; revert.
3. F-S: src/approval.ts:108 drop `claim &&` from the history `refuse(...)`; run
   test/r77.test.ts (expect PASS — no F-S test in that file) AND
   `npx vitest run test/r76.test.ts -t 'R77.F-S'` (expect FAIL); revert.
4. F-R2: src/approval.ts:233 `!isAgent()` → `true`; run test/r77.test.ts (expect PASS —
   no F-R2 test in that file) AND `test/r76.test.ts -t 'R77.F-R2'` (expect FAIL); revert.
5. land: src/land.ts:253-255 → `throw boundary;`; run test/r77.test.ts (expect PASS —
   no land test in that file) AND `test/r76.test.ts -t 'R76.F-O'` (expect FAIL); revert.
6. `npx vitest run test/budget.test.ts test/layers.test.ts`, record result.

Note: only R77.hooks and R77.F-N live in test/r77.test.ts. R77.F-S, R77.F-R2 and the
non-hosted land coverage (R76.F-O rewrite, land.not-hosted rewrite) live in
test/r76.test.ts / test/final-fix.test.ts. Each vitest run rebuilds the packed CLI from
current src (fresh scratch per run), so src mutations take effect; R77.hooks runs
in-process. Env for every S command: HOME/USERPROFILE/GIT_CONFIG_GLOBAL = S\home.

## Fix → hunks (draft)

- F-S (token-bound release): src/session.ts:49-50; src/claim.ts:5,7,61-62,117-121,129,150,
  228,285-295; src/approval.ts:90-100.
- F-R2 (human-only anchor): src/approval.ts:9,233; templates/host.json:103-106.
- Hook leaks: src/host.ts:48-51; templates/host.json:107-110,128-137.
- F-N (atomic admission): src/git.ts:154-166; src/claim.ts:235-243 (update only after
  accepted at :243). Only caller of accepted(...,true) is claim.ts:235.
- Land push/--rm: src/land.ts:253-255,279-280. down(remove=true, force=false) keeps
  guards; env.rm-inside (src/env.ts:204-205) is why the chdir is needed; repository()
  returns absolute root/common (src/git.ts:211).

## Three answers per fix (draft)

- F-S: (1) Yes — 256-bit secret in clone-local config, hash recorded, preimage
  published on handoff, history enforces preimage + immutable hash, take/admission
  verify. (2) Fail-closed on missing token (claim.lost → steal per ADR); no Windows
  path handling; hash() trim is consistent both sides. Minor: failed starts orphan one
  config line each. (3) No unnecessary lines spotted; admit loop + take approval overlap
  slightly but serve different fences.
- F-R2: (1) Yes — agent anchor write refused; declarative denies cover
  trustAnchor/hooksPath. (2) No throw/empty/Windows risk (env-var check). (3) None.
- Hooks: (1) Yes — prefix normalization before deny match; find -exec(-dir) and xargs→rm
  denies incl. full paths. "Minimum unambiguous" wording not literally true (e.g. `--for`
  is ambiguous in real git) but fail-closed. (2) Loop bounds safe; missing gitOptions key
  behavior not proven. (3) None.
- F-N: (1) Yes — atomic push with admission lease, no session branch on failure, loser
  gets start.admission → status --ready. Non-atomic remotes not proven (ADR states the
  requirement). (2) Empty admission SHA leases absence correctly; no path/config risk.
  (3) None.
- Land: (1) Yes — push after gates/check-rerun/TTY confirm/SSH sign; --rm chdirs out
  then guarded down(). (2) chdir target absolute; if chdir throws post-push the merge is
  already published (minor edge). (3) None.

## Findings (draft, unconfirmed)

- None confirmed yet. Candidates: F-S/F-R2/land have no test in test/r77.test.ts (minor,
  process); F-N harness failure needs attribution after baseline.
