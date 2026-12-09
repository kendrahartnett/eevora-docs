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

Run `npm run worker:local` in a separate terminal after applying the migrations. The synthetic pg-boss worker consumes committed checklist events and records processing in PostgreSQL. This local worker uses the synthetic database administrator for dispatch across demo firms. A shared deployment requires a separate least-privilege worker identity and authorization tests.

The firm selector lists only active memberships in the configured demo firms. Waivers are available to owners, admins, and staff with delegated waiver permission.
