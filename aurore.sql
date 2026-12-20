-- Après nature.sql. Installation unique, atomique.
BEGIN;
SET LOCAL search_path='';
CREATE SCHEMA dc_dawn;
REVOKE ALL ON SCHEMA dc_dawn FROM PUBLIC,anon,authenticated;
CREATE TABLE dc_dawn.monk(
 hero uuid PRIMARY KEY REFERENCES public.characters ON DELETE CASCADE,
 token uuid NOT NULL DEFAULT gen_random_uuid(), wrath boolean DEFAULT false,
 vow uuid, first_try uuid, countered uuid
);
INSERT INTO dc_dawn.monk(hero) VALUES ((SELECT id FROM public.characters WHERE status='active'
 AND encode(sha256(convert_to(id::text,'UTF8')),'hex')='605f66225e5b9f9075d476d41fbe7a94d3afbe9a5d5fb3006b33a195aeb76696'));
CREATE TABLE dc_dawn.material(item uuid PRIMARY KEY REFERENCES public.character_inventory ON DELETE CASCADE, metal boolean NOT NULL);
CREATE VIEW dc_dawn.worn AS
 SELECT DISTINCT i.character_id hero,i.id,i.name,m.metal FROM public.character_inventory i
 JOIN public.character_equipment g ON g.inventory_id=i.id AND g.character_id=i.character_id
 LEFT JOIN dc_dawn.material m ON m.item=i.id WHERE i.category IN ('armor','weapon','shield');
CREATE VIEW dc_dawn.stats AS
 WITH base AS (SELECT m.*,s.value mastery,
 NOT EXISTS(SELECT FROM dc_dawn.worn w WHERE w.hero=m.hero AND w.metal IS DISTINCT FROM false) compatible,
 NOT EXISTS(SELECT FROM public.character_equipment g WHERE g.character_id=m.hero AND g.slot IN ('left_hand','right_hand') AND g.inventory_id IS NOT NULL) free
 FROM dc_dawn.monk m JOIN public.character_skills s ON s.character_id=m.hero AND s.skill_key='unarmed_combat'),
 effective AS (SELECT *,CASE WHEN compatible THEN mastery ELSE 0 END lvl FROM base)
 SELECT *,CASE WHEN lvl>=95 THEN '1D12' WHEN lvl>=90 THEN '1D10' WHEN lvl>=80 THEN '1D8' WHEN lvl>=65 THEN '1D6' WHEN lvl>=50 THEN '1D4' END die,
 CASE WHEN lvl>=85 THEN 4 WHEN lvl>=70 THEN 2 WHEN lvl>=50 THEN 1 ELSE 0 END steps,
 CASE WHEN lvl>=75 THEN 10 WHEN lvl>=55 THEN 5 ELSE 0 END dodge
 FROM effective;
CREATE FUNCTION dc_dawn.riposte(h uuid,f uuid) RETURNS SETOF uuid LANGUAGE sql STABLE AS $$
 SELECT DISTINCT a.enemy FROM public.attacks a JOIN public.attack_targets t ON t.attack=a.id
 JOIN public.combat_enemies e ON e.id=a.enemy AND e.visible AND NOT e.removed
 JOIN dc_dawn.stats m ON m.hero=t.target AND m.countered IS DISTINCT FROM f AND m.lvl>=70 AND m.free
 WHERE a.fight=f AND a.attacker IS NULL AND a.status IN ('pending','resolved')
 AND t.target=h AND t.dodge='passed' AND (t.roll->>'success')::boolean
