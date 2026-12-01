# Phase 5 — Consolidate

Use the same consolidation sequence at a milestone or main-loop boundary:

1. Confirm the applicable verification gate: focused milestone acceptance for a
   milestone, or the clean full Phase 4 result for the session.
2. For a bound active change, sync its accepted deltas to `openspec/specs/`,
   validate the main specs with a spec-scoped command, then archive it. Pass the
   exact active `changeId`; after archive, retain its ID only as historical text
   and set the bound `changeId` to `none`. Use main specs and never reopen or
   inspect the archived change. With no active change, validate only main specs
   without searching the archive.
3. Close or update the primary issue, record deferrals with
   owner/reason/trigger, and update PLAN only after the evidence contract passes.
4. Apply the mode and stop condition. A direct or subloop milestone returns to
   main Phase 3 for the next dependency-ready same-root milestone; main Phase 5
   completes the session. A different root requires user direction.
5. Report a main phase change through [reporting.md](reporting.md); report a
   milestone boundary in chat and the primary issue. Complete the mandatory
   checkpoint from `SKILL.md` as the last tracked write before advancing.

**Gate:** main specs contain only accepted behavior; every applicable active
change is archived; records are evidence-backed; the milestone or session is
complete; next item, blocker, or stop is unambiguous; its checkpoint is pushed.
