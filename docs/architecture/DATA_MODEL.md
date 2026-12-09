# EevoraDocs Data Model

Status: Phase 0 canonical model proposal

## Modeling rules

PostgreSQL is the source of truth. Use UUID primary keys, `timestamptz` in UTC, explicit enums or checked text values, and `created_at`/`updated_at` on mutable records. Every firm-owned record has `firm_id`. Cross-table relationships include `firm_id` in their foreign key or are validated within the same transaction. Store normalized operational data; use JSON only for immutable snapshots, provider payload fragments that have been allowlisted, and redacted audit metadata.

No table stores taxpayer document contents in Phase 1. Receipt records contain method and an optional external evidence reference. Free-text operational notes are length-limited and treated as sensitive.

## Identity and tenancy

### users

`id`, `identity_provider`, `provider_subject`, `display_name`, `primary_email_normalized`, `status`, `last_authenticated_at`, timestamps. Unique on provider plus subject. The provider email is not an authorization key.

### firms

`id`, `name`, `slug`, `status`, `timezone`, `retention_policy_version`, `sending_domain_status`, timestamps. `status` is `active`, `suspended`, or `closed`. A suspended firm cannot sign in to operational routes and cannot dispatch jobs.

### memberships

`id`, `firm_id`, `user_id`, `role`, `status`, `invited_by`, `joined_at`, timestamps. Role is `owner`, `admin`, or `staff`; status is `invited`, `active`, `suspended`, or `revoked`. Unique active membership per firm/user. A firm must have at least one active owner; ownership transfer is a transaction.

### user_preferences

`user_id`, `theme` (`dark`, `light`, `system`), `locale`, timestamps. Theme is user-scoped across firms.

## Clients and engagements

### clients

`id`, `firm_id`, `display_name`, `relationship` (`current`, `previous`, `prospective`), `status` (`active`, `archived`), `external_reference`, `archived_at`, timestamps. Unique `(firm_id, id)`. Duplicate detection uses normalized contact values and advisory matching; it does not auto-merge.

### client_contacts

`id`, `firm_id`, `client_id`, `type` (`email`, `phone`, `postal`), `label`, `normalized_value`, `display_value_encrypted`, `is_primary`, `verification_status`, timestamps. Phase 1 may limit this to email. Contact display values are encrypted at the application or database level once real data is permitted.

### contact_permissions

`id`, `firm_id`, `client_id`, `contact_id`, `message_category`, `eligibility`, `source`, `policy_version`, `recorded_at`, `recorded_by`, `expires_at`, timestamps. Categories separate `transactional_request`, `transactional_reminder`, and `annual_outreach`. Eligibility is `allowed`, `unknown`, or `denied`.

### suppressions

`id`, `firm_id`, `contact_id`, `scope`, `reason`, `source`, `starts_at`, `ends_at`, `released_at`, timestamps. Scope can be a category or all email. Active suppressions override permissions.

### engagements

`id`, `firm_id`, `client_id`, `tax_year`, `service_type`, `status` (`draft`, `open`, `complete`, `closed`, `cancelled`), `owner_membership_id`, timestamps. Unique `(firm_id, client_id, tax_year, service_type)` unless the owner approves multiple same-service engagements. Statuses and requests never carry across tax years.

## Templates and requests

### request_templates

`id`, `firm_id`, `name`, `category`, `status`, `current_version_id`, timestamps. This is the stable identity.

### request_template_versions

`id`, `firm_id`, `template_id`, `version_number`, `status` (`draft`, `approved`, `retired`), `approved_by`, `approved_at`, timestamps. Approved versions are immutable.

### request_template_items

`id`, `firm_id`, `template_version_id`, `item_key`, `name`, `description`, `required`, `sort_order`, `conditional_rule`, timestamps. Conditional rules must be a constrained, validated expression rather than executable code.

### requests

`id`, `firm_id`, `engagement_id`, `template_version_id`, `status` (`draft`, `issued`, `complete`, `cancelled`), `due_at`, `issued_at`, `completed_at`, `delivery_mode_override`, `version`, timestamps. Draft requests cannot generate reminders. An issued request snapshots its template items and message policy.

### request_items

`id`, `firm_id`, `request_id`, `template_item_id`, `name_snapshot`, `description_snapshot`, `required`, `sort_order`, `status`, `status_version`, `last_status_event_id`, `received_at`, `accepted_at`, `waived_at`, timestamps. Status is exactly `missing`, `requested`, `received`, `accepted`, `needs_replacement`, or `waived`. Current status is a projection maintained in the same transaction as its event.

### request_item_status_events

`id`, `firm_id`, `request_item_id`, `from_status`, `to_status`, `source`, `actor_type`, `actor_user_id`, `reason_code`, `reason_text`, `occurred_at`, `correlation_id`, `metadata_redacted`. Source is `manual`, `client`, `portal`, `mailbox_candidate`, `system_recalculation`, or `verified_integration`. Actor type is `user`, `client_grant`, `system`, or `integration`. Append-only. AI is never an actor that can set status.

### receipts

`id`, `firm_id`, `request_item_id`, `method` (`in_person`, `postal_mail`, `email_reference`, `external_portal`, `client_link`, `other`), `received_at`, `recorded_by`, `external_reference`, `operational_note`, `review_status` (`pending`, `accepted`, `needs_replacement`, `reassigned`), `reviewed_by`, `reviewed_at`, timestamps. A receipt creation transitions the item to `received` through the status service. `external_reference` must not contain a reusable secret URL.

