-- Ajout révélé atomique. Conserve les contrôles, le placement et le journal de combat_action.
BEGIN;
CREATE FUNCTION public.combat_reinforcement(p_session uuid,p_revision text,p_action text,p_data jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE cid uuid; fid uuid; previous_ids uuid[]; added uuid; rev text;
BEGIN
 IF p_action IS NULL OR p_action NOT IN ('spawn','enemy')
    OR (p_action='enemy' AND p_data->>'id' IS NOT NULL) THEN
   RAISE EXCEPTION 'Création uniquement';
 END IF;
 SELECT c.id INTO STRICT cid FROM public.campaigns c JOIN public.game_sessions s ON s.campaign_id=c.id
 WHERE s.id=p_session AND s.ended_at IS NULL AND public.is_mj() AND public.owns_campaign(c.id)
 FOR UPDATE OF c;
 PERFORM FROM public.game_sessions WHERE id=p_session AND ended_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Session terminée'; END IF;
 SELECT id INTO STRICT fid FROM public.combats WHERE session_id=p_session AND ended_at IS NULL;
 previous_ids:=ARRAY(SELECT id FROM public.combat_enemies WHERE fight=fid);
 PERFORM public.combat_action(p_session,p_revision,p_action,p_data);
 SELECT id INTO STRICT added FROM public.combat_enemies
 WHERE fight=fid AND NOT removed AND NOT visible AND id<>ALL(previous_ids);
 SELECT revision::text INTO STRICT rev FROM public.combat_versions WHERE campaign_id=cid;
 PERFORM public.combat_action(p_session,rev,'visibility',jsonb_build_object('id',added,'camera',p_data->'camera'));
 RETURN added;
END $$;
REVOKE ALL ON FUNCTION public.combat_reinforcement(uuid,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.combat_reinforcement(uuid,text,text,jsonb) TO authenticated;
COMMIT;
