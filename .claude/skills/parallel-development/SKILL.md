---
name: parallel-development
description: Prepare and operate isolated Git worktrees and parallel Docker Compose environments for independent sessions or service-backed tests. Use before initial worktree creation, environment setup, data reset, or owned-service cleanup; subagents inherit their session environment.
---

# Parallel development

Make concurrent work independent in source, mutable runtime state, and lifecycle.
This skill works standalone; it does not require SDLC Loop, Docker for applications,
or a particular language. Repository commands and environment schemas remain the
implementation authority. A worktree isolates files, not databases or processes.

## Choose the isolation boundary

The isolation boundary is an independent task/session, not each subagent. Prepare
one worktree and environment at session creation; reuse that binding for every
phase, milestone, resume and subagent. Delegation never authorizes child worktrees,
branches, port allocations or Compose stacks. Create another environment only
for separately authorized independent work, not to avoid coordinating shared work.
Parallelize reads and disjoint edits inside the session; serialize conflicting
edits, installs, code generation, builds and mutating tests under one execution
owner. Pass the existing root and environment to helpers; do not rerun setup.

Before creating resources, read the repository's agent instructions and local
development runbook. Discover its supported setup, environment, test and teardown
commands. Prefer the project's canonical package commands over repeating their
internal launcher invocations. Reuse that mechanism rather than adding another launcher. If isolation
is unsupported, identify the missing boundary and implement it only within the
authorized scope; otherwise serialize the affected work. Never fall back to a
shared database while claiming independent environments.

