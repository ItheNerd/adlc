Define the smallest worthwhile outcome.

Read the ticket and session Brief and Answers.
The packet lists the ticket criteria as `criterion V<n>`. Every AC cites the ids it covers
(`AC1: [V1, V2] …`); every criterion is cited, or dropped by a line `Dropped: V<n> H<n>` naming a
recorded human answer (ask with `adlc wait`). An uncited criterion refuses the Brief.
A `ui` label or each `GUI check:` line in ticket Verification becomes a `[ui]` AC.
Invoke the packet slot; dispatch explorer at the packet model/effort rung.
xs/s: draft from the ticket. m/l: batch a reserved human interview first.
Submit YAML with a Brief string containing these fields:

```yaml
brief: |
  Problem: Missing greeting
  Outcome: Print greeting
  Non-goals: Networking
  AC1: [V1] `src/hello.ts` prints `hello`
  Size: xs
  Disposition: proceed
  # Optional Measure: metric / baseline / target / check-back date
  # Mark user-interface criteria AC1: [ui] Given ... When ... Then ...
# For m/l, cite a recorded H1 answer in the Brief.
# Disposition: proceed, defer or cancel.
```

Run `adlc advance <key> --input <file|->`.
Always await human Brief approval. Defer/cancel requires human drop.
Use everyday words, one small question at a time, with the recommended option first.
Stop on exit 4; follow exit 5 next.cmd; preserve commits on exit 7.
