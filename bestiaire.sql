BEGIN;
SET LOCAL search_path='';
CREATE OR REPLACE FUNCTION pg_temp.register_edit(fn text,anchor text,updated text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE src text; pattern text:=''; part text; matches text[]; pos int;
BEGIN
 SELECT pg_get_functiondef(oid) INTO STRICT src FROM pg_proc WHERE pronamespace=(CASE WHEN fn='steal' THEN 'dc_trade' ELSE 'public' END)::regnamespace AND proname=fn;
 FOR part IN SELECT token[1] FROM regexp_matches(anchor,
    $re$'(?:''|[^'])*'|[[:alnum:]_]+|->>|->|:=|::|\|\||<>|[^[:space:]]$re$,'g') token LOOP
   IF pattern<>'' THEN pattern:=pattern||'\s*'; END IF;
   pattern:=pattern||CASE
     WHEN part ~ '^[[:alnum:]_]+$' THEN '\m'||part||'\M'
     ELSE regexp_replace(part,$re$([\\.^$|(){}\[\]*+?])$re$,$re$\\\1$re$,'g')
   END;
 END LOOP;
 SELECT array_agg(hit[1]) INTO matches FROM regexp_matches(src,pattern,'g') hit;
 IF coalesce(cardinality(matches),0)<>1 THEN
   RAISE EXCEPTION 'Version incompatible : % — % correspondance(s) pour [%]',fn,coalesce(cardinality(matches),0),anchor;
 END IF;
 pos:=regexp_instr(src,pattern);
 EXECUTE overlay(src PLACING updated FROM pos FOR length(matches[1]));
END $$;

-- Exception unique, sauvegarde privée pour revoquer-pedro.sql.
CREATE TABLE dc_nature.test_skills(
 hero uuid REFERENCES public.characters ON DELETE CASCADE,
 skill text, previous integer NOT NULL, PRIMARY KEY(hero,skill));
REVOKE ALL ON dc_nature.test_skills FROM PUBLIC,anon,authenticated;
DO $$
DECLARE h constant uuid:='6130c369-dd0b-47e9-bc31-550889c80113';
BEGIN
 PERFORM FROM public.characters WHERE id=h AND status='active' AND first_name='Pedro' AND last_name='DumonHess' FOR UPDATE;
 IF NOT FOUND OR EXISTS(SELECT FROM dc_forms.state WHERE hero=h) THEN RAISE EXCEPTION 'Identité de Pedro non confirmée'; END IF;
 INSERT INTO dc_nature.test_skills SELECT h,skill_key,value FROM public.character_skills
 WHERE character_id=h AND skill_key IN ('tracking','unarmed_combat','pickpocketing') FOR UPDATE;
 IF (SELECT count(*) FROM dc_nature.test_skills)<>3 THEN RAISE EXCEPTION 'Compétences manquantes'; END IF;
 UPDATE public.character_skills SET value=95 WHERE character_id=h AND skill_key IN (SELECT skill FROM dc_nature.test_skills);
 INSERT INTO dc_nature.druid(hero) VALUES(h);
 INSERT INTO dc_dawn.monk(hero) VALUES(h);
 INSERT INTO dc_rogue.guild(hero) VALUES(h);
END $$;

-- Titulaires disponibles au MJ uniquement. Les décisions suivent l'identifiant de la demande.
CREATE VIEW dc_nature.holders AS
 SELECT c.campaign_id,c.id,concat_ws(' ',c.first_name,c.last_name) AS name,t.kind
 FROM public.characters c JOIN (
 SELECT hero,'nature' kind FROM dc_nature.druid UNION ALL SELECT hero,'dawn' FROM dc_dawn.monk
 UNION ALL SELECT hero,'rogue' FROM dc_rogue.guild) t ON c.id=t.hero WHERE c.status='active';
REVOKE ALL ON dc_nature.holders FROM PUBLIC,anon,authenticated;
SELECT pg_temp.register_edit('nature_action', $$h.campaign_id=cid AND h.status='active';$$,$q$
 h.campaign_id=cid AND h.status='active' AND (master OR h.user_id=auth.uid())
 AND CASE WHEN master AND act IN ('accept','deny') THEN h.id=(SELECT hero FROM dc_nature.requests WHERE id=(d->>'id')::uuid)
 ELSE d->>'holder' IS NULL OR h.id=(d->>'holder')::uuid END ORDER BY h.id LIMIT 1;$q$);
