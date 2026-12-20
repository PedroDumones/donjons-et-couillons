-- Après modules-mj.sql. Installation unique, atomique.
BEGIN;
SET LOCAL search_path='';
CREATE SCHEMA dc_rogue;
REVOKE ALL ON SCHEMA dc_rogue FROM PUBLIC,anon,authenticated;
CREATE TABLE dc_rogue.guild(
 hero uuid PRIMARY KEY REFERENCES public.characters ON DELETE CASCADE,
 powder uuid, vanish uuid
);
DO $$
DECLARE h uuid;
BEGIN
 SELECT c.id INTO STRICT h FROM public.characters c JOIN dc_forms.state s ON s.hero=c.id
 WHERE c.status='active' AND lower(btrim(c.first_name))='mal' AND lower(btrim(c.last_name))='plouk'
 AND encode(sha256(convert_to(c.id::text,'UTF8')),'hex')='0238c7b2b6f848d40b85635e4b8e8de0f908aa71f37e0c6f3625718cdd762db8';
 INSERT INTO dc_rogue.guild(hero) VALUES(h);
END $$;
CREATE TABLE dc_rogue.heavy(item uuid PRIMARY KEY REFERENCES public.character_inventory ON DELETE CASCADE);
CREATE TABLE dc_rogue.requests(
 id uuid PRIMARY KEY, hero uuid NOT NULL REFERENCES dc_rogue.guild ON DELETE CASCADE,
 game uuid NOT NULL REFERENCES public.game_sessions ON DELETE CASCADE,
 fight uuid REFERENCES public.combats ON DELETE CASCADE, technique text NOT NULL,
 enemy uuid REFERENCES public.combat_enemies ON DELETE CASCADE, weapon uuid, mode text,
 detail text NOT NULL, submitted timestamptz NOT NULL DEFAULT now(),
 phase text NOT NULL DEFAULT 'pending', answer text, result jsonb, private_roll uuid
);
CREATE VIEW dc_rogue.current_requests AS
 SELECT q.* FROM dc_rogue.requests q JOIN public.game_sessions s ON s.id=q.game AND s.ended_at IS NULL
 WHERE (q.fight IS NULL OR EXISTS(SELECT FROM public.combats WHERE id=q.fight AND ended_at IS NULL))
 AND (q.enemy IS NULL OR EXISTS(SELECT FROM public.combat_enemies WHERE id=q.enemy AND visible AND NOT removed));
CREATE FUNCTION dc_rogue.gold(l int) RETURNS text LANGUAGE sql IMMUTABLE AS $$
 SELECT CASE WHEN l>=85 THEN '1D10' WHEN l>=60 THEN '1D4' END
$$;
CREATE VIEW dc_rogue.stats AS
 WITH base AS (SELECT g.*,k.value AS level,(dc_forms.live(g.hero)).fight IS NOT NULL AS raging,
 EXISTS(SELECT FROM public.character_equipment e JOIN dc_rogue.heavy a ON a.item=e.inventory_id
 WHERE e.character_id=g.hero AND e.slot='armor') AS heavy
 FROM dc_rogue.guild g JOIN public.character_skills k ON k.character_id=g.hero AND k.skill_key='pickpocketing'),
 effective AS (SELECT *,CASE WHEN raging OR heavy THEN 0 ELSE level END AS agile FROM base)
 SELECT *,CASE WHEN agile>=55 THEN CASE WHEN agile>=90 THEN 15 ELSE 5 END ELSE 0 END AS stealth,
 CASE WHEN agile>=70 THEN CASE WHEN agile>=95 THEN 10 ELSE 5 END ELSE 0 END AS dodge,
 CASE WHEN agile>=80 THEN 2 WHEN agile>=65 THEN 1 ELSE 0 END AS steps,
 CASE WHEN NOT raging THEN dc_rogue.gold(level) END AS loot,
 CASE WHEN NOT raging AND level>=85 THEN 2 ELSE 0 END AS pierce,
 CASE WHEN raging THEN NULL WHEN level>=95 THEN '6D8' WHEN level>=90 THEN '5D8'
 WHEN level>=80 THEN '4D8' WHEN level>=70 THEN '3D6' WHEN level>=60 THEN '2D6' WHEN level>=50 THEN '1D6' END AS sneak
 FROM effective;

