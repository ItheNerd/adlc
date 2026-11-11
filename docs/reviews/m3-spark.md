# M3 design + leanness review (Spark, independent lane)

Scope: `m3` at 38178595 vs d6a0220 — review.ts, host.ts, setup.ts, session/proof/stages
growth, templates, verify card, skill, test/m3-*. Lane: design, leanness, agent surface,
onboarding. Read-only; live runs in a scratchpad clone (Node 26, Windows).

## Findings (M3 = must, m = should, n = nit; smallest change prefers deletion)

| ID | Sev | File:line | Problem | Smallest change |
|----|-----|-----------|---------|-----------------|
| M1 | major | setup.ts:271 | Fresh `init --yes` refuses on its own defaults: `protect.paths[0]='.env*'` fails `literalGlobs` (no literal segment). Tests never hit it — the harness pre-writes adlc.yaml | `.env*`→`.env` (1 line) + a real fresh-init regression test; then do D1 |
| M2 | major | review.ts:36-55 | Repair transition duplicates `regress --kind narrow` in stages.ts (same counter, cap, stuck text); a gate should not transition + write + throw | Shared `repairStep(doc)`; gate throws `review.repair`, `advance` performs it |
| M3 | major | setup.ts:253-297 | Init config is a ~45-line TS literal; DESIGN §11 already lists `templates/adlc.yaml` | Static template + 4 substitutions (requires, tracker, checks, attest) |
| M4 | major | host.ts:176-190 | Owned-file list exists 3× (shell regex, `managed()`, setup file keys) and all ~15 denials share one message | Build the shell regex from one table; table of {pattern, why} for distinct messages |
| M5 | major | host.ts:188-205 | Push-to-default checked twice (spawn `branch --show-current`, then a regex), same message | One check; read the branch from `.git/HEAD` symref instead of spawning git |
| m6 | minor | session.ts:104-125 | `reviewInput` schema used only by review.ts (M1: wrong home) | Move to review.ts (−30 session, +30 review, net 0) |
| m7 | minor | review.ts:26 + session.ts:224 | Evidence validation split: prefix/ext/image in review.ts, file check in session.ts (layers force the split) | Move `image()` to contracts.ts (pure, L0); both call it |
| m8 | minor | review.ts:251 | Waiver re-derives the H id via regex + non-null `!`; `recordAnswers` returns void (M3: numbering logic ×2) | Return appended ids from `recordAnswers`; use them |
| m9 | minor | proof.ts:172 + review.ts | `proof.wait` and `review.wait` are two copies of one wait-guard (H2) | `refuseIfWaiting(doc)` in session.ts; call from both |
| m10 | minor | host.ts:102-116 | Hook cache keyed by immutable SHA is right, but old entries are never pruned (unbounded `.git/adlc/host/`) | Prune to newest 5 on write |
| m11 | minor | stages.ts:500,503 | Verify policy stop prints 'Approve plan?' / 'Human plan gate' (copied literal) | Interpolate the stage name |
| m12 | minor | setup.ts:34-42 | Builder agent renders `tools: *` then regex-deletes the line | `{toolsline}` placeholder rendering the whole line or nothing |
| m13 | minor | setup.ts:150-190 | Doctor human output is bare `ok/gap` lines (no area/detail; §10 wants a table — M6 owns it) and `executable X` claims fix `adlc doctor --fix`, which cannot install a binary (O1 loop) | Prefix rows with area; fix line = install hint |
| m14 | minor | review.ts:24 | Review `example` const duplicates the `examples` record pattern in contracts.ts (M3) | Add `examples.review`; delete the const (net 0) |
| m15 | minor | test/m3-setup.test.ts | `precommit.not-authority` imports src/* (`verifyGate`, `gates`) directly (Q5: e2e drives the packed CLI) | Replace direct calls with `advance` runs |
| m16 | minor | host.ts:239-246 | N1: `hook.primary` vs config `main_checkout` vs spec 'primary checkout' — three names | Rename the id to `hook.main-checkout` |
| m17 | minor | stages.ts:137-145 | `verifyGate` evaluates risk→human routing last, so a red proof hides human routing | Run the risk loop before the proof predicates (move, 0 lines) |
| n18 | nit | host.ts:140-148 | SessionStart spawns a nested `adlc next` (measured 1.8 s); layers forbid the in-process call | Keep; note the cost |
| n19 | nit | templates/agents-block.md | A check named `check` renders '- Check check:' + raw JSON argv | Template tweak |
| n20 | nit | review.ts:63-69 | Plan cold-read inlines `.filter(!.adlc/)` while verify uses `product()` — two product-path rules | Use `product()` in both |

## Delete / merge list (lines saved, non-blank src)

| Item | Change | Saved |
|------|--------|-------|
| D1 | Init config literal → `templates/adlc.yaml` (M3; YAML counts toward neither budget) | −50 |
| D2 | Repair transition → shared helper (M2) | −8 net |
| D3 | Push-default double check → one HEAD-file check (M5) | −10 |
| D4 | Shell managed-regex ← generated from one table (M4) | −6 |
| D5 | `image()` → contracts.ts, single validation (m7) | −4 net |
| D6 | Wait-guard → one helper (m9) | −6 |
| D7 | Waiver H-id ← returned by `recordAnswers` (m8) | −2 |
| D8 | Builder `{toolsline}` placeholder (m12) | −4 |
| Total recoverable in M3 | | **≈90** |

Per-module: review.ts 264→~245 (target cap 250); host.ts 270→~235 (target 240);
setup.ts 325→~265 (target 270); session.ts growth +70→+40 after m6 moves out reviewInput
(evidence +30 stays: one locked write + one CAS is the atomicity the ADR argues for;
`validCite` +8 stays: shared by stages + review); proof.ts +40→+34 (escalation and
`verifyProofs` are spec §4, keep; m9 trims the guard). M3 added ~960; ~90 returns here —
the other ~160 over the merged cap must come from M4/M5/M6 + the simplification pass.

## Hook performance (measured, scratchpad, Windows)

| Case | Measured | Notes |
|------|----------|-------|
| `node dist/cli.js --version` (startup floor) | 262–297 ms | 544 KB bundle parse; every hook pays this |
| `git show` / `git branch --show-current` | ~112 ms each | |
| PostToolUse no-match, warm cache | 315–463 ms | Startup + ~50–150 ms body (fs, YAML+zod, realpath; no git spawn) |
| PostToolUse no-match, cold | 419–507 ms | + `git show` for the base config |
| PreToolUse edit (main_checkout on) | ~startup + ~150 ms | Extra `branch --show-current` spawn (M5 kills it) |
| SessionStart | ~1818 ms | Nested `next` = double startup + git (n18) |

Where the 266 ms (CI) goes: ~200+ ms process start, ~50 ms body. The warm path already
avoids git for PostToolUse (hookGit reads loose ref files + SHA-keyed cache) — that
design is right and must stay. Cheapest no-match path: payload-first stdin parse, then
serve from the SHA cache with zero spawns — reachable except the YAML+zod config load.
Two cuts get the body under 50 ms: M5 (HEAD file, not `branch --show-current`) and a
tiny sidecar next to the cached YAML with just `on_edit` paths + `protect` (skip full
parse when empty). Target: body <50 ms warm; total <200 ms Linux, <350 ms Windows.
The 300 ms gate has no headroom on Windows (measured 315+ warm here) — shrink the body,
do not raise the gate.

## Onboarding walkthroughs (observed in scratchpad)

(a) Empty repo: `init --yes` FAILS (M1) with a raw zod dump
(`NEXT: adlc status # [{code: custom, Protected paths…}]`) — the worst possible first
run. After working around M1 (hand-written adlc.yaml): init prints bare `ok` rows with
no list of what was written, then `NEXT: adlc ticket new "First change"`. Doctor green.
(b) Lived-in repo (settings.json with human hooks, AGENTS.md, human pre-commit, CI):
init preserves the human hook entry and human AGENTS.md text, appends the managed block,
keeps the human pre-commit — the merges are correct. But the human output never says the
fallback was skipped (`data.precommit` only), drift rows name the file only via NEXT,
and a missing executable claims fix `adlc doctor --fix` (m13).
Vs rivals: super-board's wizard "fixes must-haves with no question" and forge re-runs
from records (`sync`+`doctor` per clone — adlc has no told-you post-clone story since
`.git/hooks` is not committed). Smallest changes that match: fix M1; print the
written/merged/skipped file list from init (5 lines); add a post-clone `doctor --fix`
line to the doctor gap text / README (M6 owns README).

## Agent surface (all minimal and load-bearing; prose 208/900)

Skill 27, cards 13–22 each (all ≤40), agent template 11/20, AGENTS block 8/20 — total
208 non-blank vs the 900 cap. A reviewer holding only its definition + verify card +
`next` output can submit: the card states goal, inputs, slot/role, depth-by-size,
YAML contract with example, submit command, human-only questions and stop rules, in
spec order; attestation is covered ("the hook supplies attestation; submit from the
reviewer subagent"). Dedupe note: the card's YAML example and `examples.review` (m14)
will drift — one should cite the other. Refusal style is consistent (M4 ids + runnable
NEXT everywhere I probed); naming is consistent except m16 and the `--attest` flag
(agent name) vs `attest:` config (mode) overload, which §7 mandates — leave it.

## Extensibility: a second host

No host interface exists. Claude is inline in two places: setup.ts `generate()`
(skill/agent paths, settings.json shape + merge, agent.md frontmatter) and host.ts
payload parsing (`tool_name`/`tool_input`, `hookSpecificOutput`). Adding Codex =
~60–80 lines across both functions + 2 templates, by branching. Smallest robust step:
isolate one `claude` table per module (settings path, merge fn, agent-file fn; payload
adapter) so Codex is one new table entry, not new branches. (One adapter today, so a
full seam is premature per the codebase-design rule — but R48 already names the second.)

## Tests

Readable, behaviour-named, §12 ids where they exist; table-driven deny cases each carry
a `git status` positive control (Q2 exemplary). No rule-mirroring: review/ui/plan-cap
tests drive the CLI through regress/submit/advance. Exceptions: m15 (Q5, direct src
imports in one setup test) and a mid-test dynamic `import('yaml')` (move to top).

## Well designed, keep

SHA-keyed base-config cache with normal-ref fast path + conservative fallback; fail-closed
hook (bad JSON → exit 2); settings merge that preserves human entries; drift loop over a
file map; evidence parent-commit inside one locked write + one CAS with index refresh;
`validCite` shared by stages + review; attest rewrite with pipeline-position guard;
pre-commit skip reasons; `CommandResult.output` bypass (5 lines) for native hook stdout.

## Verdict

Fix M1 before merge (fresh `init` is broken and untested); bank D1–D8 (≈90 lines) in the
simplification pass. Requested line-cap relief stands: review 250, host 240, setup 270
via this ADR's follow-up, session/proof keep theirs. No blocker beyond M1; m9–m17 are
integrator fixes, n18–n20 optional.
