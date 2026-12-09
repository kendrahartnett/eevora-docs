ALTER TABLE memberships ADD COLUMN role text NOT NULL DEFAULT 'staff'
  CHECK (role IN ('owner','admin','staff'));
CREATE UNIQUE INDEX memberships_one_active_owner ON memberships(firm_id)
  WHERE active AND role='owner';

CREATE TABLE checklist_recalculation_outbox (
  firm_id text NOT NULL,
  event_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (firm_id,event_id),
  FOREIGN KEY (firm_id,event_id) REFERENCES request_item_events(firm_id,id)
);
ALTER TABLE checklist_recalculation_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE checklist_recalculation_outbox FORCE ROW LEVEL SECURITY;
CREATE POLICY checklist_outbox_firm ON checklist_recalculation_outbox USING (
  firm_id = nullif(current_setting('eevora.firm_id',true),'')
  AND EXISTS (SELECT 1 FROM request_item_events e WHERE (e.firm_id,e.id) =
    (checklist_recalculation_outbox.firm_id,checklist_recalculation_outbox.event_id))
);
