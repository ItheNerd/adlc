# Final sign-off: design, leanness, experience (Spark)

Commit `196b7b1` on `bootstrap`, private clone + `npm pack`. Drove the packed CLI by hand in a fresh repo with stubbed `gh`/`openspec`: README quickstart literally, 3 tickets office-hours→done (plain, UI with real PNG evidence, backend), base-move re-entry, `wait`/`split`/`update`/`drop`, guides (skill + file), `--help`, `status`, `doctor`, `doctor --ci`, `next`. Fast lane 329/329 green. Budgets hold: runtime 5198/5200, prose 263/900, catalogue 303/303.

## 1. Findings

| ID | Sev | File:line | Problem | Smallest fix |
|----|-----|-------------|---------|--------------|
| S1 | minor | `src/cli.ts:193` | NEXT `why` prints raw Zod JSON for uncaught schema errors (seen: whole issues array after a broken `adlc.yaml`) | `why: problem.message` (same for Refusals/bugs) |
| S2 | minor | `src/host.ts:302` | Pushed-but-malformed `adlc.yaml` bricks every command, and the fail-closed hook blocks the repair commit; the escape (`git commit --no-verify`) is printed nowhere | Pre-commit config failure: NEXT `git commit --no-verify`, why "repair adlc.yaml, then push" |
| S3 | minor | `cards/triage.md:8` | Names `concurrency.solo_labels`; the key is `admission.solo_labels` (N1; config, README, DESIGN agree) | One-word edit |
| S4 | minor | `src/setup.ts:368` | Doctor skill fix still prints bare `npx skills add <name>` (m6 m5; real syntax needs owner/repo) | Use computed `where`: `Install <s> at <where> (repo or home)` |
| S5 | minor | `test/m3-performance.test.ts:7` | PreToolUse no-match costs ~0.5 s/edit (measured 484–791 ms); the 300 ms test covers PostToolUse only (audit F4, downgraded: node floor dominates, no correctness effect) | Pin a measured PreToolUse budget so it cannot silently grow |

No blocker, no major. Standards-vs-Spec pass: no N1 breach beyond S3, no layer/budget violation, no scope creep in `src/`; every command, flag and config key checked traces to a DESIGN row.

## 2. Earlier findings

Resolved (re-verified by exercise or fresh reading): audit F1, F2, F3, F5–F20; m6 X1–X6, m1–m4, m6–m13, n2–n8. Highlights: X2 per-command help, X4 `review.brief`, X5 `--label=` (emitted and clears on PowerShell), m1 collapsed guide list, F17 `git.repository`, F14 deleted, F19 one example.
Still open: audit F4 (see S5); m6 m5 (see S4).
Honestly documented, not fixed by design: audit F11 (exact `requires` pin, upgrade path in message + DESIGN §5); m6 n1 (hook has no JSON envelope per DESIGN §5; stderr carries reason + NEXT).
m6 m12 resolved via the O1 exception note; dogfood F6/F17/F19/F20/F22 stay ruled out of scope per ADR 0027.

## 3. Per-stage agent context load (card + packet + guides + NEXT; tokens = UTF-8 bytes ÷ 4)

| Stage | UI ticket | Backend ticket | Flagged guides |
|-------|-----------|----------------|----------------|
| office-hours | 44 lines / 447 tok | 44 / 438 | none |
| gather | 33 / 312 | 33 / 303 | none |
| grill | 33 / 298 | 32 / 280 | none |
| plan | 34 / 314 | 36 / 353 | BE: api-conventions |
| build | 38 / 403 | 37 / 384 | UI: ui-build, ui-motion; BE: api-conventions |
| verify | 51 / 784 | 53 / 824 | BE: api-conventions |
| land | 45 / 558 | 44 / 539 | none |

Skill 28 lines / 476 tok once. Guide load: skill pointer ~93 tok + host body; file guide ~110 tok + file (≤4 KiB). Cold UI build with real bodies ≈ 10–13 k (m6-measured impeccable/emil bodies); routing alone 0.3–0.8 k/stage — ~30–60× cheaper than sdlc-loop's 15–24 k/phase (+3.5 k always; frontend P4 >35 k) and ~40–80× cheaper than super-board's >25 k tokens/card. Bodies are the same skills, so parity there. Triage/intake/orchestrate cards: 262/318/343 tok.

## 4. 14-axis scorecard (refs: SB / forge / sdlc-loop from comparative-report §2)

| Axis | ADLC | Refs | Reason |
|------|------|------|--------|
| Actual usability | 4 | 2/2/2 | NEXT everywhere, 3 tickets driven literally; 2–4 s/step, S2 wart |
| Feature richness | 5 | 4/5/3 | Full loop + land + guides + metrics + recipes; no evals/instrumentation |
| Opinionation | 4 | 2/1/2 | Stages fixed by design; no stack or tracker forced |
| Idea→implementation | 4 | 3/3/2 | One session = one ticket; code runs the sequence |
| Enforcement | 5 | 3/4/1 | Gates, receipts, claim fence, CI witness all code |
| Records/lookups | 5 | 2/1/2 | Measured 0.3–0.8 k/stage vs 15–60 k |
| Dependencies | 4 | 2/1/2 | Zero install deps, all bundled; `_parse` reach documented |
| Multi-session | 4 | 4/3/1 | CAS claims + admission verified live; cap best-effort |
| Multi-machine | 4 | 3/3/1 | Epoch handoff/take/`--to`; logs/locks do not travel |
| Parallel envs | 3 | 2/2/2 | Worktrees + port reservations + readiness receipts; no CPU/RAM/DB isolation |
| Verification quality | 4 | 4/3/2 | Named checks + freshness + head-pin + axes; fake-PNG hole disclosed |
| Extensibility/config | 5 | 3/2/2 | Skills/checks/guides/hooks/policy one-file data; tracker/host documented seams |
| Onboarding | 4 | 3/3/2 | Literal quickstart + adoption ladder + per-command help; no wizard |
| Self-development | 5 | 4/3/1 | Budgets/layers/guardrails/mutation 98.7%/ADRs/Windows CI/dogfood |

ADLC does not beat all three on three axes (ties). Single smallest change each: richness — ship the per-ticket latency recipe as a committed script over `--metrics --json` facts (beats forge's built-in instrumentation); multi-session — admit the cap inside a push-first write on `adlc/tickets` so cross-clone starters serialize (beats SB's weak claims); verification — require a verify-ui capture receipt (URL, viewport, timestamp) beside the PNG at the gate (beats SB on UI proof).

## 5. Verdict

Ship 0.1.0 (pending owner-only verification: Linux/macOS/Node 24, live hooks/subagents, real GitHub landing + hosted CI, real ssh, npm publish). Same-day follow-up, all ≤3 lines: S1–S5. Not checked: full suite (fast lane only), live GitHub/Codex/ssh, Linux/macOS/Node 24, publish.
