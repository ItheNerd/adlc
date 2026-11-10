Clarify and size the ticket before starting.

Read the ticket, related tickets and live sessions.
Invoke triage slot; dispatch explorer at the configured model/effort rung.
Choose xs/s/m/l for the smallest useful outcome.
Output ticket edits only:

```text
adlc ticket edit <key> --size xs
adlc status --ready
adlc start <key>
```

Submit with ticket edit; this advisory step has no session gate.
Batch human intent questions before start.
Stop on exit 4; follow exit 5 next.cmd; preserve commits on exit 7.
