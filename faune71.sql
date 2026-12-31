-- PR 71 v2. Après bestiaire et deploiement. Aucune réécriture de nature_action.
BEGIN;

CREATE OR REPLACE FUNCTION public.recall_wild_pet(
 p_campaign uuid, p_session uuid, p_hero uuid, p_pet uuid, p_stamp uuid, p_token uuid
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $rpc$
DECLARE
 u uuid := auth.uid();
 master boolean := coalesce(public.is_mj() AND public.owns_campaign(p_campaign),false);
BEGIN
 IF u IS NULL OR NOT (master OR coalesce(public.is_campaign_member(p_campaign),false)) THEN
  RAISE EXCEPTION 'Accès refusé';
 END IF;
 PERFORM FROM public.game_sessions
 WHERE id=p_session AND campaign_id=p_campaign AND ended_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Session inactive'; END IF;

 PERFORM FROM public.characters c
 WHERE c.id=p_hero AND c.campaign_id=p_campaign AND c.status='active'
 AND (master OR (c.user_id=u AND NOT public.is_mj() AND EXISTS(
  SELECT FROM public.session_participants sp
  WHERE sp.session_id=p_session AND sp.character_id=c.id AND sp.user_id=u
  AND (sp.last_left_at IS NULL OR sp.last_left_at<sp.last_joined_at)
 ))) FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Accès refusé'; END IF;

 UPDATE dc_nature.druid SET token=gen_random_uuid()
 WHERE hero=p_hero AND token=p_token;
 IF NOT FOUND THEN RAISE EXCEPTION 'Actualisez la fiche Nature'; END IF;

 UPDATE dc_nature.pet SET board=NULL,x=NULL,y=NULL,stamp=gen_random_uuid()
 WHERE id=p_pet AND hero=p_hero AND wild_game=p_session
 AND stamp=p_stamp AND board IS NOT NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Créature indisponible ou déplacée'; END IF;
END;
$rpc$;
REVOKE ALL ON FUNCTION public.recall_wild_pet(uuid,uuid,uuid,uuid,uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.recall_wild_pet(uuid,uuid,uuid,uuid,uuid,uuid) TO authenticated;

-- Indicateur pour les mini-fiches déjà visibles du propriétaire.
DO $migration$
DECLARE
 c text:=pg_get_functiondef('public.combat_read(uuid,text,uuid)'::regprocedure);
 marker text:=$a$'permanent'\s*,\s*p\.fight\s+IS\s+NULL\s+AND\s+p\.wild_game\s+IS\s+NULL\s*,$a$;
BEGIN
 IF c !~* $a$'wild'\s*,\s*p\.wild_game\s*=\s*p_session$a$ THEN
  IF regexp_count(c,marker,1,'i')<>1 THEN
   RAISE EXCEPTION 'Projection combat_read inconnue, aucune modification appliquée';
  END IF;
  EXECUTE regexp_replace(c,marker,$a$\&'wild',p.wild_game=p_session,$a$,'i');
 END IF;
END;
$migration$;
NOTIFY pgrst, 'reload schema';
COMMIT;
