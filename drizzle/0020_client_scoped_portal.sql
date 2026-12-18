CREATE FUNCTION public.read_synthetic_checklist_with_client_scope(wanted_hash text)
 RETURNS TABLE(label text,status text,firm_id text,client_id uuid)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT i.label,i.status::text,l.firm_id,c.id FROM public.synthetic_client_links l
 JOIN public.requests r ON (r.firm_id,r.id)=(l.firm_id,l.request_id)
 JOIN public.engagements e ON (e.firm_id,e.id)=(r.firm_id,r.engagement_id)
 JOIN public.clients c ON (c.firm_id,c.id)=(e.firm_id,e.client_id)
 JOIN public.request_items i ON (i.firm_id,i.request_id)=(r.firm_id,r.id)
 WHERE l.token_hash=wanted_hash AND NOT l.revoked AND l.expires_at>now() AND r.status='issued'
   AND c.status='active' AND c.contact_email LIKE '%@example.invalid'
 ORDER BY i.label,i.id
 $$;
REVOKE ALL ON FUNCTION public.read_synthetic_checklist_with_client_scope(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.read_synthetic_checklist_with_client_scope(text) TO eevora_link_reader;