### evidence_objects

Reserved for a future approved upload design: `id`, `firm_id`, `receipt_id`, `storage_provider`, `opaque_storage_key`, `malware_status`, `content_type`, `size_bytes`, `retention_expires_at`, timestamps. Do not migrate or use this table until the upload security gate is approved.

## Automation and communications

### firm_automation_settings

`firm_id`, `delivery_mode` (`review`, `automatic`), `timezone`, `business_hours`, `default_cadence_version`, `volume_caps`, `approved_template_set_id`, `version`, `changed_by`, timestamps. Mode changes use an audited service and never update queued records blindly.

### automation_pauses

`id`, `firm_id`, `scope_type` (`firm`, `campaign`, `client`, `engagement`, `request`), `scope_id`, `reason_code`, `reason_text`, `starts_at`, `ends_at`, `resumed_at`, `created_by`, `resumed_by`, timestamps. At most one equivalent active pause per scope. The most restrictive active pause wins.

### message_templates and message_template_versions

Stable template identity plus immutable versions. Versions include `category`, `subject_template`, `body_template`, allowed variables, `status`, `approved_by`, and `approved_at`. Categories include annual outreach, initial request, missing-item reminder, replacement request, and exception contact.

### messages

`id`, `firm_id`, `category`, `client_id`, `request_id`, `campaign_id`, `contact_id`, `template_version_id`, `mode_snapshot`, `state`, `scheduled_for`, `rendered_subject_encrypted`, `rendered_body_encrypted`, `trigger_snapshot`, `eligibility_snapshot`, `approved_by`, `approved_at`, `cancelled_at`, timestamps. State is `draft`, `approved`, `scheduled`, `reserved`, `sending`, `sent`, `cancelled`, or `failed`. Rendered content is not copied to logs or queue payloads.

### send_attempts

`id`, `firm_id`, `message_id`, `logical_send_key`, `attempt_number`, `provider`, `provider_idempotency_key`, `provider_message_id`, `state`, `started_at`, `finished_at`, `error_category`, `response_fingerprint`. Unique `(provider, logical_send_key)` and unique non-null provider message ID. This is the application idempotency boundary for external sends.

### delivery_events

`id`, `firm_id`, `message_id`, `send_attempt_id`, `provider_event_id`, `type`, `occurred_at`, `received_at`, `payload_redacted`. Unique provider event ID. Types include accepted, delivered, deferred, bounced, complained, opened if enabled, and failed. Tracking beyond delivery should be disabled unless justified.

### email_approval_events

`id`, `firm_id`, `message_id`, `action` (`approved`, `rejected`, `revoked`, `automatic_authorized`), `actor_user_id`, `template_version_id`, `occurred_at`, `reason`. Append-only.

### reminder_policies

`id`, `firm_id`, `version`, `status`, `stages`, `business_hours`, `caps`, `approved_by`, timestamps. Approved versions are immutable. `stages` is validated JSON containing intervals and allowed message template categories, never arbitrary code.

### campaigns and campaign_recipients

Campaign fields include `type`, tax season, audience definition snapshot, schedule, template version, status, approval, and timestamps. Recipient rows snapshot eligibility, exclusion reason, contact, delivery state, and a per-season uniqueness key. Unique `(firm_id, campaign_type, tax_season, client_id, contact_id)` for annual outreach.

## Exceptions and audit

### exceptions

`id`, `firm_id`, `kind`, `severity`, `blocking`, `client_id`, `engagement_id`, `request_id`, `request_item_id`, `message_id`, `owner_membership_id`, `state` (`open`, `assigned`, `snoozed`, `resolved`), `snoozed_until`, `resolution_code`, `resolution_note`, timestamps. One active exception per deduplication key prevents repeated noise.

### audit_events

`id`, `firm_id`, `actor_type`, `actor_id`, `action`, `entity_type`, `entity_id`, `occurred_at`, `request_id`, `correlation_id`, `ip_hash`, `user_agent_family`, `metadata_redacted`. Append-only. Consequential actions include status changes, pause changes, mode changes, approvals, sends, permission changes, exports, deletions, and client-link access failures.

### client_access_grants

`id`, `firm_id`, `request_id`, `contact_id`, `token_hash`, `verification_method`, `status`, `expires_at`, `used_at`, `revoked_at`, `attempt_count`, timestamps. Store only a strong token hash. A grant is restricted to one request and exposes minimum data.

## Integrity rules

- No firm-owned query or mutation accepts an ID without firm scope.
- A request and all items share the engagement's firm.
- A status event and current item update commit together.
- Accepted requires an authorized human or explicitly approved verified integration; Phase 1 permits humans only.
- Waived and Needs replacement require a reason.
- Received suppresses client missing-item reminders but remains incomplete for staff.
- Request completion requires every required item Accepted or Waived and no blocking exception.
- Pauses do not change the configured delivery mode.
- Approved template versions, issued request snapshots, send attempts, delivery events, status events, and audit events are immutable.
- Soft archive is the normal client operation; privacy deletion follows a separately authorized workflow that preserves only legally required minimal audit evidence.

## Indexes and constraints

Add indexes beginning with `firm_id` for all tenant queries. Critical indexes include active memberships by user, clients by normalized contact, engagements by client/year, request items by request/status, pending receipts by firm/review age, messages by firm/state/scheduled time, active pauses by scope, open exceptions by owner/severity, provider event ID, and logical send key. Partial indexes should target active pauses, open exceptions, pending review, and scheduled/reserved messages.