Every adopting project must own deterministic, versioned setup and cleanup
entrypoints (for example `setup-worktree` and `cleanup-worktree`, with the
project's native script extension). Reuse existing scripts; if either is missing,
add it within the approved implementation scope or ask before allocating parallel
resources. Record the exact commands, working-directory rules, resource ownership,
and cleanup approval policy in the project's root `AGENTS.md`. Its development
docs must also give a short, self-contained explanation, not only a skill link.

Configure the agent host to reuse those entrypoints. Safe setup may run on worktree
creation. Keep cleanup to one project entrypoint with a non-destructive default.
When supported, expose one interactive approval action that includes the plan
and wire the approved teardown mode into the host's actual cleanup field. A
package cleanup command may compose the same approval, teardown and removal
stages; keep one approval UI action. Establish its
working directory, non-interactive execution, failure behavior, and which party
removes the worktree. A pre-removal hook must clean owned services, not remove its
own working directory. Missing approval must exit nonzero, never return a
successful plan that lets the host proceed with deletion. Keep start, status,
stop-with-data-retained, and destructive deletion distinct. Do not treat setup,
task completion, merge, archive, shutdown, or idle cleanup as approval.

## Bind names and ownership

Choose one lowercase kebab-case work name. Use it for the worktree directory,
branch suffix after the repository's required namespace, and any new workflow
session name. For example: session and worktree `request-search`, branch
`codex/request-search`, Compose project `example-request-search`. Resolve a
collision once and apply the same suffix to every new name. Project names must
be unique on the selected Docker daemon, including stopped stacks and retained
volumes. A readable name is not proof of ownership. Preserve an existing checkout's
bound identity; derive new named-checkout identities from their branch suffixes.

Use the user-selected base ref or the repository's documented base. Inspect the
source's dirty state and existing worktree assignments; uncommitted changes are
not automatically included in a new worktree. Preserve them and clarify inclusion
when it matters. Create the branch and worktree together with argument-safe Git
commands. For an authorized example: `git worktree add -b codex/request-search
../example.worktrees/request-search develop`. Execute subsequent commands with
the new root as the explicit working directory.

An app may have already created a detached or mechanically named worktree.
Establish a named branch before persistent environment allocation. Reuse the
assigned checkout rather than creating a nested worktree. If exact directory
naming is required, arrange it before starting work; do not move an active
app-managed checkout behind the app. Preserve existing session bindings on resume.

Record the absolute worktree root, branch, base revision, owner, Compose project,
environment descriptor, endpoint map and process handles in the existing task
record. Record references to secrets, not secret values. Use atomic allocation
where the repository supports it; observing a free slot or port is not a reservation.

## Prepare only the services needed

Install locked dependencies separately in each worktree. Reuse package-download
caches, not installed dependency directories or mutable build outputs. A setup
hook should be bounded: dependency preparation and announced regeneration from
the project's local template are appropriate when the runbook defines that
contract. Keep detached setup dependency-only. Distinguish configuration reset
from data deletion; starting every stack, copying another checkout's secrets,
destructive data resets and global process cleanup are not task-creation defaults.

For Compose, use a consistent project name via the repository wrapper, `-p`, or
`COMPOSE_PROJECT_NAME` for every operation. Keep services separate, for example
database, API and web; host-run API/web plus containerized infrastructure is also
valid. Avoid fixed `container_name`, unscoped volumes/networks and shared
bind-mounted data directories. Explicit volume and network names must remain
project-scoped and stable. Verify owning-root and Compose-project labels, and
reject resources used by another environment before mutations.
Inspect existing declared volumes and networks by name as well as label inventory;
both owning-root and Compose-project labels must match. Legacy-named owned data
blocks scoped mutations until explicit migration or retirement resolves the naming change.
Give each environment its own database/schema,
job state, object storage and mail capture as required by the application.

Internal container ports may repeat across isolated networks. Published host
ports must not collide and should bind to loopback unless access is requested.
Derive API/web origins, auth redirects, CORS, HMR, workers and test URLs together.
Use service DNS for container-to-container traffic and published addresses for
host processes. Ports do not isolate browser cookies: use distinct browser hosts
or independent browser profiles with compatible authentication configuration.

Keep the project's typed environment boundary (for example T3 Env) authoritative.
When setup generates editable local configuration, announce replacement before
overwriting edits and publish atomically. Ordinary runtime commands read that
file without regenerating defaults over it; keep identity/ownership metadata
outside editable values. Use the repository's start-only command to retain edits,
and its explicit setup command to restore defaults. Preserve schema validation
and server-secret separation; never copy another worktree's secret file.

Containers are optional toolchain isolation, not a prerequisite for parallelism.
If using Linux containers on Windows, prefer Linux-filesystem source and separate
Linux dependency volumes; never share Windows-installed native modules with Linux.
Mount only the intended source and keep mutable service data environment-owned.

## Dispatch and prove readiness

Give session helpers the already-bound root, branch and environment, a disjoint
write scope, acceptance checks and a return target. Keep coordinator/session
artifacts single-writer. Helpers return evidence and changes in that checkout;
they do not bootstrap environments or change branches. Coordinate shared contracts
and serialize runtime-mutating operations. If scopes cannot safely share the
environment, serialize the work instead of spawning another stack.

Allocate stacks lazily. Start with a small concurrency cap and increase only from
observed memory, CPU and service health; limit heavy builds and browser jobs.
Separate data does not make simultaneous performance benchmarks trustworthy.

When verification is authorized, prove actual service readiness before dependent
commands. Positively verify the actual owned local services and their published
ports before service-backed tests; local-looking URLs alone are not proof. Fail
before external/foreign targets or real email, without rewriting user configuration.
Run migrations/seeds only against the assigned environment. Give
mutating suites dedicated data and one execution owner; browser runners must
target their assigned servers rather than silently reuse an existing listener.
Preserve disposable database contracts instead of redirecting them to human data.

For a new or changed isolation mechanism, an authorized two-environment check
should demonstrate concurrent operation, unique probe data staying isolated, and
stopping one stack without harming the other. Track cleanup of only probe-owned
data. Reuse still-valid evidence on ordinary resumes. Configuration rendering,
skipped tests and successful dependency installation do not establish live readiness.

## Stop and hand off

Before a data reset or destructive cleanup, show the exact worktree, environment identity, data
volumes, and source/branch consequences, then ask the user for fresh approval of
that deletion. Approval to develop, test, merge, or create setup/cleanup scripts
is not approval to reset or clean up. Never perform opportunistic cleanup.
Keep the skill automatically discoverable while
gating the destructive action itself. Never supply a confirmation token on the
user's behalf without that explicit approval.

The cleanup entrypoint defaults to a non-destructive plan and requires
target-specific interactive confirmation before deletion, with no force bypass.
A non-interactive host hook may consume a short-lived, single-use approval
issued through a separate interactive command after fresh user consent. Bind it
to the target, checkout revision, Docker engine and resource inventory; recheck
before teardown. Explain that any host cleanup attempt during that window can
consume it, including automatic cleanup. Never create approval during setup or
on an agent's own initiative. Stop target writers and recorded processes first.
Use the canonical environment reset for approved service teardown; a reset
retains the descriptor and allocation claims so setup recreates the same names.
Repeated setup may regenerate configuration as documented, but preserves existing
data. Worktree removal is a separate stage:
require a services-removed receipt, refuse dirty or protected targets, use Git
worktree removal without force, then finalize claims after removal. A package
cleanup command must compose these stages rather than bypass their checks.
Removal requires a fresh, unexpired receipt and an eligibility recheck under
the lock. Delayed non-destructive finalization is independent of receipt expiry,
but still verifies that the worktree, Git registration and owned resources are gone.
Refuse ambiguous ownership, remote/production
contexts, or shared resources. Delete only approved resources; retain branches
unless separately approved. Release claims only after both resources and the
worktree are gone. If the host has no post-removal hook, document an explicit
finalization command from a retained checkout rather than releasing claims early.
Partial failure retains remaining claims and requires investigation, not prune
or force. A host pre-removal hook leaves directory removal to the host.
These safeguards depend on the host
actually loading and honoring the configured hook; do not claim universal
protection for older worktrees or missing configurations.

Interrupt only recorded process handles and operate only the owned Compose
project. An occupied port is a conflict to report, not permission to kill its
owner. Normal stop preserves volumes. Retain ownership while data survives;
renaming a Compose project does not migrate its volumes. Obtain an explicit data
migration or disposal decision before replacing an existing identity.

Release allocation records only after their owned resources are intentionally
retired. Shared Git metadata remains shared: coordinate integration and avoid
repository-wide pruning or cleanup during parallel work. Worktree removal,
volume deletion, commits and pushes retain their normal authorization boundaries.

Handoff includes exact endpoints, what remains running, retained data, commands
actually observed, and blocked/skipped checks. Never advertise readiness beyond
the evidence collected.
