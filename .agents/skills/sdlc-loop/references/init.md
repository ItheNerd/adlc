# Repository Init

After governing repository instructions are loaded, init provides idempotent
dependency preparation. It does not select work, bind a session, create
`.scratch`, or load operational helper skills.

## Idempotent dependency setup

From the repository root check readiness without installing:

```text
node .agents/skills/sdlc-loop/scripts/init-skills.mjs --check
```

The script is the dependency manifest and command authority. A ready check
writes nothing; valid dependencies are never refreshed during bootstrap.

On exit `2`, report the missing groups and request approval for the stated
setup. After approval, run without `--check`, then recheck. It installs only
missing folders and refuses to overwrite existing ones. It mirrors each install
into `.claude/skills/` when that folder exists, and records it in
`skills-lock.json`.

## Freshness check

Once per new session, after the ready check, run `npx skills check` from the
repository root. It writes nothing. When it reports an outdated registry skill
that the manifest names, report the skill and request approval to run
`npx skills update`. Then rerun the ready check. An outdated skill does not
block the session; record the human's choice in the primary issue. Repo-owned
skills (`sdlc-loop`, `engineering-principles`, `parallel-development`) are not
in the registry; their source of truth is outside this repository.

Options:

- `--check` performs no install and returns exit `2` when a dependency is
  missing.
- `--frontend` includes the conditional frontend dependency groups: Emil
  (`emilkowalski/skills`) and the mattpocock `prototype` skill.
- `--parallel` checks the repo-owned `parallel-development` dependency only when
  initial session worktree/environment preparation is selected.
- Any other nonzero exit is a corrupt dependency, failed command, invalid lock,
  or missing OpenSpec CLI. Preserve the exact error and block; do not repair a
  dependency by hand.

Do not preload dependency `SKILL.md` files for this mechanical gate.

## Impeccable initialization

Missing Impeccable is installed with `npx skills add pbakaus/impeccable`;
the script supplies project-local Codex selection and noninteractive flags.
After dependency readiness, session binding, and fixed-point capture, load
its installed `SKILL.md` and run the `init` playbook when its resolved
`PRODUCT.md` is absent, even if the skill was already installed. Follow its
context-loading and confirmation instructions; reuse existing product context
on resume. This agent-driven initialization is separate from the dry check.

## Repository guidance

Before initial session worktree/environment preparation, run
`node .agents/skills/sdlc-loop/scripts/init-skills.mjs --check --parallel`.
Load [parallel-development](../../parallel-development/SKILL.md) only after this
gate. A missing local skill blocks that route, not unrelated service-free work;
restore the repository-owned skill rather than installing an invented package.
This gate prepares no services and does not create a session. Subagent dispatch
and normal operation in the bound environment do not repeat this setup route.

After dependency setup, require the existing root guidance file (`CLAUDE.md`
when present, otherwise `AGENTS.md`) to contain the agent-skills block.
`docs/agents/issue-tracker.md` and `docs/agents/domain.md` must be non-empty.
Require `docs/agents/triage-labels.md` only when `triage` is installed. Require
`GLOSSARY.md` for a configured single-context layout, or `GLOSSARY-MAP.md` and its
declared context files for a configured multi-context layout. If neither root
guidance file exists, setup owns the user choice.

When this gate fails, report the failed guidance gate and intended setup route
to the user, then use the repository-setup route selected by
[skill-routing.md](skill-routing.md) and apply only the matching
[dependency overlay](dependency-overlays.md), and re-probe. The dependency
remains untouched; SDLC-specific session rules stay in SDLC Loop references.

## Frontend dependency gate

After session binding and fixed-point capture, run the script with `--check
--frontend` before the first confirmed frontend action. On exit `2`, report the
missing frontend group and request approval; after approval, run with
`--frontend`, then recheck. Use the current-phase router after this gate. Follow
each selected dependency's current entrypoint plus its matching overlay; do not
duplicate or customize its internal playbooks here.

Application context produced by a selected frontend setup route is Phase 0
evidence. Backend and non-UI loops do not load frontend helpers. Runtime session
folders are created only by [session-workspace.md](session-workspace.md) during
an SDLC Loop run, never by init.
