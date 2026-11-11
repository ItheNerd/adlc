# Round 6 grilling: ADR 0013 guides + R56 (Spark)

Read: GOAL.md, build-rulings (R56/R57), addendum (B39–B55), ADR 0013, adlc.yaml, SKILL.md, cards, stages/config/host/review/status/setup, writing-for-agents, impeccable + emil-design-eng SKILL.md, sdlc-loop `skill-routing.md`, super-board review. Tokens = bytes÷4. Measured: impeccable SKILL.md 11.8KB (~2.9k) + 41 refs (~10k each); emil SKILL.md 27KB (~6.8k, single file).

## Findings

| ID | Sev | § | Problem (concrete scenario) | Smallest spec change |
|---|---|---|---|---|
| F1 | major | A4 | Load-by-instruction is unenforceable: lazy agent reads 2 guide lines (~46 tok), skips the skill, zero signal. Repeats sdlc-loop's failure (40 prompt-only gates, §4). | Reword SKILL line to advisory; honest path fixed by F4; verify card asks which matched guides were loaded. |
| F2 | major | A2 | Early-stage blindness: unlabeled UI ticket at office-hours/gather matches nothing (ui ctx-label needs a `[ui]` AC, which exists only after the office-hours gate; readiness requires neither labels nor files). `shape` never suggested when most valuable. | ctx.labels += `ui` when ticket `## Verification` has a GUI-check line (~3 src). |
| F3 | blocker | A4 | Reviewer delivery is fictional: no "J gate" exists in `review.ts`; review input has no guide field; the reviewer subagent runs `adlc review` and may never see packet lines. | Spec delivery (coordinator pastes matched guide lines into the reviewer dispatch) or drop the judging claim. |
| F4 | major | A5/A7 | One guide per whole skill loses playbook precision: sdlc-loop routes shape→plan, new-work→build, audit/critique→verify; ADR names the skill only. impeccable needs its `context` setup + a playbook pick; emil's Initial-Response gate ("respond only I'm ready…") stalls a guided invocation. | Template ships per-stage guides (ui-shape/ui-build/ui-audit) with the playbook inside the 80-char summary; emil summary says "ask a concrete question". |
| F5 | major | A2/A3 | Cap-5 in config order, no ranking; overflow loses summaries (menu is names-only, though B53 says name+summary). An 8-guide refactor hides the migration guide at #6 as a bare name. | Order matches by specificity (labels+paths > labels > paths > phase-only), then config order. |
| F6 | minor | A1 | No negation: "all stages except verify" means listing 6 stages; "non-UI conventions" is inexpressible for unlabeled tickets. | Document stages-only guides as the default idiom with an example; defer `except_`. |
| F7 | major | B6 | Disputed-finding line is a half-protocol: no dispatcher, model/effort, verdict format, or submit step. | Append "; submit its verdict via `adlc review` (withdraw with why, or repeat the ID)". |
| F8 | blocker | B2 | `findings[].stage` doesn't exist (stored finding: id/sev/axis/title/cite/impact/sha/status/round). | Drop `stage` from facts or record it at review time. |
| F9 | major | B1/B6 | Axis ∈ `review.axes` required, but axes appear nowhere in context (packet lacks them). Custom axes → guess → exit-2 loop. | Print axes in the verify packet (one line). |
| F10 | major | B5 | `x-*` is write-only: `get()`/`list()` shape unspecified, no read path. | Expose `ticket.x` record in get/list. |
| F11 | major | B7 | CI-wait recipe unnavigable: facts lack the PR number for `gh pr checks <n>`. | Add `pr` to facts (`openPr` already resolves it) or resolve via `gh pr list --head adlc/<key>`. |
| F12 | minor | A1/A3 | Name `all` reserved but no `--guide all` semantics. | Spec it or drop the reservation. |
| F13 | minor | A3 | `--guide` × `--card`/`--json`/awaiting-human interplay unspecified. | `--guide` bypasses integrity, wins over `--card`, `--json` wraps text in `data`. |
| F14 | minor | D | ~76 src is optimistic: --guide resolve/read/refusals ~18 + ctx at 3 sites ~10 + lines/cap/menu ~12 + schema ~20 + doctor/init ~10 → guides ~55–65, total ~85–95. | Re-estimate; pre-accept §F cuts (cutting B4 saves 6). |
| F15 | minor | A3/A5 | Permanent menu noise: every card lists all non-matches; `init` proposes ui guides in backend repos owning impeccable (never match). 16 guides ≈ 50 tok/card forever. | Cap menu names (8 + "+n more"). |
| F16 | minor | A3 | `npx skills add <s>` bare name often unresolvable (needs a source; cf. sdlc-loop §2.1). | NEXT `adlc doctor`, or store the source in the template. |
| F17 | minor | B6 | Gather prototype cite is ambiguous: a scratch path outside the worktree fails `validCite` (repo paths + http(s) only). | "Cite the repo path or URL under test, not the scratch path". |
| F18 | minor | B4 | Card-override stale risk; guides cover its purpose. | Agree with §F.1: cut (−6 src). |
| F19 | major | A2 | Labels/paths are OR-ed, so monorepo scoping is inexpressible: `{labels:[ui], paths:[apps/web/**]}` matches every ui ticket repo-wide and every web ticket regardless of label. | AND across present keys (OR only within a key). |

