# EevoraDocs

EevoraDocs is a client and document workflow platform for small accounting, bookkeeping, and tax firms. It helps teams see what clients still owe, review what has arrived, and coordinate follow-up across tax years. Each firm works in its own workspace.

**Project status:** The [hosted preview](https://eevora-docs.vercel.app) is for synthetic data only. Live email is disabled. Private document storage and ClamAV scanning are in development and still require end-to-end verification on Vercel.

## Features

| Area | What the preview supports |
| --- | --- |
| Sign-in and onboarding | Auth0 MFA, firm membership checks, firm switching for authorized staff, and a Platform Admin console for creating firms and inviting owners. |
| Firm overview | Outstanding requests, receipts awaiting review, exceptions, email queue activity, and upcoming campaigns. The Violet Continuity interface supports light and dark themes, responsive layouts, keyboard navigation, and reduced motion. |
| Clients and engagements | Searchable client directory, client records and lifecycle, contact permissions, and tax-year engagements. |
| Document requests | Versioned checklist templates, draft and issued requests, manual receipts, verification, acceptance, replacements, waivers, and reminder pauses. Receipt and acceptance are separate actions. |
| Client portal | Request-scoped checklists, MFA-backed client access, revocable grants, and per-client external upload destinations for rehearsal. The hosted fixture-only upload records a receipt and discards the file bytes. |
| Email automation | Review and Automatic simulation modes, draft approvals, versioned templates, reminder cadence and quiet hours, eligibility revalidation, and simulated delivery history. |
| Annual campaigns | Draft, preview, approve, schedule, pause, and review outreach runs with separate contact permission and recipient deduplication. |
| Reporting and governance | Firm-scoped operational reporting, owner-only synthetic exports, and retention validation. |

## Technology and architecture

| Layer | Technology |
| --- | --- |
| Application | Next.js App Router, React, TypeScript, Node.js 24 |
| Data | PostgreSQL 17 locally, Neon in the hosted preview, Drizzle ORM, and the `pg` driver |
| Access control | Auth0 MFA, application roles and firm membership, PostgreSQL row-level security, and scoped client grants |
| Jobs | pg-boss checklist worker and a Vercel Cron endpoint for the simulated mail and campaign cycle |
| Hosting | Vercel with pooled Neon connections for app traffic and a separate direct connection for migrations |
| Verification | Node.js test runner, PGlite, standalone PostgreSQL integration tests, Playwright, and axe-core |

The Next.js deploy and the long-running checklist worker are separate processes. Store credentials in provider secret stores or the ignored local environment file. See the [hosted preview runbook](docs/planning/HOSTED_SYNTHETIC_PREVIEW.md) for configuration and deployment checks.

## Local development

Use Node 24 and PostgreSQL 17. This setup uses a dedicated synthetic-only cluster with loopback trust authentication. Keep it bound to `127.0.0.1`. Local processes can connect without a password, so keep real data out of this cluster.

From the project root in PowerShell, initialize the cluster once and run the server:

```powershell
& 'C:/Program Files/PostgreSQL/17/bin/initdb.exe' -D .local-postgres -U eevora_local -A trust --locale=C -E UTF8
& 'C:/Program Files/PostgreSQL/17/bin/postgres.exe' -D .local-postgres -h 127.0.0.1 -p 55432
```

In another terminal:

```powershell
npm ci
npm run db:migrate:local
npm run test:rls
npm run dev
```

Open http://127.0.0.1:3000 and choose a synthetic firm. The migration runner records applied SQL versions in `local_migrations`. `npm test` runs the embedded PostgreSQL tests without requiring the local server.

Run `npm test` for unit tests, `npm run test:rls` for database isolation tests, and `npm run typecheck` and `npm run build` before merging code changes. Run `npm run test:a11y` against the local demo server on port 3001 with Chrome installed. The checklist worker starts with `npm run worker:local`. Use `npm run worker:mail:local -- --once` for one simulated mail and campaign cycle.

## Auth0 test tenant

Set `EEVORA_AUTH_MODE=auth0` in the ignored `.env.local`, along with `AUTH0_DOMAIN`, `AUTH0_CLIENT_ID`, `AUTH0_CLIENT_SECRET`, `AUTH0_SECRET` (32 random bytes in hex), and `APP_BASE_URL=http://127.0.0.1:3000`. Set `EEVORA_DATABASE_URL=postgresql://eevora_demo@127.0.0.1:55432/eevora_synthetic` and `EEVORA_STAFF_TEST_FIRM=demo-northline`.

Configure Auth0 as a Regular Web Application with callback `http://127.0.0.1:3000/auth/callback` and logout URL `http://127.0.0.1:3000`. Disable public signup and provision test users only. Enable an entitled MFA factor. Confirm your Auth0 tenant supports the configured factor before running the hosted MFA checks.

Configure ordered Post-Login Actions for this application. The first must enroll unenrolled users or challenge enrolled users with the configured factor using Auth0's authentication enrollment/challenge APIs. A subsequent Action must deny access unless the provider records MFA and must then set the namespaced ID-token claim. Scope both Actions to the test application's client ID. Example for the second Action:

```js
exports.onExecutePostLogin = async (event, api) => {
  if (event.client.client_id !== event.secrets.EEVORA_CLIENT_ID) return;
  if (!event.authentication?.methods?.some(method => method.name === "mfa")) {
    api.access.deny("Multi-factor authentication is required.");
    return;
  }
  api.idToken.setCustomClaim("https://eevoradocs.com/claims/mfa", true);
};
```

Using the local migration account, provision an active membership in `memberships` for the test user's exact Auth0 subject (for example, `auth0|...`) and the configured demo firm. The app checks the signed MFA claim and active membership on every staff page and write. Verify successful enrollment, subsequent challenge, denied access without the claim, and denied access after membership removal before considering the tenant integration verified.

## Project documentation

- [Project handoff](PROJECT_HANDOFF.md) covers account transfer, current status, and remaining work.
- [Architecture](docs/architecture/ARCHITECTURE.md) and [security threat model](docs/architecture/SECURITY_THREAT_MODEL.md) describe system boundaries and security controls.
- [Hosted synthetic preview](docs/planning/HOSTED_SYNTHETIC_PREVIEW.md) covers Neon, Vercel, test identities, workers, and portal verification.
- [Phase 5 verification](docs/planning/PHASE_5_VERIFICATION.md) records release and accessibility checks.

Before onboarding real clients, complete private file quarantine and scanning, authorized staff downloads, retention and restore testing, and security and provider review.
