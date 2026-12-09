# EevoraDocs Phase 1 Implementation Plan

Status: Proposed plan; implementation requires explicit owner approval

## Phase 1 outcome

Phase 1 establishes a secure, testable application foundation and the Violet Continuity shell using synthetic data. It does not deliver live email, client document upload, mailbox access, production deployment, or real client records.

## Entry criteria

- Owner explicitly authorizes Phase 1 to start. The repository, identity provider, roles, RLS strategy, and queue decisions are already recorded in `OPEN_DECISIONS.md`.
- Verify the approved GitHub repository is private before configuring the remote or pushing.
- `ARCHITECTURE.md`, `DATA_MODEL.md`, `STATUS_TRANSITIONS.md`, `SECURITY_THREAT_MODEL.md`, and `AUTOMATION_CONTRACTS.md` are accepted as Phase 1 contracts.
- Synthetic-data-only rule is recorded in repository instructions and fixtures.

## Task sequence

Each task should be a small reviewable change with its own tests. Later tasks may be split further during implementation.

### P1-01 Repository baseline

Create a `codex/` implementation branch, add repository instructions, README, Node version, package manager lockfile, ignore rules, and scripts for lint, typecheck, unit tests, integration tests, and production build. Record that the marketing repository is out of scope.

Acceptance: clean install from lockfile; placeholder commands run; no production secrets or copied marketing source.

### P1-02 Next.js TypeScript skeleton

Initialize the separate Next.js App Router application with strict TypeScript, import aliases, error/loading boundaries, and environment validation. Keep dependencies to the approved set.

Acceptance: development and production builds start; invalid required environment fails safely; no authenticated feature implementation yet.

### P1-03 Brand tokens and fonts

Add locally bundled Manrope and Space Grotesk, Violet Continuity color/spacing/type tokens, dark/light/system theme contract, focus styles, reduced-motion rules, and the approved EEVORA mark copied through an owner-approved asset path.

Acceptance: visual token page renders in both themes; contrast checks meet the UI specification; no looping workspace motion.

### P1-04 Responsive application shell

Build the 64px header, 232px desktop sidebar, firm selector placeholder, grouped navigation, tablet/mobile drawer, appearance control, and main content layout. Use synthetic Northline Accounting data and Demo data label.

Acceptance: keyboard drawer flow, focus return, Escape, 200% zoom, 390/834/1440 widths, reduced motion, and theme persistence tests pass.

### P1-05 PostgreSQL and Drizzle foundation

Configure local/test PostgreSQL, Drizzle, migration workflow, UUID/timestamp conventions, transaction helper, and test database lifecycle. Add only identity/tenancy/audit tables first.

Acceptance: migrations apply from empty and roll forward deterministically; tests use isolated synthetic database; no shared or production database.

### P1-06 Identity adapter and fake provider

Define the identity adapter and session claims contract. Implement a test-only fake identity provider for integration tests. Use Auth0 Free for hosted-login evaluation with synthetic accounts, including basic branding and passkeys. Confirm how mandatory staff MFA will be met before live staff access.

Acceptance: authenticated, unauthenticated, expired, revoked, and verification-required flows are testable; recovery is non-enumerating.

### P1-07 Firm and membership model

Implement firms, users, memberships, roles, active firm selection, suspension, and user appearance preference. Enforce one active owner and safe ownership transfer contract.

Acceptance: users see only authorized firms; revoked/suspended memberships fail immediately; theme is user-scoped.

### P1-08 Authorization policy layer

Create `FirmContext`, permission constants, policy functions, and protected data-access interfaces. Require context for every firm-owned repository method. Add denial-safe error mapping.

Acceptance: table-driven tests cover owner/admin/staff permissions; UI state never grants server capability.

### P1-09 Tenant-safe database constraints

Add composite firm keys/foreign keys and repository query helpers. Implement or prototype RLS with transaction-local firm/actor context and enable it after isolation tests pass for pooled web and worker connections.

Acceptance: cross-firm relationship inserts and reads fail; pooled-connection tests prove no firm context leaks between requests; application role cannot bypass approved RLS policies if enabled.

### P1-10 Audit event foundation

Add append-only audit events, correlation IDs, actor model, redacted metadata schema, and audit writer called from consequential services. Restrict update/delete privileges for the application role.

Acceptance: membership and firm-setting changes record actor/time/action; mutation attempts on audit rows fail; logs contain no forbidden fields.

### P1-11 Domain schema migrations

Add clients, contacts, permissions/suppressions, engagements, request templates/versions/items, requests, request items, status events, receipts, automation settings/pauses, messages, send attempts, delivery events, campaigns, exceptions, and client grants as defined in `DATA_MODEL.md`. Tables for future evidence bytes remain unused or omitted until their gate.

Acceptance: firm constraints and critical unique/partial indexes exist; schema tests validate enums and invariants; all examples are synthetic.

### P1-12 Status transition service

Implement the pure transition matrix and transactional service with optimistic concurrency, status event, audit event, and recalculation enqueue interface. Use a fake enqueue port initially.

Acceptance: every allowed and forbidden transition has a table-driven test; reasons are required for Waived and Needs replacement; Received cannot become Accepted without explicit review.

