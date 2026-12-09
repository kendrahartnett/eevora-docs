ALTER TABLE clients ADD COLUMN contact_email text CHECK (length(contact_email) <= 254);
ALTER TABLE clients ADD COLUMN contact_allowed boolean NOT NULL DEFAULT false;
ALTER TABLE clients ADD COLUMN reminders_paused boolean NOT NULL DEFAULT false;
ALTER TABLE requests ADD COLUMN reminders_paused boolean NOT NULL DEFAULT false;
CREATE INDEX clients_firm_name_idx ON clients(firm_id, lower(btrim(display_name)));
