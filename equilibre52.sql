-- Après Cordes du destin, une seule fois, hors combat. Tout ou rien.
BEGIN;
SET LOCAL lock_timeout='5s';
CREATE FUNCTION pg_temp.edit52(fn text,a text,b text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE src text:=pg_get_functiondef(fn::regproc);
BEGIN
 IF cardinality(string_to_array(src,a))<>2 THEN RAISE EXCEPTION 'Version incompatible % (%)',fn,left(a,58); END IF;
 EXECUTE replace(src,a,b);
END $$;

-- Catalogues et boutiques : conserver les prix, stocks et fiches retouchés.
CREATE TEMP TABLE adjust52 ON COMMIT DROP AS
 SELECT t.tile,t.article old_doc,CASE WHEN tile IN (47,48) THEN jsonb_set(t.article,'{spec,damage_reduction}',to_jsonb(v.next_val))
 ELSE jsonb_set(t.article,'{price}',to_jsonb(v.next_val)) END new_doc
 FROM dc_trade.templates t JOIN (VALUES(47,5,3),(48,7,5),(198,20,30),(199,175,250),(217,300,175)) v(id,prior,next_val)
 ON t.tile=v.id AND v.prior=CASE WHEN tile IN (47,48) THEN (article#>>'{spec,damage_reduction}')::int ELSE (article->>'price')::int END;
UPDATE dc_trade.templates t SET article=x.new_doc FROM adjust52 x WHERE x.tile=t.tile;
WITH changed AS (
 SELECT m.id,jsonb_agg(CASE WHEN f.tile IS NULL THEN e ELSE e||jsonb_build_object('spec',f.new_doc->'spec','price',f.new_doc->'price') END ORDER BY pos) items
 FROM dc_trade.merchants m CROSS JOIN LATERAL jsonb_array_elements(m.doc->'items') WITH ORDINALITY a(e,pos)
 LEFT JOIN adjust52 f ON f.tile::text=e->>'tile' AND e->'spec'=f.old_doc->'spec' AND e->'price'=f.old_doc->'price'
 GROUP BY m.id HAVING count(f.tile)>0)
UPDATE dc_trade.merchants m SET doc=jsonb_set(doc,'{items}',changed.items),revision=gen_random_uuid()
 FROM changed WHERE changed.id=m.id;
WITH touched AS (
 UPDATE public.character_inventory i SET damage_reduction=(x.new_doc#>>'{spec,damage_reduction}')::int
 FROM adjust52 x WHERE x.tile IN (47,48) AND dc_trade.owned_tile(i)=x.tile AND i.category='armor'
 AND i.name=x.old_doc#>>'{spec,name}' AND i.damage_reduction=(x.old_doc#>>'{spec,damage_reduction}')::int
 AND NOT coalesce((i.relic->>'edited')::boolean,false)
 AND NOT EXISTS(SELECT FROM public.bag_requests WHERE item=i.id)
 RETURNING character_id)
INSERT INTO public.bag_versions(hero) SELECT DISTINCT character_id FROM touched
 ON CONFLICT(hero) DO UPDATE SET revision=gen_random_uuid();

CREATE FUNCTION dc_register.endurance_hp(v int) RETURNS int LANGUAGE sql IMMUTABLE STRICT AS $$
 SELECT greatest(0,least(5,v/10-5))
$$;
REVOKE ALL ON FUNCTION dc_register.endurance_hp FROM PUBLIC,anon,authenticated;
SELECT pg_temp.edit52('public.finalize_character','(a.constitution>=65)::int+(a.constitution>=85)::int',
 'dc_register.endurance_hp(coalesce((SELECT value FROM public.character_skills WHERE character_id=h.id AND skill_key=''endurance''),a.constitution))');
DO $$
DECLARE old text:=substring(pg_get_functiondef('public.roll_character_vital'::regproc)
 from 'IF v_attributes.constitution >= 65 THEN[^;]+;[[:space:]]*END IF;[[:space:]]*IF v_attributes.constitution >= 85 THEN[^;]+;[[:space:]]*END IF;');
BEGIN
 IF old IS NULL THEN RAISE EXCEPTION 'Version incompatible du calcul de vitalité'; END IF;
 PERFORM pg_temp.edit52('public.roll_character_vital',old,'v_bonus:=dc_register.endurance_hp(v_attributes.constitution);');
END $$;
SELECT pg_temp.edit52('public.advance_hero','stamina IN (65,85)','stamina IN (60,70,80,90,100)');
SELECT pg_temp.edit52('public.advance_hero','(e.value>=65)::int+(e.value>=85)::int','dc_register.endurance_hp(e.value)');
SELECT pg_temp.edit52('public.register_action','(sk.value>=65)::int+(sk.value>=85)::int','dc_register.endurance_hp(sk.value)');
SELECT pg_temp.edit52('dc_forms.finish','(e.value>=65)::int+(e.value>=85)::int','dc_register.endurance_hp(e.value)+dc_trade.bonus(h,''hp'')');
-- Ajustement par différence, sans soin ni perte des bonus personnalisés.
UPDATE public.characters c SET hp_max=c.hp_max+dc_register.endurance_hp(s.value)-(s.value>=65)::int-(s.value>=85)::int
 FROM public.character_skills s WHERE s.character_id=c.id AND s.skill_key='endurance' AND s.value>=60
 AND c.hp_roll IS NOT NULL AND c.hp_max IS NOT NULL;
UPDATE public.talent_catalog SET threshold=CASE threshold WHEN 65 THEN 60 ELSE 80 END
 WHERE id IN ('endurance_65_0','endurance_85_4');
UPDATE public.talent_catalog SET description='+1 case de déplacement par tour, cumulable avec Marathonien.' WHERE name='Infatigable';
INSERT INTO public.talent_catalog(id,skill_key,threshold,name,description,sort_order)
 VALUES ('endurance_hp70','endurance',70,'Souffle long','+1 PV maximum.',101),
 ('endurance_hp90','endurance',90,'Vitalité de fer','+1 PV maximum.',102),
 ('endurance_hp100','endurance',100,'Inépuisable','+1 PV maximum.',103);
INSERT INTO public.character_talents(character_id,talent_id,active)
 SELECT s.character_id,t.id,true FROM public.character_skills s JOIN public.talent_catalog t ON t.skill_key=s.skill_key AND t.threshold<=s.value
 WHERE t.id IN ('endurance_65_0','endurance_85_4','endurance_hp70','endurance_hp90','endurance_hp100')
 ON CONFLICT(character_id,talent_id) DO UPDATE SET active=true;

-- Les zones conservent leur dé historique, même avec une seule cible.
UPDATE public.talent_catalog SET description='Monocible · '||CASE threshold WHEN 85 THEN '1D10' WHEN 88 THEN '2D6' WHEN 90 THEN '2D8' ELSE '3D8' END||
 ' · Zone · '||substring(name from '1D[0-9]+')||' · 1 PM, sans jet de réussite.',
 name='Dégâts '||CASE threshold WHEN 85 THEN '1D10' WHEN 88 THEN '2D6' WHEN 90 THEN '2D8' ELSE '3D8' END
 WHERE family='magic_damage' AND threshold IN (85,88,90,95);
SELECT pg_temp.edit52('public.magic_action',$a$die:=substring(gift.name from '1D([0-9]+)')::int;$a$,
 $a$die:=CASE WHEN gift.family='magic_damage' THEN CASE gift.threshold WHEN 85 THEN 8 WHEN 88 THEN 10 WHEN 90 THEN 12 WHEN 95 THEN 20 END END;
 die:=coalesce(die,substring(gift.name from '1D([0-9]+)')::int);$a$);
SELECT pg_temp.edit52('public.magic_action','o.power:=1+floor(random()*die)::int;',
 $a$IF gift.family='magic_damage' AND gift.threshold>=85 AND o.shape='single' THEN
   drawn:=public.damage_dice(substring(gift.name from '[0-9]+D[0-9]+'),true);
   o.power:=(drawn->>'total')::int;
   PERFORM dc_register.draw_notice(p_session,c.user_id,gift.name,drawn);
   die:=NULL;
 ELSE
   o.power:=1+floor(random()*die)::int;
   IF gift.family='magic_damage' THEN gift.name:='Dégâts 1D'||die; END IF;
 END IF;$a$);
SELECT pg_temp.edit52('public.bard_action',$a$val+dc_trade.bonus(h,'song')$a$,
 $a$val+dc_trade.bonus(h,'song')/(CASE WHEN many THEN 2 ELSE 1 END)$a$);
SELECT pg_temp.edit52('public.bard_action',$a$val+dc_trade.bonus(h,'cure')$a$,
 $a$val+dc_trade.bonus(h,'cure')/(CASE WHEN many THEN 2 ELSE 1 END)$a$);

-- Historique privé limité au combat. Une relance remplace son résultat initial.
CREATE TABLE dc_register.evades52(
 fight uuid REFERENCES public.combats ON DELETE CASCADE,hero uuid REFERENCES public.characters ON DELETE CASCADE,
 event bigint PRIMARY KEY,failed boolean NOT NULL);
CREATE INDEX ON dc_register.evades52(fight,hero,event);
CREATE TABLE dc_register.drinks52(
 fight uuid REFERENCES public.combats ON DELETE CASCADE,hero uuid REFERENCES public.characters ON DELETE CASCADE,
 token uuid DEFAULT gen_random_uuid(),PRIMARY KEY(fight,hero));
REVOKE ALL ON dc_register.evades52,dc_register.drinks52 FROM PUBLIC,anon,authenticated;
ALTER TABLE dc_register.evades52 ENABLE ROW LEVEL SECURITY;
ALTER TABLE dc_register.drinks52 ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION dc_register.clear52() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 DELETE FROM dc_register.evades52 WHERE fight=new.id;
 DELETE FROM dc_register.drinks52 WHERE fight=new.id;
 RETURN NEW;
END $$;
CREATE TRIGGER clear52 AFTER UPDATE OF ended_at ON public.combats FOR EACH ROW WHEN (new.ended_at IS NOT NULL) EXECUTE FUNCTION dc_register.clear52();
CREATE FUNCTION dc_register.fatigue52(h uuid) RETURNS int LANGUAGE sql STABLE SET search_path='' AS $$
 WITH rolls AS (SELECT row_number() OVER(ORDER BY event) n,failed,
 count(*) FILTER(WHERE failed) OVER(ORDER BY event) failures
 FROM dc_register.evades52 WHERE hero=h)
 SELECT 5*(count(*)-coalesce(max(n) FILTER(WHERE failed AND failures%2=0),0))::int FROM rolls
$$;
REVOKE ALL ON FUNCTION dc_register.fatigue52,dc_register.clear52 FROM PUBLIC,anon,authenticated;
SELECT pg_temp.edit52('public.vital_state',$a$'skillsRevision',$a$,$a$'fatigue',dc_register.fatigue52(c.id),'skillsRevision',$a$);
SELECT pg_temp.edit52('public.table_action_base46',$a$result := jsonb_build_object('name',hero_name,'skill',CASE$a$,
$a$threshold:=least(95,threshold);
 IF p_key='dodge' THEN
   PERFORM FROM public.characters WHERE id=c.id FOR UPDATE;
   threshold:=greatest(1,threshold-dc_register.fatigue52(c.id));
 END IF;
 result := jsonb_build_object('name',hero_name,'skill',CASE$a$);
SELECT pg_temp.edit52('public.table_action_base46',$a$VALUES (p_session,caller,p_request,target,hero_id,event_kind,result);$a$,
$a$VALUES (p_session,caller,p_request,target,hero_id,event_kind,result);
 IF p_action='roll' AND p_key='dodge' THEN
   INSERT INTO dc_register.evades52 SELECT b.id,hero_id,x.id,NOT (result->>'success')::boolean
    FROM public.combats b JOIN public.session_events x ON x.session_id=b.session_id
    WHERE b.session_id=p_session AND b.ended_at IS NULL AND x.request_id=p_request AND x.actor=caller;
 ELSIF p_action='reroll' THEN
   UPDATE dc_register.evades52 SET failed=NOT (result->>'success')::boolean WHERE event=p_original;
 END IF;$a$);
-- Plafonner le seuil calculé sans inventer ni consommer de modificateur MJ.
DO $$
DECLARE src text:=pg_get_functiondef('public.deferred_roll'::regproc);
 a text:=$a$CASE WHEN k='leadership' THEN least(100,skill.value+modifier) ELSE skill.value+modifier END$a$;
BEGIN
 IF cardinality(string_to_array(src,a))<>3 THEN RAISE EXCEPTION 'Version incompatible deferred_roll'; END IF;
 EXECUTE replace(src,a,'least(95,skill.value+modifier)');
END $$;
SELECT pg_temp.edit52('public.attack_action','r:=t.roll; t.roll:=t.original; t.original:=r;',
 $a$r:=t.roll; t.roll:=t.original; t.original:=r;
 UPDATE dc_register.evades52 SET failed=NOT (t.roll->>'success')::boolean WHERE event=(t.roll->>'event')::bigint;$a$);
SELECT pg_temp.edit52('public.spell_resolve','r:=x.roll; x.roll:=x.original; x.original:=r;',
 $a$r:=x.roll; x.roll:=x.original; x.original:=r;
 UPDATE dc_register.evades52 SET failed=NOT (x.roll->>'success')::boolean WHERE event=(x.roll->>'event')::bigint;$a$);
SELECT pg_temp.edit52('dc_trade.steal','won:=public.d100_success(die,threshold);','threshold:=least(95,threshold); won:=public.d100_success(die,threshold);');
SELECT pg_temp.edit52('public.table_action_base46','IF (dc_forms.live(c.id)).fight IS NULL THEN             growth :=',
 $a$IF (dc_forms.live(c.id)).fight IS NULL AND current_setting('dc_register.followup',true) IS DISTINCT FROM 'yes' THEN growth :=$a$);
SELECT pg_temp.edit52('public.attack_action',$a$r:=public.physical_roll(p_session,w.skill)||jsonb_build_object('attack_label',caption);$a$,
$a$PERFORM set_config('dc_register.followup',CASE WHEN hit>1 THEN 'yes' ELSE 'no' END,true);
 r:=public.physical_roll(p_session,w.skill)||jsonb_build_object('attack_label',caption);
 PERFORM set_config('dc_register.followup','no',true);$a$);
UPDATE public.talent_catalog SET name='Brise-garde',description='Arme de prédilection · ignore 3 RD sur la première frappe.' WHERE id='armed_combat_90_10';
UPDATE public.talent_catalog SET name='Tir perforant',description='Arme de prédilection · ignore 2 RD sur le premier tir.' WHERE id='archery_90_8';
SELECT pg_temp.edit52('public.weapon_effects','chain:=g.name;','passives:=passives||to_jsonb(g.name);');
SELECT pg_temp.edit52('public.attack_action',$a$WHEN fx ? 'sneak' THEN greatest$a$,
$a$WHEN hit=1 AND menu->'passives' ?| ARRAY['Brise-garde','Tir perforant'] THEN
 greatest(0,e.reduction-CASE WHEN menu->'passives' ? 'Brise-garde' THEN 3 ELSE 2 END-coalesce((fx->>'pierce')::int,0))
 WHEN fx ? 'sneak' THEN greatest$a$);

-- Une réserve de RD par série. Les coups déjà arbitrés restent inchangés.
SELECT pg_temp.edit52('public.weapon_effects',$a$('quad','Quadruple frappe',85,4),$a$,
 $a$('quad','Quadruple frappe',85,4),('focus','Frappes concentrées',85,4),$a$);
SELECT pg_temp.edit52('public.attack_action',$a$ELSIF mode->>'id'='wrath' THEN$a$,
$a$ELSIF mode->>'id'='focus' THEN
 UPDATE public.characters SET mp_current=mp_current-1 WHERE id=h AND mp_current>=1;
 IF NOT FOUND THEN RAISE EXCEPTION 'PM insuffisants'; END IF;
 ELSIF mode->>'id'='wrath' THEN$a$);
SELECT pg_temp.edit52('public.attack_action',$a$'rank',hit,'skill',w.skill);$a$,
 $a$'rank',hit,'skill',w.skill);
 IF mode->>'id'='focus' THEN fx:=fx||jsonb_build_object('armorPool',e.reduction); END IF;$a$);
CREATE FUNCTION dc_dawn.pool52(series bigint) RETURNS void LANGUAGE sql SET search_path='' AS $$
 WITH hits AS (
 SELECT a.id,a.status,(a.effects->>'rank')::int hit_rank,(a.effects->>'armorPool')::int armor,t.reduction,
 (a.dice->>'total')::int damage,t.iron OR t.dodge IN ('passed','cancelled') skipped
 FROM public.attacks a JOIN public.attack_targets t ON t.attack=a.id
 WHERE a.action_no=series AND a.effects->>'dawn'='focus' AND a.status IN ('pending','resolved')
 ), costs AS (
 SELECT *,greatest(0,armor-coalesce(sum(CASE WHEN skipped THEN 0 WHEN status='resolved' THEN least(reduction,damage)
 ELSE damage END) OVER(ORDER BY (status='pending'),hit_rank ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING),0))::int remaining FROM hits
 ), changed AS (
 UPDATE public.attack_targets t SET reduction=c.remaining,proposed=CASE WHEN c.skipped THEN 0 ELSE greatest(0,c.damage-c.remaining) END
 FROM costs c WHERE c.status='pending' AND t.attack=c.id AND t.reduction<>c.remaining RETURNING t.attack)
 UPDATE public.attacks SET version=gen_random_uuid() WHERE id IN (SELECT attack FROM changed)
$$;
REVOKE ALL ON FUNCTION dc_dawn.pool52 FROM PUBLIC,authenticated,anon;
SELECT pg_temp.edit52('public.attack_action','END LOOP;
 INSERT INTO public.attack_receipts VALUES(who,p_request,reply);',
 $a$END LOOP;
 IF a.effects->>'dawn'='focus' THEN PERFORM dc_dawn.pool52(a.action_no); END IF;
 INSERT INTO public.attack_receipts VALUES(who,p_request,reply);$a$);

-- Un marqueur par bénéficiaire. Le MJ ouvre son tour suivant, avec jeton anti-rejeu.
SELECT pg_temp.edit52('public.inventory_action',$a$'notice',(SELECT notice$a$,
 $a$'drank',(SELECT token FROM dc_register.drinks52 WHERE hero=p_hero),'notice',(SELECT notice$a$);
SELECT pg_temp.edit52('public.inventory_action',$a$IF master AND p_action='unwear' THEN$a$,
$a$IF master AND p_action='nextPotion' THEN
 DELETE FROM dc_register.drinks52 WHERE hero=p_hero AND token=(p_data->>'token')::uuid;
 IF NOT FOUND THEN RAISE EXCEPTION 'Actualisez la fiche'; END IF;
 RETURN jsonb_build_object('message','Nouvelle potion autorisée');
 END IF;
 IF master AND p_action='unwear' THEN$a$);
SELECT pg_temp.edit52('public.inventory_action',$a$AND md5(p_hero::text||id::text)=p_data->>'target' FOR UPDATE;$a$,
$a$AND md5(p_hero::text||id::text)=p_data->>'target' FOR UPDATE;
 BEGIN
 INSERT INTO dc_register.drinks52(fight,hero)
 SELECT b.id,target_id FROM public.combats b JOIN public.game_sessions g ON g.id=b.session_id
 WHERE g.campaign_id=cid AND g.ended_at IS NULL AND b.ended_at IS NULL;
 EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'Potion déjà consommée · prochain tour à confirmer par le MJ';
 END;$a$);
-- Chaque cible de chaque touche possède déjà son propre D100.
-- N'exposer publiquement que le rang de la touche esquivée, jamais le jet du MJ.
SELECT pg_temp.edit52('dc_register.defend',$a$e.name||' · Esquive',$a$,
 $a$e.name||' · Esquive'||coalesce(' · '||substring(a.roll->>'attack_label' from '(?:Touche|Tir) [0-9]+/[0-9]+'),''),$a$);
SELECT pg_temp.edit52('public.attack_action',$a$e.name||' · Esquive',$a$,
 $a$e.name||' · Esquive'||coalesce(' · '||substring(caption from '(?:Touche|Tir) [0-9]+/[0-9]+'),''),$a$);
SELECT pg_temp.edit52('dc_register.defend',$a$victim||' esquive l’attaque'$a$,
 $a$coalesce(substring(a.roll->>'attack_label' from '(?:Touche|Tir) [0-9]+/[0-9]+')||' · ','')||victim||' esquive l’attaque'$a$);
SELECT pg_temp.edit52('public.attack_action',$a$msg:=e.name||CASE WHEN t.dodge='passed'$a$,
 $a$msg:=coalesce(substring(caption from '(?:Touche|Tir) [0-9]+/[0-9]+')||' · ','')||e.name||CASE WHEN t.dodge='passed'$a$);
COMMIT;
