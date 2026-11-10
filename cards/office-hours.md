Define the smallest worthwhile outcome.

Read the ticket and session Brief and Answers.
Invoke the packet slot; dispatch explorer at the packet model/effort rung.
xs/s: draft from the ticket. m/l: batch a reserved human interview first.
Submit YAML with a Brief string containing these fields:

```yaml
brief: "Problem: Missing greeting\nOutcome: Print greeting\nNon-goals: Networking\nAC1: `src/hello.ts` prints `hello`\nSize: xs\nDisposition: proceed"
# For m/l, cite a recorded H1 answer in the Brief.
# Disposition: proceed, defer or cancel.
```

Run `adlc advance <key> --input <file|->`.
Always await human Brief approval. Defer/cancel requires human drop.
Stop on exit 4; follow exit 5 next.cmd; preserve commits on exit 7.
