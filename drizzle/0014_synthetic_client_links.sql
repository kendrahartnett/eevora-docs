CREATE TABLE synthetic_client_links (
 firm_id text NOT NULL, request_id uuid NOT NULL, token_hash text PRIMARY KEY,
 expires_at timestamptz NOT NULL, revoked boolean NOT NULL DEFAULT false,
 FOREIGN KEY(firm_id,request_id) REFERENCES requests(firm_id,id)
);
ALTER TABLE synthetic_client_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE synthetic_client_links FORCE ROW LEVEL SECURITY;
CREATE POLICY link_scope ON synthetic_client_links TO eevora_demo USING (firm_id=nullif(current_setting('eevora.firm_id',true),'') AND EXISTS(SELECT 1 FROM memberships WHERE active));
CREATE FUNCTION public.read_synthetic_checklist(wanted_hash text)
 RETURNS TABLE(label text,status text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT i.label,i.status::text FROM public.synthetic_client_links l
 JOIN public.requests r ON (r.firm_id,r.id)=(l.firm_id,l.request_id)
 JOIN public.engagements e ON (e.firm_id,e.id)=(r.firm_id,r.engagement_id)
 JOIN public.clients c ON (c.firm_id,c.id)=(e.firm_id,e.client_id)
 JOIN public.request_items i ON (i.firm_id,i.request_id)=(r.firm_id,r.id)
 WHERE l.token_hash=wanted_hash AND NOT l.revoked AND l.expires_at>now() AND r.status='issued'
   AND c.status='active' AND c.contact_email LIKE '%@example.invalid'
 ORDER BY i.label,i.id
 $$;
REVOKE ALL ON FUNCTION public.read_synthetic_checklist(text) FROM PUBLIC;
CREATE ROLE eevora_link_reader LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
GRANT EXECUTE ON FUNCTION public.read_synthetic_checklist(text) TO eevora_link_reader;