## Agent walkthroughs (4-guide config from §A7)

UI ticket @build. Honest: packet ~110 + 2 guide lines ~46 + menu ~18 + `--guide` outputs ~116 + impeccable SKILL 2.9k + one playbook ~2.5k + emil 6.8k ≈ **12.5k tok**. Disclosure cliff: a 23-tok pointer fires a 7k body with nothing between; file guides are likewise all-or-nothing (150-line warning, no cap). Lazy: ~174 tok, loads nothing, misses hierarchy/type rules, motion rules, login/flows doc — no signal anywhere. UI ticket @office-hours unlabeled: **zero** guide lines (F2). Backend t-13: packet + ~25 tok of menu naming guides it will never load — pure cost. Reviewer: sees guide lines only if the coordinator forwards them (F3); otherwise 0 tok of guidance at the gate that "judges against it".
Vs sdlc-loop `skill-routing.md`: phase×condition matrix naming exact playbooks, nested branches (TDD→codebase-design vocab), global conditions (diagnosing-bugs on unexpected failure), narrowest-match domain skills — at ~5k tok routing/overlays per phase plus whole SKILL.md files (~15–24k/phase). Guides win ~100× on menu cost and are data-swappable; lose playbook precision, semantic conditions, overlay adaptation. Vs super-board: ~15 skill IDs hard-coded across 4 files (registry, wave.js LANE table, decision-policy, run.md) + per-ticket `Skills:` override + exit-10 readiness halt. Guides win on single-file config; lose readiness gating (fail lazy at `--guide`, never at dispatch) and per-ticket override (labels only, need a ticket edit). Guides beat both on cost, not on routing expressiveness.

## Example `guides:` blocks

(a) Frontend-heavy product (per-stage split per F4):
```yaml
guides:
  ui-shape: { summary: "Plan UX intent first: run impeccable shape, record playbook", when: { labels: [ui], stages: [plan] }, skill: impeccable }
  ui-build: { summary: "Build UI with the recorded impeccable playbook + craft-floor", when: { labels: [ui], stages: [build] }, skill: impeccable }
  ui-motion: { summary: "Ask emil-design-eng a concrete motion/polish question", when: { labels: [ui], stages: [build] }, skill: emil-design-eng }
  ui-audit: { summary: "Critique finished UI: run impeccable audit, then polish", when: { labels: [ui], stages: [verify] }, skill: impeccable }
  ui-verify: { summary: "Test login, key flows, what correct looks like in this app", when: { labels: [ui], stages: [verify] }, file: docs/agents/ui-verify.md }
```
(b) Backend service with migrations:
```yaml
guides:
  migrations: { summary: "Migration rules: only the migrate check runs deploy; receipts", when: { paths: ["migrations/**"], stages: [plan, build, verify] }, file: docs/agents/migrations.md }
  api-conventions: { summary: "API shape, versioning and error envelope for this service", when: { paths: ["src/api/**"], stages: [plan, build] }, file: docs/agents/api.md }
  schema-review: { summary: "Schema change checklist for the reviewer", when: { paths: ["migrations/**"], stages: [verify], roles: [reviewer] }, file: docs/agents/schema-review.md }
```
(c) Monorepo (needs F19 AND-semantics to be sound):
```yaml
guides:
  web-ui: { summary: "Web app UI: impeccable build playbook for apps/web", when: { labels: [ui], paths: ["apps/web/**"], stages: [build] }, skill: impeccable }
  mobile-ui: { summary: "Mobile UI conventions for apps/mobile (no web patterns)", when: { labels: [ui], paths: ["apps/mobile/**"], stages: [build] }, file: docs/agents/mobile-ui.md }
  api-rules: { summary: "Service API conventions under services/", when: { paths: ["services/**"], stages: [plan, build] }, file: docs/agents/api.md }
  orchestrator-rules: { summary: "Dispatch rules: what may run in parallel, what waits", when: { roles: [orchestrator] }, file: docs/agents/orchestrator.md }
```
Friction: (1) `init` proposes skill-named guides with template `when` (no paths) — every repo hand-edits scoping, and backend repos get never-matching menu noise. (2) The 80-char summary must smuggle playbook + trigger + setup hints. (3) No shared `when` (YAML anchors work but are undocumented). (4) No match preview — must run `next --card` per stage to test. (5) F19/F6: no AND, no except. `init`'s proposal is a useful pointer for (a), noise for (b).

## Verdict

**Build after fixes.** Must-fix before build: F3, F8 (blockers) + F2, F4, F5, F9, F19 (small, shape the schema/matching). Should-fix in the same change: F1, F7, F10, F11. Minors can ride unless lines bind — then take §F cuts (F18, F14). With per-stage design guides + AND-matching + ranked caps, guides beat sdlc-loop and super-board on cost while closing the playbook gap; as written, the lazy agent ignores the menu and the honest agent gets the wrong slice of impeccable at the wrong stage.
