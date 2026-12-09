# EevoraDocs Security Threat Model

Status: Phase 0 threat model for synthetic-data development

## Scope and security posture

EevoraDocs will process contact data, engagement metadata, document request status, and email delivery records. Future versions may reference or store tax documents. The consequence of cross-firm disclosure, wrong-recipient email, account takeover, or unsafe attachment handling is high. Phase 1 therefore uses synthetic data and no live email or document storage.

This threat model guides product design and engineering. Legal and regulatory applicability, vendor agreements, customer WISP responsibilities, retention, and incident obligations require qualified review before real data.

## Assets

- Firm membership, roles, and settings
- Client identity and contact details
- Tax-year engagement and requirement metadata
- Document receipt and review status
- Message content, recipient eligibility, suppression, and delivery history
- Audit records and security events
- Authentication sessions and client access grants
- Provider secrets, webhook secrets, database credentials, and encryption keys
- Future document bytes and attachment metadata

## Trust boundaries

1. Staff browser to Next.js application.
2. Client secure-link browser to narrow request experience.
3. Next.js and worker processes to PostgreSQL.
4. Worker to email provider.
5. Email provider to webhook endpoint.
6. Future external portal or mailbox integration to ingestion adapter.
7. Application to identity provider.

Every boundary authenticates its caller, validates input, limits data, and creates an appropriate audit or operational event.

## Threats and controls

| Threat | Primary controls | Verification |
|---|---|---|
| Cross-firm IDOR or enumeration | Firm context required in data access; composite firm foreign keys; opaque UUIDs; permission checks on reads and writes; RLS defense in depth | Negative tests for every route, action, export, job, and client identifier |
| Stale or forged role | Short server-side session verification; membership loaded from database for sensitive actions; role-change session revocation | Change role during session and verify immediate denial |
| Account takeover | Managed OIDC, MFA requirement, secure recovery, session rotation/revocation, rate limits, anomaly logging | Provider configuration review and end-to-end recovery tests |
| Session theft or CSRF | Secure HTTP-only SameSite cookies, TLS, origin checks, CSRF protections for non-Server-Action endpoints, no tokens in local storage | Cookie and cross-origin tests |
| Client link theft or ID swap | High-entropy token stored as hash; narrow request scope; expiry, revocation, attempt limits, appropriate verification; no sequential IDs | Swap request IDs, replay expired links, brute-force and revocation tests |
| Wrong-recipient email | Verified contact, preview, category permission, suppression, dry run, send-time revalidation, minimal message content, secure links | Synthetic recipient-change and stale-contact tests |
| Duplicate or stale reminder | Logical send key, unique send attempt, settings version, row lock, send-time status check, ambiguous-send reconciliation | Concurrent-worker and accept-before-send tests |
| Forged or replayed webhook | Raw-body signature verification, timestamp tolerance, provider account check, event ID uniqueness, bounded body size | Invalid signature, old timestamp, and duplicate event tests |
| SQL injection or unsafe query | Drizzle parameterization; no interpolated SQL for user values; allowlisted sort/filter fields | Static review and hostile input tests |
| Mass assignment | Explicit command schemas and field allowlists; authorization per capability; server-owned firm/actor fields | Attempt to set role, firm, status actor, and approval fields from client input |
| Sensitive logging | Central redaction; structured allowlisted fields; hash IP where needed; no bodies, tokens, notes, files, or full email addresses | Automated log-capture tests and periodic sampling |
| Audit tampering | Append-only table permissions; no update/delete in application role; correlation IDs; restricted exports | Database privilege tests and attempted mutation tests |
| Free-text data leakage | Short operational note fields, guidance, restricted display/export, retention, no AI forwarding | Length/content tests and UI review |
| Prompt injection or AI exfiltration | AI disabled in Phase 1; later allow only approved templates and minimal structured metadata; treat output as untrusted | Provider-boundary tests before enabling AI |
| Malicious upload | No direct upload before gate; future private storage, quarantine, malware scan, type/size checks, signed access, download headers, retention and audit | Dedicated upload threat model and adversarial file tests |
| Spoofed mailbox content | Mailbox parsing deferred; future signed provider source, safe metadata, no automatic match/accept, quarantine attachments | Candidate remains unverified; spoof tests |
| Denial of service or abuse | Request/body limits, rate limits, queue caps, per-firm volume caps, timeout and circuit breakers | Load and quota tests |
| Dependency or supply-chain compromise | Lockfile, minimal dependencies, automated advisory review, provenance where supported, controlled upgrades | CI audit and release review |
| Backup disclosure or failed deletion | Encrypted backups, access restriction, tested restore, retention schedule, deletion design including backups | Restore drill and deletion verification |

