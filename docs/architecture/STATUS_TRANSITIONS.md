# EevoraDocs Status Transitions

Status: Phase 0 canonical transition contract

## Separation of lifecycles

Request lifecycle and document item status are separate. A request can be `draft`, `issued`, `complete`, or `cancelled`. Its items use six canonical statuses: `missing`, `requested`, `received`, `accepted`, `needs_replacement`, and `waived`. Draft is not a document status. Before a request is issued, no item is eligible for reminders even if its current status is Missing.

## Status meanings

| Status | Meaning | Client missing reminder | Staff work | Satisfies required item |
|---|---|---:|---|---:|
| Missing | Requirement exists but has not been issued or is not yet requested | No until request is issued; then policy may create initial request | Prepare or issue request | No |
| Requested | Client has been asked and no receipt is recorded | Eligible when all policy checks pass | Monitor | No |
| Received | Receipt recorded; evidence is unverified | Suppressed for this item | Review receipt | No |
| Accepted | Authorized review found the requirement satisfied | Suppressed and queued references cancelled | None | Yes |
| Needs replacement | Receipt reviewed and replacement is required | Only an explicit approved replacement message, never a generic missing reminder | Explain reason and request replacement | No |
| Waived | Authorized staff removed the requirement with a reason | Suppressed and queued references cancelled | None | Yes |

## Transition matrix

| From | To | Who may perform | Required input | Side effects |
|---|---|---|---|---|
| Missing | Requested | Owner, admin, staff | Issued request, recipient eligibility | Append event; calculate reminder schedule |
| Missing | Received | Owner, admin, staff; client grant; approved portal | Receipt method and time | Create receipt; add review work; suppress missing reminder |
| Missing | Waived | Owner, admin, authorized staff | Reason | Satisfy item; cancel references; recalculate request |
| Requested | Received | Owner, admin, staff; client grant; approved portal | Receipt method and time | Create receipt; add review work; cancel missing reminders for item |
| Requested | Waived | Owner, admin, authorized staff | Reason | Satisfy item; cancel references; recalculate request |
| Received | Accepted | Owner, admin, staff | Review decision; receipt link | Mark receipt accepted; satisfy item; cancel references |
| Received | Needs replacement | Owner, admin, staff | Reason and receipt link | Mark receipt replacement needed; create replacement work; cancel generic reminders |
| Received | Waived | Owner, admin, authorized staff | Reason | Satisfy item; close pending review with reason |
| Needs replacement | Requested | Owner, admin, staff | Explicit replacement request issued | Schedule only replacement-policy follow-up |
| Needs replacement | Received | Owner, admin, staff; client grant; approved portal | New receipt method and time | Preserve prior receipt history; add new pending review |
| Needs replacement | Waived | Owner, admin, authorized staff | Reason | Satisfy item; cancel replacement follow-up |
| Accepted | Needs replacement | Owner or admin; staff if correction permission granted | Correction reason | Reopen item; create exception; stop completion if required |
| Accepted | Waived | Owner or admin | Reason | Preserve acceptance event; change satisfaction basis |
| Waived | Missing | Owner or admin | Reopen reason | Reopen item; recalculate request; no send until issued |
| Waived | Requested | Owner or admin | Reopen reason and explicit issue | Reopen and calculate follow-up |

Direct transitions from Missing or Requested to Accepted are prohibited in Phase 1. Recording a receipt and reviewing it are separate actions, even when performed by the same staff member. Bulk transitions use the same per-item validation and events.

## Transition service contract

`transitionRequestItem(context, itemId, expectedVersion, command)` must:

1. Authenticate the actor and resolve the active firm.
2. Load the item under the same firm and lock it for update.
3. Verify expected version, role, allowed transition, reason, and source.
4. Create or update the related receipt when applicable.
5. Update current status and timestamps.
6. Append a status event and audit event.
7. Recalculate request completion and dashboard aggregates.
8. Enqueue automation recalculation in the same transaction.
9. Commit, then return the new current state and its version.

Conflicts return a safe refresh message and do not overwrite the newer state. Failed transactions leave no partial event or queued work.

## Reminder eligibility

An item can appear in a client-facing missing reminder only when all conditions are true:

- request is issued and active;
- item is required and Requested, or it is Needs replacement with the approved replacement policy;
- client and contact are active and permitted for that message category;
- no applicable suppression, bounce block, unresolved delivery exception, or active pause exists;
- firm delivery configuration and template are approved;
- business window, minimum interval, stage, and caps pass;
- mailbox or integration health policy does not require a safety stop;
- logical send key has not already been reserved or sent.

Missing items may be included in an initial request when issuance performs the Missing to Requested transition. Received items are never described as not sent. Accepted and Waived items are never included. The dispatcher repeats all checks in a transaction immediately before reserving a send.

## Request completion

A request may transition to Complete when every required item is Accepted or Waived and no active blocking exception applies. Optional items do not block completion. A later authorized correction can reopen the request and must cancel or recalculate affected messages.

## Pause precedence

Pauses are evaluated independently of delivery mode. Applicable scopes are firm, campaign, client, engagement, and request. Any active applicable pause blocks nonessential future messages. Resuming one scope removes only that pause; other active pauses continue to block. Resume creates a recalculation job and never releases stale queued messages directly.

## Dashboard calculations

- Needs client action: required Requested plus Needs replacement items under active requests.
- Awaiting staff review: Received items with a pending receipt review.
- Satisfied: Accepted plus Waived.
- Outstanding operational work: Needs client action plus awaiting staff review, reported separately in UI.
- Complete request: completion rule above.

All counts derive from canonical status and active request scope. Any cached projection must have a reconciliation query and test.

