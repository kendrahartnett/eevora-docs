CREATE TABLE public.synthetic_client_portal_access (
  firm_id text NOT NULL,
  client_id uuid NOT NULL,
  subject text NOT NULL CHECK (length(subject) BETWEEN 1 AND 255),
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  PRIMARY KEY (firm_id, client_id),
  UNIQUE (subject),
  FOREIGN KEY (firm_id, client_id) REFERENCES public.clients(firm_id, id)
);

ALTER TABLE public.synthetic_client_portal_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.synthetic_client_portal_access FORCE ROW LEVEL SECURITY;
CREATE POLICY portal_access_owner ON public.synthetic_client_portal_access
  TO CURRENT_USER USING (true) WITH CHECK (true);
REVOKE ALL ON public.synthetic_client_portal_access FROM PUBLIC;

CREATE FUNCTION public.read_authenticated_synthetic_checklist(wanted_hash text, wanted_subject text)
RETURNS TABLE(label text, status text, firm_id text, client_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
  SELECT checklist.*
  FROM public.read_synthetic_checklist_with_client_scope(wanted_hash) AS checklist
  JOIN public.synthetic_client_portal_access AS access
    ON (access.firm_id, access.client_id) = (checklist.firm_id, checklist.client_id)
  WHERE access.subject = wanted_subject AND access.revoked_at IS NULL
$$;
REVOKE ALL ON FUNCTION public.read_authenticated_synthetic_checklist(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.read_authenticated_synthetic_checklist(text,text) TO eevora_link_reader;
