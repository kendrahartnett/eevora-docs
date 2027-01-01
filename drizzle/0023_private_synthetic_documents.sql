CREATE TABLE public.private_synthetic_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  firm_id text NOT NULL,
  item_id uuid NOT NULL,
  content bytea NOT NULL CHECK (content = convert_to(E'EEVORADOCS SYNTHETIC DOCUMENT\n', 'UTF8')),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (firm_id, item_id) REFERENCES public.request_items(firm_id, id)
);
ALTER TABLE public.private_synthetic_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.private_synthetic_documents FORCE ROW LEVEL SECURITY;
CREATE POLICY private_synthetic_documents_owner ON public.private_synthetic_documents
  FOR INSERT TO CURRENT_USER WITH CHECK (true);
REVOKE ALL ON public.private_synthetic_documents FROM PUBLIC;

CREATE FUNCTION public.stage_private_synthetic_document(wanted_hash text, wanted_item uuid, wanted_subject text, fixture bytea)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE target_firm text;
BEGIN
  SELECT firm_id INTO target_firm
  FROM public.read_authenticated_synthetic_checklist(wanted_hash, wanted_subject)
  LIMIT 1;
  IF NOT FOUND OR NOT EXISTS (
    SELECT 1 FROM public.authenticated_synthetic_submission_items(wanted_hash, wanted_subject)
    WHERE id = wanted_item
  ) THEN RETURN false; END IF;
  INSERT INTO public.private_synthetic_documents(firm_id,item_id,content)
  VALUES(target_firm,wanted_item,fixture);
  RETURN true;
END
$$;
REVOKE ALL ON FUNCTION public.stage_private_synthetic_document(text,uuid,text,bytea) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.stage_private_synthetic_document(text,uuid,text,bytea) TO eevora_link_reader;
