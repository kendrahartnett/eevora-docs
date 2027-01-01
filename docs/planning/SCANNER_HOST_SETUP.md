# Synthetic scanner host setup

Status: deployment files prepared; real container and hosted checks NOT yet run. No hosting account is connected. Do not enable private storage or describe the preview as verified until the checks below pass. Live email stays off.

## Proposed host

Use one Render Docker web service, separate from Vercel and Neon. Allocate 4 GiB RAM (ClamAV documents a 3 GiB minimum). Render currently lists 4 GB web-service compute at $85/month; owner must approve provider and spend before provisioning. Railway or an existing 4 GiB Linux host can run the same Dockerfile. This is a synthetic rehearsal, not approval for real tax files.

Connect the private GitHub repository to the approved host. Build context is repository root; Dockerfile is `infra/scanner/Dockerfile`. Its Docker-specific ignore file excludes secrets and unrelated application code. Disable automatic deployment initially; deploy the reviewed commit. Select a US region and one instance. Do not expose port 3310. The HTTPS endpoint forwards only to port 10000. `/healthz` is process liveness, NOT proof of scanner readiness.

Generate a random secret with at least 32 bytes of entropy in a password/secret manager. Store it as `EEVORA_SYNTHETIC_SCANNER_SECRET` on the host and in the Vercel deployment environment serving the synthetic preview. Do not paste it into chat, source, command history, or logs. The container needs no database, Auth0, Vercel, or mail credentials.

The unprivileged container starts with a successful FreshClam update, runs ClamAV bound to loopback, and refreshes signatures twice daily. It terminates if a child dies or the daily signature file is over 72 hours old. The gateway accepts one authenticated scan at a time, at most 4096 bytes, and times out slow bodies. No file bytes are written by the gateway. No user-controlled scan options or remote URLs are accepted. The image must be rebuilt regularly for Debian/Node/ClamAV security updates. Validate engine version and signature timestamp after deployment. Consider a signature volume after measuring update traffic; the initial configuration is ephemeral and re-downloads on deploy.

## Connect and verify in order

1. Build and run the container on the approved host. Inspect startup logs for successful signature loading, supported engine, and no restart loop. No secrets or file contents in logs.
2. Set `EEVORA_SYNTHETIC_SCANNER_URL=https://<host>/scan` and shared secret in a temporary local process secret environment. Run `node scripts/verify-hosted-scanner.mjs`. It requires benign=clean, harmless EICAR=infected, bad credentials=unavailable. Never substitute a mock scanner for this check.
3. Apply migration `0023_private_synthetic_documents.sql` with the approved direct Neon migration connection; verify constraints and restricted application roles. Keep Vercel app traffic pooled. Re-run isolation tests against the synthetic schema.
4. Store scanner URL and secret in Vercel. Enable `EEVORA_PRIVATE_SYNTHETIC_STORAGE=1` only in the synthetic environment, preserving all existing synthetic-only and email-disabled controls. Redeploy.
5. With Client B MFA and an eligible request, submit the supplied fixture. Confirm a single private row and a Received staff item, still awaiting human acceptance. Confirm ordinary staff/client SQL roles cannot read the byte table. There is no download endpoint.
6. Revoke Client A while its form is open; confirm submission denied and no stored bytes/receipt. Test another firm's request ID and another client's item.
7. Temporarily configure an invalid scanner credential in an isolated preview deployment; verify 503, rollback, unchanged request, and successful retry after restoring configuration. Do not disable scanning as a fallback.
8. Record deployment/commit IDs, signature/engine versions, timestamps, and non-sensitive evidence. Remove rehearsal fixtures according to the synthetic retention procedure.

The portal deliberately accepts only the exact benign fixture; EICAR is tested directly at the scanner gateway, not uploaded through the public form. Do not claim a hosted infected-file portal test has passed. Durable pending/infected quarantine, asynchronous scan retries, scoped downloads, private object storage, larger real files, retention/restore, and security review remain separate real-client gates. The current database transaction commits bytes and receipt only after clean scanning and final grant revalidation; failed scans roll back both.

Sources: [ClamAV Docker requirements](https://docs.clamav.net/manual/Installing/Docker.html), [Render pricing](https://render.com/pricing), [Render Docker deployment](https://render.com/docs/docker).
