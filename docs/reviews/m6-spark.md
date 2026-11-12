# M6 experience review: agent + human surface (Spark)

Scope: `m6@4a7a595` vs `0d396f0`, lane THE EXPERIENCE. Method: private clone built at
`scratchpad/review-m6-spark`, fresh repo + bare origin; UI ticket (label `ui`, `src/ui/**`) and backend
ticket (`src/api/**`) walked office-hours→land by hand with the A8 7-guide config and stub
impeccable/emil skills; 52 refusal triggers; every README command run. No tests run in the main checkout.

## Findings

ID | Sev | File:line | Problem | Smallest change
-- | --- | --------- | ------- | ---------------
X1 | major | `src/land.ts` (before-guard) | At land without GitHub every write (`advance/review/regress/proof`) exits 7 `gh.failed`, NEXT `gh auth status` — verified logged in, remote non-GitHub, so the NEXT can never fix it and the repair path (regress) is blocked too | Skip the gh PR read when origin is not a GitHub host (treat as no-PR); NEXT must name the GitHub requirement plus a working escape
X2 | major | `src/cli.ts:84-93` | Only `land` has `help:`; `adlc <cmd> --help` dumps the whole 20-command table, so a human cannot discover flags (`ticket edit`, `approve --no`, …) | Add one-line `help:` per command (flags + one example); ticket, approve, advance, review, proof first
X3 | major | `cards/triage.md:9`, `skills/adlc/SKILL.md:8` | Triage card says "Read the ticket", packet gives `ticket: adlc/tickets:tickets/<key>.md` (not runnable); plain `adlc next <key>` — the only ticket reader — is named nowhere | Packet line: ``ticket: adlc next <key>  # full body, then edit``; skill line 8: "plain `adlc next <key>` reads the ticket"
X4 | major | `src/review.ts:177` | `review` before any Brief: `brief()` throws raw Zod, id `input.invalid`, NEXT `adlc status` (dead end); `review.ac` never fires | Catch → refuse `review.stage`, NEXT ``adlc next <key> --card``
X5 | major | `src/claim.ts:145` | `start.needs-review` NEXT ``adlc ticket edit t-4 --label ""`` fails on PowerShell ("argument missing"; verified) | Emit the `--label=` form, which clears (verified)
X6 | major | `src/host.ts` vs `README.md:189,334` | `protect.commands` unwired at this commit (no `commandMatches` in `host.ts`; ADR 0021 integrator step) but README documents it as working | Apply the 3 lines, or README "pending integration" until wired
m1 | minor | `src/contracts.ts:234` | Guide list with zero matches on 5 of 8 surfaces (triage/office-hours/gather/grill/land): ~150 tok of pure noise each | ADR: collapse the all-unflagged list to one line (`guides: none match; N configured`); keep full list one flag away
m2 | minor | input refusals (`office-hours.input`…) | Raw Zod JSON leaks into `msg` and NEXT `why`; exit + NEXT.cmd correct | `badInput` msg = first issue message + "see fix for the full shape"
m3 | minor | `start.admission` | NEXT `adlc status --ready` is a look, not progress | `why`: "narrow --files, or a human runs --allow-overlap"
m4 | minor | `src/setup.ts` doctor rows | Three identical "guide file resolves" rows; a failing one is unidentifiable | Detail includes guide name + path
m5 | minor | doctor skill rows | Fix `npx skills add impeccable` bare name (round-6 F16 persists) | Mirror `guide.skill-missing`: "Install <s> at <host>/skills/<s>/SKILL.md (repo or home), or remove the guide"
m6 | minor | `cards/gather.md:10`, `templates/examples.json` | Audit F19 persists: "CLI exists" vs "Entry point exists" | One sentence in both
m7 | minor | `cards/grill.md:5` | xs capped, l traverses; s/m undescribed | "xs/s: at most three questions. m/l: traverse the design tree."
m8 | minor | `skills/adlc/SKILL.md:8` | "in its worktree" is wrong for triage (no worktree until `start`) | "Run `adlc next <key> --card --json` (triage: main checkout; later: its worktree)"
m9 | minor | `skills/adlc/SKILL.md:12` | "Use `builtin` instructions" points nowhere (`builtin` = the card is the method) | "A `builtin` slot means the card is the method."
m10 | minor | `skills/adlc/SKILL.md:11`, cards | Packet role → `adlc-{role}` subagent mapping never named; left to host listing | "Dispatch an adlc-`<role>` agent with the packet's model, effort and slot."
m11 | minor | `cards/build.md:5` | "Use the size budget" — the numbers (xs 3 files/150 lines…) appear nowhere in context | `build.size` msg states the budget for the ticket's size
m12 | minor | `src/stages.ts:59-77` | Card NEXT is `adlc next <key> --card` — a self-loop; O1 wants the progress command (the `why` carries `advance`) | Keep (design: input must be produced first) + note the exception under CODING_STANDARDS O1
m13 | minor | `init --tracker bogus` | Flag silently ignored in a configured repo; `ok:false` with `problems:[]` | Refuse `init.tracker` for unregistered values regardless; never `ok:false` with zero problems
n1 | nit | `src/host.ts:173` | Hook refusals bypass the envelope (`hook Bogus` → stderr text, no NEXT) | Route through `emit()` with NEXT
n2 | nit | `-m ''` | Empty `-m` → "argument is ambiguous" parse error | Treat as missing → `handoff.note`/`approve.answer` message
n3 | nit | `env` | `env up t-99` NEXT `adlc start t-99` for a nonexistent ticket (converges via `ticket.missing`) | NEXT `adlc status`
n4 | nit | `review.axis` | `fix` is a fragment ("axis: spec | …"), not pastable | `fix` = one full example finding line
n5 | nit | `status` rows | Warnings repeat the `t-N:` prefix per warning | Prefix once, join with `;`
n6 | nit | pre-commit shim | "adlc: not found" when the global install step was skipped | Print the `npm i -g adlc-loop` hint
n7 | nit | `README.md:89-143` | POSIX heredocs fail in PowerShell (owner is Windows) | One line: "run the by-hand flow in Git Bash, not PowerShell"
n8 | nit | `src/status.ts:197` | `axes:` prints on the land card, where no findings are written | Print for `role=reviewer` or `stage=verify` only

