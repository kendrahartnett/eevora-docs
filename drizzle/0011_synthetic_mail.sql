CREATE TABLE synthetic_mail_settings (
 firm_id text PRIMARY KEY REFERENCES firms(id),
 mode text NOT NULL DEFAULT 'review' CHECK (mode IN ('review','automatic')),
 paused boolean NOT NULL DEFAULT false
);
CREATE TABLE synthetic_mail (
 firm_id text NOT NULL,
 id uuid NOT NULL DEFAULT gen_random_uuid(),
 item_id uuid NOT NULL,
 state text NOT NULL CHECK (state IN ('draft','approved','scheduled','suppressed','simulated')),
 approved_by text,
 due_at timestamptz NOT NULL DEFAULT now(),
 simulated_at timestamptz,
 PRIMARY KEY(firm_id,id),
 UNIQUE(firm_id,item_id),
 FOREIGN KEY(firm_id,item_id) REFERENCES request_items(firm_id,id)
);
ALTER TABLE clients ADD COLUMN synthetic_contact_verified boolean NOT NULL DEFAULT false;
ALTER TABLE synthetic_mail ENABLE ROW LEVEL SECURITY;
ALTER TABLE synthetic_mail FORCE ROW LEVEL SECURITY;
CREATE POLICY synthetic_mail_scope ON synthetic_mail TO eevora_demo USING (firm_id=nullif(current_setting('eevora.firm_id',true),'') AND EXISTS (SELECT 1 FROM memberships WHERE active));
ALTER TABLE synthetic_mail_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE synthetic_mail_settings FORCE ROW LEVEL SECURITY;
CREATE POLICY synthetic_mail_settings_scope ON synthetic_mail_settings TO eevora_demo USING (firm_id=nullif(current_setting('eevora.firm_id',true),'') AND EXISTS (SELECT 1 FROM memberships WHERE active));
