# EevoraDocs local development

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

## Auth0 test tenant

Set `EEVORA_AUTH_MODE=auth0` in the ignored `.env.local`, along with `AUTH0_DOMAIN`, `AUTH0_CLIENT_ID`, `AUTH0_CLIENT_SECRET`, `AUTH0_SECRET` (32 random bytes in hex), and `APP_BASE_URL=http://127.0.0.1:3000`. Set `EEVORA_DATABASE_URL=postgresql://eevora_demo@127.0.0.1:55432/eevora_synthetic` and `EEVORA_STAFF_TEST_FIRM=demo-northline`.

Configure Auth0 as a Regular Web Application with callback `http://127.0.0.1:3000/auth/callback` and logout URL `http://127.0.0.1:3000`. Disable public signup and provision test users only. Enable an entitled MFA factor. Free can be used for initial evaluation, but authenticator-app MFA requires a plan that includes Pro MFA.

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

Staff screens currently support listing and creating clients, engagements, and draft requests against the local database. Draft creation does not issue a request or send email.

Run `npm run worker:local` in a separate terminal after applying migrations. The worker uses a dedicated non-admin role and queue schema. It can process outbox records for the two synthetic firms. It has no access to client, request, membership, or session tables.

The firm selector lists only active memberships in the configured demo firms. Waivers are available to owners, admins, and staff with delegated waiver permission.

Phase 2 adds the searchable client directory, client details and lifecycle, local contact permission, tax-year links, versioned checklist templates, verification queue, overview counts, and scoped reminder pauses. Templates copy their checklist to new drafts, so publishing a revision preserves earlier requests. Routine reminder eligibility is a local preview only. Client upload, mailbox review, and live email remain later-phase integrations.

In the Phase 3 Email queue, allow contact on a synthetic client with an `@example.invalid` address, then issue a checklist request. Owners and admins can publish template versions, approve drafts, and simulate dispatch. Only owners can enable Automatic simulation. Switching to Review converts scheduled reminders to drafts.

After migrating, run `npm run worker:mail:local` to plan and process synthetic reminders for the two demo firms, or append `-- --once` for a single pass. The cadence is day 0, 7, and 14 from issuance, with one pending stage per item. Dispatch runs weekdays from 9 a.m. to 5 p.m. in the firm's configured database timezone, defaulting to America/Chicago. Queue entries pin their template version. Dispatch revalidates eligibility and records simulated delivery or suppression in PostgreSQL. There is no email provider connection.

## Accessibility regression check

With Chrome installed, run the synthetic sign-in and overview checks against a separate local development launch. Stop any existing development instance first because Next.js locks the development output directory.

```powershell
$env:EEVORA_AUTH_MODE='demo'
npm run dev -- --port 3001
```

In another terminal run `npm run test:a11y`. The suite checks keyboard skip navigation, appearance persistence, reduced-motion mode, axe rules, and horizontal reflow at 1440, 834, 390, and 320 CSS pixels. It exercises synthetic sign-in, overview, client creation, engagement creation, request issuance, receipt, and acceptance.

With the Auth0 test app running on port 3000, run `node scripts/check-auth0-accessibility.mjs` to scan hosted sign-in at the same widths in both browser color schemes. The hosted authenticator challenge was manually checked at 402 CSS pixels. The prompt exposed a heading, instructions, a labeled code field and a Continue button. Focus moved from code to Continue and back with Tab and Shift+Tab. The numeric field accepted pasted digits, and the page had no horizontal overflow. Auth0 sets autocomplete to off, so automatic code suggestions depend on the provider and browser. No challenge was submitted during this manual check. These checks document tested behavior rather than full accessibility conformance.
## Phase 4 synthetic campaigns and client journey

Set annual outreach permission separately in a synthetic client record. Owners and admins can draft, preview, approve, pause, resume, and cancel campaigns. The local mail worker processes due campaigns and rechecks the audience. Run history counts eligible and simulated recipients, with a once-per-firm, season, and normalized address limit. Reports combine checklist, review, and simulated delivery counts.

Issued requests for an active synthetic client with an `@example.invalid` contact can issue a revocable 30-minute checklist link. Links are read-only bearer credentials. Treat the URL like a password. Only a hash is stored in the database. The link endpoint returns checklist labels and status with caching disabled. Real client access, additional identity verification, and document submission remain outside this local workflow. Live email has no provider configured.

