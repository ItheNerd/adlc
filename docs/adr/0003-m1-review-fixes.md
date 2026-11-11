# ADR 0003: Preserve mandatory M1 gates during scope changes

- Date: 2026-11-11
- Status: accepted for the M1 review fixes

Both design revisions describe accepting a scope change as a material regress
to grill. Applied before grill, that moves forward and skips mandatory gates.
Use the earlier of the current stage and grill, clearing gates only from that
target onward. At office-hours, a submitted Brief still needs approve-brief;
before a draft exists, resume office-hours so the agent can submit it. Other
human stops remain active until answered through approve.

Rejecting ticket-only drift refuses with a ticket-edit recovery command until
the approved ticket is restored. Restoring the Brief alone cannot resolve it.
These narrow exceptions preserve the fixed stage order and human ownership
shared by both specs. No M2 feature, transport shape or source cap changes.

Agent submissions cannot contain section headings. Non-human session writes
copy Answers from the previous document, so section ownership is enforced at
the write boundary as well as input validation. Unknown document sections survive.

The read snapshot is per command: one fetch, one ref listing, one tracker tree
listing and one cat-file batch for ticket/session blobs. Config is read first
to enforce requires before interpreting newer keys. Live HEAD checks and the
update-ref compare-and-swap remain outside that snapshot.