SELECT pg_temp.register_edit('dawn_book', $$x.campaign_id=cid AND x.status='active';$$,$q$
 x.campaign_id=cid AND x.status='active' AND (master OR x.user_id=auth.uid())
 AND (d->>'holder' IS NULL OR x.id=(d->>'holder')::uuid) ORDER BY x.id LIMIT 1;$q$);
SELECT pg_temp.register_edit('rogue_book', $$WHERE c.campaign_id=cid AND (boss OR$$,$q$
 WHERE c.campaign_id=cid AND CASE WHEN boss AND cmd IN ('grant','deny') THEN c.id=(SELECT hero FROM dc_rogue.requests WHERE id=(d->>'id')::uuid)
 ELSE d->>'holder' IS NULL OR c.id=(d->>'holder')::uuid END AND (boss OR$q$);
SELECT pg_temp.register_edit('rogue_book',$$AND NOT public.is_mj())); IF NOT FOUND THEN$$,$q$
 AND NOT public.is_mj())) ORDER BY c.id LIMIT 1; IF NOT FOUND THEN$q$);
SELECT pg_temp.register_edit('nature_action',$$'hero',c.id,'token',s.token$$,$q$
 'holders',CASE WHEN master THEN (SELECT jsonb_agg(jsonb_build_object('id',v.id,'name',v.name) ORDER BY v.id) FROM dc_nature.holders v WHERE v.kind='nature' AND v.campaign_id=cid) END,
 'hero',c.id,'token',s.token$q$);
SELECT pg_temp.register_edit('dawn_book',$$'own',own,'master',master$$,$q$
 'holders',CASE WHEN master THEN (SELECT jsonb_agg(jsonb_build_object('id',v.id,'name',v.name) ORDER BY v.id) FROM dc_nature.holders v WHERE v.kind='dawn' AND v.campaign_id=cid) END,
 'own',own,'master',master$q$);
SELECT pg_temp.register_edit('rogue_book',$$'master',boss,'fight',f$$,$q$
 'holders',CASE WHEN boss THEN (SELECT jsonb_agg(jsonb_build_object('id',v.id,'name',v.name) ORDER BY v.id) FROM dc_nature.holders v WHERE v.kind='rogue' AND v.campaign_id=cid) END,
 'master',boss,'fight',f$q$);
-- Une métamorphose remplace l'équipement et les techniques humaines.
-- Conserver les paliers et la compatibilité des matériaux de la vue installée.
DO $$
DECLARE src text:=pg_get_viewdef('dc_dawn.stats'::regclass);
BEGIN
 IF cardinality(string_to_array(src,' AS compatible,'))<>2 THEN RAISE EXCEPTION 'Version incompatible : dc_dawn.stats'; END IF;
 EXECUTE 'CREATE OR REPLACE VIEW dc_dawn.stats AS '||
  replace(src,' AS compatible,',' AND NOT EXISTS(SELECT FROM dc_nature.active a WHERE a.hero=m.hero) AS compatible,');
END $$;

