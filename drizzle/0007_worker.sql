ALTER TABLE checklist_recalculation_outbox ADD COLUMN queued_at timestamptz;
ALTER TABLE checklist_recalculation_outbox ADD COLUMN processed_at timestamptz;
CREATE INDEX checklist_outbox_pending ON checklist_recalculation_outbox (created_at) WHERE queued_at IS NULL;
