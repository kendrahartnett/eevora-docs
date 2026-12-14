CREATE FUNCTION public.reissue_synthetic_owner_invite(wanted_firm text, wanted_hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  IF NOT public.is_platform_admin() OR wanted_hash IS NULL OR wanted_hash !~ '^[0-9a-f]{64}$' THEN
    RETURN false;
  END IF;
  UPDATE public.firm_owner_invitations
  SET code_hash=wanted_hash, expires_at=clock_timestamp()+interval '24 hours'
  WHERE firm_id=wanted_firm AND accepted_at IS NULL;
  RETURN FOUND;
END $$;

REVOKE ALL ON FUNCTION public.reissue_synthetic_owner_invite(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reissue_synthetic_owner_invite(text,text) TO eevora_demo;
