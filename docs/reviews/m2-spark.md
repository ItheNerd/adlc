# M2 review: program design, leanness, performance, agent/human surface

Scope: M2 @ `2adf5e8`, all 11 `src/` files in full + skill + 10 cards + `--help` vs DESIGN + CODING_STANDARDS.
Method: scratch clone under `scratchpad/review-m2-spark` (`npm ci`, `vp pack`); spawn counts via
`GIT_TRACE2_EVENT` (`GIT_TRACE` is swallowed by the `proc` wrapper); 4 behavior probes; test suite not run here.

## Growth verdicts (est → actual non-blank lines; all ADR 0004 raises justified, all protocol)

| Module | Lines | Essential? | Refactor, before → after |
|---|---|---|---|
| `claim.ts` 263 → 359 | Yes: sync-in, take/handoff, admission, cap/P0, usage gate, spawn, snapshot batch | Move pure `admission()` → `contracts.ts` (F4): claim 359 → 339, contracts 294 → 314 (needs ADR); kills undocumented L5→L3 edge |
| `session.ts` 210 → 244 | Yes: `pushFirst` (+38) is the §3 push-first protocol; park flag, offline mode | None; add `'waived'` to findings now (F13): 244 → 245, no ADR |
| `git.ts` 246 → 269 | Yes: `accepted()` push-ack classes, cache clear on fetch, multi-file commit | None; N-hash-object for N-file splits is the rare path, keep |
| `cli.ts` 192 → 210 | Yes: take/handoff/split/drop dispatch + snapshot | Registry table before M3 (F11): 210 → ~212, then +2 lines per new command |
| `proc.ts` 80 → 91 | Yes: `spawnDetached` (M2 spawn), stdin `input` (cat-file batch) | None; 9 lines headroom is healthy |
| `status.ts` 172 → 200 | Yes: ready queue, admission/row, released filter, corrupt isolation, triage/card | None; M6 `--metrics` takes its own ADR raise (no parallel contention) |
| `stages.ts` 520 → 523 | Yes: skill stamps, push-first human transitions | Table-drive `approve()` like `stageGates` before M3/M4 (F12, line-neutral) |

Five modules sit at ≥98% of cap (`claim` 359/360, `status` 200/200, `cli` 210/210, `git` 269/270,
`contracts` 294/300) with known M3–M6 growth. The tripwires work; the pre-work below must land before parallel builds.

## Findings (rule IDs per CODING_STANDARDS; smallest change, deletion preferred)

