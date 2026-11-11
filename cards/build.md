Implement and prove each task group.

Read Brief, Decisions, tasks, scope and configured checks.
Invoke the packet slot; dispatch builder at the packet model/effort rung.
Use the size budget. Invoke debug after repeated reds.
Flip committed task boxes while preserving task text:

```text
- [x] T1 Add greeting [AC1] (check: unit)
git commit -am "Implement greeting"
adlc proof <key> unit
```

Run `adlc env up <key>` before checks marked `env: ready`; it writes `.adlc.env` (ports, Compose name).
Run `adlc advance <key>` after clean, published work and passing proofs.
Place tests at the lowest level proving each AC: unit, integration, then e2e.
Per-task proofs before a commit are diagnostic. Batch intent questions with reserved wait.
Stop on exit 4; follow exit 5 next.cmd; preserve commits on exit 7.