## Cards + skill, line by line

Shipped agent prose 253/900 non-blank (skill 27, cards 176, agent 12, agents-block 8, guides.yaml 21).
All input shapes producible from the card alone (verified gate by gate); no card contradicts CLI
behaviour except X3/m8. Filler: one real duplication (`cards/orchestrate.md` L1 vs "Read gates and
proof, not a worker's unsupported claim" — delete the latter); the land Exits block is a cache of
exit codes (justified: land is the one card read without a slot — keep). Ambiguities: m7, m11.

## Per-stage context (tokens = bytes÷4; skill 30 lines/458 tok once; guide block 8 lines/~155 tok)

Stage | Card (lines/tok) | +packet+guides+NEXT (text) | Flagged UI | Flagged BE | Fresh load, honest agent
-- | -- | -- | -- | -- | --
triage | 18/178 | 37/~425 | — | — | ~425 (body needs a 2nd call, X3)
office-hours | 26/263 | 45/~510 | — | — | ~510
gather | 17/182 | 36/~430 | — | — | ~430
grill | 16/158 | 35/~405 | — | — | ~405
plan | 17/174 | 36/~420 | ui-direction | api-conventions | ~420 + 82 + body
build | 18/201 | 37/~450 | ui-build, ui-motion | api-conventions | ~450 + 2×82 + bodies
verify | 32/556 | 52/~820 | ui-critique, ui-verify | api-conventions | ~820 + pointers + bodies
land | 28/417 | 48/~670 | — | — | ~670
`--card --json` ≈ text + ~16 tok. Loaded bodies: skill pointer ~82 tok + host body (impeccable
2.9k root + ~2.5k playbook, emil 6.8k — measured in `.claude/skills`); file guide ~75 tok wrapper
+ file (ours ~30 tok; cap 16 KiB = 4k). Cold UI build ≈ 10.3k, warm ≈ 7.4k; backend stage ≈ 0.5k.

Vs references: sdlc-loop 15–24k/phase (frontend P4 >35k); super-board 30–60 KB lane files
(~7.5–15k tok), >100 KB (>25k tok) per card. ADLC menu+card ≈ 0.4–0.8k/stage — ~30–60× cheaper
routing; bodies are the same skills, so parity there. Lazy agent (loads nothing): ~0.5k/stage, zero
signal — round-6 F1 persists by design (instructed, not enforced); the honest path is a slot/check/`[ui]` AC.

Design skills: plan → `shape <screen>` before tasks, build → sub-command + `ask:` motion question,
verify/reviewer → `critique, then audit` + `ui-verify` file — the right playbook at each step
(verified). Screenshot rule is clear ("Each UI AC cites a distinct PNG/JPEG/GIF/WebP") and
submittable (verified with a placed PNG), but with `builtin` verify-ui nothing drives a browser:
genuine evidence needs adoption step 5 (slot + env hooks). Fake-PNG hole is disclosed in known-limits.

## Refusal sample (52 triggers)

34 clean (plain words + pastable NEXT, incl. quoted `cd "…"` + command for worktree and rm-inside
cases); 8 masked by `gh.failed` at land (X1); 4 raw-Zod leaks (X4, m2); 6 warts (X5, m13–m15, n2–n4).
Exit-8 fence holds (`approve/drop/steal/clear-needs-review`); `wait` open/active exit 4 with runnable
NEXT; `guide.unknown` fix lists names; `--guide` works during waits and wraps in `--json`.
Untriggered (need config edits): `guide.skill-missing`, `guide.file-missing/size/binary`.

## README corrections (concrete edits)

1. Land §: after "Without GitHub, a session stops here", add "Repairs need GitHub too at this commit
   (X1): prefer evidence tickets until wired, or land from a GitHub clone." (Drop when X1 fixed.)
2. `protect.commands` (§table + migration recipe): append "pending integration at this commit" until X6 fixed.
3. Add to the human-stops table: `needs-review (triage) | adlc ticket edit <key> --label= (equals form; "" breaks PowerShell)`.
4. "Add a guide": add "Cover office-hours/gather too, or those stages show an all-unflagged list (m1)."
5. Verify-only recipe: `--kind evidence` works; the `echo … | adlc land --input -` line is accurate as printed.
6. Structure for a 5-minute adoption read: keep the order; add one line under Quickstart needs: model
   access the default roles assume (haiku/sonnet/opus) and ~2–4 s CLI overhead per step. Rest verified
   literal: install, double-init, ticket→land-to-exit-7, intake/metrics/latency/batch/split/handoff recipes.

## Onboarding vs the references

Super-board: resumable 8-step wizard + deterministic fixer, but 37 KB spec and a heavy footprint
(GitHub Projects, labels, seven columns). Forge: init/migrate/sync/doctor lifecycle + marker-block
AGENTS merge + per-clone sync; friction is exact pins and a 179 KB skill. ADLC today: question-free
`init --yes` + doctor fix-table + a literally-verified quickstart + the adoption ladder (each step
useful alone — the best team-lead page of the three). Smallest change to beat both: X2 (per-command
help) + doctor-green without GitHub for pre-land work (skip land/CI rows with a note when nothing is
landing — audit F10 persists).

## Scorecard (ADLC now vs super-board / forge / sdlc-loop; refs from comparative-report §2)

Axis | ADLC | Refs | Reason; single change to raise
-- | -- | -- | --
Actual usability | 3 | 2/2/2 | Exact NEXT everywhere, 2–4 s/step; X1 trap + X2. Raise: fix X1+X2 → 4
Feature richness | 5 | 4/5/3 | Full loop + guides + facts/metrics + recipes; no viewer by design | —
Opinionation | 4 | 2/1/2 | No stack/tracker forced; stages fixed by design | —
Idea→implementation | 4 | 3/3/2 | One session = one ticket, code runs sequence | —
Enforcement | 5 | 3/4/1 | Gates/receipts/claim-fence/CI witness all code; strongest of the set | —
Records/lookups | 5 | 2/1/2 | Measured ~0.5k/stage + JIT bodies vs 15–60k | —
Dependencies | 4 | 2/1/2 | 3 bundled deps; `_parse` reach + hook regexes owned risk | —
Multi-session | 4 | 4/3/1 | CAS claims + admission verified with 3 live; cap best-effort | —
Multi-machine | 4 | 3/3/1 | Epoch handoff/take/`--to`; logs/locks don't travel | —
Parallel environments | 3 | 2/2/2 | Worktrees + ports + hooks; no CPU/RAM/DB isolation. Raise: resource reservations + readiness receipts → 4
Verification quality | 4 | 4/3/2 | Named checks + freshness + head-pin + axes; fake-PNG hole disclosed | —
Extensibility/config | 5 | 3/2/2 | Skills/checks/guides/hooks/policy all one-file data; tracker/host are documented code seams | —
Onboarding | 4 | 3/3/2 | Literal quickstart + adoption ladder + doctor fix-table; no wizard/per-cmd help. Raise: X2 → 5
Self-development hygiene | 5 | 4/3/1 | Budgets/layers/guardrails/mutation/ADRs, Windows CI | —

## Verdict

Ship after X1–X6 (all small, all verified above): the agent surface is the cheapest router of the
three references with the right playbook at each step, and the human surface reads clean — but a
GitHub-less land traps the session, per-command help is missing, and two NEXTs don't paste.
Not checked: live GitHub/CI/ssh, real subagent guide loading, Linux/macOS/Node 24, npm publish.
