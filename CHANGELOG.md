# Changelog

## 0.1.0 (unreleased)

The first release of `adlc`, published on npm as `adlc-loop` (the name `adlc` is taken).

R78 checks whole cited test titles against the same `npm test` run's JSON report and rejects
skipped, conditional and assertion-free evidence. B18's generated check commands are tested.
Baseline limits remain explicit: scheduled intake and cursors are recipes (B1/B45); choosing
appropriate tests, observing the GUI and promoting recurring friction remain agent judgements
(B22/B23/B29). Secret scanning and preview deployment are configured seams (B26/B28), not
shipped services. Brief #8 remains judgement; #9 uses the reference re-audit in
`docs/benchmark/RECONCILE-6.md`; #17 retains these baseline limits (R59/R78).

Parity pass (R64–R66, ADR 0032): batched `advance --input`, `advance --prove`, `ticket new --start`,
`land --rm`, escaped offline `status --html`, usage-gate pause/reset protocol and `env.required` doctor probes.
Tested examples provide wave dispatch, usage snapshots, browser evidence/comparison, latency and exact payback.
Cards restore plain-language questions, challengers, decision roles and checkpoint diff inspection; literal
shell accident guards cover destructive deletion, reset/clean, terraform destroy and kubectl delete.
Signed approvals remain unchanged. Core ceiling is 5,350; module caps follow measured rounded sizes.

What ships:

- **Commands (20):** `init`, `doctor`, `ticket`, `status`, `next`, `start`, `take`, `handoff`,
  `advance`, `regress`, `proof`, `review`, `wait`, `approve`, `drop`, `split`, `env`, `land`,
  `hook`, `update`. `adlc <command> --help` prints each one's flags, exit codes and an example.
- **Stages:** office-hours → gather → grill → plan → build → verify → land, with deterministic
  gates, independent review and human stops; evidence tickets end with a `## Result`.
- **One config, `adlc.yaml`:** `tracker`, `slots`, `intake`, `protect` (paths, main checkout,
  commands), `plan`, `review.axes`, `guides`, `roles`, `human`, `risk`, `rounds`, `concurrency`,
  `env` (root, include, disposable, create/ready/stop hooks), `machines`, `verify` (checks,
  profiles, rules, fallback, `on_edit`), `land`.
- **Extension points:** skill slots, guides, checks and profiles, env hooks, `plan.validate`,
  `land.archive`, `concurrency.gate`, machine agents (all data); tracker adapters (one file plus
  one registration line); `x-*` config keys; raw session facts from `status --metrics --json`.
- **Parallel work:** one worktree per session, admission by file and risk overlap, claim epochs
  with `handoff`/`take`, port blocks reserved per worktree, a readiness receipt that checks
  needing the environment require.
- **Host files:** the `adlc` skill and stage cards, Claude Code hooks and agents, the `AGENTS.md`
  block for Codex, a git pre-commit fallback, the CI witness workflow.

Not verified: Linux, macOS, Node 24, live Claude Code hooks and subagents, Codex, live GitHub
landing (pull requests, branch protection, hosted CI), a real remote machine over ssh, and the npm
publish. Verified on Windows 11 with Node 26 against local bare origins and stubbed `gh`, `ssh`,
`claude` and `openspec`.
