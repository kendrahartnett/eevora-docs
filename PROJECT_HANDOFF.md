# EevoraDocs project handoff

EevoraDocs helps small accounting and tax firms manage clients, tax-year engagements, document checklists, receipts, and follow-up. Firm owners and staff use the same MFA sign-in and land on their firm's Overview. Platform administrators create firms and issue owner invitations. Clients use a separate request-scoped checklist with an MFA-backed, revocable grant. Staff review and accept documents separately from recording receipt.

## Start here

- Repository: private `kendrahartnett/eevora-docs`, default branch `main`. This is separate from the EEVORA marketing repository.
- Hosted app: [EevoraDocs](https://eevora-docs.vercel.app). The Vercel production alias serves a synthetic preview. Use fictional data and keep live email disabled.
- Read [AGENTS.md](AGENTS.md), [README](README.md), the [architecture](docs/architecture/ARCHITECTURE.md), [threat model](docs/architecture/SECURITY_THREAT_MODEL.md), and [preview runbook](docs/planning/HOSTED_SYNTHETIC_PREVIEW.md). Older runbook entries describe the configuration at the time of each exercise.
- Preserve Violet Continuity, including a dark navigation shell, light and dark dashboard themes, responsive layouts, visible keyboard focus, and reduced-motion support.

## Architecture and workflows

Next.js App Router and TypeScript use Drizzle and `pg` with PostgreSQL. The hosted app uses pooled Neon connections and dedicated app and checklist roles. Apply versioned SQL in `drizzle/` through the direct migration connection. Firm authorization and PostgreSQL RLS protect staff records. Checklist routes resolve the request, client, and firm server-side from the token and authenticated subject. Auth0 supplies sign-in and MFA proof. Keep the two Post Login Actions in challenge-then-confirm order and preserve MFA enforcement in the app.

Staff can manage clients, engagements, requests, receipts, review, reminders, draft approvals, campaigns, reports, and owner exports. Vercel Cron invokes the synthetic mail/campaign cycle. The pg-boss checklist worker is a separate long-running process. A Next.js deployment alone does not start that process. See [Phase 5 verification](docs/planning/PHASE_5_VERIFICATION.md) for check history and outstanding verification.

Phase 6 rehearsed the Dropbox handoff, manual receipt, and acceptance. Later changes added per-client destinations, authenticated checklist access, and an EevoraDocs fixture-only upload that rechecks access even when the form was opened before revocation. The merged implementation records receipt and discards the fixture bytes. A disclosed external Dropbox URL has its own provider-side access lifecycle.

## Work in progress and next steps

The private-storage and ClamAV prototype was local on `codex/private-document-quarantine` when this handoff was written. A fresh clone of `main` won't contain those edits. Preserve or transfer that working tree separately if continuing the prototype. It contains migration 0023, scanner adapter and gateway, container files, and a fixture-only upload path that commits private PostgreSQL bytes and receipt after a clean scan and final access check. Mock tests, typecheck, and build passed. Real ClamAV and the Vercel quarantine flow are pending.

For a free synthetic rehearsal, run ClamAV and the gateway on an existing machine with enough memory and expose only the bearer-authenticated gateway through a temporary Cloudflare Quick Tunnel. Keep clamd on loopback. Store the tunnel HTTPS URL and a fresh scanner secret in the synthetic preview's environment. The machine and tunnel must stay running for the test. The URL changes on restart. Shut down the tunnel and remove or rotate the temporary secret when finished. For repeatable hosted tests, compare hourly Linux VMs with 4 GiB RAM. [Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) · [ClamAV memory guidance](https://docs.clamav.net/manual/Installing/Docker.html)

Next, test ClamAV directly with the benign fixture and harmless EICAR test string. Verify the final migration and role restrictions, then enable the scanner in the synthetic preview. Confirm a clean upload creates one private row and a Received item. Confirm an outage and revoked or mismatched access leave no bytes or receipt. The portal allowlists the benign fixture, so EICAR detection is a separate gateway test. Before real data, complete durable private storage, scan retries and retention, scoped staff downloads, recovery and incident drills, and provider and security review.

## Account transfer and verification

1. Give the receiving operator appropriate access to GitHub, the Vercel project, Neon, and the Auth0 tenant. If Dropbox rehearsal continues, transfer access to the synthetic sandbox or create replacement request links. Preserve the existing Vercel domain or update Auth0 callbacks/logout URLs and app base URL together.
2. Confirm the Vercel Git integration, production branch, domain, cron, and environment scopes. Inventory configuration from the preview runbook. Recreate credentials in provider secret stores and verify the new deployment before revoking old credentials. Keep database URIs, Auth0 secrets, Auth0 test identities, checklist URLs, and Dropbox request URLs out of Git and handoff messages.
3. Confirm Vercel uses the dedicated synthetic Neon branch and database. Keep direct migration credentials separate from pooled app credentials. If replacing Auth0, relink synthetic staff memberships and client grants to the new issuer's test identities through the approved admin process.
4. Read the repo instructions, install dependencies with `npm ci`, and use the documented local PostgreSQL setup. Run `npm run db:migrate:local`, `npm test`, `npm run test:rls`, `npm run typecheck`, and `npm run build`. Verify Auth0 MFA, staff and client isolation, request creation, upload revocation, simulated email, and owner export on the deployed commit. Record results and any remaining checks.