$$;
-- Accepter les différences de présentation entre versions de l'éditeur SQL.
-- Conserver les littéraux, les opérateurs et les limites des identifiants.
CREATE FUNCTION pg_temp.edit(fn text,anchor text,updated text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE src text; pattern text:=''; part text; matches text[]; pos int;
BEGIN
 SELECT pg_get_functiondef(oid) INTO STRICT src FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname=fn;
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
SELECT pg_temp.edit('physical_options','UNION ALL SELECT x.id',$q$
 UNION ALL SELECT hero,'Poing de l’Aurore','unarmed_combat',die FROM dc_dawn.stats
 WHERE hero=h AND f IS NOT NULL AND free AND die IS NOT NULL
 UNION ALL SELECT x.id$q$);
SELECT pg_temp.edit('weapon_effects','SELECT coalesce((SELECT linked_weapon',$q$
 IF item_id=hero_id AND EXISTS(SELECT FROM dc_dawn.monk WHERE hero=hero_id) THEN
 RETURN (SELECT jsonb_build_object('rotation',lvl>=80,'chosen',false,'passives','[]'::jsonb,'fixed',0,'factor',1,'dawn',true,'token',token,
 'modes',ARRAY(SELECT jsonb_strip_nulls(jsonb_build_object('id',k,'name',n,'hits',hits)) FROM (VALUES
 ('sweep','Balayage monastique',55,NULL::int),('peace','Paume du pardon',60,NULL),
 ('double','Double frappe',65,2),('triple','Triple frappe',75,3),('quad','Quadruple frappe',85,4),
 ('counter','Riposte de Clément',70,NULL),('wrath','Courroux de Sarenraé',95,NULL)
 ) v(k,n,threshold,hits) WHERE lvl>=threshold)) FROM dc_dawn.stats WHERE hero=hero_id);
 END IF;
 SELECT coalesce((SELECT linked_weapon$q$);
SELECT pg_temp.edit('attack_action','IF p_action=''prepare'' THEN',$q$
 IF p_action IN ('strike','rotate') AND h=(p_data->>'weapon')::uuid AND EXISTS(SELECT FROM dc_dawn.monk WHERE hero=h) THEN
   PERFORM FROM public.characters WHERE id=h FOR UPDATE;
   UPDATE dc_dawn.monk SET token=gen_random_uuid() WHERE hero=h AND token=(p_data->>'token')::uuid;
   IF NOT FOUND THEN RAISE EXCEPTION 'Actualisez les techniques'; END IF;
   IF p_action='rotate' AND (SELECT count(DISTINCT value) FROM jsonb_array_elements_text(p_data->'targets'))<2 THEN
     RAISE EXCEPTION 'Deux cibles distinctes requises';
   END IF;
 END IF;
 IF p_action='prepare' THEN$q$);
SELECT pg_temp.edit('attack_action','IF mode IS NOT NULL OR',$q$
 IF menu ? 'dawn' THEN
   IF mode->>'id'='counter' THEN
     IF NOT EXISTS(SELECT FROM dc_dawn.riposte(h,fid) v WHERE v=e.id) THEN RAISE EXCEPTION 'Riposte indisponible'; END IF;
     UPDATE dc_dawn.monk SET countered=fid WHERE hero=h;
   ELSIF mode->>'id'='wrath' THEN
     UPDATE dc_dawn.monk SET wrath=true WHERE hero=h AND NOT wrath;
     IF NOT FOUND THEN RAISE EXCEPTION 'Repos requis'; END IF;
     UPDATE public.characters SET mp_current=mp_current-2 WHERE id=h AND mp_current>=2;
     IF NOT FOUND THEN RAISE EXCEPTION 'PM insuffisants'; END IF;
     w.formula:='2D10';
   ELSIF mode->>'id' IN ('peace','sweep') THEN w.formula:='0';
   END IF;
 END IF;
 IF mode IS NOT NULL OR$q$);
SELECT pg_temp.edit('attack_action',$q$jsonb_build_object('name','Rotation','weapon',w.id)$q$,
 $q$jsonb_build_object('name',CASE WHEN menu ? 'dawn' THEN 'Cercle de l’Aurore' ELSE 'Rotation' END,'weapon',w.id)$q$);
SELECT pg_temp.edit('attack_action','a.weapon:=w.label;', $q$
 a.weapon:=w.label;
 IF menu ? 'dawn' THEN fx:=fx||jsonb_build_object('dawn',coalesce(mode->>'id','fist')); END IF;$q$);
SELECT pg_temp.edit('attack_action',$q$VALUES(a.id,e.id,e.name,e.reduction);
     ELSE$q$,$q$VALUES(a.id,e.id,e.name,CASE WHEN fx->>'dawn'='wrath' THEN 0 ELSE e.reduction END);
     ELSE$q$);
SELECT pg_temp.edit('attack_action','caption:=a.roll->>''attack_label'';', $q$
 caption:=a.roll->>'attack_label';
 IF a.effects ? 'dawn' AND p_action IN ('validate','approve','retry','restore') THEN
   PERFORM FROM public.characters WHERE id=a.attacker FOR UPDATE;
 END IF;
 IF a.effects ? 'dawn' AND p_action IN ('validate','approve','retry','restore') AND NOT EXISTS(
 SELECT FROM dc_dawn.stats WHERE hero=a.attacker AND free AND die IS NOT NULL) THEN RAISE EXCEPTION 'Équipement incompatible'; END IF;
 $q$);
-- Conserver le même dé solaire sur chaque variante réussie d’une frappe.
CREATE FUNCTION dc_dawn.sun(base jsonb,bonus jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE STRICT AS $$
 SELECT CASE WHEN base ? 'sun' THEN base ELSE base||jsonb_build_object('sun',true,
 'dice',(base->'dice')||(bonus->'dice'),'formula',(base->>'formula')||'+1D8',
 'total',(base->>'total')::int+(bonus->>'total')::int) END
$$;
SELECT pg_temp.edit('attack_action','UPDATE public.attacks SET roll=r,original=a.original', $q$
 IF a.effects ? 'solar' AND a.dice IS NOT NULL THEN
   a.dice:=dc_dawn.sun(a.dice,a.effects->'solar');
   IF extra IS NOT NULL THEN extra:=a.dice; END IF;
 END IF;
 UPDATE public.attacks SET roll=r,original=a.original$q$);
SELECT pg_temp.edit('attack_action',$q$caption:='Rotation';$q$,$q$caption:=CASE WHEN menu ? 'dawn' THEN 'Cercle de l’Aurore' ELSE 'Rotation' END;$q$);
SELECT pg_temp.edit('attack_action',$q$a.attacker,'armed_combat',true,caption$q$,$q$a.attacker,w.skill,true,caption$q$);
SELECT pg_temp.edit('attack_action','a.dice:=public.talent_damage(public.damage_dice(w.formula',$q$
 IF menu ? 'dawn' THEN fx:=fx||'{"skill":"unarmed_combat","dawn":"circle","name":"Cercle de l’Aurore"}'; END IF;
 a.dice:=public.talent_damage(public.damage_dice(w.formula$q$);
SELECT pg_temp.edit('attack_action',$q$'text',concat_ws(' · ',caption,e.name)||' · '||lost||' dégâts appliqués'$q$,$q$
 'text',concat_ws(' · ',caption,e.name)||CASE
 WHEN a.effects->>'dawn' IN ('peace','sweep') THEN CASE WHEN t.dodge='passed' THEN ' · esquive' ELSE ' · effet narratif validé' END
 ELSE ' · '||lost||' dégâts appliqués' END$q$);
SELECT pg_temp.edit('attack_action','lost:=amount;', $q$
 IF a.effects->>'dawn' IN ('peace','sweep') THEN amount:=0; END IF;
 lost:=amount;$q$);
SELECT pg_temp.edit('attack_action',$q$'style',coalesce(a.effects->>'skill','armed_combat')$q$,$q$'style',CASE WHEN a.effects ? 'solar' THEN 'sun' WHEN a.effects->>'dawn' IN ('wrath','counter') THEN a.effects->>'dawn' ELSE coalesce(a.effects->>'skill','armed_combat') END$q$);
SELECT pg_temp.edit('table_action_base46','threshold := skill.value + equipment + modifier;', $q$
 threshold := skill.value + equipment + modifier;
 IF skill.skill_key='dodge' AND EXISTS(SELECT FROM dc_dawn.stats WHERE hero=c.id AND dodge>0) THEN
   threshold:=least(100,threshold+(SELECT dodge FROM dc_dawn.stats WHERE hero=c.id)
     +CASE WHEN current_setting('dc_dawn.oath',true)='yes' THEN 10 ELSE 0 END);
 END IF;$q$);
CREATE FUNCTION dc_dawn.evade(h uuid,f uuid,g uuid) RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 UPDATE dc_dawn.monk SET first_try=f WHERE hero=h AND f IS NOT NULL AND first_try IS DISTINCT FROM f;
 IF FOUND AND EXISTS(SELECT FROM dc_dawn.stats WHERE hero=h AND vow=f AND lvl>=60) THEN
   PERFORM set_config('dc_dawn.oath','yes',true);
 END IF;
 result:=public.physical_roll(g,'dodge');
 PERFORM set_config('dc_dawn.oath','no',true);
 RETURN result;
END $$;
SELECT pg_temp.edit('attack_action',$q$t.roll:=public.physical_roll(p_session,'dodge');$q$,$q$t.roll:=dc_dawn.evade(h,fid,p_session);$q$);
SELECT pg_temp.edit('spell_resolve',$q$x.roll:=public.physical_roll(o.game,'dodge');$q$,$q$x.roll:=dc_dawn.evade(x.target,o.battle,o.game);$q$);
SELECT pg_temp.edit('vital_action',$q$color := 'rest';$q$,$q$
 UPDATE dc_dawn.monk SET wrath=false,token=gen_random_uuid() WHERE hero IN
 (SELECT id FROM public.characters WHERE campaign_id=p_campaign AND (p_action='group' OR id=c.id));
 color := 'rest';$q$);
SELECT pg_temp.edit('vital_state',$q$'form',dc_forms.offer(c)$q$,$q$
 'dawn',(SELECT jsonb_build_object('steps',steps,'dodge',dodge,'level',mastery,'compatible',compatible,'free',free) FROM dc_dawn.stats WHERE hero=c.id),
 'form',dc_forms.offer(c)$q$);
SELECT pg_temp.edit('company_profiles',$q$WHERE g.character_id=c.id))$q$,$q$WHERE g.character_id=c.id))||jsonb_build_object('dawnSteps',(SELECT steps FROM dc_dawn.stats WHERE hero=c.id),'dawnDodge',(SELECT dodge FROM dc_dawn.stats WHERE hero=c.id))$q$);
CREATE FUNCTION public.dawn_book(cid uuid,g uuid DEFAULT NULL,cmd text DEFAULT 'read',d jsonb DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE master boolean:=coalesce(public.is_mj() AND public.owns_campaign(cid),false);
 c public.characters; m dc_dawn.stats; own boolean; f uuid; a public.attacks; bonus jsonb; total int;
BEGIN
 IF auth.uid() IS NULL OR NOT(master OR coalesce(public.is_campaign_member(cid),false)) THEN RAISE EXCEPTION 'Accès interdit'; END IF;
 IF cmd<>'read' THEN
   PERFORM FROM public.campaigns WHERE id=cid FOR UPDATE;
   IF g IS NOT NULL THEN
     PERFORM FROM public.game_sessions WHERE id=g AND campaign_id=cid AND ended_at IS NULL FOR UPDATE;
     IF NOT FOUND THEN RAISE EXCEPTION 'Session fermée'; END IF;
   END IF;
 END IF;
 SELECT x.* INTO c FROM public.characters x JOIN dc_dawn.monk y ON y.hero=x.id WHERE x.campaign_id=cid AND x.status='active';
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF cmd<>'read' THEN SELECT * INTO STRICT c FROM public.characters WHERE id=c.id FOR UPDATE; END IF;
 own:=coalesce(c.user_id=auth.uid() AND NOT public.is_mj(),false);
 IF cmd='read' AND NOT (own OR (master AND EXISTS(SELECT FROM public.game_sessions gs WHERE gs.id=g AND gs.campaign_id=cid AND gs.ended_at IS NULL))) THEN RETURN NULL; END IF;
 SELECT * INTO STRICT m FROM dc_dawn.stats WHERE hero=c.id;
 SELECT b.id INTO f FROM public.combats b JOIN public.game_sessions s ON b.session_id=s.id
 WHERE s.campaign_id=cid AND s.ended_at IS NULL AND s.id=g AND b.ended_at IS NULL
 AND (master OR EXISTS(SELECT FROM public.session_participants p WHERE p.session_id=g AND p.user_id=auth.uid()
 AND p.character_id=c.id AND (p.last_left_at IS NULL OR p.last_left_at<p.last_joined_at)));
 IF cmd<>'read' THEN
  IF m.token IS DISTINCT FROM (d->>'token')::uuid THEN RAISE EXCEPTION 'Actualisez le registre'; END IF;
  IF cmd='metal' AND master THEN
    INSERT INTO dc_dawn.material VALUES ((SELECT id FROM dc_dawn.worn WHERE hero=c.id AND id=(d->>'item')::uuid),(d->>'metal')::boolean)
    ON CONFLICT(item) DO UPDATE SET metal=excluded.metal;
  ELSIF f IS NULL OR f IS DISTINCT FROM (d->>'fight')::uuid THEN RAISE EXCEPTION 'Combat périmé';
  ELSIF cmd='vow' AND master AND m.lvl>=60 AND m.first_try IS DISTINCT FROM f THEN
    UPDATE dc_dawn.monk SET vow=CASE WHEN vow IS DISTINCT FROM f THEN f END WHERE hero=c.id;
  ELSIF cmd='sun' AND own AND m.lvl>=90 AND m.free AND EXISTS(SELECT FROM public.session_participants p
    WHERE p.session_id=g AND p.user_id=auth.uid() AND p.character_id=c.id AND (p.last_left_at IS NULL OR p.last_left_at<p.last_joined_at)) THEN
    SELECT x.* INTO STRICT a FROM public.attacks x JOIN public.combat_enemies e ON e.id=x.enemy AND e.visible AND NOT e.removed
     WHERE x.id=(d->>'id')::uuid AND x.version=(d->>'version')::uuid AND x.fight=f AND x.attacker=c.id AND x.status='pending'
     AND x.effects->>'dawn' IN ('fist','double','triple','quad','counter') AND NOT x.effects ? 'solar'
     AND EXISTS(SELECT FROM public.attack_targets t WHERE t.attack=x.id AND t.dodge NOT IN ('passed','cancelled')) FOR UPDATE OF x;
    UPDATE public.characters SET mp_current=mp_current-1 WHERE id=c.id AND mp_current>=1;
    IF NOT FOUND THEN RAISE EXCEPTION 'PM insuffisants'; END IF;
    bonus:=public.damage_dice('1D8',true);
    total:=(a.dice->>'total')::int+(bonus->>'total')::int;
    UPDATE public.attacks SET version=gen_random_uuid(),effects=effects||jsonb_build_object('solar',bonus),
     dice=dc_dawn.sun(dice,bonus) WHERE id=a.id;
    UPDATE public.attack_targets SET proposed=greatest(0,total-reduction) WHERE attack=a.id AND dodge NOT IN ('passed','cancelled');
    INSERT INTO public.session_events(session_id,actor,kind,payload) VALUES(g,auth.uid(),'combat',public.journal_ink(c.id)||jsonb_build_object('text','Coup-de-Soleil · +1D8 sur '||(a.roll->>'attack_label')));
  ELSE RAISE EXCEPTION 'Action interdite'; END IF;
  UPDATE dc_dawn.monk SET token=gen_random_uuid() WHERE hero=c.id;
  RETURN public.dawn_book(cid,g);
 END IF;
 RETURN jsonb_build_object('own',own,'master',master) ||
 CASE WHEN master OR own THEN jsonb_build_object('hero',c.id,'level',m.mastery,'token',m.token,'steps',m.steps,'dodge',m.dodge,'fight',f,'free',m.free,'compatible',m.compatible,'mp',c.mp_current,
 'wrath',m.wrath,'vow',m.vow=f,'used',m.first_try=f,'countered',m.countered=f,
 'gear',ARRAY(SELECT to_jsonb(w) FROM dc_dawn.worn w WHERE hero=c.id),
 'counter',ARRAY(SELECT dc_dawn.riposte(c.id,f)),
 'enemies',ARRAY(SELECT jsonb_build_object('id',id,'name',name) FROM public.combat_enemies WHERE fight=f AND visible AND NOT removed),
 'hits',ARRAY(SELECT jsonb_build_object('id',x.id,'version',x.version,'label',concat_ws(' · ',e.name,x.roll->>'attack_label',to_char(x.created_at,'HH24:MI:SS')))
 FROM public.attacks x JOIN public.combat_enemies e ON e.id=x.enemy AND e.visible AND NOT e.removed
 WHERE x.fight=f AND x.attacker=c.id AND x.status='pending' AND x.effects->>'dawn' IN ('fist','double','triple','quad','counter')
 AND NOT x.effects ? 'solar' AND EXISTS(SELECT FROM public.attack_targets t WHERE t.attack=x.id AND t.dodge NOT IN ('passed','cancelled')) ORDER BY x.created_at))
 ELSE '{}'::jsonb END;
END $$;
REVOKE ALL ON FUNCTION public.dawn_book FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.dawn_book TO authenticated;
SELECT pg_temp.edit('combat_read','digest:=md5(doc::text);',$q$
 IF fid IS NOT NULL AND p_archive IS NULL AND NOT public.is_mj() AND EXISTS(SELECT FROM dc_dawn.monk WHERE hero=h) THEN
   doc:=doc||jsonb_build_object('counterReady',EXISTS(SELECT FROM dc_dawn.riposte(h,fid)));
 END IF;
 digest:=md5(doc::text);$q$);
-- Nature est déjà installée. Restreindre sa lecture sans toucher aux décisions MJ.
SELECT pg_temp.edit('nature_action',$q$IF NOT (master OR who) OR c.id IS NULL THEN RETURN outp; END IF;$q$,
 $q$IF NOT (who OR (master AND EXISTS(SELECT FROM public.game_sessions gs WHERE gs.id=g AND gs.campaign_id=cid AND gs.ended_at IS NULL))) OR c.id IS NULL THEN RETURN NULL; END IF;$q$);
DROP FUNCTION pg_temp.edit(text,text,text);
COMMIT;