-- Conserver les compteurs même si le personnage quitte sa forme de pierre.
CREATE FUNCTION dc_rogue.invalidate() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 UPDATE dc_rogue.requests SET phase='expired' WHERE hero=NEW.hero AND phase IN ('pending','ready');
 RETURN NEW;
END $$;
CREATE TRIGGER rogue_suspend AFTER UPDATE OF fight ON dc_forms.state FOR EACH ROW
 WHEN (NEW.fight IS NOT NULL AND NEW.fight IS DISTINCT FROM OLD.fight) EXECUTE FUNCTION dc_rogue.invalidate();

-- Un groupe indépendant après les multiplicateurs d'arme, avant la RD ou le plafond.
CREATE FUNCTION dc_rogue.extra(base jsonb, bonus text, die int) RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE addition jsonb;
BEGIN
 IF base IS NULL OR bonus IS NULL THEN RETURN base; END IF;
 addition:=public.damage_dice(bonus,true,die);
 RETURN base||jsonb_build_object('formula',concat(base->>'formula',' + ',addition->>'formula'),
 'dice',(base->'dice')||(addition->'dice'),'total',(base->>'total')::int+(addition->>'total')::int);
END $$;
CREATE FUNCTION dc_rogue.consume(ticket uuid,h uuid,g uuid,f uuid,e uuid,w uuid,m text) RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE stats dc_rogue.stats;
BEGIN
 SELECT * INTO STRICT stats FROM dc_rogue.stats WHERE hero=h AND sneak IS NOT NULL;
 UPDATE dc_rogue.requests SET phase='done' WHERE id=ticket AND hero=h AND game=g AND fight=f AND enemy=e
 AND technique='sneak' AND weapon=w AND mode IS NOT DISTINCT FROM m AND phase='ready';
 IF NOT FOUND THEN RAISE EXCEPTION 'Accord du MJ absent ou périmé'; END IF;
 RETURN jsonb_build_object('sneak',stats.sneak,'pierce',stats.pierce);
END $$;
-- Accepter les différences de présentation entre versions de l'éditeur SQL.
-- Conserver les littéraux, les opérateurs et les limites des identifiants.
CREATE FUNCTION pg_temp.edit(fn text,anchor text,updated text) RETURNS void LANGUAGE plpgsql AS $$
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
SELECT pg_temp.edit('table_action_base46','threshold := skill.value + equipment + modifier;',$a$
 threshold:=skill.value+equipment+modifier;
 IF p_key IN ('stealth','dodge') THEN
   threshold:=coalesce((SELECT least(100,threshold+delta) FROM
    (SELECT CASE WHEN p_key='stealth' THEN stealth ELSE dodge END delta FROM dc_rogue.stats WHERE hero=c.id) t
    WHERE delta>0),threshold);
 END IF;$a$);
-- Privé dès INSERT, y compris pour les abonnements Realtime.
SELECT pg_temp.edit('table_action_base46','target := NULL;',$a$
 target := NULL;
 IF p_action='roll' AND EXISTS(SELECT FROM dc_rogue.requests rq WHERE rq.hero=hero_id AND rq.game=p_session AND rq.private_roll=p_request) THEN
   target:=caller;
   result:=result||'{"battle":true}'::jsonb;
 END IF;$a$);
SELECT pg_temp.edit('table_action_base46',$$id=p_original AND kind='roll'$$,$$id=p_original AND kind='roll' AND recipient IS NULL$$);
SELECT pg_temp.edit('vital_state',$$'form',dc_forms.offer(c)$$,$a$
 'rogue',(SELECT jsonb_build_object('level',level,'steps',steps,'dodge',dodge,'stealth',stealth,'heavy',heavy,'raging',raging,
 'revision',(SELECT md5(string_agg(id::text||phase,',' ORDER BY id)) FROM dc_rogue.current_requests WHERE hero=c.id))
 FROM dc_rogue.stats WHERE hero=c.id),'form',dc_forms.offer(c)$a$);
SELECT pg_temp.edit('company_profiles',$$'dawnSteps',$$,$a$
 'rogueSteps',(SELECT steps FROM dc_rogue.stats WHERE hero=c.id),'rogueDodge',(SELECT dodge FROM dc_rogue.stats WHERE hero=c.id),'dawnSteps',$a$);
SELECT pg_temp.edit('steal','INSERT INTO dc_trade.used',$a$
 IF EXISTS(SELECT FROM dc_rogue.stats WHERE hero=c.id AND raging) THEN RAISE EXCEPTION 'Vol indisponible'; END IF;
 INSERT INTO dc_trade.used$a$);
