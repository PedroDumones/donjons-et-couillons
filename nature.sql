-- Installation unique après commerce.sql et la transformation personnelle.
BEGIN;
SET LOCAL search_path='';
CREATE SCHEMA dc_nature;
REVOKE ALL ON SCHEMA dc_nature FROM PUBLIC,anon,authenticated;
CREATE TABLE dc_nature.druid(
 hero uuid PRIMARY KEY REFERENCES public.characters ON DELETE CASCADE,
 forms int[] NOT NULL DEFAULT '{}', called boolean NOT NULL DEFAULT false, used int DEFAULT 0, animal int, game uuid,
 hp int, cap int, token uuid DEFAULT gen_random_uuid(), weapon uuid DEFAULT gen_random_uuid()
);
DO $$ BEGIN
 INSERT INTO dc_nature.druid(hero) SELECT id FROM public.characters
 WHERE encode(sha256(convert_to(id::text,'UTF8')),'hex')='e56cc039e23c20582c1c445b229c8f98fc2668ec5fea52b3193efb295845d133' AND status='active'
 AND NOT EXISTS(SELECT FROM dc_forms.state WHERE hero=id);
 IF NOT FOUND THEN RAISE EXCEPTION 'Personnage actif distinct requis'; END IF;
END $$;
CREATE TABLE dc_nature.pet(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),hero uuid REFERENCES dc_nature.druid ON DELETE CASCADE,
 info jsonb NOT NULL,fight uuid REFERENCES public.combats ON DELETE CASCADE,
 wild_game uuid REFERENCES public.game_sessions ON DELETE CASCADE, board uuid REFERENCES public.boards ON DELETE SET NULL, x int,y int, stamp uuid DEFAULT gen_random_uuid()
);
CREATE TABLE dc_nature.requests(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),hero uuid REFERENCES dc_nature.druid ON DELETE CASCADE,
 game uuid REFERENCES public.game_sessions ON DELETE CASCADE,fight uuid REFERENCES public.combats ON DELETE CASCADE,
 submitted timestamptz DEFAULT clock_timestamp(), info jsonb NOT NULL
);
CREATE TABLE dc_nature.roots(
 enemy uuid PRIMARY KEY REFERENCES public.combat_enemies ON DELETE CASCADE,
 fight uuid REFERENCES public.combats ON DELETE CASCADE, stamp uuid DEFAULT gen_random_uuid()
);
ALTER TABLE dc_nature.roots ENABLE ROW LEVEL SECURITY;
CREATE TABLE dc_nature.bark(hero uuid PRIMARY KEY REFERENCES public.characters ON DELETE CASCADE, fight uuid REFERENCES public.combats ON DELETE CASCADE, turns int CHECK(turns BETWEEN 1 AND 3));
ALTER TABLE dc_nature.druid ENABLE ROW LEVEL SECURITY;
ALTER TABLE dc_nature.pet ENABLE ROW LEVEL SECURITY;
ALTER TABLE dc_nature.requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE dc_nature.bark ENABLE ROW LEVEL SECURITY;
CREATE VIEW dc_nature.models AS SELECT i,jsonb_build_object(
 'model',i,'name',n,'species',n,'portrait','assets/nature/a'||i||'.webp',
 'values',jsonb_build_object('strength',v[1],'dexterity',v[2],'constitution',v[3],'intelligence',v[4],'power',v[5],'charisma',v[6]),
 'bonus',bonus::jsonb,'attack',CASE WHEN i=11 THEN 75 ELSE least(100,v[1]+coalesce((bonus::jsonb->>'unarmed_combat')::int,0)) END,
 'formula',dice,'armor',rd,'steps',steps,'flight',i IN (3,8,10),'size',sz,
 'cap',CASE WHEN i=11 THEN 20 ELSE v[3]/10+3 END,'hp',CASE WHEN i=11 THEN 20 ELSE v[3]/10+3 END) info
