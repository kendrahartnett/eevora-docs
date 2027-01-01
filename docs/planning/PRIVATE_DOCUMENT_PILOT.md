# Private document pilot

Limit the first real-client rollout to one approved firm and one document workflow. Reuse Auth0 MFA, client grants, checklist links, staff review, and manual acceptance. Keep live email outside this rollout.

## 1. Prove quarantine and scanning with synthetic files

The local prototype writes small fixtures under opaque keys and records clean, infected, and unavailable verdicts. It exposes no download route. The ClamAV adapter uses the loopback INSTREAM protocol. Local tests use a simulated scanner. Finish by running the adapter against a maintained ClamAV engine and current signatures with a benign fixture and an approved antivirus test fixture.

## 2. Connect the hosted upload path

The fixture-only implementation uses private PostgreSQL storage and an authenticated HTTPS scanner gateway. Apply migration `0023_private_synthetic_documents.sql`. Run `node scripts/synthetic-scanner.mjs` beside a loopback ClamAV daemon and put an HTTPS reverse proxy in front of the gateway. Configure `EEVORA_SYNTHETIC_SCANNER_URL` with the gateway's `/scan` URL and store the shared `EEVORA_SYNTHETIC_SCANNER_SECRET` in both environments. Enable `EEVORA_PRIVATE_SYNTHETIC_STORAGE=1` after verifying the gateway against a real scanner. Fixture storage and receipt commit together after a clean scan and final access check. An infected result, scanner failure, or revoked grant rolls back both. There is no document download endpoint.

Choose one private object store and one scanner host. Use a separate environment and credentials for the synthetic rehearsal. Store firm, client, request item, object key, scan state, and expiry in PostgreSQL with tenant-scoped foreign keys and RLS. Recheck MFA, client grant, request ownership, and quota at upload and finalization. Keep pending, infected, and unavailable objects inaccessible. Retry scan jobs idempotently and bound orphan retention. Allow only agreed file types, check content and size, and defer archives.

Only after a clean result should staff see the receipt and get access through a scoped, audited download. Keep human acceptance as a separate action. Verify expired and revoked access, cross-client and cross-firm reads and writes, scan outage, duplicate submissions, failed finalization, and cleanup on the hosted synthetic environment.

## 3. Run operational review during the hosted build

Approve storage and scanner providers, data location, key and credential management, retention and deletion rules, backup restoration, and incident response. Exercise deletion and restore with synthetic objects. Run the hosted workflow with representative client and staff testers. Capture accessibility and recovery issues while testing the same narrow workflow.

## 4. Release the limited real-client pilot

Complete qualified security and privacy review and obtain owner sign-off. Verify the production environment, access audit, monitoring, revocation, recovery, and intake shutdown before enabling any real files. Leave bulk import, archives, external mail ingestion, and live sending for separate decisions.

See the [security threat model](../architecture/SECURITY_THREAT_MODEL.md) and [hosted synthetic preview runbook](HOSTED_SYNTHETIC_PREVIEW.md).
