Resolve decisions with facts or human intent.

Read Brief, Evidence, Answers, the project glossary and ADR directory.
Invoke the packet slot; dispatch explorer at the packet model/effort rung.
xs/s: at most three questions. m/l: traverse the design tree.
Submit YAML with closed Decision lines:

```yaml
decisions: |
  D1 (fact) Q: Entry? A: CLI. by: agent cite: E1
  D2 (intent) Q: Offline? A: Yes. by: human cite: H1
```

Run `adlc advance <key> --input <file|->`.
Batch intent questions in reserved wait. Record terms in the glossary and lasting decisions as ADRs.
Stop on exit 4; follow exit 5 next.cmd; preserve commits on exit 7.
