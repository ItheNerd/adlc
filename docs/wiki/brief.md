# Brief: the ADLC software factory

Recorded 2026-11-11 from the owner's request. This is the destination every agent orients to.

## Goal

Build the ultimate SDLC-loop software factory in this repo (`adlc`): better than the sum of
[super-board](../research/super-board.md), [symphony-forge](../research/symphony-forge.md) and the owner's
own [sdlc-loop skill](../research/sdlc-loop.md). Tooling landscape: [landscape.md](../research/landscape.md).

## Requirements (owner's words, condensed)

1. **Supercharge agentic engineering**: objective guards, gates and workflows wherever possible, so agents
   (heavy use of subagents and workflows) do not hallucinate or build the unintended.
2. **Mandatory stages**: office hours, grilling, information gathering.
3. **Session** = one ticket/task picked up, through its complete SDLC lifecycle loop. Support **many
   sessions and tickets at once** (today's sdlc-loop handles one).
4. **Checkpoints, recording, remote-repo sync** at important checkpoints and handoffs. One session may be
   split across machines (implement on one, final test on another).
5. **Parallel dev environments**: an option to spin one up per ticket/session, including on a remote
   machine that starts a subagent.
6. **Extensible; do not reinvent** what exists (super-board follows this too).
7. **Triage** of tickets and sessions; in-session loop progress; **subloops** like sdlc-loop's.
8. **Better, context-appropriate testing and verification.**
9. **Best features of both references**, minus symphony-forge's deep technology/architecture opinions.
   A software factory, not a template generator.
10. **Lean** (`/ponytail ultra`): least code, least text, without losing function. Clean code,
    self-documenting markdown, proper scaffolding and folder structure.
11. **Formats**: markdown preferred (owner uses OpenSpec and its CLI inside the loop). JSON only if
    required, and then consider TOON.
12. **Structured tool calling**: well-documented CLI commands for agents and humans.
13. **Swappable skills**: replacing one skill with another is easy, via one TOML or YAML config that
    governs the whole thing: allowed subagent models, features, behaviors.
14. **Onboarding** as good as the references'.
15. **The repo develops itself properly** (tests, lint, CI, release, contributor docs).
16. **Stack preference**: TypeScript, Node, Vite+ — unless there is a strong reason otherwise.
17. **Base requirement** (added 2026-11-11): meets the Agent-Architects software-factory breakdown as the base
    requirement: every factory capability B1–B32 in the [baseline note](../research/software-factory-baseline.md);
    its technology opinions (B33–B37) are left out. Rulings R37–R49.

18. **Progressive disclosure** (added 2026-11-11): hold several rule sets, guide the agent to load only what
    is required, and show the other options by name without their detail; design skills such as
    `impeccable` and `emil-design-eng` usable for UI work. Ruling R57 in
    [build rulings](decisions/2026-11-11-build-rulings.md).

## Council

Sol (`gpt-6.1-sol`, high), Opus 5.5 (medium), Spark (`muse-spark-1.3`, max). Fable directs and decides.