## Authentication requirements

- Staff MFA before any real-data pilot; phishing-resistant methods preferred.
- Hosted provider login or equally reviewed secure flow; application never stores staff passwords if a managed provider is selected.
- Generic sign-in and recovery errors that do not enumerate accounts.
- Session rotation after login, verification, and privilege changes.
- Revocation on membership suspension, firm suspension, credential concern, and ownership transfer.
- Sensitive settings changes require recent authentication.
- Break-glass access, if ever added, requires a separate owner-approved design and prominent audit; it is absent from MVP.

## Tenant isolation requirements

The application resolves firm context from an active membership and an explicit selected firm. Firm ID from URL, form, or job payload is never trusted by itself. Repository functions accept a verified context. Web jobs re-load firm status and entity ownership. Client grants cannot access staff routes. Database constraints prevent cross-firm relationships, and RLS is added after pooled-connection context tests prove it safe.

Automated authorization tests must cover list, search, count, detail, mutation, export, activity, webhook-derived updates, background jobs, and error behavior. A denial must not reveal whether another firm's record exists.

## Tax client information handling

- Collect the minimum contact and operational metadata needed for the workflow.
- Separate contact details from dashboard aggregates and decorative UI.
- Encrypt transport everywhere and use provider/database encryption at rest; add field encryption for sensitive contact values before real data.
- Prohibit SSNs, tax returns, bank data, identity document contents, and document attachments in AI inputs, logs, analytics, support tools, and email.
- Use secure portal links for document transfer; email attachments are discouraged and not stored in Phase 1.
- Define data classification, retention, deletion, export, incident response, vendor responsibility, and access review before pilot.
- Keep audit metadata minimal while preserving who changed consequential state and when.

## Future attachment and mailbox integration gate

No production mailbox or attachment connection may be enabled until owner and security approval covers:

1. Provider OAuth scopes limited to the minimum mailbox or webhook data.
2. Token encryption, rotation, revocation, and compromise response.
3. Source authenticity and webhook signature validation.
4. Private quarantine storage with unique opaque keys.
5. Malware scanning before any staff download or content processing.
6. MIME/content sniffing, archive recursion and decompression limits, file count/size limits, and dangerous type policy.
7. Filename sanitization and safe response headers.
8. Short-lived authorized download links, firm scope, and download audit.
9. Retention, deletion, backup handling, and legal hold behavior.
10. No automatic acceptance from filename, sender, or AI classification.
11. No raw attachment content sent to a general LLM.
12. Tests for mismatched client, spoofed sender, malicious file, cross-firm key, replayed webhook, and scanner outage.

If this gate is not met, EevoraDocs records status and links to a vetted external portal.

## Secrets and environments

Use a deployment secret manager and separate keys per environment. Never commit `.env` files or use production secrets locally. Rotate database, identity, email, webhook, encryption, and client-link signing material independently. Restrict production access by role, log access, and require MFA. Synthetic development data must be visibly fictional and cannot be copied from customer systems.

## Incident and operational readiness gates

Before real data, define severity levels, contacts, containment, credential rotation, firm notification process, forensic log retention, backup restore, and post-incident review. Test firm suspension to block sessions and jobs. Test sender disablement, global automation pause, client grant revocation, and queue drain without sending.

## Residual risks and approvals

- The chosen identity and email providers become subprocessors and require owner, privacy, and security review.
- Client secure-link verification strength depends on actual document sensitivity and user research.
- RLS does not replace correct application authorization and can be misconfigured under pooling.
- Email delivery can be accepted by a provider without a response reaching EevoraDocs; reconciliation reduces but does not eliminate operational ambiguity.
- Direct document storage remains out of scope until its security design is separately approved.

