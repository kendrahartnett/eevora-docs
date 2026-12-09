ALTER TABLE firms ENABLE ROW LEVEL SECURITY;
ALTER TABLE firms FORCE ROW LEVEL SECURITY;
CREATE POLICY firm_scope ON firms FOR SELECT USING (
  id = nullif(current_setting('eevora.firm_id', true), '')
);
ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE memberships FORCE ROW LEVEL SECURITY;
CREATE POLICY membership_scope ON memberships FOR SELECT USING (
  user_id = nullif(current_setting('eevora.user_id', true), '')
  AND firm_id = nullif(current_setting('eevora.firm_id', true), '')
);
