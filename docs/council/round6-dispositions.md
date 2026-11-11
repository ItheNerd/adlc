# Round 6 dispositions: ADR 0013

Disposition of every finding in [Sol](round6-sol.md) (S01–S27) and [Spark](round6-spark.md) (F1–F19) against the
revised [ADR 0013](../adr/0013-guides-and-round5-features.md), under the director's round-6 rulings (R1–R12 below
refer to those rulings). Sections are ADR sections.

## Sol

| ID | Gist | Disposition | ADR § |
|---|---|---|---|
| S01 | Following `next.cmd` skips stage cards, so stage guides are missed | Fixed: SKILL line reruns the card at each new stage or role; plain `next` and the SessionStart hook also print the full list | A3, A5, A10 |
| S02 | Sixth match hidden among names-only "other guides" | Fixed (R1): one list of every guide with summary, matches flagged first; no cap or ranking | A3 |
| S03 | "Never misses" false before plan; no-files UI ticket matches nothing | Fixed (R2): pre-plan matching uses ticket labels and `files`; `GUI check:` adds `ui`; matching described as a hint with the full list always visible | A, A2 |
| S04 | Prefix `overlaps` makes `packages/*/src/ui/**` and `**/ui/**` match too much | Fixed (R2): segment matcher `meet`, symmetric for admission/scope, directional for guides; worked results listed | A2 |
| S05 | Fresh reviewer never gets the loader instruction; reviewer role not selected | Fixed (R4): `--role reviewer` flags reviewer and unrestricted guides; generated agent loads `>` guides. "Gate assesses guides" rejected per R4 (no gate judges guide use) | A5, A10 |
| S06 | Lazy agent omits `[ui]`; screenshot gate never fires | Fixed: office-hours gate refuses a Brief without a `[ui]` AC when the ticket has `ui` or a `GUI check:` line (`brief.ui`); one AC per GUI-check line | A5 |
| S07 | Guide text adjacent to CLI output can spoof NEXT/answers | Fixed (R5): labelled block with source path/SHA, delimiters keyed by blob id; NEXT stays in the envelope; ADR says labels do not stop injection | A4 |
| S08 | 150-line warning is no size limit; proc tail truncates silently | Fixed (R5): 16,384-byte cap checked with `git cat-file -s` before reading; NUL refused; skill body size stated as host-controlled | A3, A4 |
| S09 | Skill names can traverse (`../`) through the resolver | Fixed (R5): `^[a-z0-9][a-z0-9_-]{0,63}$`, no separators, dots or drive forms; file keeps the plan.tasks rule and blob reads | A1, A4 |
| S10 | Resolver takes any host's skill; slug is not an installer source | Fixed (R5): current host only (`CLAUDECODE` → `.claude`, else `.agents`), path disclosed; refusal gives an install location, not `npx skills add` | A4 |
| S11 | init behaviour on rerun and slot suppression unspecified | Fixed: proposals only when drafting a new config, never edit existing; skip only when the skill is the slot at every proposed stage | A6 |
| S12 | Removing an axis strands an open finding | Fixed (R8): repeated IDs keep their stored axis and ignore input axis; only new findings checked against `review.axes` | B1 |
| S13 | Facts lack titles/SHAs/regress reasons; done derivation wrong | Fixed (R8): facts add title, sha, round, `regress`, `pr`; `done` from `tracker.done`; default-branch fallback for deleted branches | B2 |
| S14 | `merged_by_human` is policy, not actor; ties/empty unspecified | Fixed: renamed `merge_policy_human`, documented as policy; ties → lowest key; no done sessions text defined | B2 |
| S15 | Regex `protect.commands` allows ReDoS | Fixed (R6): substrings and `*` globs, matched by ordered `indexOf`, linear time; additive to built-in denies | B3 |
| S16 | Override stamp hashes the external skill, not the printed card | Cut (R7): card override removed | B4 |
| S17 | GitHub `x-*` has no encoding; nested values | Fixed (R7): scalars only; markdown only, `ticket.x` exposed; GitHub `{}` until a consumer exists | B5 |
| S18 | Second reviewer given only finding/cite; no route to close/withdraw | Fixed (R9): coordinator dispatches a fresh reviewer with Brief, diff, standards and the finding; it submits through `adlc review` repeat/withdraw; waiver stays human | B6 |
| S19 | "Out of scope" lets an introduced regression become a follow-up; unstable source IDs | Fixed (R9): follow-ups only for pre-existing problems; introduced problems are findings wherever they are; source IDs keyed by cite or title slug | B6 |
| S20 | Stranded rule has no observable; may adopt human-blocked work or kill a quiet worker | Fixed (R9): take only rows whose `next.cmd` is `adlc take`; observable is last push time via `git log -1 origin/adlc/<key>`; always ask the human, never steal | B6 |
| S21 | Scratch prototype path fails `validCite` | Fixed: row gives command and result and cites the repo path or URL exercised | B6 |
| S22 | Green-tag check passes on zero runs; doctor 15 overstated | Fixed (R10): job dependency or a nonempty-run count; doctor 15 limits stated | B7 |
| S23 | Migration recipe claims exclusivity a deny pattern cannot give | Fixed (R10): deploy in a protected CI environment holding the credential; receipt is a nonempty successful run for the SHA; `protect.commands` described as accident guard | B7 |
| S24 | CI-wait includes land delay; no PR mapping; null handling | Fixed: renamed verify-to-CI latency; `pr` in facts; skip empty/running, flag negative | B2, B7 |
| S25 | Doctor row claims untagged paths are parallel-safe | Fixed (R10): row reports policy only; untagged shared contracts "unknown, not parallel-safe"; no-files and solo rules stated | C |
| S26 | Estimate optimistic; over cap; `guides.yaml` not in prose budget | Fixed (R12): measured base 4,925, honest ≈111 src, module ceilings, ordered cuts; `guides.yaml` added to `budget.prose` | D, F |
| S27 | Name length, controls, empty arrays, roles undefined; no migration path for rule piles | Fixed: 32-char names, no controls, non-empty unique strict selectors, card roles listed; "Rule piles into guides" recipe | A1, B7 |

