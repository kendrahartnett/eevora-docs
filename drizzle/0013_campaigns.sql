ALTER TABLE clients ADD COLUMN annual_outreach_allowed boolean NOT NULL DEFAULT false;
ALTER TABLE clients ADD COLUMN annual_outreach_suppressed boolean NOT NULL DEFAULT false;
CREATE TABLE annual_campaigns (
 firm_id text NOT NULL REFERENCES firms(id), id uuid NOT NULL DEFAULT gen_random_uuid(),
 season integer NOT NULL CHECK(season BETWEEN 2000 AND 9999),
 segment text NOT NULL CHECK(segment IN ('current','previous','prospective')),
 subject text NOT NULL, body text NOT NULL, due_at timestamptz NOT NULL,
 state text NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','scheduled','paused','cancelled','complete')),
 approved_by text, PRIMARY KEY(firm_id,id)
);
CREATE TABLE annual_campaign_runs (
 firm_id text NOT NULL, campaign_id uuid NOT NULL, ran_at timestamptz NOT NULL DEFAULT now(),
 eligible integer NOT NULL, simulated integer NOT NULL, PRIMARY KEY(firm_id,campaign_id),
 FOREIGN KEY(firm_id,campaign_id) REFERENCES annual_campaigns(firm_id,id)
);
CREATE TABLE annual_campaign_recipients (
 firm_id text NOT NULL, season integer NOT NULL, address text NOT NULL, campaign_id uuid NOT NULL,
 PRIMARY KEY(firm_id,season,address),
 FOREIGN KEY(firm_id,campaign_id) REFERENCES annual_campaigns(firm_id,id)
);
ALTER TABLE annual_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE annual_campaigns FORCE ROW LEVEL SECURITY;
CREATE POLICY annual_campaigns_scope ON annual_campaigns TO eevora_demo USING (firm_id=nullif(current_setting('eevora.firm_id',true),'') AND EXISTS(SELECT 1 FROM memberships WHERE active));
ALTER TABLE annual_campaign_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE annual_campaign_runs FORCE ROW LEVEL SECURITY;
CREATE POLICY annual_campaign_runs_scope ON annual_campaign_runs TO eevora_demo USING (firm_id=nullif(current_setting('eevora.firm_id',true),'') AND EXISTS(SELECT 1 FROM memberships WHERE active));
ALTER TABLE annual_campaign_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE annual_campaign_recipients FORCE ROW LEVEL SECURITY;
CREATE POLICY annual_campaign_recipients_scope ON annual_campaign_recipients TO eevora_demo USING (firm_id=nullif(current_setting('eevora.firm_id',true),'') AND EXISTS(SELECT 1 FROM memberships WHERE active));