-- La fiche permanente reprend les contrôles du refuge et ses clés de combat.
CREATE FUNCTION dc_nature.companion(h uuid,p jsonb) RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE skills jsonb:=p->'skills';
BEGIN
 IF skills IS NOT NULL THEN
  IF jsonb_typeof(skills)<>'object' OR (SELECT count(*) FROM jsonb_object_keys(skills))<>36 OR
    (SELECT count(*) FROM public.character_skills k WHERE k.character_id=h AND
      jsonb_typeof(skills->k.skill_key)='number' AND (skills->>k.skill_key)::int BETWEEN 0 AND 100)<>36
  THEN RAISE EXCEPTION '36 compétences requises entre 0 et 100'; END IF;
  p:=p||jsonb_build_object('attack',skills->'unarmed_combat','bonus',jsonb_build_object('dodge',(skills->>'dodge')::int-(p#>>'{values,dexterity}')::int));
 END IF;
 RETURN dc_nature.profile(p-ARRAY['id','stamp','guardian','wild','deployed']);
END $$;
REVOKE ALL ON FUNCTION dc_nature.companion(uuid,jsonb) FROM PUBLIC,anon,authenticated;
SELECT pg_temp.register_edit('nature_action',$$'stamp',p.stamp,'wild',$$,$$'stamp',p.stamp,'deployed',p.board IS NOT NULL,'wild',$$);
SELECT pg_temp.register_edit('nature_action',$$IF master THEN IF act='release' THEN$$,$q$
 IF act='recall' OR (act='appearance' AND who AND g IS NULL) THEN
  SELECT * INTO STRICT pet FROM dc_nature.pet WHERE hero=c.id AND id=(d->>'id')::uuid
   AND stamp=(d->>'stamp')::uuid AND fight IS NULL AND wild_game IS NULL FOR UPDATE;
  IF act='recall' THEN
   IF g IS NULL OR NOT(master OR EXISTS(SELECT FROM public.session_participants sp WHERE sp.session_id=g
    AND sp.character_id=c.id AND sp.user_id=auth.uid() AND (sp.last_left_at IS NULL OR sp.last_left_at<sp.last_joined_at)))
   THEN RAISE EXCEPTION 'Session requise'; END IF;
   UPDATE dc_nature.pet AS companion SET board=NULL,x=NULL,y=NULL,stamp=gen_random_uuid() WHERE id=pet.id;
  ELSE
   IF EXISTS(SELECT FROM public.game_sessions gs WHERE gs.campaign_id=cid AND gs.ended_at IS NULL) THEN RAISE EXCEPTION 'Personnalisation hors session uniquement'; END IF;
   profile:=dc_nature.profile(pet.info||jsonb_build_object('name',trim(d->>'name'),'portrait',d->>'portrait'));
   UPDATE dc_nature.pet AS companion SET info=profile,stamp=gen_random_uuid() WHERE id=pet.id;
  END IF;
 ELSIF master AND act NOT IN ('deploy','attack') THEN
  IF act='assign' THEN
   IF pets IS NULL OR (SELECT count(*) FROM dc_nature.pet WHERE hero=c.id AND fight IS NULL AND wild_game IS NULL)
    +(SELECT count(*) FROM dc_nature.requests WHERE hero=c.id AND info->>'power'='6')>=pets THEN RAISE EXCEPTION 'Limite atteinte'; END IF;
   INSERT INTO dc_nature.pet(hero,info) VALUES(c.id,dc_nature.companion(c.id,d->'profile'));
  ELSIF act='release' THEN$q$);
SELECT pg_temp.register_edit('nature_action',$$profile:=dc_nature.profile(CASE WHEN pet.fight IS NULL AND pet.wild_game IS NULL THEN d->'profile' ELSE pet.info||jsonb_build_object('hp',d#>'{profile,hp}') END);$$,$q$
 profile:=CASE WHEN pet.fight IS NULL AND pet.wild_game IS NULL THEN dc_nature.companion(c.id,d->'profile')
 ELSE dc_nature.profile(pet.info||jsonb_build_object('hp',d#>'{profile,hp}')) END;$q$);
SELECT pg_temp.register_edit('nature_action',$$WHEN n=6 THEN dc_nature.profile(d->'profile')$$,$$WHEN n=6 THEN dc_nature.companion(c.id,d->'profile')$$);
SELECT pg_temp.register_edit('nature_action',$$IF NOT FOUND THEN RAISE EXCEPTION 'Session requise'; END IF;$$,$$
 IF NOT FOUND AND NOT(master AND g IS NOT NULL) THEN RAISE EXCEPTION 'Session requise'; END IF;$$);
SELECT pg_temp.register_edit('nature_action',$$IF act='deploy' THEN$$,$$
 IF master AND (pet.fight IS NOT NULL OR pet.wild_game IS NOT NULL) THEN RAISE EXCEPTION 'Compagnon permanent requis'; END IF;
 IF act='deploy' THEN$$);
COMMIT;
