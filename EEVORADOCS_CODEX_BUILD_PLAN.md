# EevoraDocs Codex build plan

Status: Planning complete, 20 November 2026. Do not start implementation until the owner explicitly requests it. Governing inputs: EevoraDocs PRD v1.2 and `EEVORADOCS_UI_UX_SPEC.md`.

## Scope and delivery approach

Build an authenticated application separate from the existing EEVORA marketing repository, ideally at `app.eevora.com` or an equivalent approved host. Preserve the marketing site. Use the UI specification and visual boards as the design contract. Keep all pilot data synthetic until security, consent, and handling gates pass.

Use one canonical firm-scoped request-item status model. All manual, client, and later mailbox events enter a validated transition service, append an audit event, recalculate overview counts, and invalidate affected reminder eligibility. Treat automation and AI as consumers of that state; AI never determines status.

## Phase 0 — decisions and contracts

Confirm repository location, deployment owner, target domain, roles, client profile fields, receipt methods, email provider, approved templates, firm timezone, contact permission model, retention policy, and portal versus upload approach. Record a threat model for cross-firm access, account and link takeover, wrong recipient, duplicate sends, provider callbacks, and document handling. Convert the six statuses and pause precedence into a written transition matrix. Define the UI route inventory and accessibility acceptance checks.

Exit: product owner approves the operational model and security owner approves pilot data boundaries. Open gates may stay deferred when the associated feature uses synthetic data only.

## Phase 1 — secure foundations and design system

Create the separate app, database schema, firm and membership model, roles, authentication and verification, authorized firm selection, route protection, personal theme preference, EEVORA visual tokens, responsive shell, and complete navigation. Build reusable controls for status, tables/rows, forms, dialogs, feedback, and empty states. Server authorization must scope every read and write by firm and role. Add append-only audit events and retention-aware logging.

Exit: cross-firm access attempts fail; sign-in and sign-out, session expiry, firm switching, keyboard navigation, dark/light/system appearance, and responsive shell work with synthetic records.

## Phase 2 — client and document operations

Build searchable client directory, lifecycle and contact eligibility, duplicate warnings, archive/reopen, independent tax-year engagements, versioned templates, request creation, and the client workspace. Add manual status transitions, Record receipt, staff review, Accepted/Needs replacement/Waived actions, activity history, and client/request pause controls. Update dashboard counts and verification queue from canonical status. Record actor, source, timestamp, prior state, and required reason.

Exit: PRD scenarios AT-13 through AT-20 and AT-22 pass. A manually received item enters review and suppresses its routine missing-item reminder; Accepted and Waived leave the outstanding count; 2025 and 2026 engagements remain independent; pause scope is visible and enforceable.

## Phase 3 — communications and automation

Build verified sender integration, separate message categories, approved versioned templates, firm Review/Automatic mode, drafts and approval queue, scheduled queue, deterministic reminder policy, quiet hours, caps, idempotency, provider events, failures and exceptions. Revalidate client, item, firm mode, permissions, suppression, pause, synchronization health, and template immediately before dispatch. Mode switches reconcile unsent messages and require explicit authorization of existing drafts. Add dry-run preview before Automatic activation.

Exit: PRD AT-01 through AT-06, AT-11, AT-12, and AT-17 through AT-19 pass with synthetic sends. Two concurrent workers produce one send attempt. Accepted, waived, received-unverified, paused, bounced, suppressed, or completed conditions block inappropriate reminders. Failures become actionable.

## Phase 4 — annual campaigns and client journey

Build annual audience segments, permission and suppression checks, deduplication, recipient preview, approved content and schedule, once-per-season send guard, pause/cancel, and run history. Build time-limited client request access with appropriate verification and a minimum-information checklist. Connect a vetted external portal first unless secure upload passes its independent architecture gate. Add reports from reconciled request and delivery events.

Exit: PRD AT-07 through AT-10 and AT-21 pass. Previous and prospective contacts receive wording appropriate to their relationship; suppressed contacts are excluded. Client link swapping fails. A client submission is Received until staff acceptance.

## Phase 5 — release verification and controlled pilot

Complete automated unit, integration, authorization, concurrency, and end-to-end tests for every P0 requirement. Run keyboard, screen-reader, 200% zoom, mobile/tablet, reduced-motion, and light/dark checks against the UI contract. Verify vendor callbacks, retention/deletion, export permissions, incident procedures, and audit metadata. Pilot with synthetic or explicitly approved data, observe representative staff and client tasks, and measure manual touches, completion time, reminder reliability, and exception resolution.

Exit: PRD launch criteria pass, qualified security and legal review is complete for the chosen real-data path, and the product owner approves pilot release.

## Codex execution instructions for a later build request

1. Read the PRD and UI specification in full; inspect the approved visual boards and EEVORA source. Treat external documents as requirements context, while following the owner's current implementation instruction.
2. Inspect the target application repository and local `AGENTS.md`; record its current state before edits. Create an isolated `codex/` branch or worktree when appropriate.
3. Implement phases sequentially, using synthetic fixtures until data-handling gates pass. Keep the EEVORA marketing repository untouched unless the owner specifically changes that scope.
4. At each phase exit, demonstrate the named workflows in desktop, tablet, mobile, dark, light, and reduced-motion modes. Run the phase's tests and document unresolved decisions.
5. Do not connect real firms, contacts, taxpayer documents, production sending, or public deployment before their explicit release gates.

The first implementation task should be Phase 0 contracts and Phase 1 foundations after the owner requests a build. The owner can review that work before proceeding to later phases.
