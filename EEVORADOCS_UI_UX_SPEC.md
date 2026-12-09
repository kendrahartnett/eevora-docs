# EevoraDocs UI and UX specification

Status: Final design baseline, 20 November 2026. Source: approved Violet Continuity refinements and EevoraDocs PRD v1.2. This specifies behavior and presentation; it does not authorize implementation.

## Product principles

The authenticated application is separate from the EEVORA marketing site. Staff begin at sign-in unless they have a valid session, in which case they enter their authorized firm overview. Every view shows the active firm. Client, engagement, and message records remain scoped to it. The core workflow is request, record receipt, review, resolve, and explain follow-up. Document receipt never implies acceptance.

Use plain labels, one primary action per view, visible manual controls, and no sensitive document previews on dashboards. Show why automated email is scheduled or blocked. Fictional examples are marked Demo data.

## Visual system

Use EEVORA's faceted E artwork, Space Grotesk for headings, Manrope for interface text, the thin violet header rule, and restrained connected-line artwork on login only. Dark tokens: background `#0b0b12`, surface `#121019`, foreground `#f6f4fa`, muted `#b1aabb`, accent `#c084ff`, action `#7934dc`. Light mode keeps the dark header and navigation; its work area uses `#f6f4fa`, white fields, `#191322` text, `#62576e` secondary text, and `#6824b8` links. Use 7px button corners, thin dividers, and limited elevation. Body text is 14–16px; editable fields are at least 16px; touch targets at least 44px. Status meaning always has text and an icon.

The signed-in header has a labeled Light/Dark control; mobile has an Appearance menu with Light, Dark, and System. Dark is the initial default. Preference belongs to the user and persists across authorized firm workspaces. Switching theme changes color without resetting forms, selection, or scroll. Login stays dark.

## Navigation and layout

Desktop uses a 64px header and 232px dark sidebar. Group destinations as Work: Overview, Clients, Document Requests, Incoming Files; Follow-up: Automations, Email Queue, Annual Campaigns; Manage: Exceptions, Reports, Settings. Incoming Files is described as Receipts and verification. Active destination has a violet tint and visible marker. The firm selector precedes navigation. At tablet width, use a labeled drawer and stack support content below primary content. At mobile width, use the same complete drawer, compact firm and appearance controls, and readable rows rather than compressed tables. The drawer traps focus while open; Escape and Close return focus to Menu.

## Screens

**Sign-in.** Desktop separates EEVORA artwork from a 400px form. Mobile removes large art. Persistent Email and Password labels, password visibility, recovery, support, and a single Sign in action remain visible. Include submitting, generic invalid-credential error, conditional verification, recovery request and neutral confirmation, session expiry, and authorized-firm selection when membership spans firms. Never reveal account existence in recovery. Restore only an authorized destination after sign-in.

**Overview.** Show active firm, date, Create request, effective email delivery mode, and four actionable aggregates: active clients, items needing client action, receipts awaiting staff review, and exceptions. The attention queue prioritizes receipts, exceptions, and drafts awaiting approval. A support column shows the next email run with mode, approved template, and eligibility explanation, plus the next annual campaign. Counts open prefiltered lists. Prepared, queued, sent, paused, cancelled, and failed messages have distinct labels. Empty, loading, partial-failure, and stale-data states preserve the layout and offer a clear next action.

**Clients directory.** Search by name or email; filter by relationship, tax year, and document state. Create, edit, archive, and reopen are role-aware. Duplicate warnings appear before save. List rows expose only the operational summary needed to choose a client.

**Client workspace.** Header shows client, relationship, collapsed contact details, selected tax-year engagement and service, Create request, and Record receipt. Tabs are Documents, Requests, Email history, Activity. The Documents table or mobile rows show requirement, required/optional state, canonical status, receipt method, last change, and next action. Statuses are Missing, Requested, Received (unverified), Accepted, Needs replacement, and Waived. Received uses a pending icon; Accepted uses confirmation. Waived and Needs replacement require a reason. Changes show actor, source, and time in Activity. Changing year never carries prior-year status into another engagement.

