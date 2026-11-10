---
title: "Wayfinder map: the ADLC software factory design"
label: wayfinder:map
tracker: local-markdown
---
# Wayfinder map: the ADLC software factory design

> **Synthetic session.** This map was recorded after the fact, on 2026-11-11, at the owner's instruction. In the
> grilling tickets the three-model council (Sol, Opus 5.5, Spark) stood in for the human, and Fable, the director,
> decided. The tickets record those decisions; no live human grilling took place.

## Destination

A single buildable specification, [DESIGN.md](../design/DESIGN.md), that an implementer can build from without
re-reading the council: storage, the claim protocol, the lifecycle, the CLI, config, agent surface, and the build plan.

## Notes

- Domain: an SDLC-loop software factory (TypeScript CLI + one skill) for agentic engineering. Goal and 16 requirements:
  [brief](../wiki/brief.md).
- Binding source: [director rulings R1–R24](../wiki/decisions/2026-11-11-director-rulings.md). Detail and attacks:
  [docs/council/](../council/). Tool facts: [landscape](../research/landscape.md).
- Skills to consult: `grilling`, `domain-modeling`, `writing-for-agents`, `ponytail`.
- Standing preference: lean (`/ponytail ultra`); markdown over JSON; never reinvent what a host or tool already does.
- Tracker: local markdown. Tickets are `tickets/NN-<slug>.md` with `type:`, `status:` and `blocked_by:` in frontmatter.
- **Round-3 grilling, 2026-11-11.** Sol (protocol), Spark (gate cheating) and Opus (lean audit) attacked DESIGN.md: 60
  findings (8 blockers). The director ruled R25–R36 ([rulings](../wiki/decisions/2026-11-11-director-rulings.md#rulings-after-round-3-grilling-2026-11-11));
  outcomes per finding in [round3-dispositions](../council/round3-dispositions.md) (49 fixed, 10 deleted mechanisms,
  1 known limit, 0 rejected). Tickets 19–30 record the decisions that changed. DESIGN now has 19 commands and a
  3,700-line runtime estimate.

## Decisions so far

- [Fork a reference or build from scratch](tickets/01-fork-or-scratch.md): scratch build; port ideas, not code (R1).
- [Stack, toolchain and runtime dependencies](tickets/02-stack-and-dependencies.md): TS/ESM, Node ≥24, Vite+ pinned with an M0 spike; `yaml`, `zod`, `cross-spawn` bundled (R2, R3).
- [Record format and the one config file](tickets/03-record-format-and-config.md): markdown + YAML frontmatter; one zod-validated `adlc.yaml`; no JSONL, no TOON (R4, R5).
- [Where session state lives](tickets/04-session-state-location.md): one CLI-written file on the session branch `adlc/<key>` (R6).
- [Claim, fencing, handoff and take protocol](tickets/05-claim-and-fencing.md): branch creation is the claim; epoch on every commit; no TTL; `--steal` is human-only (R7).
- [Session identity across machines, and splitting](tickets/06-session-identity-and-split.md): one session per ticket for life; `split` makes tracker child tickets (R8).
- [Ticket tracker adapters for v1](tickets/07-tracker-adapters.md): `markdown` on an `adlc/tickets` branch and `github`; done is derived (R9).
- [Stage order and what is configurable](tickets/08-lifecycle-stages.md): fixed seven stages, depth scales, nothing skipped; slots and gates configurable (R10, R11).
- [Run model: invoked CLI or agent runner](tickets/09-run-model.md): invoked `next`/`advance`; hosts run agents (R12).
- [Proof recording and verification selection](tickets/10-proof-and-verification.md): named argv checks only; path rules ∪ plan checks, fallback full; CI on exact head is the witness (R13).
- [Review bar and repair rounds](tickets/11-review-bar.md): blocker/major block; two rounds, then stuck (R14).
- [Human approval and intent drift](tickets/12-approval-and-brief-hash.md): Brief hashed at approval; drift stops the session; agents cannot approve (R15).
- [Merge and land](tickets/13-merge-and-land.md): PR, exact-head CI, `--match-head-commit`, human merge by default, host merge queue (R16).
- [OpenSpec boundary and swappable skill slots](tickets/14-openspec-and-slots.md): pinned OpenSpec CLI; one-line slot swaps checked by output contract (R17, R18).
- [Hosts and the agent surface](tickets/15-hosts-and-agent-surface.md): Claude Code first; Codex gets AGENTS.md + skill until a conformance run (R19).
- [Parallel environments and remote machines](tickets/16-environments-and-remote.md): outside worktree, three argv hooks, bind-checked ports, ssh take + spawn (R20).
- [Subloops, corrections and evidence-only tickets](tickets/17-subloops-and-evidence-tickets.md): narrow/material regress; tasks in the plan artifact; evidence tickets need no PR (R21, R22).
- [Metrics and size budgets](tickets/18-metrics-and-budgets.md): metrics from gate timestamps; ≤4,000 src, ≤900 prose, tested (R23, R24).
- [Land writes nothing once a PR exists](tickets/19-no-writes-after-pr.md): `pr` field deleted; PR and merge wait read from `gh`; integrate before the final verify (R26).
- [Guarding human-only commands](tickets/20-human-only-guard.md): no TTY rule; session-wide `ADLC_AGENT=1` + deny hook, a listed limit (R27).
- [Hooks call adlc from PATH with a pinned version](tickets/21-adlc-on-path-and-version-pin.md): exact `requires`, `|| exit 2` fails closed (R28).
- [One write primitive and who may write](tickets/22-plumbing-writes.md): temp-index commits; holder vs push-first writes; no tickets worktree; pid-only lock eviction (R25, R34).
- [Environments never destroy data](tickets/23-environment-data-safety.md): `env down` = stop hook; removal only with disposable files (R29).
- [What a proof is bound to](tickets/24-proof-binding.md): clean tree, same HEAD before and after; machine + platform (R30).
- [Repair rounds cannot be reset](tickets/25-monotonic-repair-rounds.md): monotonic `rounds.repair` and `rounds.plan` (R32).
- [Checks run as proof and in CI, not at commit time](tickets/26-no-owned-scanner.md): no owned scanner, no git hooks, no `checkpoint` command (R33).
- [Closing gate cheats with small predicates](tickets/27-gate-predicates.md): non-empty diff, literal scope, frozen tasks, size budget, attested review (R25, R31).
- [Triage, ranking and one chat per worktree](tickets/28-triage-and-chat-binding.md): builtin triage card, ranking, key from cwd, 19 commands (R34, R36).
- [Config and session-file deletions, machine naming](tickets/29-config-and-naming.md): fewer keys and fields, `machine`, restored ADOPT items (R34–R36).
- [Branch retention, live sessions and idempotent split](tickets/30-branch-retention-and-split.md): branches kept, derived live count, tracker-only split (R34).

## Not yet specified

- **M0 spike outcomes.** Whether `vp pack` yields a working Windows bin; whether `--force-with-lease=<ref>:` (expected
  absent) is enforced by GitHub; that `gh pr merge --match-head-commit` and `gh pr checks --required` behave as the
  design assumes; the real `openspec validate/status --json` shapes; whether Claude's PreToolUse payload carries
  `agent_type` inside subagents (review attestation depends on it); that `adlc hook … || exit 2` blocks when the binary
  is missing, on Windows too; the PowerShell tool's hook payload. Each failure reopens a narrow part of DESIGN.
- **Codex conformance.** Which hook events and payloads Codex really delivers, how to set `ADLC_AGENT` there, and
  when `features.codex_hooks` may default on.
- **Size budget numbers.** The per-size file/line limits (xs 3/150 … m 30/2,000) are first guesses; tune from metrics.
- **GitHub tracker dependencies.** Native `gh` blocked-by relations versus the `blocked-by:` body convention, once the
  introducing `gh` version is known.
- **Config schema migration.** How an `adlc.yaml` written for one major version is upgraded; deferred until a breaking
  change exists.
- **Card wording.** The regression scenarios that prove cards steer agents well; written with M1–M3.
- **Measured costs.** Token and wall-time numbers per size, to decide whether any budget beyond R24 is worth enforcing.
- **Remote non-POSIX hosts.** Whether Windows remote machines are needed at all.

## Out of scope

Cut from v1 by the [director rulings](../wiki/decisions/2026-11-11-director-rulings.md) (ponytail): agent runner and
job records; daemon or watcher; custom merge lock; TTL leases; machine-wide slot and port registry; Gain/Work/Harm
scoring; JSONL ledgers; TOON; SQLite; workflow DAG; Linear adapter; GitHub Projects board; HTML reports; token budgets;
cloud provisioning; signature and repair subsystem; cross-session path-overlap admission (triage warns only). Added
after round 3 (R33, R34): git hooks and nonce; an owned secret scanner and size cap; the `checkpoint` command; the
tickets worktree; `mode`/`modes`; `features.{worktrees,envs,remote}`; runtime reviewer-model comparison; the TTY rule.
