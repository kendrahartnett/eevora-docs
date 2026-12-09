# EevoraDocs Architecture

Status: Phase 0 proposed architecture, 20 November 2026

## Purpose and scope

EevoraDocs will be a separate authenticated SaaS application for small accounting and tax firms. This architecture covers the Phase 0 decisions needed to begin Phase 1 with synthetic data. It does not authorize implementation, production email, real client data, or document storage.

The system of record is PostgreSQL. A single validated application service owns request item status changes and automation eligibility. AI may help draft language later, but it cannot verify documents, set status, or participate in the send safety path.

## Current repository state

The current repository is an empty Git repository on `main` with no commits and no tracked application files. It contains two untracked planning sources at the repository root:

- `EEVORADOCS_CODEX_BUILD_PLAN.md`
- `EEVORADOCS_UI_UX_SPEC.md`

There is no `AGENTS.md`, package manifest, source directory, database schema, application implementation, test suite, CI configuration, or deployment configuration. The configured remote branch is unavailable. This repository is therefore suitable for a new authenticated application, subject to owner confirmation of its intended remote and hosting destination.

The public EEVORA repository is a separate marketing application. It uses Next.js, React, TypeScript, Tailwind CSS, Motion, Radix UI, local Manrope and Space Grotesk fonts, Lucide icons, and original SVG/CSS artwork. It contains an illustrative EevoraDocs workflow and a contact form, not an authenticated product backend. Phase 1 may reproduce approved brand tokens and source assets with attribution and ownership preserved; it must not modify or treat the marketing application as the product backend.

## Requirements reconciliation

| Topic | Source tension | Phase 0 resolution |
|---|---|---|
| Item states | The journey mentions Not requested and the state machine mentions Draft, while the UI and P0 requirements specify six canonical statuses. | Request `draft` is a request lifecycle state. Request items use exactly `missing`, `requested`, `received`, `accepted`, `needs_replacement`, and `waived`. A draft request is not reminder eligible. |
| Email modes | The PRD presents Review, Automatic, and Paused together; the UI treats Review and Automatic as modes and pause as scoped state. | Store `review` or `automatic` as the configured delivery mode. Store pauses independently at firm, campaign, request, engagement, or client scope. Effective behavior combines mode and the most restrictive active pause. |
| Received reminders | One passage calls Received optionally outstanding; later P0 requirements say received items must not receive missing-item reminders. | Received remains operationally incomplete and appears in staff review, but it is excluded from client missing-item reminders. An aging threshold may create an internal review exception. |
| Request completion | The PRD permits an explicit exception around completion but does not define whether an open exception blocks completion. | Required items must be Accepted or Waived. Blocking exceptions prevent completion; informational or resolved exceptions do not. Exception kinds must declare whether they block. |
| Direct uploads | Client journey includes submission, while secure upload is an unresolved decision gate. | Phase 1 models receipt metadata and an evidence reference without file bytes. The initial pilot default is a vetted external portal link. Direct storage requires a separate security gate. |
| Authentication | The PRD requires MFA and secure links but does not select an identity provider or client verification method. | Use an identity-provider adapter with Auth0 Universal Login and mandatory staff MFA. Client guest verification stays a separate decision. |
| Tenant enforcement | The PRD requires firm isolation but does not define enforcement layers. | Require firm-scoped service methods and composite database relationships; add PostgreSQL RLS as defense in depth once connection/session strategy is proven. Authorization cannot rely on route middleware alone. |
| Background execution | The PRD asks for a durable queue but does not select infrastructure. | Use PostgreSQL-backed `pg-boss` with a separate worker process, transactional enqueue where possible, application idempotency records, and send-time revalidation. No Redis is needed for MVP. |

## Proposed system

```mermaid
flowchart LR
  B[Staff browser] --> W[Next.js web application]
  C[Client secure link] --> W
  W --> I[Managed identity provider]
  W --> D[(PostgreSQL)]
  W --> Q[PostgreSQL job queues]
  X[Worker process] --> Q
  X --> D
  X --> E[Email provider sandbox]
  E --> H[Signed webhook endpoint]
  H --> D
  H --> Q
  P[Vetted external document portal] -. future approved link .-> W
```

### Web application

Use Next.js App Router with TypeScript in strict mode. Prefer server components for read views, server actions for same-origin form mutations, and route handlers for provider webhooks, client-link endpoints, health checks, and APIs that need explicit HTTP semantics. Every server action and route handler is a public security boundary: it must authenticate, resolve the active firm, authorize the action, validate input, and execute through the data access layer.

Keep domain logic outside React and route modules. Suggested boundaries:

- `app/`: routes, layouts, loading/error boundaries, and composition
- `components/`: approved Violet Continuity components
- `server/auth/`: identity adapter, session verification, firm context
- `server/authorization/`: permission checks and policy helpers
- `server/domain/`: clients, engagements, requests, status transitions, automation eligibility
- `server/db/`: Drizzle schema, migrations, repositories, transaction helpers
- `server/jobs/`: queue contracts and producers
- `worker/`: queue consumers and provider adapters
- `shared/`: schemas, identifiers, non-secret constants, and pure calculations

### Database and transactions

Use PostgreSQL with Drizzle ORM and migration files committed to the repository. Use UUID primary keys generated by PostgreSQL or the application. Every firm-owned table includes `firm_id`. Composite unique keys and foreign keys containing `firm_id` prevent relationships from crossing firms. Service methods require a `FirmContext` and never accept an unscoped record ID alone.

Use transactions for consequential state changes. A document status change must update the current item status, append a status event and audit event, and enqueue or record automation recalculation atomically. Use optimistic concurrency (`version` or `updated_at` compare) for records staff may edit concurrently. Append-only events are not edited in place.

