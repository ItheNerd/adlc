Define the smallest worthwhile outcome.

Read the ticket and session Brief and Answers.
Seed ACs one-to-one from ticket Verification; refine each criterion, never silently drop one.
A `ui` label or each `GUI check:` line in ticket Verification becomes a `[ui]` AC.
Invoke the packet slot; dispatch explorer at the packet model/effort rung.
xs/s: draft from the ticket. m/l: batch a reserved human interview first.
Submit YAML with a Brief string containing these fields:

```yaml
brief: |
  Problem: Missing greeting
  Outcome: Print greeting
  Non-goals: Networking
  AC1: `src/hello.ts` prints `hello`
  Size: xs
  Disposition: proceed
  # Optional Measure: metric / baseline / target / check-back date
  # Mark user-interface criteria AC1: [ui] Given ... When ... Then ...
# For m/l, cite a recorded H1 answer in the Brief.
# Disposition: proceed, defer or cancel.
```

Run `adlc advance <key> --input <file|->`.
Always await human Brief approval. Defer/cancel requires human drop.
Stop on exit 4; follow exit 5 next.cmd; preserve commits on exit 7.
