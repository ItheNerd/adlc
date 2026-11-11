# ADR 0008: Safe sync, recovery and admission

Numbered 0008 on 2026-11-11: it was merged as a second 0005 alongside `0005-fast-suite-and-guardrails.md`.

The M2 protocol review (`docs/reviews/m2-opus.md`, F1–F6) reproduced data-loss
exposure and admission deadlocks; Spark F1 also reproduced corrupt-ticket poisoning.

Incoming commits update a clean checked-out worktree with `merge --ff-only`.
A dirty worktree refuses before moving its branch. Updating only the session
file after moving the branch could stage the reversal of incoming product work.

Recovery: `adlc take t-12` parks divergent committed work at
`refs/adlc-stale/t-12/<epoch>`, then attaches the clean worktree to the accepted
remote claim. It needs no `--steal` when the holder is this clone or null.
Inspect saved work with `git log -p refs/adlc-stale/t-12/1`; cherry-pick selected
product commits after taking the claim. Preserve uncommitted edits first.
Another active holder must hand off; only a human can choose to steal.
A start interrupted after publication points to `adlc take <key>` to attach.

Live means held, neither dropped nor done, and absent from the default branch's
session files. Start and status use the same predicate. A released-session take
re-checks cap and admission before claiming; refusal points to the
ready queue, never a release-and-reclaim bypass. Concurrent clones still have
the documented check-then-push limit.

Admission ignores the incoming ticket's ancestor chain: split atomically adds
the children as blockers of their parent, so the parent cannot advance while
children work. Siblings still conflict and must narrow their files or run in
sequence. Split children inherit files and labels but not source dedupe links.
Humans may split from another clone without taking the parent's claim.

Aggregate ticket reads isolate each corrupt record as an invalid status row.
Keyed access refuses with the ticket's repair command. Mutation preserves corrupt
files and reserves their key numbers rather than overwriting them.

These are deliberate amendments to DESIGN §3. Per the director's instruction,
the design author will sync DESIGN separately; this pass does not edit it.