## Spark

| ID | Gist | Disposition | ADR § |
|---|---|---|---|
| F1 | Load-by-instruction unenforceable | Fixed in wording: instruction stated as unenforced, obligations go to slots/checks/`[ui]`. "Verify card asks which guides were loaded" rejected: a self-report is forgeable (R4) | A5 |
| F2 | Unlabelled UI ticket matches nothing early | Fixed (R2): `GUI check:` line adds `ui` from office-hours on; ticket files used pre-plan | A2 |
| F3 | Reviewer delivery fictional; no gate judges guides | Fixed (R4): reviewer card delivery via `--role reviewer`; judging claim removed | A5, A10 |
| F4 | One guide per skill loses playbook precision; emil's opening gate stalls | Fixed (R3): per-stage guides with `use` hints; `use` gives the skill a concrete request | A1, A6 |
| F5 | Cap-5 in config order hides later matches | Rejected for ranking (R1: no ranking); the problem is fixed by listing every guide | A3 |
| F6 | No negation selectors | Rejected: stage-only guides are the idiom; `except` adds schema for no named case | A1, F (Not built) |
| F7 | Disputed-finding line is half a protocol | Fixed (R9) | B6 |
| F8 | `findings[].stage` does not exist | Fixed (R8): dropped | B2 |
| F9 | Allowed axes not visible to the reviewer | Fixed (R8): `axes:` line in reviewer and verify/land packets | A3, B1 |
| F10 | `x-*` write-only | Fixed (R7): `ticket.x` in `get`/`list` (markdown) | B5 |
| F11 | Facts lack PR number | Fixed (R8): `pr` from one `gh pr list` call | B2 |
| F12 | `all` reserved without semantics | Fixed: reservation dropped | A1 |
| F13 | `--guide` with `--card`/`--json`/waits unspecified | Fixed: `--guide` wins, read-only, works during waits, `--json` wraps the text | A4 |
| F14 | ≈76 src optimistic | Fixed (R12): re-estimated ≈111 with cut order | D |
| F15 | Menu noise; cap names at 8 | Rejected (R1): all guides always listed; worst-case cost stated (≈480 tokens) | A3 |
| F16 | `npx skills add <slug>` often unresolvable | Fixed (R5): refusal names the host install path | A4 |
| F17 | Prototype cite ambiguous | Fixed | B6 |
| F18 | Card override stale risk | Fixed: cut (R7) | B4 |
| F19 | OR across keys makes monorepo scoping inexpressible | Fixed (R2): AND across keys; Spark's monorepo block revised and validated | A2, A9 |

## Sol's recommended answers to ambiguities

Adopted, except: OR between `labels` and `paths` (overridden by R2's AND); "print all matches with summaries" adopted
in R1's stronger form; reject `--guide` with `--card` (chose "`--guide` wins", Spark F13, zero code); permalink cites
for app notes (rejected: the worktree branches from the default branch, so `validCite` already resolves the file at
HEAD); `test:cards` scenarios (dropped from the ADR; `cards.r56-lines` is string presence only, behaviour is tested
in code tests).
