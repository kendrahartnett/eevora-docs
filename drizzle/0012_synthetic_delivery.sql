ALTER TABLE synthetic_mail DROP CONSTRAINT synthetic_mail_firm_id_item_id_key;
ALTER TABLE synthetic_mail ADD COLUMN stage integer NOT NULL DEFAULT 1 CHECK(stage BETWEEN 1 AND 3);
ALTER TABLE synthetic_mail ADD UNIQUE(firm_id,item_id,stage);
ALTER TABLE synthetic_mail_settings ADD COLUMN timezone text NOT NULL DEFAULT 'America/Chicago';
CREATE TABLE synthetic_email_templates (
 firm_id text NOT NULL REFERENCES firms(id),
 version integer NOT NULL CHECK(version>0),
 subject text NOT NULL,
 body text NOT NULL,
 PRIMARY KEY(firm_id,version)
);
ALTER TABLE synthetic_mail ADD COLUMN template_version integer;
ALTER TABLE synthetic_mail ADD FOREIGN KEY(firm_id,template_version) REFERENCES synthetic_email_templates(firm_id,version);
CREATE TABLE synthetic_delivery_events (
 firm_id text NOT NULL,
 message_id uuid NOT NULL,
 event text NOT NULL CHECK(event IN ('simulated_delivered','simulated_suppressed')),
 occurred_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(firm_id,message_id,event),
 FOREIGN KEY(firm_id,message_id) REFERENCES synthetic_mail(firm_id,id)
);
ALTER TABLE synthetic_email_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE synthetic_email_templates FORCE ROW LEVEL SECURITY;
CREATE POLICY template_scope ON synthetic_email_templates TO eevora_demo
 USING(firm_id=nullif(current_setting('eevora.firm_id',true),'') AND EXISTS(SELECT 1 FROM memberships WHERE active));
ALTER TABLE synthetic_delivery_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE synthetic_delivery_events FORCE ROW LEVEL SECURITY;
CREATE POLICY delivery_scope ON synthetic_delivery_events TO eevora_demo
 USING(firm_id=nullif(current_setting('eevora.firm_id',true),'') AND EXISTS(SELECT 1 FROM memberships WHERE active));
