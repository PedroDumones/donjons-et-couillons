BEGIN;
SET LOCAL search_path='';
CREATE OR REPLACE FUNCTION pg_temp.register_edit(fn text,anchor text,updated text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE src text; pattern text:=''; part text; matches text[]; pos int;
BEGIN
 SELECT pg_get_functiondef(oid) INTO STRICT src FROM pg_proc WHERE pronamespace=(CASE WHEN fn='defend' THEN 'dc_register' ELSE 'public' END)::regnamespace AND proname=fn;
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

-- Les animaux permanents gardent leur instance et leurs PV, y compris au rappel.
CREATE VIEW dc_nature.deployed AS
 SELECT p.id,p.hero,p.info,c.campaign_id,c.user_id,
  coalesce((p.info#>>'{skills,dodge}')::int,least(100,(p.info#>>'{values,dexterity}')::int+
  coalesce((p.info#>>'{bonus,dodge}')::int,0))) AS dodge
 FROM dc_nature.pet p JOIN public.characters c ON c.id=p.hero AND c.status='active'
 JOIN public.boards b ON b.id=p.board AND b.campaign_id=c.campaign_id AND b.active
 WHERE p.fight IS NULL AND p.wild_game IS NULL AND (p.info->>'hp')::int>0
 AND public.board_visible(b.scene,p.x,p.y);
REVOKE ALL ON dc_nature.deployed FROM PUBLIC,anon,authenticated;

SELECT pg_temp.register_edit('nature_action',$$IF act='deploy' THEN$$,$$
 IF act='deploy' THEN
  IF pet.fight IS NULL AND pet.wild_game IS NULL AND pet.board IS NOT NULL THEN
   RAISE EXCEPTION 'Compagnon déjà déployé. Rappelez-le avant de le déplacer sur un autre tableau.';
  END IF;$$);
SELECT pg_temp.register_edit('combat_read',$$IF fid IS NOT NULL AND p_archive IS NULL AND NOT public.is_mj() AND EXISTS(SELECT FROM dc_nature.druid$$,$$
 IF p_archive IS NULL AND NOT public.is_mj() AND EXISTS(SELECT FROM dc_nature.druid$$);
SELECT pg_temp.register_edit('combat_read',$$'armor',p.info->'armor'$$,$$
 'permanent',p.fight IS NULL AND p.wild_game IS NULL,'armor',p.info->'armor'$$);
SELECT pg_temp.register_edit('combat_read',$$AND (p.fight IS NULL OR p.fight=fid)$$,$$
 AND (fid IS NOT NULL OR (p.fight IS NULL AND p.wild_game IS NULL))
 AND (p.fight IS NULL OR p.fight=fid)$$);
SELECT pg_temp.register_edit('combat_read',$$digest:=md5(doc::text);$$,$$
 IF p_archive IS NULL AND public.is_mj() AND public.owns_campaign(cid) THEN
  doc:=doc||jsonb_build_object('companions',ARRAY(
   SELECT jsonb_build_object('id',p.id,'hero',p.hero,'name',p.info->>'name','portrait',p.info->>'portrait',
    'hp',p.info->'hp','cap',p.info->'cap','attack',p.info->'attack','formula',p.info->>'formula',
    'armor',p.info->'armor','steps',p.info->'steps','skills',jsonb_build_object('dodge',p.dodge),
    'owner',concat_ws(' ',c.first_name,c.last_name))
   FROM dc_nature.deployed p JOIN public.characters c ON c.id=p.hero WHERE p.campaign_id=cid ORDER BY p.id));
 END IF;
 digest:=md5(doc::text);$$);

-- La cible est contrôlée au lancement et reste attachée à la même instance jusqu'au verdict.
SELECT pg_temp.register_edit('attack_action',$$SELECT * INTO STRICT c FROM public.characters WHERE id=victim AND campaign_id=cid AND status='active';$$,$q$
 INSERT INTO public.attack_targets(attack,target,name,reduction)
 SELECT a.id,p.id,p.info->>'name',(p.info->>'armor')::int FROM dc_nature.deployed p
 WHERE p.id=victim AND p.campaign_id=cid;
 IF FOUND THEN CONTINUE; END IF;
 SELECT * INTO STRICT c FROM public.characters WHERE id=victim AND campaign_id=cid AND status='active';$q$);
SELECT pg_temp.register_edit('attack_action',$$ELSE SELECT * INTO STRICT c FROM public.characters WHERE id=t.target AND campaign_id=cid AND status='active' FOR UPDATE;$$,$q$
 ELSIF EXISTS(SELECT FROM dc_nature.pet p JOIN public.characters ch ON ch.id=p.hero
  WHERE p.id=t.target AND ch.campaign_id=cid AND p.fight IS NULL AND p.wild_game IS NULL) THEN
  SELECT (info->>'hp')::int INTO STRICT hp_before FROM dc_nature.pet WHERE id=t.target FOR UPDATE;
  lost:=least(amount,hp_before);
  hp_after:=hp_before-lost;
  UPDATE dc_nature.pet SET info=jsonb_set(info,'{hp}',to_jsonb(hp_after)),stamp=gen_random_uuid(),
   board=CASE WHEN hp_after>0 THEN board END WHERE id=t.target;
  INSERT INTO public.session_events(session_id,actor,kind,payload) VALUES(p_session,who,'damage',
   jsonb_build_object('text',t.name||' subit '||lost||' dégâts.','pet',t.target,'applied',lost));
 ELSE
  SELECT * INTO STRICT c FROM public.characters WHERE id=t.target AND campaign_id=cid AND status='active' FOR UPDATE;$q$);

-- Même D100 que les autres défenses, sans progression ni dépense du propriétaire.
CREATE FUNCTION dc_nature.evade_pet(threshold int) RETURNS jsonb LANGUAGE sql VOLATILE SET search_path='' AS $$
 SELECT jsonb_build_object('pet',true,'threshold',threshold,'die',n,'success',public.d100_success(n,threshold))
 FROM (SELECT dc_forms.roll(100) n) die
$$;
REVOKE ALL ON FUNCTION dc_nature.evade_pet(int) FROM PUBLIC,anon,authenticated;
SELECT pg_temp.register_edit('defend',$$ELSE SELECT * INTO STRICT c FROM public.characters WHERE id=NEW.target AND status='active' FOR UPDATE;$$,$q$
 ELSIF NOT magical AND EXISTS(SELECT FROM dc_nature.deployed p WHERE p.id=NEW.target) THEN
  SELECT p.info->>'name',dc_nature.evade_pet(p.dodge) INTO STRICT victim,NEW.roll
  FROM dc_nature.deployed p WHERE p.id=NEW.target;
  ink:='{}';
 ELSE
  SELECT * INTO STRICT c FROM public.characters WHERE id=NEW.target AND status='active' FOR UPDATE;$q$);
SELECT pg_temp.register_edit('attack_action',$$IF p_action='ask' AND t.dodge='none' THEN t.dodge:='asked'; ELSIF p_action='exclude' AND t.dodge<>'cancelled' THEN t.dodge:='cancelled'; ELSIF p_action IN ('waive','avoid')$$,$q$
 IF p_action='ask' AND t.dodge='none' THEN
  SELECT dc_nature.evade_pet(least(100,(p.info#>>'{values,dexterity}')::int+coalesce((p.info#>>'{bonus,dodge}')::int,0)))
   INTO t.roll FROM dc_nature.pet p WHERE p.id=t.target;
  t.dodge:=CASE WHEN NOT FOUND THEN 'asked' WHEN (t.roll->>'success')::boolean THEN 'passed' ELSE 'failed' END;
 ELSIF p_action='exclude' AND t.dodge<>'cancelled' THEN t.dodge:='cancelled';
 ELSIF p_action IN ('waive','avoid')$q$);
SELECT pg_temp.register_edit('board_read',$$'pet',true,'id',p.id$$,$$
 'pet',true,'permanent',master AND p.fight IS NULL AND p.wild_game IS NULL AND (p.info->>'hp')::int>0,'id',p.id$$);
COMMIT;
