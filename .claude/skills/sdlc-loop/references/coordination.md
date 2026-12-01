# Coordination

- Default to delegating bounded independent work across research, inspection,
  implementation, test execution, verification, and review. Aggressively run
  independent units in parallel within available capacity; keep work local when
  dispatch overhead clearly exceeds the work or coordinator ownership requires
  it. A selected dependency may still require its own subagents.
- Select each subagent's model and reasoning effort explicitly from the runtime's
  supported options according to complexity, ambiguity, risk, context needs, and
  required judgment. Favor stronger capability and effort for implementation,
  review, and material decisions; use lighter options for narrow repository or
  external research, mechanical inspection, and routine test execution. Treat
  these as task-sensitive defaults, not fixed model names or file-count tiers.
  Escalate capability or effort when unexpected complexity, uncertainty,
  incomplete evidence, or failure makes the initial assignment insufficient.
  When selection is unavailable, use the available default.
- For autonomous deliberation, use distinct questioner and answerer
  roles from [decision-loop.md](decision-loop.md), then let the coordinator
  adjudicate and continue.
- Give each dispatched unit one question, source scope, evidence target, gate,
  and exclusive write ownership. Parallelize reads; parallelize edits only when
  files and contracts are disjoint. Pass the canonical bound worktree and
  environment to every helper; no child workspace overrides or new environments.
  Follow the session ownership established at bootstrap by parallel-development;
  serialize conflicting runtime operations instead of repeating its setup route.
  Canonical session artifacts remain coordinator-owned.
- Pass `{ repoRoot, branch, sessionRoot, milestoneId, issuePath, changeId,
  fixedPoint, mainPhase, activeGate }` to every helper. Phase 4 helpers also
  receive the same captured review snapshot. The coordinator owns user dialogue,
  decisions, integration, the primary issue, map, VISION, PLAN, reports, and
  OpenSpec state. Helpers return findings and proposed shared-file deltas, and
  report a possible vision breach immediately without editing VISION.
- For a milestone subloop early-gate recheck, apply the delegation default;
  when dispatched, use one bounded subagent. Pass this SDLC skill, the same tuple,
  the recorded reason, and only affected Phase 0–2 sources and routes. Keep
  `mainPhase` at 3 and set `activeGate` to the subloop gate. The helper proposes
  the smallest correction without restarting the session, broadening the plan,
  moving PLAN backward, or writing shared artifacts. The coordinator integrates
  it and runs any selected autonomous Wayfinder deliberation.
- Write exact facts only at their authority. Update other artifacts only with a
  pointer or coarse projection; re-read shared files before integration.
- Reuse an exact current human decision when the selected dependency accepts
  prior confirmation. After main Phase 1, resolve every other delegated choice
  through autonomous deliberation; relay only a condition that passes the
  human-only test.
- For a cross-task or agent transfer, persist the current gate and follow
  [`handoff/SKILL.md`](../../handoff/SKILL.md) with the bound tuple. Handoff
  output is context, not authority.
- Run proof commands in the foreground (or wait on them) before ending a turn;
  the helper's final message is the handoff file path plus results. A completed
  turn with no handoff file is still in progress.
- Subagents return findings, evidence, and recommendations—not private
  reasoning.
