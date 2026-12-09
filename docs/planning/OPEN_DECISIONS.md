# EevoraDocs Open Decisions

Status: Owner decisions and validation work identified in Phase 0

The owner approved the five decisions below on December 9, 2026. Phase 1 remains on hold pending separate authorization.

## Approved decisions

- **OD-01 — Repository.** Use this workspace for the separate authenticated product. The approved private remote is `https://github.com/kendrahartnett/eevora-docs`. Verify existence and private visibility before configuring the remote or pushing.
- **OD-03 — Identity.** Start with Auth0 Free for invite-only Universal Login, branding, and passkey evaluation using synthetic accounts. EevoraDocs owns firm membership and permissions. Mandatory staff MFA remains a rollout requirement. Confirm the staff sign-in method and plan entitlement before live staff access.
- **OD-05 — Roles.** Owners and Admins approve drafts. Staff can prepare drafts and perform firm-scoped client and document work. Admins manage Staff, run campaigns, and can pause sends immediately. Owners control Admin appointments, ownership transfer, and enabling Automatic delivery.
- **OD-18 — Isolation.** Enable PostgreSQL RLS after pooled web and worker isolation tests pass. Require it before introducing real client data.
- **OD-19 — Queue.** Use `pg-boss` with PostgreSQL and a separate worker. Verify transactional rollback, dispatch deduplication, and send-time revalidation with synthetic data.

## Remaining decisions

| ID | Decision | Recommended default | Owner | Needed by | Impact if deferred |
|---|---|---|---|---|---|

| OD-02 | Application domain and deployment owner | Reserve `app.eevora.com`; use separate environments | Product owner | Before staging | Local work can proceed |

| OD-04 | Hosting and PostgreSQL vendor/region | One managed platform with private networking, PITR, and US region if customer policy requires it | Engineering/security owner | Before environment setup | Local schema work can proceed |

| OD-06 | Required client profile fields | Display name and primary email only for initial workflow; add fields after pilot validation | Product owner/pilot customer | Client directory design validation | Schema supports optional contacts |
| OD-07 | Receipt methods and operational notes | In person, postal mail, email reference, external portal, client link, other; short optional note | Product owner/pilot customer | Phase 2 | Use proposed enum with migration path |
| OD-08 | Secure document collection | Vetted external portal integration first | Product/security owner | Before client submission pilot | Direct upload remains disabled |
| OD-09 | Guest client verification | Time-limited single-request link plus step-up verification based on sensitivity | Security/product owner | Before client page implementation | Staff-only workflow can proceed |
| OD-10 | Transactional email provider and verified domain | Evaluate Resend plus at least one alternative for security, webhooks, idempotency, suppression, and DPA | Product/security owner | Phase 3 | Fake provider only |
| OD-11 | Firm timezone and business hours defaults | Firm-selected IANA timezone; weekdays 9:00–17:00 as setup choice, no silent universal default | Product owner | Automation configuration | Use synthetic America/Chicago fixtures |
| OD-12 | Reminder cadence and caps | Proposed day 0, day 7, day 14, then exception; owner approves before activation | Product/pilot customer | Phase 3 | Scheduler tests use versioned fixture policy |
| OD-13 | First-message approval rule | Require human approval for first request until firm explicitly authorizes category | Product/security owner | Phase 3 | Safer review behavior remains |
| OD-14 | Contact permission and suppression policy | Separate transactional and annual outreach eligibility; unknown annual permission excludes recipient | Product/legal owner | Campaign and live email | Campaign sending remains disabled |
| OD-15 | Tax-year checklist templates | Obtain actual template items from pilot customer; version every approved template | Product/pilot customer | Phase 2 templates | Use synthetic checklist |
| OD-16 | Retention, deletion, export, and backup policy | Minimize by data class; no final period until legal/security review | Product/legal/security owner | Before real data | Synthetic data only |
| OD-17 | Field encryption and key-management provider | Select after hosting provider; separate key access from database access where feasible | Security owner | Before real contact data | Synthetic values only |

| OD-20 | Inbox/attachment integration | Defer; start with delivery callbacks and manual receipt recording | Product/security owner | Post-pilot or later phase | No mailbox access |
| OD-21 | AI drafting provider and scope | Defer; deterministic templates function without AI | Product/privacy owner | P1 feature phase | No impact on core workflow |
| OD-22 | Analytics and product telemetry | Privacy-preserving operational metrics only; no document or message content | Product/privacy owner | Before pilot analytics | Server metrics only |
| OD-23 | Customer support access | No cross-firm support impersonation in MVP | Product/security owner | Before support tooling | Support uses customer-led screen sharing and audit-safe diagnostics |
| OD-24 | Accessibility test participants and devices | Include representative nontechnical staff and client users; define supported browser matrix | Product owner | Before controlled pilot | Automated checks can begin earlier |

## Remaining gates

OD-04 is needed before shared environments. Confirm paid Auth0 entitlements before any procurement. Real client data requires the RLS gate and the applicable security and privacy reviews.

## Validations outside engineering

- Interview 5–8 staff across at least 3 firms and observe a real request workflow using consented or synthetic examples.
- Confirm client fields, receipt methods, role delegation, cadence, checklist items, and existing portal/email tools with the pilot customer.
- Obtain qualified security and legal review for privacy, safeguards, communications classifications, suppression, retention, vendors, and real-data pilot agreements.
- Benchmark the staff and client journeys against current alternatives without making unverified product or price claims.

## Resolved Phase 0 decisions

- The marketing application stays separate and unchanged.
- Violet Continuity remains the product design direction with optional light mode.
- PostgreSQL is canonical; Google Sheets is not production state.
- Canonical item statuses are Missing, Requested, Received, Accepted, Needs replacement, and Waived.
- Request Draft is a request lifecycle state, not an item status.
- Received suppresses client missing reminders and creates staff review work.
- Review and Automatic are delivery modes; pauses are scoped overrides.
- AI cannot verify documents or control delivery eligibility.
- Phase 1 uses synthetic data and no live sends, production accounts, or document bytes.