PostgreSQL RLS is approved as a second layer, not as the primary application policy. The application database role must not bypass RLS. Each transaction should set a local firm and actor context. Prove this approach with pooled web and worker connections before enabling RLS. Include missing-context denial and firm-switch tests on reused connections. Require RLS before introducing real client data; until then, composite keys plus mandatory repository scopes and authorization tests are required.

### Authentication and sessions

Use Auth0 Free to evaluate invite-only Universal Login, Violet Continuity branding, and passkeys with synthetic accounts. Mandatory staff MFA remains a rollout requirement. Confirm the chosen method and its plan entitlement before live staff access. Store the provider subject on the application `users` record and resolve firm access through application memberships.

Use encrypted, secure, HTTP-only, SameSite cookies. Rotate sessions after authentication and privilege changes. Enforce short idle and absolute lifetimes appropriate to the pilot. Reauthentication is required for sensitive account or permission changes. No credentials or tokens are stored in local storage.

### Organization-scoped authorization

Roles for the MVP are `owner`, `admin`, and `staff`.

| Capability | Owner | Admin | Staff |
|---|---:|---:|---:|
| View authorized firm clients and requests | Yes | Yes | Yes |
| Create and edit clients, engagements, requests | Yes | Yes | Yes |
| Record receipt and review document status | Yes | Yes | Yes |
| Manage client/request pauses | Yes | Yes | Yes |
| Prepare email drafts | Yes | Yes | Yes |
| Approve and send drafts | Yes | Yes | No |
| Enable Automatic delivery | Yes | No | No |
| Switch to Review or pause firm sends | Yes | Yes | No |
| Manage cadence and templates, run campaigns | Yes | Yes | No |
| Manage Staff memberships | Yes | Yes | No |
| Appoint or remove Admins | Yes | No | No |
| Export or delete firm data | Yes | If explicitly granted | No |
| Transfer ownership or deactivate firm | Yes | No | No |

Permissions are checked on the server for every read and mutation. UI hiding improves clarity but is not an authorization control. Client recipients are not staff members and use a separate, narrowly scoped access grant.

### Background processing

Use `pg-boss` in the same PostgreSQL service and a separately deployable worker. This avoids Redis while providing durable scheduling, retries, backoff, dead-letter handling, and concurrent claiming. Jobs carry IDs and minimal metadata, never document contents or full email bodies.

The worker is at-least-once from the perspective of external side effects. Exactly-once email is approximated through an application send attempt record with a unique logical send key, a provider idempotency key when supported, and reconciliation of ambiguous responses. Queue uniqueness alone is insufficient.

### Email integration

Define an `EmailProvider` adapter. The first provider is unresolved; Resend is a candidate because the marketing site already uses it, but the authenticated product needs separate sender-domain, webhook, suppression, data-processing, and deliverability review. Phase 1 uses a fake provider and synthetic inbox.

Message content is rendered from a locked template version and typed variables. The database stores the rendered subject/body needed for an auditable send, but logs and queue payloads do not. Provider callbacks are signature-verified, replay-protected, and deduplicated by provider event ID.

### Deployment shape

Keep three deployable concerns with one codebase:

1. Next.js web process.
2. Durable worker process.
3. PostgreSQL database with backups and point-in-time recovery for later controlled environments.

Use separate development, test, staging, and production environments. Phase 1 needs local/test only. Secrets belong in the deployment secret store. No production service credentials are needed in Phase 1.

## Observability and operations

Use structured logs with request ID, job ID, firm ID, actor ID, and event type. Never log document content, secure-link tokens, email bodies, full recipient addresses, free-text notes, or provider secrets. Add metrics for queue age, retry and dead-letter counts, send attempts, provider outcomes, webhook failures, stale review items, and authorization denials. Audit events are product records; application logs are operational records and have separate retention.

Health checks distinguish web availability, database connectivity, queue worker freshness, and provider sandbox connectivity. Alerting thresholds and incident contacts are an owner decision before any real-data pilot.

## Phase boundaries

Phase 1 may implement authentication scaffolding, tenant primitives, schema foundations, audit plumbing, theme tokens, and the responsive shell using synthetic fixtures. It must not implement live email sending, provider webhooks, real client links, document uploads, production deployment, or real client data. Those belong to later phases and their gates.

## Architecture risks

- A managed identity provider is a security dependency and needs contract, residency, MFA, and account-recovery review.
- RLS with pooled connections can fail open if transaction context is omitted. It requires integration tests and a non-bypass role.
- External email cannot be made truly exactly-once. Idempotency and reconciliation must cover timeouts after provider acceptance.
- Pause precedence and mode changes can race with send workers. Revalidation and row locking are required immediately before reservation.
- Free-text notes can accumulate sensitive information. Limit purpose, length, display, export, and retention.
- Direct attachment storage substantially changes the threat model and must remain behind its decision gate.
- Aggregate dashboard counts can drift if maintained separately. Derive them from canonical states initially; add projections only with reconciliation tests.

## Reference sources

- EevoraDocs PRD v1.2, UI/UX specification, and Codex build plan supplied for Phase 0
- Approved Violet Continuity visual references supplied for Phase 0
- EEVORA marketing repository: https://github.com/kendrahartnett/eevora
- Next.js authentication and data security guidance: https://nextjs.org/docs/app/guides/authentication and https://nextjs.org/docs/app/guides/data-security
- Drizzle transactions and PostgreSQL RLS: https://orm.drizzle.team/docs/transactions and https://orm.drizzle.team/docs/rls
- pg-boss repository and queue documentation: https://github.com/timgit/pg-boss