SELECT pg_temp.edit('steal','loot:=public.damage_dice(formula,true,die);',$a$
 loot:=public.damage_dice(formula,true,die);
 IF EXISTS(SELECT FROM dc_rogue.guild WHERE hero=c.id) THEN loot:=dc_rogue.extra(loot,dc_rogue.gold(sk.value),die); END IF;$a$);
SELECT pg_temp.edit('trade_action',$$'available',NOT EXISTS(SELECT FROM dc_trade.used$$,$a$
 'rogue',(SELECT jsonb_build_object('loot',loot,'paused',raging) FROM dc_rogue.stats WHERE hero=c.id),
 'available',NOT EXISTS(SELECT FROM dc_trade.used$a$);
SELECT pg_temp.edit('attack_action',$$caption:=a.roll->>'attack_label';$$,$a$
 caption:=a.roll->>'attack_label';
 IF a.effects ? 'sneak' AND p_action IN ('retry','restore','validate') AND (dc_forms.live(a.attacker)).fight IS NOT NULL
 THEN RAISE EXCEPTION 'Attaque suspendue pendant la transformation'; END IF;$a$);
SELECT pg_temp.edit('attack_action','a.weapon:=w.label;',$a$
 a.weapon:=w.label;
 fx:=fx-'sneak'-'pierce';
 IF hit=1 AND p_data ? 'permit' THEN
  fx:=fx||dc_rogue.consume((p_data->>'permit')::uuid,h,p_session,fid,e.id,w.id,mode->>'id');
 END IF;$a$);
SELECT pg_temp.edit('attack_action','r:=public.physical_roll(p_session,w.skill)',$a$
 IF fx ? 'sneak' THEN caption:='Attaque sournoise · '||caption; END IF;
 r:=public.physical_roll(p_session,w.skill)$a$);
SELECT pg_temp.edit('attack_action','a.dice:=public.talent_damage(a.dice,fx); END IF;',$a$
 a.dice:=public.talent_damage(a.dice,fx); END IF;
 IF fx ? 'sneak' THEN a.dice:=dc_rogue.extra(a.dice,fx->>'sneak',(r->>'die')::int); END IF;$a$);
SELECT pg_temp.edit('attack_action','a.dice:=public.talent_damage(a.dice,a.effects); END IF;',$a$
 a.dice:=public.talent_damage(a.dice,a.effects); END IF;
 IF a.effects ? 'sneak' THEN a.dice:=dc_rogue.extra(a.dice,a.effects->>'sneak',(r->>'die')::int); END IF;$a$);
SELECT pg_temp.edit('attack_action',$$WHEN fx->>'dawn'='wrath' THEN 0$$,$a$
 WHEN fx ? 'sneak' THEN greatest(0,e.reduction-(fx->>'pierce')::int)
 WHEN fx->>'dawn'='wrath' THEN 0$a$);
SELECT pg_temp.edit('attack_action',$$'style',CASE WHEN a.effects ? 'solar'$$,$a$
 'style',CASE WHEN a.effects ? 'sneak' THEN 'sneak' WHEN a.effects ? 'solar'$a$);
SELECT pg_temp.edit('hero_reviews','UNION ALL SELECT proposal',$a$
 UNION ALL SELECT to_jsonb(q)||'{"kind":"rogue"}'::jsonb,q.submitted FROM dc_rogue.current_requests q WHERE q.hero=x.id AND q.phase='pending'
 UNION ALL SELECT proposal$a$);
SELECT pg_temp.edit('approval_total','+ (SELECT count(*) FROM dc_forms.state',$a$
 + (SELECT count(*) FROM dc_rogue.current_requests WHERE phase='pending' AND hero IN (SELECT id FROM heroes))
 + (SELECT count(*) FROM dc_forms.state$a$);

CREATE FUNCTION public.rogue_book(cid uuid,g uuid DEFAULT NULL,cmd text DEFAULT 'read',d jsonb DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 boss boolean:=coalesce(public.is_mj() AND public.owns_campaign(cid),false);
 s dc_rogue.stats; f uuid; q dc_rogue.requests; w record; label text; mode_name text;
 k text:=d->>'technique'; note text:=btrim(coalesce(d->>'detail','')); r jsonb; item uuid;
BEGIN
 IF auth.uid() IS NULL OR cmd IS NULL THEN RAISE EXCEPTION 'Authentification requise'; END IF;
 IF cmd<>'read' THEN PERFORM FROM public.campaigns WHERE id=cid FOR UPDATE; END IF;
 SELECT a.* INTO s FROM dc_rogue.stats a JOIN public.characters c ON c.id=a.hero AND c.status='active'
 WHERE c.campaign_id=cid AND (boss OR (c.user_id=auth.uid() AND public.is_campaign_member(cid) AND NOT public.is_mj()));
 IF NOT FOUND THEN
   IF cmd='read' THEN RETURN NULL; END IF;
   RAISE EXCEPTION 'Accès interdit';
 END IF;
 IF g IS NOT NULL AND NOT EXISTS(SELECT FROM public.game_sessions WHERE id=g AND campaign_id=cid AND ended_at IS NULL)
 THEN RAISE EXCEPTION 'Session terminée'; END IF;
 SELECT b.id INTO f FROM public.combats b JOIN public.game_sessions j ON b.session_id=j.id
 WHERE j.campaign_id=cid AND j.ended_at IS NULL AND b.ended_at IS NULL AND (g IS NULL OR j.id=g);
 IF cmd='read' THEN
   RETURN to_jsonb(s)||jsonb_build_object('master',boss,'fight',f,
    'spent',EXISTS(SELECT FROM dc_trade.used WHERE hero=s.hero),
    'armor',ARRAY(SELECT jsonb_build_object('name',i.name,'id',i.id,'heavy',a.item IS NOT NULL)
     FROM public.character_inventory i LEFT JOIN dc_rogue.heavy a ON a.item=i.id WHERE i.character_id=s.hero AND i.category='armor'),
    'requests',ARRAY(SELECT to_jsonb(x) FROM dc_rogue.current_requests x WHERE x.hero=s.hero AND x.game=g ORDER BY phase IN ('pending','ready') DESC,submitted DESC LIMIT 40),
    'enemies',ARRAY(SELECT jsonb_build_object('id',id,'name',name) FROM public.combat_enemies WHERE fight=f AND visible AND NOT removed AND g IS NOT NULL),
    'weapons',ARRAY(SELECT to_jsonb(o)||jsonb_build_object('modes',public.weapon_effects(s.hero,o.id,o.skill)->'modes')
      FROM public.physical_options(f,s.hero) o WHERE f IS NOT NULL AND g IS NOT NULL AND NOT s.raging));
 END IF;
 IF boss AND cmd='armor' THEN
   SELECT id INTO STRICT item FROM public.character_inventory WHERE character_id=s.hero AND id=(d->>'item')::uuid AND category='armor';
   IF (d->>'heavy')::boolean THEN INSERT INTO dc_rogue.heavy VALUES(item) ON CONFLICT DO NOTHING;
   ELSE DELETE FROM dc_rogue.heavy WHERE dc_rogue.heavy.item=(d->>'item')::uuid; END IF;
   RETURN '{}';
 END IF;
 IF g IS NULL OR s.raging OR length(note)>500 THEN RAISE EXCEPTION 'Technique indisponible'; END IF;
 IF NOT boss AND NOT EXISTS(SELECT FROM public.session_participants WHERE session_id=g AND character_id=s.hero AND user_id=auth.uid()
 AND (last_left_at IS NULL OR last_left_at<last_joined_at)) THEN RAISE EXCEPTION 'Présence requise'; END IF;
 IF NOT boss AND cmd='ask' THEN
   IF s.level<(CASE k WHEN 'sneak' THEN 50 WHEN 'lift' THEN 50 WHEN 'eye' THEN 55 WHEN 'powder' THEN 65
     WHEN 'vanish' THEN 75 WHEN 'swap' THEN 75 ELSE 101 END) THEN RAISE EXCEPTION 'Talent verrouillé'; END IF;
   IF EXISTS(SELECT FROM dc_rogue.current_requests WHERE hero=s.hero AND game=g AND technique=k AND phase IN ('pending','ready'))
   THEN RAISE EXCEPTION 'Demande déjà en cours'; END IF;
   IF k IN ('sneak','powder','vanish') THEN
     IF f IS NULL OR f IS DISTINCT FROM (d->>'fight')::uuid OR (k='powder' AND s.powder=f) OR (k='vanish' AND s.vanish=f)
     THEN RAISE EXCEPTION 'Combat requis ou tentative utilisée'; END IF;
     q.fight:=f;
   END IF;
   IF k IN ('sneak','powder') THEN
     SELECT id,name INTO STRICT q.enemy,label FROM public.combat_enemies WHERE fight=f AND id=(d->>'enemy')::uuid AND visible AND NOT removed;
   END IF;
   IF k='sneak' THEN
     SELECT * INTO STRICT w FROM public.physical_options(f,s.hero) WHERE id=(d->>'weapon')::uuid;
     q.weapon:=w.id; q.mode:=d->>'mode';
     IF q.mode IS NOT NULL THEN
       SELECT value->>'name' INTO STRICT mode_name FROM jsonb_array_elements(public.weapon_effects(s.hero,w.id,w.skill)->'modes') WHERE value->>'id'=q.mode;
     END IF;
     label:=concat_ws(' · ',label,w.label,w.formula,mode_name);
   ELSIF k IN ('lift','eye','swap') AND note='' THEN RAISE EXCEPTION 'Précisez la situation'; END IF;
   INSERT INTO dc_rogue.requests(id,hero,game,fight,technique,enemy,weapon,mode,detail)
   VALUES((d->>'id')::uuid,s.hero,g,q.fight,k,q.enemy,q.weapon,q.mode,concat_ws(' · ',label,nullif(note,'')));
   RETURN '{}';
 END IF;
 SELECT * INTO STRICT q FROM dc_rogue.current_requests WHERE id=(d->>'id')::uuid AND game=g AND hero=s.hero;
 IF boss AND cmd IN ('grant','deny') AND q.phase='pending' THEN
   IF cmd='grant' AND q.technique IN ('lift','eye') AND (note='' OR (q.technique='lift' AND length(note)>120))
   THEN RAISE EXCEPTION 'Réponse ou objet requis'; END IF;
   UPDATE dc_rogue.requests SET answer=note,phase=CASE WHEN cmd='deny' THEN 'denied' WHEN q.technique='eye' THEN 'done' ELSE 'ready' END WHERE id=q.id;
 ELSIF NOT boss AND cmd='cancel' AND q.phase IN ('ready','pending') THEN
   UPDATE dc_rogue.requests SET phase='cancelled' WHERE id=q.id;
 ELSIF NOT boss AND cmd='play' AND q.phase='ready' AND q.technique IN ('lift','swap','vanish','powder') THEN
   IF q.technique='powder' THEN
     UPDATE dc_rogue.guild SET powder=f WHERE hero=s.hero AND powder IS DISTINCT FROM f;
     IF NOT FOUND THEN RAISE EXCEPTION 'Poudre utilisée'; END IF;
   ELSIF q.technique='vanish' THEN
     UPDATE dc_rogue.guild SET vanish=f WHERE hero=s.hero AND vanish IS DISTINCT FROM f;
     IF NOT FOUND THEN RAISE EXCEPTION 'Disparition utilisée'; END IF;
   END IF;
   UPDATE dc_rogue.requests SET private_roll=gen_random_uuid() WHERE id=q.id RETURNING private_roll INTO q.private_roll;
   r:=public.table_action_base46(g,q.private_roll,'roll',NULL,CASE WHEN q.technique='vanish' THEN 'stealth' ELSE 'pickpocketing' END);
   SELECT r||jsonb_build_object('event',id) INTO STRICT r FROM public.session_events
     WHERE session_id=g AND actor=auth.uid() AND recipient=auth.uid() AND request_id=q.private_roll;
   IF q.technique='lift' AND NOT (r->>'success')::boolean THEN
     INSERT INTO public.session_events(session_id,actor,hero,kind,payload) VALUES
     (g,auth.uid(),s.hero,'commerce',jsonb_build_object('text',(r->>'name')||' a été surpris en train de faire les poches d’un PNJ !'));
   END IF;
   IF q.technique='lift' AND (r->>'success')::boolean THEN
     PERFORM public.inventory_action(s.hero,'save',jsonb_build_object('revision',public.inventory_action(s.hero)->>'revision',
       'spec',jsonb_build_object('name',q.answer,'category','misc','quantity',1)));
   END IF;
   UPDATE dc_rogue.requests SET phase='done',result=r WHERE id=q.id;
   RETURN r;
 ELSE RAISE EXCEPTION 'Décision non autorisée ou déjà prise'; END IF;
 RETURN '{}';
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA dc_rogue FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.rogue_book FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rogue_book TO authenticated;
COMMIT;
