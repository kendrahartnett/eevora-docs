ALTER TABLE request_item_events DROP CONSTRAINT request_item_events_source_check;
ALTER TABLE request_item_events ADD CHECK (source IN ('manual','issue','client_grant'));

CREATE FUNCTION public.record_synthetic_submission(wanted_hash text, wanted_item uuid)
 RETURNS boolean
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 DECLARE
   target_firm text;
   target_request uuid;
   previous public.request_item_status;
   receipt_event uuid;
 BEGIN
   SELECT l.firm_id,l.request_id INTO target_firm,target_request
   FROM public.synthetic_client_links l
   JOIN public.requests r ON (r.firm_id,r.id)=(l.firm_id,l.request_id)
   JOIN public.engagements e ON (e.firm_id,e.id)=(r.firm_id,r.engagement_id)
   JOIN public.clients c ON (c.firm_id,c.id)=(e.firm_id,e.client_id)
   WHERE l.token_hash=wanted_hash AND NOT l.revoked AND l.expires_at>clock_timestamp()
     AND r.status='issued' AND c.status='active' AND c.contact_email LIKE '%@example.invalid'
   FOR UPDATE OF l,r,c;
   IF NOT FOUND THEN RETURN false; END IF;
   SELECT status INTO previous FROM public.request_items
   WHERE firm_id=target_firm AND request_id=target_request AND id=wanted_item FOR UPDATE;
   IF NOT FOUND OR previous NOT IN ('requested','needs_replacement') THEN RETURN false; END IF;
   UPDATE public.request_items SET status='received',version=version+1
   WHERE firm_id=target_firm AND id=wanted_item;
   INSERT INTO public.request_item_events(firm_id,item_id,actor_id,from_status,to_status,reason,source)
   VALUES(target_firm,wanted_item,'synthetic-client',previous,'received','Synthetic fixture submitted','client_grant')
   RETURNING id INTO receipt_event;
   INSERT INTO public.checklist_recalculation_outbox(firm_id,event_id) VALUES(target_firm,receipt_event);
   RETURN true;
 END $$;
REVOKE ALL ON FUNCTION public.record_synthetic_submission(text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_synthetic_submission(text,uuid) TO eevora_link_reader;

CREATE FUNCTION public.synthetic_submission_items(wanted_hash text)
 RETURNS TABLE(id uuid,label text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT i.id,i.label FROM public.synthetic_client_links l
 JOIN public.requests r ON (r.firm_id,r.id)=(l.firm_id,l.request_id)
 JOIN public.engagements e ON (e.firm_id,e.id)=(r.firm_id,r.engagement_id)
 JOIN public.clients c ON (c.firm_id,c.id)=(e.firm_id,e.client_id)
 JOIN public.request_items i ON (i.firm_id,i.request_id)=(r.firm_id,r.id)
 WHERE l.token_hash=wanted_hash AND NOT l.revoked AND l.expires_at>now() AND r.status='issued'
   AND c.status='active' AND c.contact_email LIKE '%@example.invalid'
   AND i.status IN ('requested','needs_replacement')
 ORDER BY i.label,i.id
 $$;
REVOKE ALL ON FUNCTION public.synthetic_submission_items(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.synthetic_submission_items(text) TO eevora_link_reader;
