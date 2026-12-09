CREATE TABLE clients (
  firm_id text NOT NULL REFERENCES firms(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  display_name text NOT NULL, relationship text NOT NULL CHECK (relationship IN ('current','previous','prospective')), status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')), external_reference text, archived_at timestamptz,
  PRIMARY KEY (firm_id,id)
);
ALTER TABLE clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE clients FORCE ROW LEVEL SECURITY;
CREATE POLICY clients_scope ON clients
  USING (firm_id = nullif(current_setting('eevora.firm_id', true), '')
    AND EXISTS (SELECT 1 FROM memberships m WHERE m.firm_id = nullif(current_setting('eevora.firm_id', true), '') AND m.active))
  WITH CHECK (firm_id = nullif(current_setting('eevora.firm_id', true), '')
    AND EXISTS (SELECT 1 FROM memberships m WHERE m.firm_id = nullif(current_setting('eevora.firm_id', true), '') AND m.active));

CREATE TABLE engagements (
  firm_id text NOT NULL REFERENCES firms(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  client_id uuid NOT NULL, tax_year integer NOT NULL CHECK (tax_year BETWEEN 1900 AND 9999), service_type text NOT NULL, status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','open','complete','closed','cancelled')), FOREIGN KEY (firm_id, client_id) REFERENCES clients (firm_id,id), UNIQUE (firm_id,client_id,tax_year,service_type),
  PRIMARY KEY (firm_id,id)
);
ALTER TABLE engagements ENABLE ROW LEVEL SECURITY;
ALTER TABLE engagements FORCE ROW LEVEL SECURITY;
CREATE POLICY engagements_scope ON engagements
  USING (firm_id = nullif(current_setting('eevora.firm_id', true), '')
    AND EXISTS (SELECT 1 FROM memberships m WHERE m.firm_id = nullif(current_setting('eevora.firm_id', true), '') AND m.active))
  WITH CHECK (firm_id = nullif(current_setting('eevora.firm_id', true), '')
    AND EXISTS (SELECT 1 FROM memberships m WHERE m.firm_id = nullif(current_setting('eevora.firm_id', true), '') AND m.active));

CREATE TABLE requests (
  firm_id text NOT NULL REFERENCES firms(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  engagement_id uuid NOT NULL, status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','issued','complete','cancelled')), due_at timestamptz, issued_at timestamptz, completed_at timestamptz, version integer NOT NULL DEFAULT 1 CHECK (version > 0), FOREIGN KEY (firm_id, engagement_id) REFERENCES engagements (firm_id,id),
  PRIMARY KEY (firm_id,id)
);
ALTER TABLE requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE requests FORCE ROW LEVEL SECURITY;
CREATE POLICY requests_scope ON requests
  USING (firm_id = nullif(current_setting('eevora.firm_id', true), '')
    AND EXISTS (SELECT 1 FROM memberships m WHERE m.firm_id = nullif(current_setting('eevora.firm_id', true), '') AND m.active))
  WITH CHECK (firm_id = nullif(current_setting('eevora.firm_id', true), '')
    AND EXISTS (SELECT 1 FROM memberships m WHERE m.firm_id = nullif(current_setting('eevora.firm_id', true), '') AND m.active));
CREATE INDEX requests_engagement_idx ON requests (firm_id, engagement_id);
