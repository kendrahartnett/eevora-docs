CREATE TABLE synthetic_governance_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  firm_id text NOT NULL REFERENCES firms(id),
  actor_id text NOT NULL,
  action text NOT NULL CHECK (action IN ('export','purge_expired_links')),
  affected_count integer NOT NULL CHECK (affected_count >= 0),
  occurred_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE synthetic_governance_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE synthetic_governance_events FORCE ROW LEVEL SECURITY;

CREATE FUNCTION public.is_synthetic_firm_owner(wanted_firm text)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.memberships
    WHERE firm_id = wanted_firm AND user_id = current_setting('eevora.user_id', true)
      AND active AND role = 'owner'
  ) AND wanted_firm = current_setting('eevora.firm_id', true)
$$;

CREATE POLICY synthetic_governance_insert ON synthetic_governance_events FOR INSERT TO eevora_demo
  WITH CHECK (public.is_synthetic_firm_owner(firm_id) AND actor_id = current_setting('eevora.user_id', true));
GRANT INSERT ON synthetic_governance_events TO eevora_demo;

CREATE POLICY synthetic_link_retention ON synthetic_client_links AS RESTRICTIVE FOR DELETE TO eevora_demo
  USING (public.is_synthetic_firm_owner(firm_id) AND expires_at <= now() - interval '24 hours');
GRANT DELETE ON synthetic_client_links TO eevora_demo;

CREATE FUNCTION public.export_synthetic_firm(wanted_firm text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER AS $$
DECLARE
  payload jsonb;
BEGIN
  IF public.is_synthetic_firm_owner(wanted_firm) IS NOT TRUE THEN RETURN NULL; END IF;
  SELECT jsonb_build_object(
    'schemaVersion', 1,
    'firmId', wanted_firm,
    'clients', (SELECT coalesce(jsonb_agg(to_jsonb(c) ORDER BY c.id), '[]') FROM
      (SELECT id, display_name, relationship, status FROM public.clients WHERE firm_id = wanted_firm) c),
    'engagements', (SELECT coalesce(jsonb_agg(to_jsonb(e) ORDER BY e.id), '[]') FROM
      (SELECT id, client_id, tax_year, service_type, status FROM public.engagements WHERE firm_id = wanted_firm) e),
    'requests', (SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.id), '[]') FROM
      (SELECT id, engagement_id, status, due_at FROM public.requests WHERE firm_id = wanted_firm) r),
    'checklistItems', (SELECT coalesce(jsonb_agg(to_jsonb(i) ORDER BY i.id), '[]') FROM
      (SELECT id, request_id, label, status FROM public.request_items WHERE firm_id = wanted_firm) i)
  ) INTO payload;
  INSERT INTO public.synthetic_governance_events (firm_id, actor_id, action, affected_count)
  VALUES (wanted_firm, current_setting('eevora.user_id'), 'export',
    jsonb_array_length(payload->'clients') + jsonb_array_length(payload->'engagements') +
    jsonb_array_length(payload->'requests') + jsonb_array_length(payload->'checklistItems'));
  RETURN payload;
END $$;

CREATE FUNCTION public.purge_synthetic_links(wanted_firm text)
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER AS $$
DECLARE
  removed integer;
BEGIN
  IF public.is_synthetic_firm_owner(wanted_firm) IS NOT TRUE THEN RETURN NULL; END IF;
  DELETE FROM public.synthetic_client_links
  WHERE firm_id = wanted_firm AND expires_at <= now() - interval '24 hours';
  GET DIAGNOSTICS removed = ROW_COUNT;
  INSERT INTO public.synthetic_governance_events (firm_id, actor_id, action, affected_count)
  VALUES (wanted_firm, current_setting('eevora.user_id'), 'purge_expired_links', removed);
  RETURN removed;
END $$;

REVOKE ALL ON FUNCTION public.export_synthetic_firm(text), public.purge_synthetic_links(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.export_synthetic_firm(text), public.purge_synthetic_links(text) TO eevora_demo;