Record receipt asks for requirement, receipt method, date, and optional operational note. It sets Received (unverified) and creates staff review work. Review offers Accept or Needs replacement with reason where needed. Direct upload UI is deferred until the secure collection decision is approved. Email history lists subject, delivery state, time, mode, and template version; body opens only by deliberate action. Follow-up shows effective mode, pause scope and reason, next eligible run or reason none exists, and a Why scheduled/Why not scheduled explanation. Resume previews a recalculated future schedule and never flushes old jobs.

**Document Requests and templates.** Create or copy a versioned template; select client, engagement, items, due dates, recipient, and approved delivery policy. Review the final request and recipient before issue. An issued request keeps its template version. Editing a checklist shows the effect on notifications before save.

**Incoming Files.** A staff queue combines secure portal receipts, external portal references, and manually recorded receipts. Each row identifies client, engagement, item, receipt source, review age, and action. Ambiguous matches require staff assignment. File names alone never cause acceptance.

**Automations and Email Queue.** Automations exposes firm Review or Automatic mode, cadence, caps, business window, approved templates, and pause controls to authorized users. Mode changes preview affected queued items and require explicit authorization; switching to Automatic never releases draft backlog silently. Email Queue separates drafts needing approval, scheduled, sent, cancelled, and failed items. Each message explains trigger, outstanding items, recipient eligibility, template version, and approval path. Revalidate at send time.

**Annual Campaigns.** Show eligible current, previous, and consented prospective segments; excluded, suppressed, and duplicate recipients; template and sender; schedule; dry-run preview; approval; and run history. Use relationship wording that does not imply an engagement for previous or prospective contacts. Pause and cancellation are visible.

**Exceptions.** Each item has reason, owner, status, age, affected client/request, and a next action: assign, snooze, retry, contact, waive, or resolve as permitted. Opening an exception reveals why automation stopped or changed. Resolve records actor and reason.

**Reports and Settings.** Reports show definitions for completion, aging, reminders, and failures, with accessible table alternatives and filters. Settings covers firm, membership and roles, sender verification, email mode, privacy/retention, and personal appearance. Permission gates explain unavailable actions without exposing another firm's data.

**Client request page.** The external client sees only their own checklist, due dates, progress, and a secure submission or approved external portal path. Use a time-limited link and appropriate verification. Submission confirmation says Received and awaiting staff review, never Accepted.

## Interactions and motion

Navigation drawer settles in about 220ms; focus management is required. Save feedback transitions in about 160ms after the operation completes; disable duplicate submission while pending, retain entered data on failure, and keep rows in place when counters update. Theme color transition is about 120ms. Hover may move a button by 1px or tint a row, without changing layout. Signed-in workspaces have no looping motion. Under reduced-motion preference, remove sliding, lifting, pulsing, and animated theme transitions. EEVORA login artwork may have one restrained entrance, with form usable immediately and a pause control if any motion repeats.

## Accessibility and privacy

Target WCAG 2.2 AA across staff and client flows. Validate keyboard navigation, visible focus, error association, announcements of save results, 200% zoom, screen readers, and touch sizing. Avoid color-only statuses. Dialogs and sheets label their purpose, trap focus, and return focus on close. No client document content, financial values, IDs, or email bodies appear in decorative surfaces or routine notifications. Activity records minimum necessary metadata. Use user and firm permissions for every visible action and enforce them server-side.

## Decisions and open gates

Approved: Violet Continuity with optional light mode; human acceptance of receipts; explicit firm Review/Automatic modes; clear pause scope; complete navigation; manual receipt recording. Open before production with real data: secure upload versus vetted portal integration, guest verification method, actual receipt methods and profile fields, email provider and sending domain, tax templates, retention policy, role matrix, and communication permissions. These do not block building the approved interface against synthetic data.

## Visual references

See `C:/Users/rmwes/.codex/visualizations/2026/11/20/01a1f9bb-0746-7b52-b211-832a506b8e09/eevoradocs-login-design.png`, `eevoradocs-dashboard-refinement-v2.png`, `eevoradocs-client-workspace-refinement-v2.png`, and `eevoradocs-navigation-motion-refinement-v2.png` in the same folder.
