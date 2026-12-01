# Autonomous Goal Handoff

Use this branch after the main-loop Phase 1 passes and before autonomous Phase
2. It governs the rest of the main loop and every selected subloop; a subloop
never repeats it.

1. Reconcile the bound worktree, branch, VISION, PLAN, map, primary issue,
   OpenSpec change, fixed point, verification ledger, approvals, and access.
2. Apply `SKILL.md`'s human-only test. Dependency HITL alone does not pass.
   Record any passing condition, continue other work, and wait only at its
   boundary. Otherwise announce: orientation and planning are complete, and
   Phase 2 can run autonomously. This announcement does not ask for approval.
3. A subagent or parallel worker tells the coordinator to complete this handoff,
   including goal activation or self-prompting in Autonomous mode, then returns.
   Only the coordinator writes `execution/GOAL.md` or activates the goal.
4. The coordinator records the selected mode in the primary issue. In Guided or
   Pairing mode, fill the template, show it without saving, and wait.
5. In Autonomous mode, the coordinator:
   - keeps `state: running` and records the handoff time with Phase 2 next;
   - fills [`templates/GOAL.md`](../templates/GOAL.md) and saves the exact prompt
     as `execution/GOAL.md` beside VISION and PLAN, under 150 lines;
   - keeps the active goal only when its full prompt matches `execution/GOAL.md`;
     otherwise starts native goal mode with the full file. If native goal mode is
     unavailable, it sends the full file to itself as the next prompt;
   - records the activation method and result in the primary issue, then continues.

The prompt holds one objective, one stopping condition, authority links, and
only session-specific preferences, proof, and pause conditions. It does not
repeat the SDLC process.

**Gate:** the primary issue records the mode. In Autonomous mode, the template-
based `execution/GOAL.md` names completion proof and is active on the
coordinator. In Guided or Pairing mode, the prompt was offered and the wait was
recorded.
