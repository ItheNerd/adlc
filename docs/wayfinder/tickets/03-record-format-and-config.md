---
title: Record format and the one config file
type: grilling
status: closed
---
# Record format and the one config file

## Question

What format do durable records and configuration use: markdown, JSON/JSONL, TOON, YAML or TOML?

## Resolution

Records are markdown with strict YAML frontmatter; no JSON/JSONL state and no TOON (payloads are small and
non-uniform). Configuration is one `adlc.yaml`, zod-validated, with JSON Schema emitted for editors.
Rulings **R4, R5** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md). Council: [Spark r2 §4 defends JSONL](../../council/round2-spark.md) (overruled),
[Opus r2 K3](../../council/round2-opus.md). Spec: [DESIGN §2, §6](../../design/DESIGN.md).
