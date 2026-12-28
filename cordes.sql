-- Après Ménestrels. Transaction unique, aucune réinitialisation de progression.
BEGIN;
SET LOCAL lock_timeout='5s';
CREATE FUNCTION pg_temp.edit51(fn text, anchor text, replacement text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE src text:=pg_get_functiondef(fn::regproc);
BEGIN
 IF cardinality(string_to_array(src,anchor))<>2 THEN RAISE EXCEPTION 'Version incompatible % (%)',fn,left(anchor,45); END IF;
 EXECUTE replace(src,anchor,replacement);
END $$;

CREATE TEMP TABLE instruments51(tile int PRIMARY KEY,old_fx jsonb,fx jsonb) ON COMMIT DROP;
INSERT INTO instruments51 VALUES
 (239,'{"leadership":3}','{"charm":3}'),
 (240,'{"leadership":5,"mp":2}','{"charm":5,"mp":2}'),
 (241,'{"charm":5,"bluff":5,"leadership":3}','{"charm":5,"bluff":5,"diplomacy":3}'),
 (242,'{"leadership":5}','{"charm":5}'),
 (243,'{"leadership":10,"intimidation":5,"song":2}','{"intimidation":10,"song":2}'),
 (244,'{"armed_combat":5,"leadership":5}','{"armed_combat":10}'),
 (245,'{"leadership":10,"mp":5}','{"diplomacy":5,"mp":5}'),
 (246,'{"leadership":15,"mp":10,"cure":3}','{"charm":10,"mp":10,"cure":3}'),
 (247,'{"leadership":20,"mp":15,"pi":1}','{"charm":15,"mp":15,"pi":1}'),
 (248,'{"leadership":30,"mp":30,"pi":2,"song":10,"cure":10}','{"mp":30,"pi":2,"song":10,"cure":10}');
-- Les variantes dont les effets ont été personnalisés restent intactes.
UPDATE dc_trade.templates m SET article=jsonb_set(article,'{spec,magic}',f.fx)
 FROM instruments51 f WHERE m.tile=f.tile AND article#>'{spec,magic}'=f.old_fx;
UPDATE dc_trade.variants m SET article=jsonb_set(article,'{spec,magic}',f.fx)
 FROM instruments51 f WHERE m.tile=f.tile AND article#>'{spec,magic}'=f.old_fx;
WITH changed AS (
 SELECT m.id,jsonb_agg(CASE WHEN f.tile IS NULL THEN e ELSE jsonb_set(e,'{spec,magic}',f.fx) END ORDER BY pos) items
 FROM dc_trade.merchants m CROSS JOIN LATERAL jsonb_array_elements(m.doc->'items') WITH ORDINALITY a(e,pos)
 LEFT JOIN instruments51 f ON f.tile::text=e->>'tile' AND e#>'{spec,magic}'=f.old_fx
 GROUP BY m.id HAVING count(f.tile)>0)
UPDATE dc_trade.merchants m SET doc=jsonb_set(doc,'{items}',changed.items),revision=gen_random_uuid()
 FROM changed WHERE changed.id=m.id;
WITH touched AS (
 UPDATE public.character_inventory i SET relic=jsonb_set(relic,'{effects}',f.fx)
 FROM instruments51 f WHERE i.relic->>'tile'=f.tile::text AND relic->'effects'=f.old_fx
 RETURNING i.character_id)
INSERT INTO public.bag_versions(hero) SELECT DISTINCT character_id FROM touched
 ON CONFLICT(hero) DO UPDATE SET revision=gen_random_uuid();

-- Une ligne par exemplaire, même pour les deux mains. Les seuils restent sur character_skills.value.
CREATE OR REPLACE FUNCTION dc_trade.bonus(h uuid,k text) RETURNS int LANGUAGE sql STABLE SET search_path='' AS $$
 WITH parent AS (SELECT attribute_key AS attr FROM public.character_skills WHERE character_id=h AND skill_key=k)
 SELECT dc_bard.buff(h,k)+CASE WHEN (k='charm' AND dc_bard.level(h)>=4) OR
 (k IN ('bluff','diplomacy') AND dc_bard.level(h)>=6) THEN 5 ELSE 0 END+
 coalesce(sum(coalesce((i.relic->'effects'->>k)::int,0)+
 coalesce((i.relic->'effects'->>(SELECT attr FROM parent))::int,0)),0)::int
 FROM public.character_inventory i WHERE i.character_id=h AND i.relic IS NOT NULL AND EXISTS(
 SELECT FROM public.character_equipment g WHERE g.character_id=h AND g.inventory_id=i.id)
$$;
SELECT pg_temp.edit51('dc_trade.check_article',$a$'steps','damage','pi','song','cure'$a$,
 $a$'steps','damage','pi','song','cure','strength','dexterity','constitution','intelligence','power','charisma','spell','heal'$a$);
SELECT pg_temp.edit51('dc_trade.check_article','v::int NOT BETWEEN 0 AND 1000',
 $a$v::int NOT BETWEEN (CASE WHEN k IN ('hp','mp','pi','steps','damage','song','cure') THEN 0 ELSE -100 END) AND 1000$a$);
SELECT pg_temp.edit51('public.magic_action','IF o.power IS NULL THEN o.phase:=''base'';',
 $a$IF o.power IS NOT NULL THEN
  o.power:=greatest(0,o.power+dc_trade.bonus(h,CASE WHEN k='healing_magic' OR o.prepared->>'kind'='heal' THEN 'heal' ELSE 'spell' END));
 END IF;
 IF o.power IS NULL THEN o.phase:='base';$a$);
SELECT pg_temp.edit51('public.magic_action','SELECT ceil(value/10.0)::int INTO o.power',
 'SELECT ceil(least(100,value+dc_trade.bonus(h,k))/10.0)::int INTO o.power');

SELECT pg_temp.edit51('public.physical_options','o.skill,o.formula FROM public.attack_options',
 'o.skill,dc_trade.weapon(h,o.formula) FROM public.attack_options');
SELECT pg_temp.edit51('public.physical_options',$a$'unarmed_combat',die FROM dc_dawn.stats$a$,
 $a$'unarmed_combat',dc_trade.weapon(h,die) FROM dc_dawn.stats$a$);

-- Déséquipement MJ sous le verrou et le contrôle de campagne existants.
SELECT pg_temp.edit51('public.inventory_action','IF (dc_forms.live(p_hero)).fight IS NOT NULL THEN',
 $a$IF (dc_forms.live(p_hero)).fight IS NOT NULL AND NOT (master AND p_action IN ('read','unwear')) THEN$a$);
SELECT pg_temp.edit51('public.inventory_action',$a$IF master AND p_action IN ('give','quantity','custom') THEN$a$,
 $a$IF master AND p_action='unwear' THEN
   IF p_data->>'revision' IS DISTINCT FROM coalesce(v::text,'start') THEN RAISE EXCEPTION 'Inventaire modifié, actualisez'; END IF;
   DELETE FROM public.character_equipment WHERE character_id=p_hero AND inventory_id=(p_data->>'id')::uuid;
   IF NOT FOUND THEN RAISE EXCEPTION 'Objet non équipé'; END IF;
   INSERT INTO public.bag_versions(hero,notice) VALUES(p_hero,'Objet déséquipé par le MJ')
    ON CONFLICT(hero) DO UPDATE SET revision=gen_random_uuid(),notice=excluded.notice;
   RETURN jsonb_build_object('message','Objet déséquipé et conservé dans le sac');
 END IF;
 IF master AND p_action IN ('give','quantity','custom') THEN$a$);

SELECT pg_temp.edit51('dc_bard.summary',$a$'pi',reserve+gifts$a$,
 $a$'pi',reserve+gifts,'gifts',gifts,'gearPi',CASE WHEN dc_bard.level(h)>0 THEN dc_trade.bonus(h,'pi') ELSE 0 END$a$);
SELECT pg_temp.edit51('public.bard_action','(n=1 OR (n=2 AND lvl>=8))','n=1');
SELECT pg_temp.edit51('public.bard_action',$a$ELSIF cmd='ask' AND NOT master$a$,
 $a$ELSIF cmd='inspire' AND NOT master AND ((n=32 AND lvl>=2) OR (n=38 AND lvl>=8)) THEN
  IF n=ANY(b.spent) OR (dc_forms.live(h)).fight IS NOT NULL THEN RAISE EXCEPTION 'Chant indisponible'; END IF;
  targets:=ARRAY(SELECT a.id FROM public.characters a WHERE a.campaign_id=cid AND a.status='active'
    AND a.id<>h AND (n=38 OR a.id=t) AND EXISTS(
     SELECT FROM public.session_participants p WHERE p.session_id=g AND p.character_id=a.id AND p.user_id=a.user_id
      AND (p.last_left_at IS NULL OR p.last_left_at<p.last_joined_at)));
  IF cardinality(targets)=0 THEN RAISE EXCEPTION 'Aucun bénéficiaire présent'; END IF;
  cost:=CASE n WHEN 32 THEN 1 ELSE 2 END;
  UPDATE public.characters SET mp_current=mp_current-cost WHERE id=h AND mp_current>=cost;
  IF NOT FOUND THEN RAISE EXCEPTION 'PM insuffisants'; END IF;
  b.spent:=array_append(b.spent,n);
  roll:=public.deferred_roll(g,h,'leadership',true,CASE n WHEN 32 THEN 'Mélodie encourageante' ELSE 'Refrain de la destinée' END);
  IF (roll->>'success')::boolean THEN
   UPDATE dc_bard.songbook SET gifts=gifts+1,version=gen_random_uuid() WHERE hero=ANY(targets);
  END IF;
 ELSIF cmd='ask' AND NOT master$a$);
SELECT pg_temp.edit51('public.bard_action',$a$'friends',ARRAY(SELECT jsonb_build_object('id',id,'name',concat_ws(' ',first_name,last_name))$a$,
 $a$'friends',ARRAY(SELECT jsonb_build_object('id',id,'name',concat_ws(' ',first_name,last_name),
 'present',EXISTS(SELECT FROM public.session_participants p WHERE p.session_id=g AND p.character_id=characters.id
 AND (p.last_left_at IS NULL OR p.last_left_at<p.last_joined_at)))$a$);
SELECT pg_temp.edit51('public.company_profiles',$a$'skill_name',s.skill_name,'value',least(100,s.value+$a$,
 $a$'skill_name',s.skill_name,'base',s.value,'attribute_key',s.attribute_key,'value',least(100,s.value+$a$);
SELECT pg_temp.edit51('public.company_profiles',$a$'slot',g.slot,'name',i.name$a$,
 $a$'slot',g.slot,'hands',i.hands,'name',i.name$a$);
COMMIT;
