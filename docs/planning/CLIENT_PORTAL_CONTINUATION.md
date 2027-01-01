# Client portal continuation

Start with README.md and PROJECT_HANDOFF.md. GitHub main contains the merged synthetic pilot. The private storage, ClamAV gateway, and test-host Auth0 changes are still in the local working tree on codex/private-document-quarantine. Transfer those changes separately from the repository. Exclude .env files, checklist tokens, scanner credentials, and test account passwords.

## Verified and pending

- Real ClamAV through Cloudflare Quick Tunnel returned clean for the benign fixture, detected harmless EICAR, and blocked an invalid credential.
- Migration 0023 was applied on the synthetic Neon branch. RLS is forced and the checklist role cannot read stored bytes.
- Client B completed MFA using a replacement synthetic account on the protected test host. The clean, outage, and revocation test items remained Requested with no private rows at the last database check.
- The browser helper fails to start after the workspace move. The tester must submit in their browser unless that connection is repaired.
- Keep all tests synthetic and live email off.

## Make the workflow reliable

1. Fix the success message. A query parameter currently controls the Received banner. Show confirmation only when the authenticated checklist read finds a committed receipt for the selected item. Add a regression check for a forged or stale success URL.
2. Add a non-sensitive correlation ID and structured outcomes for uploaded, scan unavailable, denied, and receipt committed. Never log the checklist token, filename, bytes, or identity. Record the deployment and test item alongside each rehearsal so Vercel logs and Neon can be compared.
3. Rehearse with the protected test alias, the exact Auth0 callback for that alias, and a fresh authenticated scanner endpoint. Capture HTTP 303 and a committed private record plus Received for clean, HTTP 503 and no committed row or event for outage, and HTTP 404 and no committed row or event for a revoked grant. Restore the synthetic grant after the rehearsal if needed. Quick Tunnel is a temporary test tool.
4. Move checklist rendering into a branded, responsive UI with the existing Violet Continuity tokens. Keep the upload submission server-authorized. Show a clear request item selector, selected filename, submitting state, accessible status announcements, and specific recovery instructions for scanner outages. Keep private-file download out of this synthetic rehearsal.
5. Before real client use, finish durable quarantine and scoped staff downloads, retries and cleanup, retention and restore, and security and provider review.

Migration 0024 now verifies the committed private file and Received event before rendering confirmation. The checklist has responsive light and dark styling. The hosted success, outage, and revocation walkthrough still requires a live scanner and a synthetic client session.
