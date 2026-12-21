-- Lectures seules. Les RPC métier continuent à déterminer les droits et la projection.
BEGIN;
CREATE FUNCTION public.table_updates(p_session uuid,p_campaign uuid,p_known jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE k text; doc jsonb; result jsonb:='{}'; stamp text;
BEGIN
 FOREACH k IN ARRAY ARRAY['magic','vitals','party'] LOOP
   CONTINUE WHEN NOT (p_known ? k);
   CASE k
     WHEN 'magic' THEN doc:=public.magic_read(p_session,NULL);
     WHEN 'vitals' THEN doc:=public.vital_state(p_campaign);
     WHEN 'party' THEN SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]') INTO doc FROM public.table_companions(p_session) t;
   END CASE;
   stamp:=md5(doc::text);
   IF stamp IS DISTINCT FROM p_known->>k THEN
     result:=result||jsonb_build_object(k,jsonb_build_object('stamp',stamp,'data',doc));
   END IF;
 END LOOP;
 RETURN result;
END $$;
-- Le MJ ne demande que les propositions et leur révision. Les décisions restent dans inventory_action.
CREATE FUNCTION public.pending_bags(p_heroes uuid[]) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(jsonb_object_agg(c.id,jsonb_build_object('master',true,
   'revision',coalesce(v.revision::text,'start'),
   'requests',(SELECT jsonb_agg(to_jsonb(r) ORDER BY r.created,r.id) FROM public.bag_requests r WHERE r.hero=c.id))), '{}')
 FROM public.characters c LEFT JOIN public.bag_versions v ON v.hero=c.id
 WHERE auth.uid() IS NOT NULL AND public.is_mj() AND public.owns_campaign(c.campaign_id)
 AND c.status='active' AND c.id=ANY(p_heroes)
 AND EXISTS(SELECT FROM public.bag_requests r WHERE r.hero=c.id)
 AND (dc_forms.live(c.id)).fight IS NULL;
$$;
REVOKE ALL ON FUNCTION public.table_updates(uuid,uuid,jsonb),public.pending_bags(uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.table_updates(uuid,uuid,jsonb),public.pending_bags(uuid[]) TO authenticated;
COMMIT;