| ID | Sev | File:line | Problem | Smallest change |
|---|---|---|---|---|
| F1 | major | `src/tracker/markdown.ts:55-58,87-106` | T6 breach: one corrupt ticket crashes `status` AND `start` (observed exit 2 `input.invalid`, zero rows). Sessions got problem rows; tickets did not | Per-file try/catch in `readTickets` → problem row mirroring `status.ts:87-97` (+8) |
| F2 | minor | `src/contracts.ts:53-58`, `src/tracker/markdown.ts:126-202` | M4/T1: ticket body stored unvalidated; duplicate `## Verification` later throws plain `Error` → exit 1 (observed) on user-authored content | Validate the 4 skeleton headings in `write()`; refuse exit 2 with fix (+4) |
| F3 | minor | `src/claim.ts:51-59` vs `src/status.ts:27-39` | M3/A1: two live-session computations, different done-defs (merged-only vs `tracker.done`). Observed: dropped t-1 (holder kept) blocks `start t-3` via `start.admission` | Unify behind one predicate (−9); correctness lane rules whether terminal sessions are live |
| F4 | minor | `src/claim.ts:60-79` | M1: `admission()` is pure but lives in L3, forcing undocumented L5→L3 edge (`status.ts:7`; §11 draws `status → session, tracker, stages`) | Move to `contracts.ts` beside `overlaps()` (net 0; ADR: contracts 300→320, claim 360→340; frees claim before M5) |
| F5 | minor | `src/cli.ts:90,115` | O1: bad key prints raw Zod JSON + `NEXT: adlc --help` (observed `next foo`; help-as-next is an O1 finding) | `parseKey` helper → `Refusal(2,'key.invalid','Ticket keys look like t-12','adlc status')` (+4) |
| F6 | minor | `src/stages.ts:448-455` | O1 + stale: defer/cancel approve refuses with “(M2)” though `drop` shipped; `NEXT: status` though progress is `drop` | `NEXT: adlc drop <key> --reason "<why>"` (1 line) |
| F7 | minor | `src/stages.ts:130` + `src/status.ts:190`; `src/stages.ts:39,426`; `src/session.ts:39` + `src/tracker/markdown.ts:19` + `src/cli.ts:168` | M3 ×3: verify/land→review ternary ×2; `-m` answer-reason list ×2; `change`/`evidence` enum ×3 (`sizeSchema` is the sharing precedent) | `slotFor()` in `config.ts` (+4, fits cap); `answerReasons` + `kindSchema` in `contracts.ts` (+6, in F4's ADR) |
| F8 | minor | `src/session.ts:139`; `src/claim.ts:287` | P1: `writeSession` re-runs `rev-parse --verify` though `snapshot` cached the tip (lock + CAS still refuse races, exit 5 either way); `take` re-runs `update-ref` after `pushFirst` already fast-forwarded (double `update-ref` in trace) | `git.tip(ref)`; `if (!local) await git.update(...)` (2 one-line edits, −1 spawn each per write/take) |
| F9 | minor | `src/status.ts:189`; `src/cli.ts:77` + `src/claim.ts:119` | P2: `card()` re-parses all tickets per call (D16 size fallback); `start` parses via two tracker instances. CPU-only (shows are cached), O(tickets) | Pass the ticket/tracker down (0 lines, −1 parse) |
| F10 | minor | `cards/intake.md:6` | Agent holding only the card cannot emit exact body bytes: the 4 headings are named but the `##` skeleton shape is not shown | Paste the 4-line skeleton (+4; 18 → 22 lines, under 40) |
| F11 | minor | `src/cli.ts:126-192`, `src/contracts.ts:216-281` | Parallel-build hot spot #1 (see below): 6 commands (review, hook, land, env, init, doctor) all touch dispatch + tables; `cli` 210/210, `contracts` 294/300 | Registry `Record<cmd, handler>`, alphabetical (2 lines/command, handlers in owner modules) + ADR forecast raise (cli→230, contracts→320 with F4/F7) |
| F12 | minor | `src/stages.ts:448-504` | Hot spot #2: `approve()` if/else grows `merge` (M4) + `waive` (M3) branches; `stages` 523/530 | Table-drive reasons like `stageGates` (line-neutral); ADR raise for M3 verify gate (~+50) |
| F13 | minor | `src/session.ts:84` | N1/spec: findings `status` lacks `waived` (§2 comment + §9 list both `withdrawn` and `waived`; M3 `approve --waive` cannot store) | Add `'waived'` now (+1 → 245/250, no ADR) |
| F14 | nit | `src/contracts.ts:261`, `src/cli.ts:85-86` | L1/N2: hidden `--labels` alias; spec §5 lists only `--label` | Delete the option row; `if (v.label) fields.labels = v.label` (−2) |
| F15 | nit | `src/stages.ts:36,340`, `src/cli.ts:73`, `skills/adlc/SKILL.md:30`, `cards/verify.md:14`, `cards/land.md:14` | Stale milestone labels (“M1 ends/supports”) though the boundary persists into M2 | Retarget wording or leave for M3 cleanup (0 lines) |
| F16 | nit | `src/cli.ts:28-30` | L4: `--human` argv surgery still lacks the why-comment D13 asked for | +1 comment |
| F17 | nit | `src/git.ts:238-240` | L1: empty-lock-file branch unreachable via own code (`link` is atomic, content pre-written) | `shortcut:` comment or delete (−3) |
| F18 | nit | `src/stages.ts:341-349` | `advance build --input <missing>` reads the file before the stage check → wrong message (same id/exit) | Swap the two blocks (0 lines) |
| F19 | nit | `src/contracts.ts:296` | O3: corrupt-session row prints inner `NEXT:` plus emit's `NEXT:` (double next, different targets) | Inner `NEXT:` → `fix:` (1 word) |

## Performance (trace2 `start` events; client-side git spawns; −1 on repos with `origin/HEAD`)

| Command | Spawns | Notes |
|---|---|---|
| `status` | 7 | Identical trace at 1 vs 2 sessions: O(1) in tickets/sessions. D4 fixed (M1: 16 at T=1) |
| `next` / `next --card` | 8 | Was 14. `+1` identity get; card reuses caches (D4/D9 fixed) |
| `ticket new` | 14 | Base 7 + 5 plumbing + push + update-ref; all protocol |
| `start` | 19–20 | Base + worktree-list + merged-ls-tree + 2–3 config gets + 5 + push + update + worktree-add |
| `advance` / `proof` | 17 / 23 | Was 13 (refused) / 32. Before/after guard spawns are the check itself |
| `handoff` / `take` / `drop` | 19 / 21 / 17 | All ≤ F8-noted waste; `take` shows the double `update-ref` + double `merge-base` |

Every read is under ~10; writes are base 7 + one 5-spawn plumbing commit + the protocol's push/update/checkout.
No O(sessions)/O(tickets) spawns remain; per-record `show`/`tip` all hit the `snapshot` batch (one fetch +
one `for-each-ref` + one `cat-file --batch`, matching ADR 0004's 100-branch shape). Non-git spawns are all
spec'd (usage gate, `plan.validate`, checks). Recoverable: F8 (−1 spawn on holder writes, −1 on takes);
considered and rejected: handoff guard skip and config-get batching (save 1 spawn but add lines).

## Delete/merge list

- F14 `--labels` alias: −2 lines. F17 lock branch: −3 (or 1 comment). F3 live-unify: −9 (needs
  correctness ruling first). F4/F7 moves: net 0, but move ~35 lines to their §11/pure homes and unblock caps.
- Total deletable now: **−5 lines**; the ADR's deletion pass already took the real wins (single-file wrapper,
  second fetch, re-scans). This tree is honestly lean: zero dead imports/exports/options found.

## Parallel-build hot spots (M3–M5, three implementers) and pre-work

| Hot spot | Contenders | Headroom | Pre-work (before parallel work) |
|---|---|---|---|
| `cli.ts` dispatch + `contracts.ts` commands/options | review+hook (M3), land (M4), env (M5), init/doctor (M6) | 0 / 6 | F11 registry + ADR raise (cli→230, contracts→320) |
| `stages.ts` `stageGates` + `approve()` | verify gate + waive (M3), merge (M4) | 7 | F12 reason table + ADR raise (~+50) |
| `claim.ts` (`handoff --to`, M5) | M5 ssh wiring | 1 | F4 admission move frees 20 |
| `git.ts` (`worktree remove`, M5; land helpers, M4) | M4/M5 | 1 | ADR raise 270→290 when scoped |
| `session.ts` schema | `waived` (M3) | 6 | F13 now (+1, no ADR) |
| `status.ts` (`--metrics`, M6) | M6 only — no contention | 0 | Own ADR at M6 time |

No contention expected: `config.ts` (M3–M6 keys already in schema — exemplary forward-compat),
`tracker/` (github adapter is a new file), `proof.ts` (M3 reuses `fresh`/`runProof` as-is), `proc.ts` (stable).

## Well designed, keep

- `contracts.ts` pure tables + `Refusal`/`requireThat` idiom; `--help` gains Purpose (D2 fixed); O3 one-line+NEXT (D1 fixed).
- `git.ts` batch caches + `accepted()` lost-ack classes; per-command fetch + single batch verified in traces.
- `session.ts` one writer per path (`writeSession`/`pushFirst`, 7 callers); `stageGates` table answers D3; `planTasks`/`validCite`/`parsed` shared, not copied.
- `claim.ts` `workspace()`+`attach()` shared by start/take; `ranked`/`revision` shared by claim/status.
- Config surface equals the spec surface exactly: nothing configurable that nobody needs, nothing spec-configurable hard-coded (spans/timeouts/limits are spec constants).
- Skill 30/100 lines, cards ≤25/40, every stage card carries goal → inputs → slot/role → depth → contract+example → submit → stops; packet supplies every referenced field; repeated closer still justified.
- Naming: `attach`, `park`, `admission`, claim/epoch, trailers, `refs/adlc-stale/` all match the spec's words.

## Verdict

M2 is well-designed and genuinely lean: growth is protocol, the batching fixes verify in traces, and the
agent surface is complete to one 4-line skeleton. Fix F1 (major) plus F2–F10 (all cheap), land F13 now,
and pass one ADR with the F4/F11/F12 cap moves and edge notes before parallel M3–M5 starts.
**Approve with follow-ups.**
