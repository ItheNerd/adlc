# ADR 0002: M1 input and milestone boundaries

- Date: 2026-11-11
- Status: accepted for M1
- Scope: local loop through build; no M2+ command implementation

The design names stage outputs but does not prescribe the transport shape of
`advance --input`. Accept strict YAML/JSON objects `{brief: string}`,
`{evidence: string}`, `{decisions: string}`, `{scope: string[]}` for office-hours,
gather, grill and plan. The strings contain the documented section syntax;
the CLI writes section headings. Build accepts no stage output. Cards show
examples; invalid input returns the complete expected example in `problems.fix`.
This keeps one validated input shape per stage without a second document schema.

Version mismatch prints `npm i -g adlc-loop@<requires>`, using the actual package
name chosen in ADR 0001; `adlc` remains the binary. Printing the design's example
`npm i -g adlc@<requires>` would install the unrelated occupied npm package.

Before a size is assigned, ticket `size` is null. Before approval, session
`brief_hash` is null; before review, `review` is null. The design's sample shows
these only after population. Explicit nulls preserve strict frontmatter validation.

M1 advances a successful build to verify but implements no verify exit, review,
land or drop. An m/l plan refuses until M3 can provide the required independent
cold read. A defer/cancel Brief remains waiting for the later human drop command.
Silently accepting either would bypass a mandatory judgement. M1 start prints
the worktree plus `adlc next --card`; automatic host launch belongs to the host
milestone. Status reports local state and preflight warnings; cross-session
ranking, metrics and remote throughput remain in their assigned milestones.

The shared exclusive lock lives in git.ts so tracker and session writes can
share it while preserving the import layers; a tracker-to-session import would
violate their same-layer boundary. Git write plumbing, trailers and index
isolation are unchanged. Multi-clone retry/convergence protocols remain M2 work.

Scope-change acceptance copies a changed ticket kind only on explicit human
approval; a kind edit first stops the session like every other revision drift.
Evidence contradictory to the Brief prints a material-regress command, including
the required reason, rather than silently rewriting the Brief.
