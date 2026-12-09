CREATE ROLE eevora_worker LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
CREATE SCHEMA eevora_jobs AUTHORIZATION eevora_worker;
GRANT SELECT ON checklist_recalculation_outbox TO eevora_worker;
GRANT UPDATE (queued_at,processed_at) ON checklist_recalculation_outbox TO eevora_worker;
CREATE POLICY synthetic_worker_outbox ON checklist_recalculation_outbox TO eevora_worker
  USING (firm_id IN ('demo-northline','demo-cedar'))
  WITH CHECK (firm_id IN ('demo-northline','demo-cedar'));
ALTER POLICY checklist_outbox_firm ON checklist_recalculation_outbox TO eevora_demo;
