# Defaults and Examples

Use this reference only when the target repo is silent, the user asks for concrete defaults, or a review needs example-backed recommendations. These are defaults, not hard rules. Prefer a coherent local convention when one exists.

## Planning and Delivery

- Start with a plan that states what changes, the technical approach, acceptance checks, implementation order, and what stays out of scope.
- Break work into independently reviewable steps with clear file ownership.
- Do not run parallel agents or branches against the same files unless the merge strategy is explicit.
- Review before merge and keep hotfixes from being lost by backmerging them into active development lines.
- Default examples: Git Flow branch roles such as `main`, `develop`, `feature/*`, `release/*`, and `hotfix/*`; branch names that combine work type, ticket or scope, and short intent.

## Repository, Modules, and Shared Code

- Use one repo when related apps, services, and shared contracts need atomic coordination.
- Keep shared code narrow: validators, typed client contracts, error codes, cross-client utilities, and neutral infrastructure helpers.
- Do not put domain ownership into shared packages just because two callers need similar behavior.
- Prefer a modular core for early products: modules own their domain, do not import each other directly, and communicate through contracts or a bus.
- Keep a common module neutral; it should not know individual domain rules.
- Default examples: Nx for monorepo orchestration; NestJS or FastAPI for modular backends; TypeScript or Python as implementation languages.

## Boundaries and Providers

- Put external integrations behind replaceable provider interfaces.
- Provider implementations handle the external call, parsing, retries, timeouts, error mapping, idempotency where relevant, and safe logging.
- Domain services depend on internal interfaces and internal shapes, not vendor objects.
- Do not call something a provider when it only formats, maps, calculates, or validates local data; that is a helper or pure function.
- Default examples: payment, SMS, email, KYC, analytics, and marketing automation providers.

## Events, Bus, and Notifications

- Publish domain facts, not every CRUD step.
- Event names should include the domain and the business fact; event files or contracts should make versioning visible.
- Event payloads should carry identity, timestamp in UTC, correlation, and idempotency data when applicable.
- Handlers should be thin, idempotent, observable, and safe to retry.
- If ordering matters, document the ordering key and avoid handler parallelism that violates it.
- Notification flows should be event-driven; domain modules decide that something happened, while notification logic decides channel, provider, retry, and duplicate prevention.
- Default examples: in-process service bus for a modular monolith; later replacement with a queue or broker; email, SMS, or push notification channels.

## API, Data, and Documentation Contracts

- Design APIs around resources and business actions; do not use read methods for writes.
- Version public APIs and avoid breaking existing versions without a migration path.
- Use request and response schemas; do not accept or return raw untyped shapes at public boundaries.
- Use a predictable response envelope when the repo has no existing shape. A common default is `{ success, data, error }`.
- Use typed errors with stable codes, safe static messages, and an error ID that appears in both response and logs.
- Lists should have standard pagination, filtering, searching, and sorting semantics.
- Document public endpoints with summaries, parameters, request bodies, success examples, error examples, auth expectations, and pagination behavior.
- Name data fields so policy is obvious: UTC timestamps, duration units, boolean prefixes, foreign key ownership, audit fields, and deletion semantics.
- Prefer soft delete when records need traceability; reserve hard delete for temporary, derived, or legally required removal.
- Add migrations for schema changes and do not rewrite migrations after they are shared.
- Default examples: REST, OpenAPI/Swagger, SQL, NoSQL, `createdAtUtc`, `durationSeconds`, `isActive`, `hasConsent`, `canRetry`, UUID primary keys.

## Observability and Errors

- Use structured logs with stable messages and dynamic context fields.
- Include correlation, request, actor, module, operation, result, duration, and error identity when relevant.
- Never log secrets, tokens, credentials, sensitive personal data, or full raw external payloads unless explicitly sanitized.
- Route logs according to environment: local output for local work, centralized transports for shared and production environments.
- Let unexpected internal failures reach a global handler; do not swallow them silently.
- Treat validation failures as normal client input failures, not internal errors.
- Map external or infrastructure errors into internal error codes and safe messages.
- Default examples: JSON logs, CloudWatch, Sentry, request IDs, correlation IDs.

## Security and Credentials

- Use the least privileged identity that can do the job.
- Avoid root or owner credentials except for account-level tasks that cannot be delegated.
- Protect privileged access with MFA and recovery ownership that survives personnel changes.
- Do not create long-lived programmatic keys for root or owner accounts.
- Prefer workload identity, roles, or federated identity over embedded secrets.
- Do not place secrets in source, logs, chat, tickets, generated docs, or copied command output.
- Default examples: AWS root credentials only for unavoidable root tasks, IAM roles, OIDC, EKS workload identity, hardware MFA.

## Infrastructure and Change Governance

- Keep infrastructure code grouped by environment and reviewed as one plan.
- Use remote state and avoid ad hoc resources outside the approved infrastructure directory.
- Keep environment values in variables or environment-specific config; mark sensitive values explicitly.
- Prefer stable keyed collections over index-sensitive lists for repeatable plans.
- Pin external modules or dependencies when drift could change infrastructure unexpectedly.
- Run formatting, validation, security review, cost review where applicable, and pull request review before provisioning.
- Do not auto-apply risky infrastructure changes; require human approval with the full plan visible.
- Avoid targeted applies unless the risk is explicit, because they can hide dependencies.
- Name and tag resources for ownership, environment, project, cost, data sensitivity, and operations.
- Default examples: Terraform, AWS accounts and organization units, service control policies, remote backend state, cost allocation tags.
