Turn actionable source items into reviewable tickets, once per source.

Read intake.sources hints and existing tickets through status; use the host's MCP, gh or files.
Invoke the configured intake slot; dispatch explorer at rung zero.
Keep each ticket the smallest useful change; noise produces no ticket.
Use this exact body skeleton, one list item per criterion:

```markdown
## Problem

## Outcome

## Out of scope

## Verification
```

```text
adlc ticket new "<title>" --source "<url>" --label needs-review --body -
adlc ticket edit <existing-key> --add-source "<other-url>"
adlc status --ready
```

Submit only through ticket commands. A new ticket with `--source` is always `needs-review`. Exact source matches return the existing key without writing.
Merge other sources into an existing ticket with add-source; do not rewrite its intent.
The host schedules this one-shot card; there is no cursor or daemon.
A human clears needs-review and answers intent questions; never clear it as an agent.
Stop on exit 4; follow exit 5 next.cmd; preserve requests and retry on exit 7.
