-- Installation unique après filou.sql. Échoue intégralement si le moteur ne correspond pas.
BEGIN;
SET LOCAL search_path='';
CREATE SCHEMA dc_register;
REVOKE ALL ON SCHEMA dc_register FROM PUBLIC,anon,authenticated;
CREATE TABLE dc_register.receipts(actor uuid,request uuid,reply jsonb,PRIMARY KEY(actor,request));
CREATE FUNCTION pg_temp.register_edit(fn text,anchor text,updated text) RETURNS void LANGUAGE plpgsql AS $$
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

-- Édition directe depuis le sac existant. Garder la validation des fiches personnalisées.
SELECT pg_temp.register_edit('inventory_action',$$'notice',(SELECT notice$$,$a$
 'catalog',CASE WHEN master THEN ARRAY(SELECT jsonb_build_object('id',id,'name',name) FROM public.merchant_catalog WHERE available ORDER BY category,name) END,
 'notice',(SELECT notice$a$);
SELECT pg_temp.register_edit('inventory_action',$$IF p_action IS NULL OR master IS DISTINCT FROM (p_action IN ('accept','reject'))$$,$a$
 IF master AND p_action IN ('give','quantity','custom') THEN
   IF p_data->>'revision' IS DISTINCT FROM coalesce(v::text,'start') THEN RAISE EXCEPTION 'Inventaire modifié, actualisez'; END IF;
   IF p_action='quantity' THEN
     SELECT * INTO STRICT i FROM public.character_inventory WHERE character_id=p_hero AND id=(p_data->>'id')::uuid FOR UPDATE;
     PERFORM public.bag_guard(i);
     amount:=(p_data->>'quantity')::int;
     IF amount IS NULL OR amount<0 THEN RAISE EXCEPTION 'Quantité invalide'; END IF;
     IF amount=0 THEN
       DELETE FROM public.character_equipment WHERE inventory_id=i.id;
       DELETE FROM public.character_inventory WHERE id=i.id;
     ELSE UPDATE public.character_inventory SET quantity=amount WHERE id=i.id; END IF;
     result:=format('%s · %s → %s',i.name,i.quantity,amount);
   ELSIF p_action='give' THEN
     INSERT INTO public.character_inventory(character_id,catalog_id,name,category,quantity,hands,damage_formula,
       damage_reduction,dodge_bonus,healing_formula,purchase_price,source,is_bow)
     SELECT p_hero,m.id,m.name,m.category,1,m.hands,m.damage_formula,m.damage_reduction,m.dodge_bonus,m.healing_formula,
       0,'custom',coalesce(m.subcategory='bow',false) FROM public.merchant_catalog m WHERE m.available AND m.id=p_data->>'catalog'
     RETURNING * INTO STRICT i;
     result:='Attribution · '||i.name||' × 1';
   ELSE
     INSERT INTO public.bag_requests(hero,proposal) VALUES(p_hero,p_data->'spec') RETURNING id INTO item_id;
     RETURN public.inventory_action(p_hero,'accept',p_data||jsonb_build_object('request',item_id));
   END IF;
   PERFORM public.hero_notice(p_hero,'Inventaire MJ · '||result,now());
   INSERT INTO public.bag_versions(hero,notice) VALUES(p_hero,result)
     ON CONFLICT(hero) DO UPDATE SET revision=gen_random_uuid(),notice=excluded.notice;
   RETURN jsonb_build_object('message',result);
 END IF;
 IF p_action IS NULL OR master IS DISTINCT FROM (p_action IN ('accept','reject'))$a$);

ALTER TABLE public.combats ADD COLUMN auto_dodge boolean NOT NULL DEFAULT true;
ALTER TABLE public.combats ADD COLUMN unavoidable uuid;
ALTER TABLE public.attacks ADD COLUMN defence_mode text NOT NULL DEFAULT 'manual';
ALTER TABLE public.magic_orders ADD COLUMN defence_mode text NOT NULL DEFAULT 'manual';

CREATE FUNCTION public.register_action(cmd text,request_id uuid,d jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); h uuid; cid uuid; g uuid; f uuid; boss boolean; sk public.character_skills;
 delta int; maximum int; sides int; label text; result jsonb; student public.characters;
BEGIN
 IF u IS NULL OR request_id IS NULL OR cmd IS NULL THEN RAISE EXCEPTION 'Commande invalide'; END IF;
 IF cmd='skill' THEN
   h:=(d->>'hero')::uuid;
   SELECT campaign_id INTO STRICT cid FROM public.characters WHERE id=h AND status='active';
 ELSE
   g:=(d->>'game')::uuid;
   SELECT campaign_id INTO STRICT cid FROM public.game_sessions WHERE id=g AND ended_at IS NULL;
 END IF;
 PERFORM FROM public.campaigns WHERE id=cid FOR UPDATE;
 boss:=coalesce(public.is_mj() AND public.owns_campaign(cid),false);
 IF NOT boss AND cmd<>'die' THEN RAISE EXCEPTION 'MJ requis'; END IF;
 IF g IS NOT NULL THEN
   PERFORM FROM public.game_sessions WHERE id=g AND ended_at IS NULL AND campaign_id=cid FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Session fermée'; END IF;
   IF NOT boss THEN
     SELECT c.id,btrim(concat_ws(' ',c.first_name,c.last_name)) INTO STRICT h,label FROM public.characters c
     JOIN public.session_participants p ON p.character_id=c.id AND p.user_id=c.user_id
     WHERE c.user_id=u AND c.status='active' AND c.campaign_id=cid AND public.is_campaign_member(cid) AND NOT public.is_mj()
       AND p.session_id=g AND (p.last_left_at IS NULL OR p.last_left_at<p.last_joined_at);
   END IF;
 END IF;
 INSERT INTO dc_register.receipts VALUES(u,request_id,NULL) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RETURN (SELECT reply FROM dc_register.receipts WHERE actor=u AND request=request_id); END IF;
 IF cmd='die' THEN
   sides:=(d->>'sides')::int;
   IF sides IS NULL OR sides NOT IN (4,6,8,12,20,100) THEN RAISE EXCEPTION 'Dé inconnu'; END IF;
   result:=public.journal_ink(h)||jsonb_build_object('free',true,'text',
     format('%s lance 1D%s : %s',coalesce(label,'Le maître du jeu'),sides,1+floor(random()*sides)::int));
   INSERT INTO public.session_events(session_id,actor,hero,kind,payload) VALUES(g,u,h,'combat',result);
 ELSIF cmd='skill' THEN
   SELECT * INTO STRICT student FROM public.characters WHERE id=h AND campaign_id=cid AND status='active' FOR UPDATE;
   delta:=(d->>'delta')::int;
   IF delta IS NULL OR delta NOT IN (-1,1) OR (dc_forms.live(h)).fight IS NOT NULL THEN RAISE EXCEPTION 'Modification indisponible'; END IF;
   SELECT * INTO STRICT sk FROM public.character_skills WHERE character_id=h AND skill_key=d->>'key' FOR UPDATE;
   IF d->>'field'='usage' THEN
     IF delta=1 THEN PERFORM public.advance_hero(h,sk.skill_key,false);
     ELSE UPDATE public.character_skills SET usage_count=greatest(0,usage_count-1) WHERE id=sk.id; END IF;
   ELSIF d->>'field'='value' THEN
     UPDATE public.character_skills SET value=least(100,greatest(0,value+delta)) WHERE id=sk.id RETURNING * INTO sk;
     PERFORM public.sync_character_talents(h);
     IF sk.skill_key='endurance' THEN
       SELECT constitution/10+student.hp_roll+(sk.value>=65)::int+(sk.value>=85)::int INTO STRICT maximum
       FROM public.character_attributes WHERE character_id=h;
       UPDATE public.characters SET hp_current=least(maximum,hp_current+greatest(0,maximum-hp_max)),hp_max=maximum WHERE id=h;
     END IF;
   ELSE RAISE EXCEPTION 'Champ invalide'; END IF;
   SELECT jsonb_build_object('value',value,'usage_count',usage_count) INTO result FROM public.character_skills WHERE id=sk.id;
 ELSIF cmd IN ('auto','exception') THEN
   SELECT id INTO STRICT f FROM public.combats WHERE session_id=g AND ended_at IS NULL AND id=(d->>'fight')::uuid FOR UPDATE;
   IF cmd='auto' THEN UPDATE public.combats SET auto_dodge=(d->>'enabled')::boolean WHERE id=f;
   ELSE
     h:=(d->>'hero')::uuid;
     IF h IS NOT NULL AND NOT EXISTS(SELECT FROM public.characters WHERE id=h AND campaign_id=cid AND status='active') THEN RAISE EXCEPTION 'Cible invalide'; END IF;
     UPDATE public.combats SET unavoidable=h WHERE id=f;
   END IF;
   UPDATE public.combat_versions SET revision=gen_random_uuid() WHERE campaign_id=cid;
   result:='{}';
 ELSE RAISE EXCEPTION 'Commande inconnue'; END IF;
 UPDATE dc_register.receipts SET reply=result WHERE actor=u AND request=request_id;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.register_action FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.register_action TO authenticated;

SELECT pg_temp.register_edit('vital_state',$$'form',dc_forms.offer(c)$$,$a$
 'bagRevision',(SELECT revision FROM public.bag_versions WHERE hero=c.id),
 'skillsRevision',(SELECT md5(string_agg(skill_key||':'||value||':'||usage_count,',' ORDER BY skill_key))
 FROM public.character_skills WHERE character_id=c.id),'form',dc_forms.offer(c)$a$);

CREATE FUNCTION dc_register.hide_zero() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NEW.hp=0 AND (TG_OP='INSERT' OR OLD.hp>0) THEN NEW.visible:=false; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER hide_zero BEFORE INSERT OR UPDATE OF hp ON public.combat_enemies FOR EACH ROW EXECUTE FUNCTION dc_register.hide_zero();

SELECT pg_temp.register_edit('board_read',$$digest:=md5(pawns::text||(doc->'skins')::text);$$,$a$
 SELECT doc||jsonb_build_object('grey',coalesce(jsonb_agg(o->>'id'),'[]')) INTO doc
 FROM public.boards b CROSS JOIN LATERAL jsonb_array_elements(b.scene->'items') o
 JOIN public.characters c ON c.id::text=o->>'hero' AND c.campaign_id=p_campaign
 WHERE b.id=coalesce((doc->>'id')::uuid,p_board) AND b.campaign_id=p_campaign AND o->>'type'='hero'
 AND coalesce((dc_forms.live(c.id)).hp,c.hp_current)=0
 AND (master OR (b.active AND NOT coalesce((o->>'hidden')::boolean,false)
 AND public.board_visible(b.scene,(o->>'x')::numeric,(o->>'y')::numeric)));
 digest:=md5(pawns::text||(doc->'skins')::text||(doc->'grey')::text);$a$);
SELECT pg_temp.register_edit('combat_read',$$doc:=doc||jsonb_build_object('fight',fid);$$,$a$
 doc:=doc||jsonb_build_object('fight',fid,'automatic',(SELECT auto_dodge FROM public.combats WHERE id=fid),
 'exception',CASE WHEN public.owns_campaign(cid) THEN (SELECT unavoidable FROM public.combats WHERE id=fid) END);$a$);

-- Figer le mode à la création, y compris les séries et les relances.
CREATE FUNCTION dc_register.snapshot() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
DECLARE f uuid; attacker_id uuid; active boolean; skip uuid; prior text;
BEGIN
 IF TG_TABLE_NAME='attacks' THEN
   f:=NEW.fight; attacker_id:=NEW.attacker;
   IF NEW.parent_attack IS NULL THEN
     SELECT defence_mode INTO prior FROM public.attacks WHERE fight=f AND action_no=NEW.action_no AND parent_attack IS NULL LIMIT 1;
     IF FOUND THEN NEW.defence_mode:=prior; RETURN NEW; END IF;
   END IF;
   IF NEW.attacker IS NULL AND NEW.effects ? 'unavoidable' THEN NEW.defence_mode:='never'; RETURN NEW; END IF;
 ELSE
   IF NEW.school IN ('reset','healing_magic','magical_arts') THEN RETURN NEW; END IF;
   f:=NEW.battle; attacker_id:=NEW.hero;
   IF f IS NULL THEN SELECT id INTO f FROM public.combats WHERE session_id=NEW.game AND ended_at IS NULL; END IF;
 END IF;
 SELECT auto_dodge,unavoidable INTO active,skip FROM public.combats WHERE id=f AND ended_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RETURN NEW; END IF;
 IF skip=attacker_id THEN
   NEW.defence_mode:='never';
   UPDATE public.combats SET unavoidable=NULL WHERE id=f;
 ELSIF active THEN NEW.defence_mode:='auto'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER defence_snapshot BEFORE INSERT ON public.attacks FOR EACH ROW EXECUTE FUNCTION dc_register.snapshot();
CREATE TRIGGER spell_snapshot BEFORE INSERT ON public.magic_orders FOR EACH ROW EXECUTE FUNCTION dc_register.snapshot();
SELECT pg_temp.register_edit('attack_action',$$a.formula:=e.formula;$$,$a$
 IF master AND coalesce((p_data->>'unavoidable')::boolean,false) THEN fx:=fx||'{"unavoidable":true}'::jsonb; END IF;
 a.formula:=e.formula;$a$);

-- Exceptions sur une proposition précise, avant la création des effets.
SELECT pg_temp.register_edit('magic_action','h:=o.hero; k:=o.school;',$a$
 h:=o.hero; k:=o.school;
 IF master AND p_action IN ('accept','keep','original','base') AND o.phase IN ('pending','aim','rolled','base')
    AND (p_data->>'unavoidable')::boolean THEN
   UPDATE public.magic_orders SET defence_mode='never' WHERE id=o.id;
 END IF;$a$);
SELECT pg_temp.register_edit('attack_action',$$IF p_action='approve' AND a.status='selecting' THEN$$,$a$
 IF p_action='approve' AND a.status='selecting' THEN
   IF master AND (p_data->>'unavoidable')::boolean THEN UPDATE public.attacks SET defence_mode='never' WHERE id=a.id; END IF;$a$);
-- Le jet est initié par le moteur pendant la création d'une cible, sans changer l'identité authentifiée.
SELECT pg_temp.register_edit('table_action_base46',$$IF p_action='roll' THEN IF master OR public.is_mj()$$,$a$
 IF p_action='roll' AND p_key='dodge' AND pg_trigger_depth()>0 AND nullif(current_setting('dc_register.defender',true),'') IS NOT NULL THEN
   hero_id:=current_setting('dc_register.defender')::uuid;
   master:=true;
 ELSIF p_action='roll' THEN IF master OR public.is_mj()$a$);

CREATE FUNCTION dc_register.defend() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
DECLARE a public.attacks; o public.magic_orders; e public.combat_enemies; c public.characters;
 magical boolean:=TG_TABLE_NAME='spell_effects'; foe boolean; mode text; g uuid; f uuid;
 source text; victim text; n int; ink jsonb; attacking uuid;
BEGIN
 IF NEW.dodge<>'none' OR NEW.roll IS NOT NULL OR NEW.applied IS NOT NULL THEN RETURN NEW; END IF;
 IF magical THEN
   SELECT * INTO STRICT o FROM public.magic_orders WHERE id=NEW.spell;
   IF o.school='healing_magic' THEN RETURN NEW; END IF;
   mode:=o.defence_mode; g:=o.game; foe:=NEW.enemy; attacking:=o.hero;
   SELECT id INTO f FROM public.combats WHERE session_id=g AND ended_at IS NULL;
 ELSE
   SELECT * INTO STRICT a FROM public.attacks WHERE id=NEW.attack;
   IF a.status<>'pending' OR a.dice IS NULL OR NEW.iron THEN RETURN NEW; END IF;
   mode:=a.defence_mode; f:=a.fight; foe:=a.attacker IS NOT NULL; attacking:=a.attacker;
   SELECT session_id INTO STRICT g FROM public.combats WHERE id=f;
 END IF;
 IF mode='manual' THEN RETURN NEW; END IF;
 NEW.dodge:='waived';
 IF mode='never' THEN RETURN NEW; END IF;
 IF attacking IS NOT NULL THEN
   SELECT btrim(concat_ws(' ',first_name,last_name)) INTO source FROM public.characters WHERE id=attacking;
 IF NOT magical THEN source:=a.source_name; END IF;
 ELSE SELECT name INTO source FROM public.combat_enemies WHERE id=a.enemy AND visible AND NOT removed;
 END IF;
 IF foe THEN
   SELECT * INTO STRICT e FROM public.combat_enemies WHERE id=NEW.target AND fight=f AND NOT removed;
   IF e.hp=0 THEN RETURN NEW; END IF;
   victim:=e.name; ink:=public.journal_ink(NULL,e.id);
   n:=1+floor(random()*100)::int;
   NEW.roll:=jsonb_build_object('threshold',e.evasion,'die',n,'success',public.d100_success(n,e.evasion));
 ELSE
   SELECT * INTO STRICT c FROM public.characters WHERE id=NEW.target AND status='active' FOR UPDATE;
   IF coalesce((dc_forms.live(c.id)).hp,c.hp_current)=0 THEN RETURN NEW; END IF;
   victim:=btrim(concat_ws(' ',c.first_name,c.last_name)); ink:=public.journal_ink(c.id);
   PERFORM set_config('dc_register.defender',c.id::text,true);
   NEW.roll:=dc_dawn.evade(c.id,f,g);
   PERFORM set_config('dc_register.defender','',true);
 END IF;
 NEW.dodge:=CASE WHEN (NEW.roll->>'success')::boolean THEN 'passed' ELSE 'failed' END;
 IF NEW.dodge='passed' THEN
   IF NOT magical THEN NEW.proposed:=0; END IF;
   IF NOT foe OR e.visible THEN
     INSERT INTO public.session_events(session_id,actor,hero,kind,payload) VALUES(g,auth.uid(),c.id,'damage',
       ink||jsonb_build_object('text',victim||' esquive l’attaque'||coalesce(' de '||source,'')||' ! Aucun dégât.',
       'avoided',true,'style','dodge','enemy',e.id,'targetName',victim));
   END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER defend_hit BEFORE INSERT OR UPDATE OF proposed ON public.attack_targets
 FOR EACH ROW EXECUTE FUNCTION dc_register.defend();
CREATE TRIGGER defend_spell BEFORE INSERT ON public.spell_effects FOR EACH ROW EXECUTE FUNCTION dc_register.defend();
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA dc_register FROM PUBLIC,anon,authenticated;
COMMIT;
