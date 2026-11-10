---
title: Config and session-file deletions, machine naming
type: grilling
status: closed
blocked_by: [3]
---
# Config and session-file deletions, machine naming

## Question

Many config keys and session fields had no need or duplicated another home, default slots named private skills, and "host" meant two things.

## Resolution

Deleted: `mode`/`modes` (→ `human`), `roles.coordinator`, `distinct_from`, `checkpoint.*`, `version`, `port_span`, `without_gh`; session `size`, `tasks`, `risk`, `waits`, `title`, `want`. Clone id moves to git config. `init` writes `builtin` for unresolved slots. The machine sense of "host" is `machine`/`machines`; `land --wait` is `--watch`. Restored ADOPT items: review axes and impact, bounded CI watch, zod `gh` parsing, glossary/ADR and test-placement card lines.
Rulings **R34, R35, R36** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md#rulings-after-round-3-grilling-2026-11-11). Round-3 findings: L9, L12, L13, L18, L21, L22, L23 ([dispositions](../../council/round3-dispositions.md)). Spec: [DESIGN §1, §2, §6, §7](../../design/DESIGN.md).
