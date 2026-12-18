# Hosted synthetic preview

The Vercel project uses its production alias for the synthetic preview. Auth0 MFA and active firm membership protect the staff workspace. A short-lived, revocable bearer link grants read-only access to one checklist. Keep test data fictional. The client contact field accepts only addresses at `example.invalid`.

## Database and secrets

The schema-only Neon branch is `eevora-synthetic-preview`. Use its dedicated `eevora_synthetic` database. Never import local customer data or use the parent branch for the app.

- Supply the direct `neondb_owner` URI with `sslmode=verify-full` as `EEVORA_PREVIEW_DIRECT_URL` for `node scripts/migrate-preview.mjs`. Keep this credential outside Vercel. The script applies all versioned SQL migrations and verifies the migration inventory. It can admit an explicitly identified test account via `EEVORA_PREVIEW_AUTH0_SUBJECT`.
- Store the pooled `eevora_demo` and `eevora_link_reader` URLs as sensitive Vercel settings named `EEVORA_DATABASE_URL` and `EEVORA_LINK_DATABASE_URL`. Use `node scripts/check-preview-database.mjs` with those variables to verify scoped reads and writes and the link reader's restrictions.
- Set `EEVORA_DEPLOYMENT=synthetic-preview`, `EEVORA_AUTH_MODE=auth0`, and `APP_BASE_URL=https://eevora-docs.vercel.app`. Keep the current Auth0 MFA Actions and allow this origin's `/auth/callback` and logout redirect in the Auth0 test app. Store Auth0 credentials and a randomly generated `CRON_SECRET` as sensitive Vercel variables.

## Workers

Vercel Cron invokes the synthetic mail and campaign cycle daily at 16:00 UTC. Owners and admins can run the same cycle immediately for their firm from Email Queue. Dispatch still respects quiet hours, eligibility, and approvals. All delivery events are simulated. A per-firm transaction lock prevents concurrent cycles from running together.

The separate pg-boss checklist worker remains a long-running process. For a hosted worker host, provide the direct `eevora_worker` URL in its secret store as `EEVORA_CHECKLIST_DATABASE_URL` and run `node scripts/checklist-worker.mjs`. The synthetic mail cycle revalidates checklist state directly and does not need the checklist worker to simulate delivery.

## Online checks

Verify anonymous access to staff records is blocked, the test user can complete Auth0 MFA, and both firms show their own records. Exercise client creation, request issuance, manual verification, email simulation, campaigns, reports, and owner export. Check that a valid guest link is read-only and a revoked link is denied. Check that unauthenticated cron requests are denied and review the first scheduled invocation in Vercel.

### Northline staff verification on December 10, 2026

- The Google Auth0 test session opened Northline. Creating a synthetic client, adding a 2026 engagement, issuing a document request, and recording a manual receipt worked in the deployed preview. The Verification Queue showed Received. Direct navigation to Cedar was denied.
- Email Queue displayed simulation-only delivery. Reports opened without owner export controls in this Staff session. Owner operations require a separate owner session.
- The keyboard skip link displayed visible focus and moved focus into the main content. Spoken screen-reader verification is still open.
- The scheduled cycle runs at 16:00 UTC. Vercel Hobby only exposed the latest 30 minutes of function invocations during this check, so the day's scheduled run could not be confirmed from those logs. Check the invocation within 30 minutes of the next scheduled time.

## Synthetic client portal rehearsal

Staff create a synthetic client with an `example.invalid` address, add an engagement, issue a request, and share the request-scoped checklist link manually. Clients can open the external portal rehearsal from the checklist. The rehearsal accepts no credentials or files. Staff use **Record confirmed portal receipt** after confirming the simulated delivery. The item enters the Verification Queue as Received and still requires staff acceptance.

Set `EEVORA_SYNTHETIC_PORTAL_URL` in Vercel to the vetted upload-only sandbox URL and `EEVORA_SYNTHETIC_PORTAL_FIRM_ID` to the exact target firm ID. Keep the upload URL out of Git. The server resolves the firm from the validated checklist token. Other firms and missing configuration fall back to the rehearsal page. Use HTTPS without credentials, query parameters, or fragments. Links open without request details or a referrer. Hosted EevoraDocs uploads and live email remain off.

For dedicated synthetic client destinations, apply migration `0020_client_scoped_portal.sql` and set the sensitive Vercel variable `EEVORA_SYNTHETIC_PORTAL_CLIENT_DESTINATIONS` to a JSON object keyed by exact client record IDs in the configured firm. Use a distinct upload request for each client. The server takes both IDs from the validated checklist token. Unmapped clients, invalid mappings and duplicate destinations fall back to the rehearsal page. The mapping takes precedence over the legacy single-client and firm-wide synthetic settings. Dropbox request URLs are bearer links. Checklist scoping controls which URL EevoraDocs reveals. Provider-enforced client identity and revocation are separate release requirements.

## Platform onboarding

On December 14, 2026, the Just Doing the Books Owner test session created a synthetic client and 2026 engagement, issued a checklist, recorded a receipt, and accepted it. The Verification Queue showed Received and cleared after acceptance. Direct navigation to Northline and Cedar was denied. Email Queue displayed simulation-only mode with live email off.

Migration `0018_owner_invitation_reissue.sql` lets a Platform Admin replace an expired or pending code for the same designated Owner. The old code immediately becomes invalid and the replacement expires in 24 hours. Accepted invitations cannot be replaced.

Apply migration `0017_platform_onboarding.sql` before deploying the console. On the synthetic database, an authorized database administrator provisions the initial Platform Admin by inserting that test account's exact Auth0 User ID into `platform_admins.subject`. A firm's Owner or Admin role alone grants no console access. Platform Admin grants no firm membership.

1. The Platform Admin signs in with MFA and opens `/platform`. Create the synthetic Just Doing the Books, LLC workspace using the exact Auth0 User ID of its designated Owner test account.
2. Copy the one-time invitation code and share it in the test session with the `/accept-owner` page. The code is stored as a hash, expires in 24 hours, and is bound to the designated Auth0 identity.
3. The Owner completes MFA and accepts the code. The new Owner membership opens the firm's Overview. Use a test identity with no other firm memberships when verifying denial on other firms.
4. Check that a different account cannot accept the invitation, a reused code fails, and the Platform Admin cannot see the firm's client records without a separate membership. Confirm that the scheduled simulation can discover the new firm's worker membership. Live delivery remains off.
