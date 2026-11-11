---
title: Edit-time feedback and protected paths
type: grilling
status: closed
blocked_by: [15, 21, 31]
---
# Edit-time feedback and protected paths

## Question

Hooks only guarded adlc's own files; nothing ran lint or tests per edit, and projects could not protect paths (B18, B19, B20).

## Resolution

`protect.paths` is denied to agent edits by PreToolUse, with a CI backstop (a PR touching them needs the `adlc-protected` label). `verify.on_edit` runs per edited file from PostToolUse and returns failures with exit 2; never proof rows. The AGENTS block is generated from config and lists each check's command and how to run the app.
Rulings **R45** in [director rulings](../../wiki/decisions/2026-11-11-director-rulings.md#rulings-after-the-baseline-reference-round-4). Votes: [Sol](../../council/round4-sol.md), [Opus](../../council/round4-opus.md), [Spark](../../council/round4-spark.md); [dispositions](../../council/round4-dispositions.md). Spec: DESIGN.next §6, §7 hooks and artifacts, §9 CI ([DESIGN.next.md](../../design/DESIGN.next.md)).
