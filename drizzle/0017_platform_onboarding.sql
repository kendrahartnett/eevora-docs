CREATE TABLE platform_admins (subject text PRIMARY KEY);
CREATE TABLE firm_owner_invitations (
  firm_id text PRIMARY KEY REFERENCES firms(id),
  owner_subject text NOT NULL,
  code_hash text NOT NULL UNIQUE,
  created_by text NOT NULL REFERENCES platform_admins(subject),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz
);

-- Membership discovery exposes only memberships for the transaction's actor.
CREATE POLICY membership_discovery ON memberships FOR SELECT TO eevora_demo
  USING (user_id = current_setting('eevora.user_id', true)
    AND nullif(current_setting('eevora.firm_id', true), '') IS NULL AND active);

CREATE FUNCTION public.is_platform_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
  SELECT EXISTS (SELECT 1 FROM public.platform_admins WHERE subject=current_setting('eevora.user_id',true));
$$;

CREATE FUNCTION public.provision_synthetic_firm(wanted_name text, wanted_owner text, wanted_hash text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE new_firm text := 'pilot-' || gen_random_uuid()::text;
BEGIN
  IF NOT public.is_platform_admin() OR wanted_name IS NULL OR wanted_owner IS NULL OR wanted_hash IS NULL
    OR length(btrim(wanted_name)) NOT BETWEEN 1 AND 100
    OR wanted_owner !~ '^(auth0|google-oauth2)[|][A-Za-z0-9_-]{1,128}$'
    OR wanted_hash !~ '^[0-9a-f]{64}$' THEN RETURN NULL; END IF;
  INSERT INTO public.firms(id,name) VALUES(new_firm,btrim(wanted_name));
  INSERT INTO public.firm_owner_invitations(firm_id,owner_subject,code_hash,created_by,expires_at)
    VALUES(new_firm,wanted_owner,wanted_hash,current_setting('eevora.user_id',true),now()+interval '24 hours');
  INSERT INTO public.memberships(user_id,firm_id,active,role) VALUES ('synthetic-mail-worker',new_firm,true,'admin');
  RETURN new_firm;
END $$;

CREATE FUNCTION public.accept_synthetic_owner_invite(wanted_hash text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE accepted_firm text;
DECLARE actor text := current_setting('eevora.user_id',true);
BEGIN
  UPDATE public.firm_owner_invitations SET accepted_at=clock_timestamp()
    WHERE code_hash=wanted_hash AND owner_subject=actor AND accepted_at IS NULL AND expires_at>clock_timestamp()
    RETURNING firm_id INTO accepted_firm;
  IF NOT FOUND THEN RETURN NULL; END IF;
  INSERT INTO public.memberships(user_id,firm_id,active,role) VALUES(actor,accepted_firm,true,'owner');
  RETURN accepted_firm;
END $$;

CREATE FUNCTION public.list_platform_firms()
RETURNS TABLE(firm_id text, name text, state text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
  SELECT f.id,f.name,CASE WHEN i.accepted_at IS NOT NULL THEN 'Owner accepted'
    WHEN i.expires_at<=now() THEN 'Invitation expired' ELSE 'Awaiting owner' END
  FROM public.firm_owner_invitations i JOIN public.firms f ON f.id=i.firm_id
  WHERE public.is_platform_admin() ORDER BY i.created_at DESC,f.id;
$$;

REVOKE ALL ON FUNCTION public.is_platform_admin(), public.provision_synthetic_firm(text,text,text),
  public.accept_synthetic_owner_invite(text), public.list_platform_firms() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_platform_admin(), public.provision_synthetic_firm(text,text,text),
  public.accept_synthetic_owner_invite(text), public.list_platform_firms() TO eevora_demo;