FROM (VALUES
 (13,'Souris',ARRAY[10,85,10,15,10,15],'{"stealth":15}','1',0,4,40),
 (1,'Ours',ARRAY[90,35,90,20,30,20],'{"unarmed_combat":10,"endurance":10}','2D8',3,6,120),
 (2,'Loup',ARRAY[65,80,60,25,30,30],'{"tracking":20,"perception":10}','1D8',0,10,80),
 (3,'Aigle',ARRAY[30,90,30,25,30,20],'{"perception":20,"tracking":10}','1D3',0,14,40),
 (4,'Panthère',ARRAY[70,90,50,25,30,20],'{"stealth":20,"dodge":10}','1D10',0,10,80),
 (5,'Sanglier',ARRAY[85,45,80,15,20,15],'{"unarmed_combat":10,"endurance":15}','2D6',2,8,80),
 (6,'Serpent',ARRAY[20,90,25,15,30,10],'{"stealth":20,"dodge":15}','1D6',0,5,40),
 (7,'Cerf',ARRAY[55,80,65,20,30,30],'{"running":15,"Sauter":15}','1D8',0,12,120),
 (8,'Corbeau',ARRAY[15,85,20,45,40,20],'{"stealth":25,"perception":15}','1',0,12,40),
 (9,'Blaireau',ARRAY[60,40,85,20,25,15],'{"endurance":15,"Fouiller":20}','1D4',2,4,40),
 (10,'Hibou',ARRAY[25,80,30,35,60,20],'{"perception":25,"stealth":15}','1D2',0,12,40),
 (11,'Gardien sylvestre',ARRAY[85,0,0,0,0,0],'{}','2D8',4,3,120)
) m(i,n,v,bonus,dice,rd,steps,sz);
CREATE VIEW dc_nature.active AS SELECT d.*,m.info FROM dc_nature.druid d JOIN dc_nature.models m ON m.i=d.animal;
CREATE VIEW dc_nature.powers AS SELECT * FROM (VALUES
 (1,50,0,'Instinct sauvage'),(2,50,0,'Herboriste'),(3,55,1,'Ami des bêtes'),(4,55,0,'Sens de la forêt'),
 (5,60,1,'Langage animal'),(6,60,2,'Apprivoisement'),(7,65,0,'Éveil totémique'),(8,65,1,'Remède naturel'),
 (9,70,1,'Appel de la faune'),(10,70,1,'Enracinement'),(11,75,1,'Lien sauvage'),(12,75,1,'Ronces acérées'),
 (13,80,0,'Dualité sauvage'),(14,80,1,'Manteau d’écorce'),(15,85,2,'Meute sauvage'),(16,85,2,'Forêt entravante'),
 (17,90,2,'Éveil sylvestre'),(18,90,1,'Régénération végétale'),(19,95,0,'Harmonie animale'),
 (20,95,3,'Colère de la forêt'),(21,95,3,'Miracle sylvestre'),(22,65,1,'Métamorphose')
) p(i,lvl,cost,title);
-- Adaptation à l'interface des formes. Aucun enregistrement de Rage pour la druide.
CREATE OR REPLACE FUNCTION dc_forms.live(h uuid) RETURNS dc_forms.state LANGUAGE sql STABLE AS $$
 SELECT * FROM dc_forms.state WHERE hero=h AND fight IS NOT NULL
 UNION ALL SELECT (jsonb_populate_record(NULL::dc_forms.state,jsonb_build_object(
 'hero',hero,'fight',game,'game',game,'hp',hp,'cap',cap,'portrait',info->>'portrait',
 'armor',info->'armor','power',info#>'{values,strength}'))).* FROM dc_nature.active WHERE hero=h
$$;
CREATE TRIGGER nature_def AFTER UPDATE OF animal ON dc_nature.druid FOR EACH ROW WHEN(NEW.animal IS DISTINCT FROM OLD.animal) EXECUTE FUNCTION dc_forms.refresh_defence();
CREATE TRIGGER nature_ping AFTER UPDATE ON dc_nature.druid FOR EACH ROW EXECUTE FUNCTION dc_forms.invalidate();
CREATE TRIGGER nature_bark_added AFTER INSERT ON dc_nature.bark FOR EACH ROW EXECUTE FUNCTION dc_forms.refresh_defence();
CREATE FUNCTION dc_nature.clean() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 DELETE FROM dc_nature.pet WHERE fight=NEW.id;
 DELETE FROM dc_nature.requests WHERE fight=NEW.id;
 DELETE FROM dc_nature.bark WHERE fight=NEW.id;
 DELETE FROM dc_nature.roots WHERE fight=NEW.id;
 RETURN NEW;
END $$;
CREATE TRIGGER nature_end AFTER UPDATE OF ended_at ON public.combats FOR EACH ROW WHEN(OLD.ended_at IS NULL AND NEW.ended_at IS NOT NULL) EXECUTE FUNCTION dc_nature.clean();
CREATE FUNCTION pg_temp.edit(fn text,anchor text,updated text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE src text;
BEGIN
 SELECT pg_get_functiondef(oid) INTO STRICT src FROM pg_proc WHERE pronamespace IN ('public'::regnamespace,'dc_forms'::regnamespace) AND proname=fn;
 IF cardinality(string_to_array(src,anchor))<>2 THEN RAISE EXCEPTION 'Version incompatible : %',fn; END IF;
 EXECUTE replace(src,anchor,updated);
END $$;
UPDATE public.character_skills SET skill_name='Nature' WHERE skill_key='tracking';
SELECT pg_temp.edit('save_character_attributes','''Pister''','''Nature''');
SELECT pg_temp.edit('offer',$a$SELECT jsonb_build_object('title','Rage$a$,$a$
 SELECT info||'{"active":true}' FROM dc_nature.active WHERE hero=c.id
 UNION ALL SELECT jsonb_build_object('title','Rage$a$);
SELECT pg_temp.edit('set_hp','UPDATE dc_forms.state',$a$
 UPDATE dc_nature.druid SET hp=least(cap,greatest(0,v)),token=gen_random_uuid()
 WHERE hero=h AND animal IS NOT NULL RETURNING hp INTO after_hp;
 IF FOUND THEN
  IF after_hp=0 THEN
   UPDATE dc_nature.druid SET animal=NULL,hp=NULL,cap=NULL WHERE hero=h;
   UPDATE public.characters SET hp_current=0 WHERE id=h;
  END IF;
  RETURN after_hp;
 END IF;
 UPDATE dc_forms.state$a$);
SELECT pg_temp.edit('physical_options','UNION ALL SELECT x.id',$a$
 UNION ALL SELECT weapon,info->>'name','unarmed_combat',info->>'formula' FROM dc_nature.active WHERE hero=h
 UNION ALL SELECT x.id$a$);
SELECT pg_temp.edit('physical_defence','SELECT coalesce((dc_forms.live(h)).armor',$a$SELECT
 (CASE WHEN EXISTS(SELECT FROM dc_nature.bark WHERE hero=h) THEN 3 ELSE 0 END)+coalesce((dc_forms.live(h)).armor$a$);
SELECT pg_temp.edit('table_action_base46','threshold := (CASE WHEN skill.attribute_key=''strength'' THEN (dc_forms.live(c.id)).power ELSE 10 END)+modifier',$a$
 threshold := coalesce((SELECT least(100,(info->'values'->>skill.attribute_key)::int+coalesce((info->'bonus'->>p_key)::int,0)
 +CASE WHEN (animal=7 AND p_key='acrobatics' AND p_text='Sauter') OR (animal=9 AND p_key='perception' AND p_text='Fouiller')
 THEN (info->'bonus'->>p_text)::int ELSE 0 END)
 FROM dc_nature.active WHERE hero=c.id),(CASE WHEN skill.attribute_key='strength' THEN (dc_forms.live(c.id)).power ELSE 10 END))+modifier$a$);
SELECT pg_temp.edit('table_action_base46',$a$'skill',skill.skill_name$a$,$a$'skill',CASE
 WHEN EXISTS(SELECT FROM dc_nature.active WHERE hero=c.id AND ((animal=7 AND p_key='acrobatics' AND p_text='Sauter') OR
 (animal=9 AND p_key='perception' AND p_text='Fouiller'))) THEN p_text ELSE skill.skill_name END$a$);
SELECT pg_temp.edit('vital_action',$a$color := 'rest';$a$,$a$
 UPDATE dc_nature.druid SET used=0,called=false,token=gen_random_uuid() WHERE hero IN
 (SELECT id FROM public.characters WHERE campaign_id=p_campaign AND (p_action='group' OR id=c.id));
 color := 'rest';$a$);
SELECT pg_temp.edit('hero_reviews','UNION ALL SELECT proposal',$a$
 UNION ALL SELECT info||jsonb_build_object('kind','nature','id',id,'submitted',submitted),submitted FROM dc_nature.requests WHERE hero=x.id
 UNION ALL SELECT proposal$a$);
SELECT pg_temp.edit('approval_total','+ (SELECT count(*) FROM dc_forms.state',$a$
 + (SELECT count(*) FROM dc_nature.requests WHERE hero IN (SELECT id FROM heroes))
 + (SELECT count(*) FROM dc_forms.state$a$);
SELECT pg_temp.edit('board_read','digest:=md5(pawns',$a$
 SELECT (doc||jsonb_build_object('skins',(doc->'skins')||coalesce(jsonb_object_agg(o->>'id',jsonb_build_object(
 'portrait',a.info->>'portrait','w',a.info->'size')),'{}'))) INTO doc
 FROM public.boards b CROSS JOIN LATERAL jsonb_array_elements(b.scene->'items') o
 JOIN dc_nature.active a ON a.hero::text=o->>'hero'
 JOIN public.characters c ON c.id=a.hero AND c.campaign_id=p_campaign
 WHERE b.id=coalesce((doc->>'id')::uuid,p_board) AND b.campaign_id=p_campaign AND o->>'type'='hero'
 AND (master OR (b.active AND NOT coalesce((o->>'hidden')::boolean,false)
 AND public.board_visible(b.scene,(o->>'x')::numeric,(o->>'y')::numeric)));
 SELECT pawns||coalesce(jsonb_agg(jsonb_build_object('pet',true,'id',p.id,'name',p.info->>'name',
 'portrait',p.info->>'portrait','hp',p.info->'hp','cap',p.info->'cap','w',p.info->'size','x',p.x,'y',p.y,
 'stamp',CASE WHEN master OR c.user_id=auth.uid() THEN p.stamp END) ORDER BY p.id),'[]') INTO pawns
 FROM dc_nature.pet p JOIN public.boards b ON b.id=p.board JOIN public.characters c ON c.id=p.hero
 WHERE b.id=coalesce((doc->>'id')::uuid,p_board) AND b.active AND b.campaign_id=p_campaign AND c.campaign_id=p_campaign
 AND (master OR public.board_visible(b.scene,p.x,p.y));
 digest:=md5(pawns$a$);
SELECT pg_temp.edit('board_edit',$a$IF p_action='enemy_move'$a$,$a$
 IF p_action='pet_move' THEN
  UPDATE dc_nature.pet p SET x=round((p_data->>'x')::numeric),y=round((p_data->>'y')::numeric),stamp=gen_random_uuid()
  FROM public.boards b,public.characters c WHERE b.id=p_board AND p.board=b.id AND b.active AND b.revision=p_revision
  AND b.campaign_id=p_campaign AND c.campaign_id=p_campaign AND c.id=p.hero AND c.status='active'
  AND p.id=(p_data->>'id')::uuid AND p.stamp=(p_data->>'stamp')::uuid
  AND abs((p_data->>'x')::numeric)<=100000000 AND abs((p_data->>'y')::numeric)<=100000000
  AND ((public.is_mj() AND public.owns_campaign(p_campaign)) OR (auth.uid()=c.user_id AND public.is_campaign_member(p_campaign)
  AND NOT (b.scene->>'locked')::boolean AND public.board_visible(b.scene,p.x,p.y)
  AND public.board_visible(b.scene,round((p_data->>'x')::numeric),round((p_data->>'y')::numeric))
  AND EXISTS(SELECT FROM public.session_participants s JOIN public.game_sessions g ON g.id=s.session_id
    WHERE g.id=p_session AND g.ended_at IS NULL AND g.campaign_id=p_campaign AND s.character_id=p.hero
    AND s.user_id=auth.uid() AND (s.last_left_at IS NULL OR s.last_left_at<s.last_joined_at))));
  IF NOT FOUND THEN RAISE EXCEPTION 'Déplacement impossible'; END IF;
  RETURN p_board;
 END IF;
 IF p_action='enemy_move'$a$);
CREATE FUNCTION dc_nature.profile(data jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE k text;
BEGIN
 IF NOT coalesce(length(trim(data->>'name')) BETWEEN 1 AND 60 AND length(data->>'species') BETWEEN 1 AND 60
 AND length(data->>'portrait')<160000 AND (data->>'portrait' ~ '^assets/nature/a([1-9]|10|11|13)\.webp$' OR data->>'portrait' ~ '^data:image/webp;base64,[A-Za-z0-9+/=]+$')
 AND (data->>'hp')::int BETWEEN 0 AND (data->>'cap')::int AND (data->>'cap')::int BETWEEN 1 AND 9999
 AND (data->>'attack')::int BETWEEN 1 AND 100 AND (data->>'armor')::int BETWEEN 0 AND 999
 AND (data->>'steps')::int BETWEEN 1 AND 100 AND (data->>'size')::int IN (40,80,120,160)
 AND data->>'formula' IS NOT NULL,false) THEN RAISE EXCEPTION 'Fiche invalide'; END IF;
 FOREACH k IN ARRAY ARRAY['strength','dexterity','constitution','intelligence','power','charisma'] LOOP
 IF ( (data->'values'->>k)::int BETWEEN 0 AND 100) IS NOT TRUE THEN RAISE EXCEPTION 'Caractéristique invalide'; END IF;
 END LOOP;
 PERFORM public.damage_dice(data->>'formula',false);
 RETURN data;
END $$;
CREATE FUNCTION dc_nature.place_pet(cid uuid,owner_id uuid,pet_id uuid) RETURNS boolean LANGUAGE plpgsql SET search_path='' AS $$
DECLARE b public.boards;x0 int;y0 int;
BEGIN
     SELECT * INTO b FROM public.boards WHERE campaign_id=cid AND active FOR SHARE;
     IF NOT FOUND THEN RETURN false; END IF;
     SELECT round((o->>'x')::numeric),round((o->>'y')::numeric) INTO x0,y0 FROM jsonb_array_elements(b.scene->'items') o
       WHERE o->>'hero'=owner_id::text AND NOT coalesce((o->>'hidden')::boolean,false) AND public.board_visible(b.scene,(o->>'x')::numeric,(o->>'y')::numeric) LIMIT 1;
     SELECT xx,yy INTO x0,y0 FROM generate_series(coalesce(x0,50)-200,coalesce(x0,50)+200,100) xx CROSS JOIN generate_series(coalesce(y0,50)-200,coalesce(y0,50)+200,100) yy
     WHERE NOT coalesce((b.scene->>'locked')::boolean,false) AND public.board_visible(b.scene,xx,yy) AND (xx,yy) IS DISTINCT FROM (x0,y0) AND NOT EXISTS(SELECT FROM dc_nature.pet WHERE board=b.id AND x=xx AND y=yy)
     ORDER BY abs(xx-coalesce(x0,50))+abs(yy-coalesce(y0,50)) LIMIT 1;
     IF x0 IS NULL THEN RETURN false; END IF;
     UPDATE dc_nature.pet SET board=b.id,x=x0,y=y0,stamp=gen_random_uuid() WHERE id=pet_id;
 RETURN FOUND;
END $$;
CREATE FUNCTION dc_nature.wild_draw() RETURNS jsonb LANGUAGE sql VOLATILE SET search_path='' AS $$
 SELECT info FROM dc_nature.models WHERE i IN (9,2,5,1,13) ORDER BY random() LIMIT 1
$$;
CREATE FUNCTION dc_nature.end_call() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 DELETE FROM dc_nature.pet WHERE wild_game=NEW.id;
 DELETE FROM dc_nature.requests WHERE game=NEW.id AND info->>'power' IN ('9','15');
 RETURN NEW;
END $$;
CREATE TRIGGER nature_leave AFTER UPDATE OF ended_at ON public.game_sessions FOR EACH ROW
 WHEN(OLD.ended_at IS NULL AND NEW.ended_at IS NOT NULL) EXECUTE FUNCTION dc_nature.end_call();
CREATE FUNCTION public.nature_action(cid uuid, act text DEFAULT 'read', d jsonb DEFAULT '{}', g uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 master boolean:=coalesce(public.is_mj() AND public.owns_campaign(cid),false);
 c public.characters; s dc_nature.druid; q dc_nature.requests; pet dc_nature.pet; pw dc_nature.powers;
 f uuid; lvl int; slots int; pets int; trees int; model int:=(d->>'model')::int; v_hp int;
 pack jsonb; r jsonb; outp jsonb; profile jsonb; who boolean; writing boolean:=act<>'read'; targets uuid[];
 b public.boards; x0 int; y0 int; e public.combat_enemies; n int; aid bigint; dice jsonb; dest uuid; msg text;
BEGIN
 IF auth.uid() IS NULL OR act IS NULL OR NOT(master OR coalesce(public.is_campaign_member(cid),false)) THEN RAISE EXCEPTION 'Campagne inaccessible'; END IF;
 IF writing THEN
  PERFORM FROM public.campaigns WHERE id=cid FOR UPDATE;
  IF g IS NOT NULL THEN PERFORM FROM public.game_sessions WHERE id=g AND campaign_id=cid AND ended_at IS NULL FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Session fermée'; END IF;
  END IF;
 END IF;
 SELECT h.* INTO c FROM public.characters h JOIN dc_nature.druid a ON a.hero=h.id WHERE h.campaign_id=cid AND h.status='active';
 who:=coalesce(c.user_id=auth.uid() AND NOT public.is_mj(),false);
 IF writing THEN
  IF NOT (who OR master) OR c.id IS NULL THEN RAISE EXCEPTION 'Interdit'; END IF;
  SELECT * INTO STRICT c FROM public.characters WHERE id=c.id FOR UPDATE;
  SELECT * INTO STRICT s FROM dc_nature.druid WHERE hero=c.id FOR UPDATE;
  IF act NOT IN ('accept','deny','edit','turn','release') AND s.token IS DISTINCT FROM (d->>'token')::uuid THEN RAISE EXCEPTION 'État modifié, rouvrir le carnet'; END IF;
 ELSE SELECT * INTO s FROM dc_nature.druid WHERE hero=c.id;
 END IF;
 SELECT value INTO lvl FROM public.character_skills WHERE character_id=c.id AND skill_key='tracking';
 slots:=(lvl>=65)::int+(lvl>=80)::int+(lvl>=95)::int;
 pets:=(lvl>=60)::int+(lvl>=75)::int+(lvl>=90)::int;
 trees:=CASE WHEN lvl>=95 THEN 3 WHEN lvl>=90 THEN 1 ELSE 0 END;
 SELECT f0.id INTO f FROM public.combats f0 JOIN public.game_sessions gs ON gs.id=f0.session_id
 WHERE f0.session_id=g AND f0.ended_at IS NULL AND gs.campaign_id=cid AND gs.ended_at IS NULL
 AND (master OR EXISTS(SELECT FROM public.session_participants sp WHERE sp.session_id=g AND sp.user_id=auth.uid()
 AND sp.character_id=c.id AND (sp.last_left_at IS NULL OR sp.last_left_at<sp.last_joined_at)));
 IF NOT writing THEN
  outp:=jsonb_build_object('owner',who,'master',master,'powers',(SELECT jsonb_agg(p ORDER BY i) FROM dc_nature.powers p WHERE i<=21),
   'models',(SELECT jsonb_agg(info ORDER BY i) FROM dc_nature.models WHERE i<=11));
  IF NOT (master OR who) OR c.id IS NULL THEN RETURN outp; END IF;
  RETURN outp||jsonb_build_object('hero',c.id,'token',s.token,'lvl',lvl,'mp',c.mp_current,'forms',s.forms,'slots',slots,
   'used',s.used,'active',s.animal,'limit',pets,'trees',trees,'combat',f,
   'allies',(SELECT jsonb_agg(jsonb_build_object('id',id,'name',concat_ws(' ',first_name,last_name))) FROM public.characters WHERE campaign_id=cid AND status='active'),
   'enemies',(SELECT jsonb_agg(jsonb_build_object('id',id,'name',name)) FROM public.combat_enemies WHERE fight=f AND visible AND NOT removed),
   'roots',(SELECT jsonb_agg(jsonb_build_object('id',z.enemy,'name',m.name,'stamp',z.stamp)) FROM dc_nature.roots z JOIN public.combat_enemies m ON m.id=z.enemy WHERE z.fight=f AND m.visible AND NOT m.removed),
   'bark',(SELECT jsonb_agg(jsonb_build_object('id',h.id,'name',h.first_name,'turns',z.turns)) FROM dc_nature.bark z JOIN public.characters h ON h.id=z.hero WHERE z.fight=f),
   'called',s.called,'pets',(SELECT jsonb_agg(p.info||jsonb_build_object('id',p.id,'stamp',p.stamp,'wild',p.wild_game IS NOT NULL,'guardian',p.fight IS NOT NULL AND p.wild_game IS NULL) ORDER BY p.id) FROM dc_nature.pet p WHERE p.hero=c.id AND (p.wild_game IS NULL OR p.wild_game=g)));
 END IF;
 IF master THEN
  IF act='release' THEN
   DELETE FROM dc_nature.roots WHERE fight=f AND enemy=(d->>'id')::uuid AND stamp=(d->>'stamp')::uuid;
   IF NOT FOUND THEN RAISE EXCEPTION 'Effet périmé'; END IF;
  ELSIF act='turn' THEN
   DELETE FROM dc_nature.bark WHERE hero=(d->>'id')::uuid AND fight=f AND turns=(d->>'turns')::int RETURNING hero,turns INTO STRICT dest,v_hp;
   IF v_hp>1 THEN INSERT INTO dc_nature.bark VALUES(dest,f,v_hp-1);
   ELSE
    -- Recalcul des éventuelles attaques encore en attente au terme de la protection.
    WITH changed AS (
     UPDATE public.attack_targets t SET reduction=public.physical_defence(dest),proposed=CASE WHEN a.dice IS NULL THEN NULL
      WHEN t.iron OR t.dodge IN ('passed','cancelled') THEN 0 ELSE greatest(0,(a.dice->>'total')::int-public.physical_defence(dest)) END
     FROM public.attacks a WHERE t.attack=a.id AND a.fight=f AND a.attacker IS NULL AND a.status='pending' AND t.target=dest AND t.applied IS NULL RETURNING t.attack)
    UPDATE public.attacks SET version=gen_random_uuid() WHERE id IN (SELECT attack FROM changed);
   END IF;
  ELSIF act='edit' THEN
   SELECT * INTO STRICT pet FROM dc_nature.pet WHERE hero=c.id AND id=(d->>'id')::uuid AND stamp=(d->>'stamp')::uuid FOR UPDATE;
   profile:=dc_nature.profile(CASE WHEN pet.fight IS NULL AND pet.wild_game IS NULL THEN d->'profile' ELSE pet.info||jsonb_build_object('hp',d#>'{profile,hp}') END);
   IF (pet.fight IS NOT NULL OR pet.wild_game IS NOT NULL) AND (profile->>'hp')::int=0 THEN DELETE FROM dc_nature.pet WHERE id=(d->>'id')::uuid;
   ELSE UPDATE dc_nature.pet SET info=profile,stamp=gen_random_uuid() WHERE id=(d->>'id')::uuid; END IF;
  ELSIF act IN ('accept','deny') THEN
   DELETE FROM dc_nature.requests WHERE hero=c.id AND id=(d->>'id')::uuid RETURNING * INTO STRICT q;
   n:=(q.info->>'power')::int;
   IF act='accept' THEN
    IF n IN (9,15) THEN
     FOR profile IN SELECT value FROM jsonb_array_elements(q.info->'pack') LOOP
      INSERT INTO dc_nature.pet(hero,info,fight,wild_game) VALUES(c.id,profile,q.fight,q.game) RETURNING id INTO dest;
      PERFORM dc_nature.place_pet(cid,c.id,dest);
     END LOOP;
    ELSIF n IN (6,17) THEN
     IF (SELECT count(*) FROM dc_nature.pet WHERE hero=c.id AND wild_game IS NULL AND (fight IS NULL)=(n=6))>=(CASE WHEN n=6 THEN pets ELSE trees END) THEN RAISE EXCEPTION 'Limite atteinte'; END IF;
     profile:=CASE WHEN n=6 THEN dc_nature.profile(d->'profile') ELSE q.info->'profile' END;
     INSERT INTO dc_nature.pet(hero,info,fight) VALUES(c.id,profile,CASE WHEN n=17 THEN q.fight END);
    ELSIF n=8 THEN
     INSERT INTO public.character_inventory(character_id,name,category,quantity,description,hands,is_bow,healing_formula,damage_reduction,dodge_bonus,source)
     VALUES(c.id,'Remède naturel','potion',1,'Préparation végétale',0,false,'1D4',0,0,'custom');
     UPDATE public.bag_versions SET revision=gen_random_uuid() WHERE hero=c.id;
    ELSIF n IN (10,16) THEN
     INSERT INTO dc_nature.roots(enemy,fight)
     SELECT id,fight FROM public.combat_enemies WHERE fight=q.fight AND visible AND NOT removed AND q.info->'targets' ? id::text
     ON CONFLICT(enemy) DO UPDATE SET stamp=gen_random_uuid();
     IF NOT FOUND THEN RAISE EXCEPTION 'Cibles indisponibles'; END IF;
    ELSIF n IN (12,14,18,20) THEN
     FOR dest IN SELECT value::uuid FROM jsonb_array_elements_text(q.info->'targets') LOOP
      v_hp:=coalesce((d->>'amount')::int,(q.info->>'amount')::int);
      IF v_hp NOT BETWEEN 0 AND 9999 THEN RAISE EXCEPTION 'Montant invalide'; END IF;
      IF n=14 THEN INSERT INTO dc_nature.bark VALUES(dest,q.fight,3) ON CONFLICT(hero) DO UPDATE SET turns=3,fight=excluded.fight;
      ELSIF n=18 THEN
       SELECT coalesce((dc_forms.live(id)).hp,hp_current) INTO STRICT x0 FROM public.characters WHERE id=dest AND campaign_id=cid AND status='active' FOR UPDATE;
       PERFORM dc_forms.set_hp(dest,x0+v_hp);
      ELSE
       UPDATE public.combat_enemies SET hp=greatest(0,combat_enemies.hp-v_hp),damage=damage+v_hp WHERE id=dest AND fight=q.fight AND visible AND NOT removed;
       IF NOT FOUND THEN RAISE EXCEPTION 'Cible indisponible'; END IF;
       UPDATE public.combat_versions SET revision=gen_random_uuid() WHERE campaign_id=cid;
       INSERT INTO public.session_events(session_id,actor,hero,kind,payload)
       SELECT q.game,auth.uid(),c.id,'combat',public.journal_ink(c.id)||jsonb_build_object('text',name||' · '||v_hp||' dégâts appliqués','style','magic','enemy',dest,'applied',v_hp)
       FROM public.combat_enemies WHERE id=dest;
      END IF;
     END LOOP;
    END IF;
   END IF;
   PERFORM public.hero_notice(c.id,(q.info->>'title')||CASE WHEN act='accept' THEN ' · accordé' ELSE ' · refusé' END,q.submitted);
  ELSE RAISE EXCEPTION 'Action joueur'; END IF;
 ELSE
  IF act='choose' THEN
   IF (model BETWEEN 1 AND 10 AND NOT model=ANY(s.forms) AND cardinality(s.forms)<slots) IS NOT TRUE THEN RAISE EXCEPTION 'Choix impossible'; END IF;
   UPDATE dc_nature.druid SET forms=array_append(forms,model) WHERE hero=c.id;
  ELSE
   PERFORM FROM public.session_participants WHERE session_id=g AND character_id=c.id AND user_id=auth.uid()
    AND (last_left_at IS NULL OR last_left_at<last_joined_at) FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Session requise'; END IF;
   IF act='return' AND s.animal IS NOT NULL THEN
    UPDATE dc_nature.druid SET animal=NULL,hp=NULL,cap=NULL WHERE hero=c.id;
   ELSIF act IN ('deploy','attack') THEN
    SELECT * INTO STRICT pet FROM dc_nature.pet WHERE id=(d->>'id')::uuid AND hero=c.id AND (wild_game IS NULL OR wild_game=g) AND (fight IS NULL OR fight=f) AND (info->>'hp')::int>0 FOR UPDATE;
    IF act='deploy' THEN
     IF NOT dc_nature.place_pet(cid,c.id,pet.id) THEN RAISE EXCEPTION 'Aucun emplacement visible disponible'; END IF;
    ELSE
     IF d ? 'fight' AND f IS DISTINCT FROM (d->>'fight')::uuid THEN RAISE EXCEPTION 'Combat périmé'; END IF;
     IF pet.board IS NULL OR NOT EXISTS(SELECT FROM public.boards WHERE id=pet.board AND active AND campaign_id=cid AND public.board_visible(scene,pet.x,pet.y)) THEN RAISE EXCEPTION 'Déployer le compagnon sur le tableau actif'; END IF;
     SELECT * INTO STRICT e FROM public.combat_enemies WHERE id=(d->>'enemy')::uuid AND fight=f AND visible AND NOT removed FOR UPDATE;
     n:=dc_forms.roll(100);
     r:=jsonb_build_object('name',pet.info->>'name','skill','Attaque naturelle','die',n,'threshold',pet.info->'attack','success',public.d100_success(n,(pet.info->>'attack')::int),'battle',true);
     dice:=public.damage_dice(pet.info->>'formula',(r->>'success')::boolean,n);
     INSERT INTO public.session_events(session_id,actor,hero,kind,payload) VALUES(g,auth.uid(),c.id,'roll',r) RETURNING id INTO aid;
     r:=r||jsonb_build_object('event',aid,'attack_label',pet.info->>'name');
     INSERT INTO public.attacks(action_no,effects,fight,enemy,attacker,source_name,weapon,formula,roll,dice,status)
     VALUES(nextval('public.attack_action_number'),'{"skill":"unarmed_combat"}',f,e.id,c.id,pet.info->>'name','Attaque naturelle',pet.info->>'formula',r,dice,
      CASE WHEN dice IS NULL THEN 'miss' ELSE 'pending' END) RETURNING id INTO dest;
     INSERT INTO public.attack_targets(attack,target,name,reduction,proposed) VALUES(dest,e.id,e.name,e.reduction,greatest(0,(dice->>'total')::int-e.reduction));
    END IF;
   ELSIF act='cast' AND s.animal IS NULL THEN
    SELECT * INTO STRICT pw FROM dc_nature.powers WHERE i=(d->>'power')::int AND cost>0;
    n:=pw.i;
    IF lvl<pw.lvl OR c.mp_current<pw.cost THEN RAISE EXCEPTION 'Maîtrise ou PM insuffisants'; END IF;
    IF n IN (10,12,14,16,17,20) AND f IS NULL THEN RAISE EXCEPTION 'Combat requis'; END IF;
    IF n=6 AND (model BETWEEN 1 AND 10) IS NOT TRUE THEN RAISE EXCEPTION 'Modèle requis'; END IF;
    IF n=22 AND (model=ANY(s.forms) AND s.used<slots) IS NOT TRUE THEN RAISE EXCEPTION 'Forme indisponible'; END IF;
    IF n IN (6,17) AND (SELECT count(*) FROM dc_nature.pet WHERE hero=c.id AND wild_game IS NULL AND (fight IS NULL)=(n=6))+
      (SELECT count(*) FROM dc_nature.requests WHERE hero=c.id AND info->>'power'=n::text)>=(CASE WHEN n=6 THEN pets ELSE trees END) THEN RAISE EXCEPTION 'Limite atteinte'; END IF;
    IF n=11 THEN SELECT info->>'name' INTO STRICT msg FROM dc_nature.pet WHERE hero=c.id AND wild_game IS NULL AND fight IS NULL AND id=(d->>'pet')::uuid; END IF;
    IF n IN (10,12,14,16,18,20) THEN
     targets:=ARRAY(SELECT DISTINCT value::uuid FROM jsonb_array_elements_text(d->'targets'));
     IF cardinality(targets)<1 OR (n NOT IN (16,20) AND cardinality(targets)>1) THEN RAISE EXCEPTION 'Sélectionner les cibles'; END IF;
     IF n IN (14,18) THEN
      SELECT first_name INTO STRICT msg FROM public.characters WHERE id=targets[1] AND campaign_id=cid AND status='active';
     ELSE
      SELECT string_agg(name,', ') INTO msg FROM public.combat_enemies WHERE id=ANY(targets) AND fight=f AND visible AND NOT removed HAVING count(*)=cardinality(targets);
      IF msg IS NULL THEN RAISE EXCEPTION 'Cible inaccessible'; END IF;
     END IF;
    END IF;
    UPDATE public.characters SET mp_current=mp_current-pw.cost WHERE id=c.id;
    IF n IN (9,15) THEN
     UPDATE dc_nature.druid SET called=true WHERE hero=c.id AND NOT called;
     IF NOT FOUND THEN RAISE EXCEPTION 'Invocation animale déjà tentée depuis le dernier repos'; END IF;
    END IF;
    r:=public.physical_roll(g,'tracking');
    UPDATE public.session_events SET payload=payload||jsonb_build_object('attack_label',pw.title) WHERE id=(r->>'event')::bigint;
    IF n=22 THEN UPDATE dc_nature.druid SET used=used+1 WHERE hero=c.id; END IF;
    IF (r->>'success')::boolean THEN
     IF n=22 THEN
      SELECT (info#>>'{values,constitution}')::int/10+dc_forms.roll(5) INTO STRICT v_hp FROM dc_nature.models WHERE i=model;
      UPDATE dc_nature.druid SET animal=model,game=g,hp=v_hp,cap=v_hp WHERE hero=c.id;
     ELSE
      IF n IN (9,15) THEN
       SELECT jsonb_agg(dc_nature.wild_draw() ORDER BY idx) INTO pack FROM generate_series(1,CASE WHEN n=9 THEN 1 ELSE 3 END) idx;
       SELECT string_agg(value->>'name',', ' ORDER BY pos) INTO msg FROM jsonb_array_elements(pack) WITH ORDINALITY AS a(value,pos);
      END IF;
      IF n IN (6,17) THEN SELECT info INTO STRICT profile FROM dc_nature.models WHERE i=CASE WHEN n=17 THEN 11 ELSE model END AND (n=17 OR i<11); END IF;
      IF n IN (12,18,20) THEN dice:=public.damage_dice(CASE n WHEN 12 THEN '1D8' WHEN 18 THEN '1D10' ELSE '2D10' END,true); END IF;
      INSERT INTO dc_nature.requests(hero,game,fight,info) VALUES(c.id,g,CASE WHEN n IN (9,10,12,14,15,16,17,20) THEN f END,
      jsonb_strip_nulls(jsonb_build_object('power',n,'pack',pack,'title',pw.title,'profile',profile,'targets',targets,'names',msg,'amount',dice->'total','detail',left(d->>'detail',500))));
     END IF;
    END IF;
   ELSE RAISE EXCEPTION 'Action indisponible'; END IF;
  END IF;
 END IF;
 UPDATE dc_nature.druid SET token=gen_random_uuid(),game=coalesce(g,game) WHERE hero=c.id;
 RETURN jsonb_build_object('roll',r,'animals',CASE WHEN pack IS NOT NULL THEN msg END);
END $$;
REVOKE ALL ON FUNCTION public.nature_action(uuid,text,jsonb,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.nature_action(uuid,text,jsonb,uuid) TO authenticated;
SELECT pg_temp.edit('inventory_action',$a$'alternate',true,'items'$a$,$a$'alternate',true,'skin',(dc_forms.live(p_hero)).portrait,'items'$a$);
SELECT pg_temp.edit('vital_state',$a$'form',dc_forms.offer(c)$a$,$a$'availableForms',(SELECT (k.value>=65)::int+(k.value>=80)::int+(k.value>=95)::int-cardinality(s.forms)
 FROM dc_nature.druid s JOIN public.character_skills k ON k.character_id=s.hero AND k.skill_key='tracking' WHERE s.hero=c.id),
 'bark',(SELECT turns FROM dc_nature.bark WHERE hero=c.id),'form',dc_forms.offer(c)$a$);
SELECT pg_temp.edit('personal_form','IF NOT EXISTS(SELECT FROM dc_forms.state',$a$
 IF cmd='read' AND EXISTS(SELECT FROM dc_nature.active WHERE hero=h) THEN
  RETURN (SELECT aform.info||jsonb_build_object('active',true,'hp',aform.hp,'cap',aform.cap,'hands',ARRAY(SELECT to_jsonb(w) FROM public.physical_options(aform.game,h) w))
    FROM dc_nature.active aform JOIN public.characters x ON aform.hero=x.id WHERE x.id=h AND x.status='active'
    AND ((x.user_id=auth.uid() AND public.is_campaign_member(cid)) OR (public.is_mj() AND public.owns_campaign(cid))));
 END IF;
 IF NOT EXISTS(SELECT FROM dc_forms.state$a$);
SELECT pg_temp.edit('company_profiles',$a$WHERE g.character_id=c.id))$a$,$a$WHERE g.character_id=c.id)) ||
 coalesce((SELECT jsonb_build_object('steps',d.info->'steps','attributes',d.info->'values','talents','[]'::jsonb,'worn','[]'::jsonb,
 'skills',ARRAY(SELECT jsonb_build_object('skill_key',s.skill_key,'skill_name',s.skill_name,
 'value',least(100,(d.info->'values'->>s.attribute_key)::int+coalesce((d.info->'bonus'->>s.skill_key)::int,0)))
 FROM public.character_skills s WHERE s.character_id=c.id)) FROM dc_nature.active d WHERE d.hero=c.id),'{}'::jsonb)$a$);
-- Ajouter uniquement les alliés visibles déployés du personnage connecté.
SELECT pg_temp.edit('combat_read','digest:=md5(doc::text);',$a$
 IF fid IS NOT NULL AND p_archive IS NULL AND NOT public.is_mj() AND EXISTS(
 SELECT FROM dc_nature.druid dr JOIN public.characters ch ON ch.id=dr.hero
 WHERE dr.hero=h AND ch.user_id=auth.uid() AND ch.campaign_id=cid AND ch.status='active') THEN
  SELECT doc||jsonb_build_object('petToken',dr.token,'animals',ARRAY(
    SELECT jsonb_build_object('id',p.id,'name',p.info->>'name','portrait',p.info->>'portrait',
     'hp',p.info->'hp','cap',p.info->'cap','attack',p.info->'attack','formula',p.info->>'formula',
     'armor',p.info->'armor','steps',p.info->'steps','values',jsonb_build_object('dexterity',p.info#>'{values,dexterity}'),
     'bonus',jsonb_build_object('dodge',p.info#>'{bonus,dodge}'))
    FROM dc_nature.pet p JOIN public.boards b ON b.id=p.board
    WHERE p.hero=h AND b.campaign_id=cid AND b.active AND public.board_visible(b.scene,p.x,p.y)
    AND (p.fight IS NULL OR p.fight=fid) AND (p.wild_game IS NULL OR p.wild_game=p_session)
    ORDER BY p.info->>'name',p.id))
  INTO doc FROM dc_nature.druid dr JOIN public.characters ch ON ch.id=dr.hero
  WHERE dr.hero=h AND ch.user_id=auth.uid() AND ch.campaign_id=cid AND ch.status='active';
 END IF;
 digest:=md5(doc::text);$a$);
DROP FUNCTION pg_temp.edit(text,text,text);
COMMIT;