### P1-13 Queue foundation

Add `pg-boss`, queue names, minimal payload schemas, test worker, dead-letter policy, and transaction/outbox adapter. No provider calls.

Acceptance: committed domain change produces one recalculation job; rollback produces none; duplicate enqueue and worker retry are idempotent; payload redaction test passes.

### P1-14 Synthetic seed and fixture factory

Create deterministic firms, memberships, clients, tax-year engagements, status combinations, pauses, draft/scheduled message states, and exceptions. Mark visible examples Demo data.

Acceptance: seed is repeatable; contains no real-looking SSNs, tax documents, credentials, or customer data; fixtures support isolation tests.

### P1-15 Sign-in and firm selection UI

Implement approved dark login, generic errors, conditional verification state, recovery confirmation, session expiry, and authorized firm selection using the identity adapter.

Acceptance: keyboard/screen-reader behavior, non-enumerating errors, safe return URL, and mobile layout tests pass.

### P1-16 Overview read model contract

Implement queries or pure projections for active clients, needs client action, awaiting staff review, exceptions, effective delivery mode, and next planned run using synthetic records. Avoid separate mutable counters initially.

Acceptance: counts reconcile to canonical states; Received appears in staff review and not client action; cross-firm queries return nothing.

### P1-17 Overview UI

Build the approved dark/light responsive overview with attention queue and explanatory automation summary. Actions may link to placeholder routes when later screens are outside Phase 1.

Acceptance: desktop/tablet/mobile visual review against approved references; empty/loading/partial-error states; no sensitive preview content.

### P1-18 Security and accessibility verification

Run authorization integration tests, dependency review, secret scan, log-redaction tests, cookie/header checks, keyboard, screen-reader smoke tests, 200% zoom, contrast, reduced motion, and responsive browser tests.

Acceptance: no unresolved high-severity finding; WCAG 2.2 AA checks pass for Phase 1 routes; evidence is recorded in a Phase 1 completion report.

### P1-19 Phase 1 handoff

Document architecture deviations, migrations, test results, open decisions, and a demonstration checklist. Update Phase 2 plan only after owner review.

Acceptance: owner can run the app locally with synthetic data and review authentication, isolation, theme, navigation, status contract tests, and overview UI.

## Test strategy

- Unit: permission matrices, status transitions, reminder eligibility pure functions, redaction, identifiers.
- Database integration: migrations, transactions, composite firm constraints, optimistic concurrency, append-only audit, RLS under pooled web and worker connections.
- Application integration: session and firm resolution, server action authorization, route-handler authorization, safe errors.
- Browser: sign-in states, firm switch, navigation drawer, appearance, overview states, keyboard, zoom, responsive widths, reduced motion.
- Security: cross-firm negative matrix, session revocation, CSRF/origin behavior, rate limits for auth/client-link stubs, secret and log scans.

## PRD acceptance-test traceability

Phase 1 establishes the contracts and test harnesses needed for the PRD tests; it does not pretend deferred integrations are complete.

| PRD tests | Phase 1 evidence | Disposition |
|---|---|---|
| AT-01, AT-02, AT-06 | Mode-transition and authorization contract tests; no live provider | Contract-covered; end-to-end sending deferred |
| AT-03, AT-04, AT-14, AT-15, AT-16, AT-19 | Status matrix, reminder-eligibility unit tests, transaction tests, overview projections | Fully testable with synthetic records and fake queue |
| AT-05 | Unique logical send key, concurrent transaction test, idempotent fake provider | Contract-covered; real provider ambiguity test deferred |
| AT-07, AT-08, AT-09, AT-10, AT-21 | Campaign schema and pure segmentation/idempotency contracts | End-to-end campaign work deferred |
| AT-11 | Delivery-event schema and suppression contract | Provider webhook/reply handling deferred |
| AT-12 | Deterministic templates have no AI dependency | Fully testable |
| AT-13 | Client engagement schema and tax-year uniqueness tests | Fully testable |
| AT-17, AT-18 | Scoped pause precedence and resume/recalculation tests | Fully testable with fake queue |
| AT-20 | Cross-firm repository, route, action, database, and RLS negative tests | Fully testable and required for exit |
| AT-22 | Append-only status and audit event queries with actor/source attribution | Fully testable with synthetic history |

## Exit criteria

- Separate Next.js application builds reproducibly.
- Synthetic sign-in and approved provider integration, if selected, enforce active membership and firm selection.
- Owner/admin/staff authorization and cross-firm negative tests pass.
- PostgreSQL/Drizzle migrations and audit foundation are stable.
- Canonical status transition tests pass and enqueue only synthetic recalculation work.
- Violet Continuity responsive shell and overview meet the approved visual and accessibility contract in dark, light, and reduced-motion settings.
- No live sending, production service, real client data, mailbox, or document storage is connected.
- Open decisions and architecture deviations are presented for owner approval before Phase 2.

## Explicitly deferred

Client directory operations, request composer, client workspace mutations, live automation, provider webhooks, annual campaigns, client secure links, uploads, reports, AI drafting, production deployment, and controlled pilot remain later-phase work except where schema contracts or synthetic placeholders are necessary for Phase 1 foundations.

