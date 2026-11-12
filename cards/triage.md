Clarify and size the ticket before starting.

Read the ticket (`adlc ticket show <key> --json`), related tickets and live sessions.
Invoke triage slot; dispatch explorer at the configured model/effort rung.
Choose xs/s/m/l for the smallest useful outcome.
Set priority P0–P3, files globs, blockers and non-empty Verification criteria.
Mark migrations, dependency upgrades and large refactors solo; a human clears needs-review.
Output ticket edits only:

```text
adlc ticket edit <key> --size xs --files "src/**" --label solo
adlc status --ready
adlc start <key>
```

Submit with ticket edit; this advisory step has no session gate.
Batch human intent questions before start.
Stop on exit 4; follow exit 5 next.cmd; preserve commits on exit 7.
