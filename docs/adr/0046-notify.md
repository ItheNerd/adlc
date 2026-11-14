# ADR 0046: Best-effort human-stop notifications (R79 package B)

Date: 2026-11-15. Base: local `bootstrap` at `e8e5646`. No remote used.

## Contract and implementation

`notify: { on_wait: [executable, argument, ...] }` is optional, defaults to an
empty argv, and is validated by the strict config schema. Only `{key}`, `{stage}`
and `{reason}` are notification templates. Substitution is one pass over each
argument; the existing process runner uses `shell: false`.

The stages-owned persistence wrapper compares the previous committed wait with
the new wait, and sends only after the session tip changes. Its `finally` also
covers an offline refusal after a successful local commit. Reads and refused
re-entry do not send. Human push-first approval/defer paths send after acceptance.
Disabled notifications use the existing persistence path without an extra read.
The process gets a four-second timeout, reserving the runner's one-second pipe
drain allowance within the five-second ceiling. Success output is discarded;
launch errors, nonzero exits and timeouts produce only a generic stderr warning,
without child output, argv, environment values or webhook secrets.

Notifications have no authority. Their result does not change a stop, approval,
state, exit code, or gate. Project-owned commands still inherit the caller's OS
access; this mechanism is not an isolation boundary. A crash after persistence
but before delivery can lose a notification. There is no durable delivery queue
or retry, and no promise of exactly-once receipt by an external service.

`examples/notify` supplies Slack, Discord and ntfy entry points sharing native
fetch with a four-second abort signal. Webhook URLs come from the environment.
Discord disables automatic mentions. HTTP calls are replaced by a stub in tests.

## Ownership and remaining integration work

The task's explicit file boundary excludes `src/session.ts`, DESIGN and the
budget test. Consequently this change covers stages-owned stops, including
explicit wait, Brief approval/interview, scope change, policy, repair-cap,
approval-created Brief stops and deferral. Direct proof escalation, review
cold-read cap and land-created repair stops persist outside this wrapper and
remain uncovered. `advance --prove` can also return directly from proof's stop.
Complete fresh-stop coverage requires moving notification dispatch to both
shared persistence paths in `session.ts`, after their successful state writes,
with access to the already validated config. The owner authorized `session.ts`
during verification; that migration is pending at the restart pause. The package
is not complete until those paths are covered.

The integration owner must update DESIGN together with this ADR as R79's
disjoint-file plan prescribes:

- §11 / `test/budget.test.ts`: authorize the measured ceilings below.
- §15 limitation row: “Notifications are best-effort, can be lost on a crash,
  timeout or service failure, and carry no authority”; backstop: “Persisted human
  stops, signed approvals and required base CI remain authoritative.”
- §16 extension row: “Human-stop notifications | `notify.on_wait` argv with
  `{key}`, `{stage}`, `{reason}`; ≤5 seconds, no shell, fresh stops only,
  stderr-only failures, no authority; `examples/notify` | No”.

DESIGN and budget checks are deliberately unedited to preserve package ownership.

## Simplification and budget

Before adding dispatch, collapse the protected-command schema's equivalent
length/regex checks, separate stages' runtime/type imports, and avoid allocating
the flattened on-edit argv list during template validation.

| Runtime source | Base nonblank | Result | Net | Authorized module ceiling |
|---|---:|---:|---:|---:|
| `config.ts` | 210 | 208 | -2 | 210 (unchanged) |
| `stages.ts` | 586 | 605 | +19 | 610 (was 590) |
| Total | 5,640 | 5,657 | +17 | 5,657 (was 5,640) |

R50/R79 authorization is limited to the measured +17, below this package's +20
allowance. No dependency, module or import-layer edge is added. The shared budget
test will continue failing its old total/stages ceilings until integration.

## Verification

- Failing tests first: the initial schema/examples tests failed before their
  implementation; after the scratch-harness correction, all five packed-CLI hook
  cases failed for absent delivery/warnings, while schema/examples passed.
- `notify.once`: fresh explicit stop, unchanged branch tip after reads/re-entry,
  another notification after approval and a new stop, literal shell-injection
  text in a ticket title/argv with no injected file.
- `notify.automatic`: automatic Brief stop, with no resend on repeated advance.
- `notify.best-effort`: missing executable, nonzero exit, timeout; original exit
  and committed human stop retained; child stdout/secrets absent from envelopes.
  Timeout timing starts inside the notifier, excluding unrelated preceding Git.
- `notify.example`: each provider's payload, HTTP rejection and missing secret;
  all fetch calls stubbed and no network used.
- Completed iteration: all nine original notification cases passed; the combined
  fast lane had 413 passes and two old-budget failures (total and stages).
  Typecheck, scoped lint, formatting and whitespace checks passed before the two
  shared-persistence regressions were added.
- An interim full run was stopped when shared persistence was authorized. It had
  passed all 20 landing cases, but reported one onboarding-walkthrough failure and
  three mutation-claim failures before cancellation; causes remain unclassified.
  This is not a completed full-suite result. The new `notify.proof` regression
  run was stopped at the owner's restart pause before any result was available.
- Final full verification remains pending after shared persistence is implemented.
- Independent review by a different model is not performed by this implementation
  sub-agent; R79's required independent review remains an integration prerequisite.

All command scratch, TEMP/TMP and test roots are under this worktree's `.scratch`.
An npm wrapper there supplies `--prefix` equal to each command's working directory:
without it, npm walks up from the nested packed-install scratch into this repo,
mutates its package files and removes development dependencies. Those accidental
package-file changes were restored before verification. Dependency installation
and packed installs use offline mode. The wrapper is verification scratch only.
