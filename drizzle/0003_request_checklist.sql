CREATE TYPE request_item_status AS ENUM ('missing','requested','received','accepted','needs_replacement','waived');
CREATE TABLE request_items (
  firm_id text NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL,
  label text NOT NULL CHECK (length(btrim(label)) BETWEEN 1 AND 120),
  status request_item_status NOT NULL DEFAULT 'missing',
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  PRIMARY KEY (firm_id,id),
  FOREIGN KEY (firm_id,request_id) REFERENCES requests(firm_id,id)
);
CREATE INDEX request_items_request_idx ON request_items (firm_id,request_id);
CREATE TABLE request_item_events (
  firm_id text NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL,
  actor_id text NOT NULL,
  from_status request_item_status NOT NULL,
  to_status request_item_status NOT NULL,
  reason text CHECK (length(reason) <= 240),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (firm_id,id),
  FOREIGN KEY (firm_id,item_id) REFERENCES request_items(firm_id,id)
);
ALTER TABLE request_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE request_items FORCE ROW LEVEL SECURITY;
CREATE POLICY request_items_scope ON request_items USING (
  firm_id = nullif(current_setting('eevora.firm_id', true), '')
  AND EXISTS (SELECT 1 FROM memberships m WHERE m.firm_id = nullif(current_setting('eevora.firm_id', true), '') AND m.active)
);
ALTER TABLE request_item_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE request_item_events FORCE ROW LEVEL SECURITY;
CREATE POLICY request_item_events_scope ON request_item_events USING (
  firm_id = nullif(current_setting('eevora.firm_id', true), '')
  AND EXISTS (SELECT 1 FROM memberships m WHERE m.firm_id = nullif(current_setting('eevora.firm_id', true), '') AND m.active)
)
WITH CHECK (
  firm_id = nullif(current_setting('eevora.firm_id', true), '')
  AND actor_id = nullif(current_setting('eevora.user_id', true), '')
  AND EXISTS (SELECT 1 FROM memberships m WHERE m.firm_id = nullif(current_setting('eevora.firm_id', true), '') AND m.active)
);
