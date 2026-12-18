CREATE POLICY synthetic_upload_receipt ON public.request_item_events
  FOR INSERT TO CURRENT_USER WITH CHECK (source = 'client_grant' AND actor_id = 'synthetic-client');
CREATE POLICY synthetic_upload_receipt_returning ON public.request_item_events
  FOR SELECT TO CURRENT_USER USING (source = 'client_grant' AND actor_id = 'synthetic-client');
CREATE POLICY synthetic_upload_outbox ON public.checklist_recalculation_outbox
  FOR INSERT TO CURRENT_USER WITH CHECK (true);

CREATE FUNCTION public.record_authenticated_synthetic_submission(wanted_hash text, wanted_item uuid, wanted_subject text)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  PERFORM 1
  FROM public.synthetic_client_portal_access AS access
  JOIN public.read_synthetic_checklist_with_client_scope(wanted_hash) AS checklist
    ON (access.firm_id, access.client_id) = (checklist.firm_id, checklist.client_id)
  WHERE access.subject = wanted_subject AND access.revoked_at IS NULL
  FOR UPDATE OF access;
  IF NOT FOUND THEN RETURN false; END IF;
  RETURN public.record_synthetic_submission(wanted_hash, wanted_item);
END
$$;
REVOKE ALL ON FUNCTION public.record_authenticated_synthetic_submission(text,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_authenticated_synthetic_submission(text,uuid,text) TO eevora_link_reader;

CREATE FUNCTION public.authenticated_synthetic_submission_items(wanted_hash text, wanted_subject text)
RETURNS TABLE(id uuid, label text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
  SELECT item.* FROM public.synthetic_submission_items(wanted_hash) AS item
  WHERE EXISTS (SELECT 1 FROM public.read_authenticated_synthetic_checklist(wanted_hash, wanted_subject))
$$;
REVOKE ALL ON FUNCTION public.authenticated_synthetic_submission_items(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.authenticated_synthetic_submission_items(text,text) TO eevora_link_reader;
