# EevoraDocs Automation Contracts

Status: Phase 0 proposal for deterministic, explainable automation

## Safety principles

Automation consumes canonical status; it never creates a separate truth. Every queued message is a proposal until send-time revalidation reserves it. Review and Automatic modes share the same eligibility, template, suppression, idempotency, audit, and provider path. A pause is an override, not a delivery mode. AI is outside the critical path.

## Configured mode and effective state

`firm_automation_settings.delivery_mode` is `review` or `automatic`.

- Review: eligible messages become drafts. An Owner or Admin reviews and approves a specific rendered message. Approval does not bypass send-time revalidation.
- Automatic: eligible messages using an approved template version may be scheduled without per-message approval. The initial request and annual campaign still follow any additional approval rule defined for their category.
- Paused: an active scoped pause blocks scheduling or dispatch while leaving the configured mode unchanged.

The UI must display both configured mode and effective state, for example `Automatic / Client paused`.

## Safe mode transitions

### Review to Automatic

1. The Owner requests the change.
2. System generates a dry-run showing approved templates, verified senders, eligible categories, scheduled messages, drafts, exclusions, and unresolved failures.
3. Actor confirms the future effective time and the categories authorized for automatic delivery.
4. Change is committed with a new settings version and audit event.
5. Existing drafts remain drafts. They become automatically eligible only through a separate, explicit bulk authorization that lists affected messages and revalidates each one.
6. A recomputation job schedules newly eligible future messages.

### Automatic to Review

An Owner or Admin can switch to Review or immediately pause firm sends.

1. Commit the mode change and increment settings version.
2. Prevent new automatic reservations immediately.
3. Cancel or convert unsent scheduled messages to drafts according to category policy.
4. A worker already holding a message must fail revalidation when it observes the new settings version.
5. Sent messages remain immutable; ambiguous in-flight attempts go to reconciliation.

### Any mode to or from pause

Creating a pause prevents future reservation for its scope and cancels or marks affected unsent schedules for recomputation. Resuming enqueues recalculation; it never sends immediately or flushes a backlog. Existing drafts remain drafts.

## Transactional event to job flow

Consequential writes create domain records, audit records, and a queue job within one database transaction using the queue's transaction support. If queue integration cannot share the Drizzle transaction reliably, use an application outbox table written in the same transaction and a relay worker. Do not use a non-transactional fire-and-forget enqueue.

Core queue names:

| Queue | Trigger | Purpose | Uniqueness |
|---|---|---|---|
| `automation.recalculate` | Status, request, pause, permission, template, or mode change | Recompute future eligibility for one bounded scope | Debounce by firm plus entity plus state version |
| `reminder.plan` | Recalculation or cadence schedule | Materialize draft or scheduled message candidates | Firm, request, stage, policy version |
| `message.dispatch` | Approved draft or matured schedule | Revalidate and reserve an external send | Logical send key |
| `message.reconcile` | Timeout or ambiguous provider response | Determine whether provider accepted a send | Send attempt ID |
| `webhook.process` | Verified provider event | Deduplicate and update delivery state | Provider plus provider event ID |
| `exception.escalate` | Due or failed operational task | Create one actionable exception | Exception deduplication key |
| `retention.apply` | Retention schedule | Delete or anonymize approved data classes | Policy version plus batch window |

Jobs contain firm ID, target entity ID, expected version, correlation ID, and reason. They do not contain document contents, full recipient addresses, email bodies, secrets, or reusable secure links.

## Planning contract

The planner loads a consistent snapshot and calculates:

- current required items and canonical statuses;
- contact and category permission;
- active suppressions and delivery failures;
- applicable firm/campaign/client/engagement/request pauses;
- approved template and policy versions;
- delivery mode and category approval requirement;
- business hours, cadence stage, caps, prior delivery outcomes, and logical send key.

The result is an explainable eligibility record with decision `draft`, `schedule`, `skip`, or `exception`, plus stable reason codes. Free-text explanations are derived from reason codes for the UI. A skip is not silently discarded when staff action is required; it creates or updates one deduplicated exception.

## Dispatch contract

The dispatch worker must execute the following in a database transaction before contacting the provider:

1. Lock the message and related request scope.
2. Verify the message is dispatchable and expected version matches.
3. Re-evaluate all eligibility checks from current canonical data.
4. Confirm approved template version, verified sender, permitted recipient, and mode/approval path.
5. Confirm no active pause or suppression and no stale item is included.
6. Insert or load a unique send attempt by logical send key.
7. Move message to Reserved and commit.

After commit, call the provider with the provider idempotency key. Record a successful provider message ID and Sent state. A definitive rejection marks Failed and creates an exception where actionable. A timeout or connection loss after request transmission marks the attempt Unknown and schedules reconciliation; it must not immediately retry with a new key.

## Idempotency

Queue de-duplication reduces work but does not guarantee one external side effect. Use these layers:

- Unique logical send key based on firm, message category, request/campaign, recipient, stage, template version, and schedule generation.
- Unique send attempt row and provider idempotency key.
- Provider message ID uniqueness.
- Provider webhook event ID uniqueness.
- Reconciliation before retry after ambiguous outcomes.
- A new logical key only when business intent changes, such as regenerated content after status change; record the superseded message.

No user action, scheduler retry, worker restart, or repeated webhook may produce a second send for the same logical intent.

## Retry and dead-letter policy

Retry transient database and provider availability failures with bounded exponential backoff and jitter. Do not retry permanent validation, invalid recipient, suppression, missing approval, expired grant, or authorization failures. Route exhausted jobs to a dead-letter queue and create an operational alert. Redrive requires an authorized operator, a reason, and revalidation; redriving a message does not bypass its logical send key.

Suggested starting limits for synthetic testing, subject to provider review:

- planner/recalculation: 5 attempts, short backoff;
- provider dispatch before request transmission: 3 attempts;
- ambiguous dispatch: reconciliation only;
- webhook processing: 8 attempts;
- dead-letter retention: sufficient for investigation under the approved data policy.

## Delivery tracking

Webhook endpoints verify signature against the raw body, enforce timestamp tolerance when supported, deduplicate event IDs, validate provider account, and return quickly after durable enqueue. Delivery events never set document status. Bounce or complaint events update suppression or delivery exception policy and stop repeated sends. Event ordering may be late or duplicated; state reduction must be monotonic and retain the raw event type and occurrence time in redacted form.

## Explainability contract

For each draft, schedule, skip, cancellation, and send, staff can see:

- trigger and message category;
- request/campaign and recipient display identity;
- relevant item names and statuses;
- configured mode and effective pause state;
- template version and approval actor;
- eligibility decision and reason codes;
- scheduled time in firm timezone;
- latest provider state.

Do not expose internal tokens, secret IDs, provider payloads, or document contents.

## Synthetic acceptance scenarios

- Equivalent manual and portal receipts produce the same Received state and cancel the same missing reminder.
- Accepting an item immediately before dispatch causes the worker to cancel or regenerate the message.
- Two workers claim the same logical send intent; one send attempt exists.
- Provider accepts but response times out; reconciliation finds the provider message and prevents retry.
- Review to Automatic leaves existing drafts untouched until separately authorized.
- Automatic to Review blocks a worker that reserved against the old settings version.
- A client pause blocks that client while other clients continue.
- Resuming a client under a firm pause creates no schedule.
- A bounce suppresses repeated sends and creates one exception.
- AI unavailable has no effect on locked deterministic templates or scheduling.

