CREATE TABLE request_templates (
  firm_id text NOT NULL REFERENCES firms(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  PRIMARY KEY (firm_id,id)
);
CREATE TABLE request_template_versions (
  firm_id text NOT NULL,
  template_id uuid NOT NULL,
  version integer NOT NULL CHECK (version>0),
  labels text[] NOT NULL CHECK (cardinality(labels) BETWEEN 1 AND 25),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (firm_id,template_id,version),
  FOREIGN KEY (firm_id,template_id) REFERENCES request_templates(firm_id,id)
);
ALTER TABLE requests ADD COLUMN template_id uuid;
ALTER TABLE requests ADD COLUMN template_version integer;
ALTER TABLE requests ADD FOREIGN KEY (firm_id,template_id,template_version) REFERENCES request_template_versions(firm_id,template_id,version);
ALTER TABLE requests ADD CHECK ((template_id IS NULL) = (template_version IS NULL));
ALTER TABLE request_item_events ADD COLUMN source text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','issue'));
CREATE TABLE client_operation_events (
  firm_id text NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL,
  actor_id text NOT NULL,
  action text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (firm_id,id),
  FOREIGN KEY (firm_id,client_id) REFERENCES clients(firm_id,id)
);
ALTER TABLE request_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE request_templates FORCE ROW LEVEL SECURITY;
CREATE POLICY request_templates_firm ON request_templates USING (firm_id = nullif(current_setting('eevora.firm_id',true),'') AND EXISTS (SELECT 1 FROM memberships m WHERE m.active AND m.firm_id=nullif(current_setting('eevora.firm_id',true),'')));
ALTER TABLE request_template_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE request_template_versions FORCE ROW LEVEL SECURITY;
CREATE POLICY request_template_versions_firm ON request_template_versions USING (firm_id = nullif(current_setting('eevora.firm_id',true),'') AND EXISTS (SELECT 1 FROM memberships m WHERE m.active AND m.firm_id=nullif(current_setting('eevora.firm_id',true),'')));
ALTER TABLE client_operation_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE client_operation_events FORCE ROW LEVEL SECURITY;
CREATE POLICY client_operation_events_firm ON client_operation_events USING (firm_id = nullif(current_setting('eevora.firm_id',true),'') AND EXISTS (SELECT 1 FROM memberships m WHERE m.active AND m.firm_id=nullif(current_setting('eevora.firm_id',true),''))) WITH CHECK (firm_id = nullif(current_setting('eevora.firm_id',true),'') AND EXISTS (SELECT 1 FROM memberships m WHERE m.active AND m.firm_id=nullif(current_setting('eevora.firm_id',true),'')) AND actor_id=nullif(current_setting('eevora.user_id',true),''));
