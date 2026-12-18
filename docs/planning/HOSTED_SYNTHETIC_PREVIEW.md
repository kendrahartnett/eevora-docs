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

### Phase 6 hosted staff pilot on December 18, 2026

- Vercel's public app alias served GitHub `main` at merge commit `de2b860` when the pilot ran.
- The Just Doing the Books, LLC Owner test session used the existing Synthetic Pilot Client and 2026 engagement. Staff issued a fresh request with the item **Synthetic staff pilot acceptance** and opened its read-only checklist.
- The checklist pointed to the firm's upload-only Dropbox File Request. Dropbox confirmed an upload of one synthetic text fixture. Staff recorded delivery using **Record confirmed portal receipt**, and the item appeared as **Received** in the Verification queue.
- Staff used **Accept document**. The staff and client checklists both showed **Accepted**, and the item cleared the Verification queue. Receipt and acceptance are staff actions. File bytes stay in Dropbox. EevoraDocs live email stayed off.
- In a separate hosted isolation check, a short-lived Northline Accounting checklist linked to the built-in rehearsal page and exposed no Dropbox URL. The rehearsal page returned HTTP 200. The temporary Northline link was revoked.
- On merged `main`, all seven unit tests and all five PostgreSQL integration tests passed, along with TypeScript and the production build. The hosted app showed sign-in to anonymous visitors and returned HTTP 404 for an invalid checklist and an unauthenticated worker call.

### Phase 6 closeout and real-client readiness

The hosted synthetic workflow passed through acceptance. The [Codex build plan](../../EEVORADOCS_CODEX_BUILD_PLAN.md) defines a controlled-pilot release gate in Phase 5. For the Phase 6 portal follow-up, use the checks below to close the synthetic rehearsal and track approval for a separate real-client pilot.

| Gate | Remaining work |
| --- | --- |
| Synthetic pilot closeout | Have a representative firm staff member and client tester independently run the checklist, upload, receipt and acceptance flow. Capture time, manual steps, accessibility friction and recovery from an expired link or unmatched upload. Have the product owner sign off on the results and staff runbook. |
| Portal and client identity | Product and security owners approve the production portal and client authentication for tax documents. Verify client-specific destinations, cross-client access denial, access revocation, file handling and upload-to-request matching. The firm-wide Dropbox File Request was used for synthetic testing. |
| Production data and access | Define a separate production environment and rollout. Verify privacy safeguards, minimum data collection, field encryption where required by the threat model, staff MFA and least privilege, audit and monitoring, retention and deletion, export scope, backup restoration, incident response and firm suspension. |
| Real-client release | Obtain qualified security and legal review of the data path, providers and pilot agreements. Get product-owner approval for a limited rollout. Keep live email disabled unless separately approved after consent, suppression and delivery controls are verified. |

See the [security threat model](../architecture/SECURITY_THREAT_MODEL.md), [open decisions](OPEN_DECISIONS.md), and [release verification record](PHASE_5_VERIFICATION.md) for the underlying gates. The current hosted preview remains synthetic-only.

### Synthetic client sign-in and access

Before deploying client sign-in, apply `0021_synthetic_client_portal_access.sql` and have an authorized database operator bind each approved test Auth0 subject to its exact synthetic firm and client record in `synthetic_client_portal_access`. Use separate synthetic identities for clients and staff. Client grants do not create staff memberships. The application requires MFA and an active grant on each hosted checklist read. Set the grant's `revoked_at` to revoke all EevoraDocs checklist access for that identity, including existing sessions. Existing checklist expiry and per-request revocation also apply. Verify both synthetic identities, swapped checklist links, and access after grant revocation before deploying to the shared preview. A Dropbox File Request URL that has already been copied must be closed at Dropbox to revoke direct use of that URL.

Hosted verification on December 18, 2026 used two synthetic clients in Just Doing the Books, LLC.

- A signed-out checklist request returned HTTP 401 with a sign-in prompt and no Dropbox URL. Both clients completed Auth0 MFA and returned to their read-only checklists.
- The hosted database returned each client's own checklist and zero rows for both swapped identity checks. In the browser, Client A's checklist displayed only its assigned upload destination.
- Revoking Client A's grant took effect on reload while its MFA session was still active. The app displayed **Checklist unavailable** and omitted the upload link. Afterward, Client B completed MFA and still saw only its own upload destination.
- Eight unit tests, five PostgreSQL integration tests, typecheck, and build passed. EevoraDocs live email stayed off.

### Revocable synthetic uploads

Apply migration `0022_revocable_synthetic_upload.sql` before enabling `EEVORA_SYNTHETIC_PORTAL_UPLOADS=1` on the hosted synthetic preview. In this mode the checklist provides an in-app fixture upload instead of an external Dropbox link. It accepts the supplied synthetic file only, discards the bytes, and records a receipt for staff review. Each submission checks the MFA session and locks the matching active client grant before recording receipt. A form opened before revocation cannot submit after revocation commits.

The earlier Dropbox requests have their own access controls. Close previously distributed Dropbox File Requests at the provider before treating their URLs as revoked. Real-file storage, scanning, retention, and production approval are separate from this synthetic fixture path.

Hosted verification on December 18, 2026 used two synthetic clients in Just Doing the Books, LLC.

- Client A completed MFA and opened the upload form. After the grant was revoked, submitting the valid fixture from that same form returned **Submission unavailable**. The checklist item remained **Requested**, with zero portal receipts.
- Client B completed MFA and uploaded the same fixture after Client A's revocation. The portal confirmed receipt, PostgreSQL recorded one portal receipt, and the staff Verification queue showed the item as **Received**, awaiting review.
- Eight unit tests, five PostgreSQL integration tests, and the production build passed. EevoraDocs live email stayed off.

## Platform onboarding

On December 14, 2026, the Just Doing the Books Owner test session created a synthetic client and 2026 engagement, issued a checklist, recorded a receipt, and accepted it. The Verification Queue showed Received and cleared after acceptance. Direct navigation to Northline and Cedar was denied. Email Queue displayed simulation-only mode with live email off.

Migration `0018_owner_invitation_reissue.sql` lets a Platform Admin replace an expired or pending code for the same designated Owner. The old code immediately becomes invalid and the replacement expires in 24 hours. Accepted invitations cannot be replaced.

Apply migration `0017_platform_onboarding.sql` before deploying the console. On the synthetic database, an authorized database administrator provisions the initial Platform Admin by inserting that test account's exact Auth0 User ID into `platform_admins.subject`. A firm's Owner or Admin role alone grants no console access. Platform Admin grants no firm membership.

1. The Platform Admin signs in with MFA and opens `/platform`. Create the synthetic Just Doing the Books, LLC workspace using the exact Auth0 User ID of its designated Owner test account.
2. Copy the one-time invitation code and share it in the test session with the `/accept-owner` page. The code is stored as a hash, expires in 24 hours, and is bound to the designated Auth0 identity.
3. The Owner completes MFA and accepts the code. The new Owner membership opens the firm's Overview. Use a test identity with no other firm memberships when verifying denial on other firms.
4. Check that a different account cannot accept the invitation, a reused code fails, and the Platform Admin cannot see the firm's client records without a separate membership. Confirm that the scheduled simulation can discover the new firm's worker membership. Live delivery remains off.
