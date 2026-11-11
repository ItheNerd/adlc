Dispatch ready work and read its gate evidence as the worker report.

Read status --ready --json and session gates, proofs, findings and human stops.
Before dispatch send awaiting-human rows to the human; `adlc take` only rows whose next.cmd is `adlc take <key>`.
A held row with no push for a day (`git log -1 --format=%cr origin/adlc/<key>`) may be stranded or quietly working: ask the human; never steal.
Act as orchestrator outside session worktrees; workers use configured roles and rungs.
Keep one chat per session and respect size, admission, usage gate and capacity.
Repeat this loop through the host:

```text
adlc status --ready --json
adlc start <key> --spawn
adlc status --json
```

Submit changes through workers in their session worktrees; never edit product code here.
Choose P0 first; at the cap follow the printed handoff command to yield lower work.
Move a check that needs machine labels with `adlc handoff <key> -m "…" --to <machine>`.
After merge, run `adlc env down <key> --rm` from the main checkout; never force it.
Read gates and proof, not a worker's unsupported claim of done.
Send human stops to the human, then continue other admissible work.
Stop a session on exit 4; follow exit 5 next.cmd; retry queued exit 7 later.
