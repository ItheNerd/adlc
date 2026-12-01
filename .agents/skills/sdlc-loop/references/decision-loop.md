# Material Decision Routing

After repository evidence is exhausted, keep delegated technical choices with
the coordinator. Only during the session's initial main-loop Phase 0 and Phase
1, or a bounded Phase 0 adoption missing mandatory orientation proof, ask
focused human questions when the conversation is the cheapest decisive
evidence. The initial or adoption Phase 0 always runs the mandatory orientation
grilling defined by [orient.md](orient.md); other questions remain
evidence-driven. Load
[`grill-with-docs`](../../grill-with-docs/SKILL.md) only when resolving that
choice requires its documented design-tree discussion.

After the main Phase 1 handoff, apply autonomous deliberation to every in-scope
direct or dependency choice, including grilling, confirmation, prototype
reaction, and Wayfinder:

1. Give one agent the evidence and questioner role: state the smallest decision,
   why it matters, and recommendation-ordered options.
2. Give a different agent or subagent the answerer role with the same sources;
   require an evidence-cited recommendation.
3. For Wayfinder or grilling, give a third agent the challenger role. It returns
   `pass` or one evidence-backed objection against VISION, PLAN, repository
   evidence, or approved constraints.
4. On `pass`, the coordinator adopts and records the answer. On objection,
   dispatch one final independent answerer with that objection, then adopt the
   authority-compatible answer with the strongest evidence; break a tie toward
   the simplest reversible option and record the assumption. If none is
   compatible, enter the correction or vision-breach rule. Disagreement alone
   never pauses the loop. Continue without a confirmation pause.

This SDLC overlay supersedes a selected dependency's ordinary HITL, grilling,
or reaction requirement for a delegated choice, including a Wayfinder ticket
labelled HITL. Its recorded agent answer satisfies and replaces the dependency's
live-human confirmation and completion gate. Preserve permissions and apply
`SKILL.md`'s human-only test; only a passing condition may await the human.
Size or uncertainty alone never passes that test. A transformational decision
passes only when it meets the test's difficult-to-reverse, system-wide bound;
otherwise split the fog into tickets and add independent answerers or
challengers.

Initialize and reuse one [Wayfinder](../../wayfinder/SKILL.md) map in every SDLC
session through [orient.md](orient.md). Its required Phase 0 orientation tickets
are the minimum proof, not map expansion. After they resolve, expand the map
with dependent decision tickets only when all three are true:

1. A material decision remains unresolved after evidence is exhausted.
2. Different answers change product behavior, scope, ownership, architecture,
   or milestone boundaries.
3. The fog exceeds one agent session and needs a shared map of multiple
   dependent decision tickets.

If only the first two hold, resolve the choice directly without expanding the
map. Ordinary defects, missing tests, documentation or evidence corrections,
routine regressions, evidence-settleable reviewer disagreements, and authorized
technical choices do not create additional Wayfinder tickets.

## Wayfinder branch

Read Wayfinder and its [dependency overlay](dependency-overlays.md). Reuse the
bound SDLC root and mandatory map; let each ticket type select supporting skills
through [skill-routing.md](skill-routing.md). Preserve Wayfinder's map, claim,
frontier, ticket, resolution, and one-ticket-per-work-through-session gates.
Apply autonomous deliberation to every delegated ticket after the main Phase 1
handoff regardless of its HITL label.
After one ticket resolves, integrate it, claim the next frontier, and invoke
another Wayfinder session inside the same SDLC run; ticket completion does not
stop the SDLC loop.

The child ticket owns its exact answer. The milestone issue records its link,
adopted effect, and transition. A ticket stays open for a human only when the
human-only test passes; all other questions are answered and closed through the
agent roles above.

**Gate:** every material decision required by the current proposal or design is
resolved or explicitly out of scope. Return adopted constraints and proof to
the owning phase without implementing the destination.
