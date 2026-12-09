ALTER POLICY checklist_outbox_firm ON checklist_recalculation_outbox
WITH CHECK (
  firm_id = nullif(current_setting('eevora.firm_id',true),'')
  AND EXISTS (SELECT 1 FROM memberships m WHERE m.active AND m.firm_id =
    nullif(current_setting('eevora.firm_id',true),''))
);
