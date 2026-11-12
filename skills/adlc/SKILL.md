---
name: adlc
description: Drive an ADLC ticket or resume an ADLC session through its gated development loop.
---

Run `adlc next --json`. Choose a ready ticket if outside a session.
Outside a worktree you are the orchestrator: `adlc next --card --role orchestrator`; never edit product code, dispatch.
Run `adlc next <key> --card --json` (triage: the main checkout; later: its worktree).
`adlc ticket show <key> --json` reads the ticket body.
Keep one chat per session. Read the card and its context paths.
At each new stage or role rerun `adlc next <key> --card`; load each `>` guide with `adlc next <key> --guide <name>` before acting, and any other guide the work needs.
Dispatch an `adlc-<role>` agent with the packet's model, effort and slot.
A `builtin` slot means the card is the method.
Submit the card's YAML contract through `adlc advance <key> --input <file|->`.
Keep input files outside the worktree so proof runs on a clean tree.
Run only configured named checks through `adlc proof <key> [check…]`.
Follow `next.cmd` after every result until exit 4 or terminal state.

Use citations for factual answers. Batch intent questions into one
`adlc wait <key> --reason reserved -q "…" [-q "…"]`.
Commit each task group with plain git, then run proof on the clean tree.
Treat pre-commit checks as diagnostic; tick a task only after observing its proof.
Keep session writes in the CLI. Never edit `.adlc/sessions/**` or `adlc.yaml`.
Leave `approve`, `drop`, `take --steal` and destructive environment actions to humans.

On exit 2, use `problems[].fix` to correct the full input shape.
On exit 3, follow the exact repair command and retry the gate.
On exit 4, stop session work for the human.
On exit 5, follow `next.cmd`; never force a push or overwrite a claim.
On exit 7, preserve local commits and retry the unavailable dependency.
On exit 8, follow the allowed route printed by the CLI.
