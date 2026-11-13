Implement and prove each task group.

Read Brief, Decisions, tasks, scope and configured checks.
Invoke the packet slot; dispatch builder at the packet model/effort rung.
Use the size budget. Invoke debug after repeated reds.
Flip committed task boxes while preserving task text:

```text
- [x] T1 Add greeting [AC1] (check: unit)
adlc advance <key> --commit --prove
```

Run `adlc env up <key>` when NEXT names it and before `env: ready` checks; never edit `.adlc.env`.
Use `adlc proof <key> unit` for an individual check; `advance --commit --prove` publishes scoped work, records checks and advances.
Place tests at the lowest level proving each AC: unit, integration, then e2e.
Per-task proofs before a commit are diagnostic. Batch intent questions with reserved wait.
Before each checkpoint, inspect the diff for scope and secrets; run the narrowest relevant check.
Stop on exit 4; follow exit 5 next.cmd; preserve commits on exit 7.
