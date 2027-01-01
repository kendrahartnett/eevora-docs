CREATE POLICY private_synthetic_documents_verify ON public.private_synthetic_documents
  FOR SELECT TO CURRENT_USER USING (true);

CREATE FUNCTION public.verify_private_synthetic_receipt(wanted_hash text, wanted_item uuid, wanted_subject text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.read_authenticated_synthetic_checklist(wanted_hash, wanted_subject) AS checklist
    JOIN public.synthetic_client_links AS link ON link.token_hash = wanted_hash AND link.firm_id = checklist.firm_id
    JOIN public.request_items AS item ON (item.firm_id,item.request_id) = (link.firm_id,link.request_id)
    JOIN public.private_synthetic_documents AS doc ON (doc.firm_id,doc.item_id) = (item.firm_id,item.id)
    JOIN public.request_item_events AS event ON (event.firm_id,event.item_id) = (item.firm_id,item.id)
    WHERE item.id = wanted_item AND item.status = 'received'
      AND event.source = 'client_grant' AND event.to_status = 'received'
      AND event.occurred_at >= doc.created_at
  )
$$;
REVOKE ALL ON FUNCTION public.verify_private_synthetic_receipt(text,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verify_private_synthetic_receipt(text,uuid,text) TO eevora_link_reader;
