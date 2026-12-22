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

-- Les fiches, les instances de plateau et les combattants restent dans combat_enemies.
CREATE TABLE public.npc_categories(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 campaign_id uuid NOT NULL REFERENCES public.campaigns ON DELETE CASCADE,
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 100),
 initial boolean NOT NULL DEFAULT false, UNIQUE(campaign_id,name)
);
ALTER TABLE public.npc_categories ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.npc_categories FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.npc_defaults() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 INSERT INTO public.npc_categories(campaign_id,name,initial)
 SELECT NEW.id,label,label='Ennemis' FROM unnest(ARRAY['PNJ alliés','PNJ neutres','Créatures alliées','Créatures hostiles','Ennemis']) label;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.npc_defaults() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER npc_defaults AFTER INSERT ON public.campaigns FOR EACH ROW EXECUTE FUNCTION public.npc_defaults();
INSERT INTO public.npc_categories(campaign_id,name,initial)
 SELECT id,label,label='Ennemis' FROM public.campaigns CROSS JOIN unnest(ARRAY['PNJ alliés','PNJ neutres','Créatures alliées','Créatures hostiles','Ennemis']) label;

ALTER TABLE public.combat_enemies
 ADD COLUMN category uuid REFERENCES public.npc_categories ON DELETE SET NULL,
 ADD COLUMN details jsonb NOT NULL DEFAULT '{}',
 ADD COLUMN stage uuid REFERENCES public.boards ON DELETE CASCADE,
 ADD COLUMN px numeric, ADD COLUMN py numeric,
 ADD COLUMN stamp uuid NOT NULL DEFAULT gen_random_uuid(),
 ADD CONSTRAINT npc_location CHECK(stage IS NULL OR (fight IS NULL AND px IS NOT NULL AND py IS NOT NULL));
CREATE INDEX npc_stage ON public.combat_enemies(stage) WHERE stage IS NOT NULL;
UPDATE public.combat_enemies e SET category=c.id FROM public.npc_categories c
 WHERE c.initial AND c.campaign_id=e.campaign_id AND e.fight IS NULL;
-- Garder les modèles historiques et les références des scènes intactes.
INSERT INTO public.combat_enemies(campaign_id,name,maximum,hp,attack,formula,reduction,notes,details)
 SELECT campaign_id,left(coalesce(nullif(btrim(template->>'name'),''),'Pion'),120),1,1,0,'0',0,'',
 jsonb_build_object('legacy',id,'asset',template->>'asset','symbol',template->>'symbol',
 'color',template->>'color','blank',ARRAY['maximum','attack','formula','reduction','evasion'])
 FROM public.board_tokens;

CREATE FUNCTION public.npc_library(p_campaign uuid,p_action text DEFAULT 'list',p_data jsonb DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 k uuid:=(p_data->>'id')::uuid; b uuid:=(p_data->>'board')::uuid;
 cat uuid:=(p_data->>'category')::uuid; title text:=btrim(p_data->>'name');
 x numeric:=(p_data->>'x')::numeric; y numeric:=(p_data->>'y')::numeric;
 e public.combat_enemies; f uuid; s uuid; extra jsonb; rev text;
BEGIN
 IF (public.is_mj() AND public.owns_campaign(p_campaign)) IS NOT TRUE THEN RAISE EXCEPTION 'Accès réservé au MJ'; END IF;
 IF p_action<>'list' THEN
  PERFORM FROM public.campaigns WHERE id=p_campaign FOR UPDATE;
 END IF;
 IF b IS NOT NULL THEN
  PERFORM FROM public.boards WHERE id=b AND campaign_id=p_campaign;
  IF NOT FOUND THEN RAISE EXCEPTION 'Tableau inconnu'; END IF;
 END IF;
 IF p_action IN ('place','move','join') THEN
  IF b IS NULL OR NOT EXISTS(SELECT FROM public.boards WHERE id=b AND campaign_id=p_campaign AND active)
    THEN RAISE EXCEPTION 'Sélectionnez le tableau actif'; END IF;
  IF p_action<>'join' AND (x IS NULL OR y IS NULL OR abs(x)>100000000 OR abs(y)>100000000)
   THEN RAISE EXCEPTION 'Coordonnées invalides'; END IF;
 END IF;
 IF p_action='category' THEN
  IF k IS NULL THEN INSERT INTO public.npc_categories(campaign_id,name) VALUES(p_campaign,title);
  ELSE UPDATE public.npc_categories SET name=title WHERE id=k AND campaign_id=p_campaign;
  END IF;
 ELSIF p_action='uncategorize' THEN
  DELETE FROM public.npc_categories WHERE id=k AND campaign_id=p_campaign;
 ELSIF p_action IN ('save','remove','place','move','join') THEN
  IF k IS NOT NULL OR p_action<>'save' THEN
   SELECT * INTO STRICT e FROM public.combat_enemies WHERE id=k AND campaign_id=p_campaign AND NOT removed
    AND (stage IS NULL OR stage=b) AND (fight IS NULL OR EXISTS(
     SELECT FROM public.combats c WHERE c.id=fight AND c.ended_at IS NULL)) FOR UPDATE;
   IF e.stamp IS DISTINCT FROM (p_data->>'stamp')::uuid THEN RAISE EXCEPTION 'Fiche modifiée, actualisez la liste'; END IF;
  END IF;
  IF p_action='save' THEN
   IF cat IS NOT NULL AND NOT EXISTS(SELECT FROM public.npc_categories WHERE id=cat AND campaign_id=p_campaign)
    THEN RAISE EXCEPTION 'Catégorie inconnue'; END IF;
   IF (p_data->>'mp')::int<0 OR (p_data->>'steps')::int<0 OR p_data->>'color' !~ '^#[0-9a-fA-F]{6}$'
    THEN RAISE EXCEPTION 'Caractéristiques invalides'; END IF;
   IF p_data->>'formula' IS NOT NULL THEN PERFORM public.damage_dice(p_data->>'formula',false); END IF;
   extra:=jsonb_build_object('description',left(p_data->>'description',8000),'mp',(p_data->>'mp')::int,
    'steps',(p_data->>'steps')::int,'color',p_data->>'color','ally',coalesce((p_data->>'ally')::boolean,false),
    'symbol',left(p_data->>'symbol',8),'blank',ARRAY(SELECT v FROM unnest(ARRAY['maximum','attack','formula','reduction','evasion']) v WHERE p_data->>v IS NULL));
   e.maximum:=coalesce((p_data->>'maximum')::int,1);
   INSERT INTO public.combat_enemies(id,campaign_id,name,category,portrait,maximum,hp,attack,formula,reduction,notes,pawn_size,evasion,details)
    VALUES(coalesce(k,gen_random_uuid()),p_campaign,title,cat,p_data->>'portrait',e.maximum,
     CASE WHEN e.stage IS NULL AND e.fight IS NULL THEN e.maximum ELSE least(e.maximum,coalesce((p_data->>'hp')::int,e.hp)) END,
     coalesce((p_data->>'attack')::int,0),coalesce(p_data->>'formula','0'),coalesce((p_data->>'reduction')::int,0),
     coalesce(p_data->>'notes',''),coalesce((p_data->>'pawn_size')::int,100),coalesce((p_data->>'evasion')::int,0),extra)
    ON CONFLICT(id) DO UPDATE SET name=excluded.name,category=excluded.category,portrait=excluded.portrait,
     maximum=excluded.maximum,hp=excluded.hp,attack=excluded.attack,formula=excluded.formula,reduction=excluded.reduction,
     notes=excluded.notes,pawn_size=excluded.pawn_size,evasion=excluded.evasion,details=excluded.details,stamp=gen_random_uuid();
  ELSIF p_action='remove' AND e.fight IS NULL THEN
   DELETE FROM public.combat_enemies WHERE id=k;
  ELSIF p_action='place' AND e.fight IS NULL AND e.stage IS NULL THEN
   -- Éviter la superposition exacte des exemplaires placés successivement.
   WHILE EXISTS(SELECT FROM public.combat_enemies WHERE stage=b AND px=x AND py=y) LOOP
    x:=x+e.pawn_size*0.8+8;
   END LOOP;
   INSERT INTO public.combat_enemies(campaign_id,stage,px,py,name,category,portrait,maximum,hp,attack,formula,reduction,notes,pawn_size,evasion,details)
   VALUES(p_campaign,b,x,y,e.name,e.category,coalesce(e.portrait,p_data->>'portrait'),e.maximum,e.maximum,e.attack,e.formula,e.reduction,e.notes,e.pawn_size,e.evasion,e.details-'asset'-'legacy');
  ELSIF p_action='move' AND e.stage=b THEN
   UPDATE public.combat_enemies SET px=x,py=y,stamp=gen_random_uuid() WHERE id=k;
   RETURN '{}'::jsonb;
  ELSIF p_action='join' AND e.stage=b THEN
   SELECT c.id,g.id INTO STRICT f,s FROM public.combats c JOIN public.game_sessions g ON g.id=c.session_id
    WHERE g.campaign_id=p_campaign AND g.ended_at IS NULL AND c.ended_at IS NULL AND g.id=(p_data->>'session')::uuid;
   IF e.details->'blank' ?| ARRAY['maximum','attack','formula'] THEN RAISE EXCEPTION 'Complétez PV, attaque et dégâts'; END IF;
   IF NOT coalesce(public.board_visible((SELECT scene FROM public.boards WHERE id=b),e.px,e.py),false) THEN RAISE EXCEPTION 'Pion sous le brouillard'; END IF;
   UPDATE public.combat_enemies SET fight=f,stage=NULL,px=NULL,py=NULL,stamp=gen_random_uuid(),
    details=details||jsonb_build_object('ally',(p_data->>'ally')::boolean) WHERE id=k;
   INSERT INTO public.enemy_positions(board_id,enemy_id,x,y) VALUES(b,k,e.px,e.py);
   SELECT revision::text INTO STRICT rev FROM public.combat_versions WHERE campaign_id=p_campaign;
   PERFORM public.combat_action(s,rev,'visibility',jsonb_build_object('id',k));
  ELSE RAISE EXCEPTION 'Action impossible'; END IF;
 ELSIF p_action<>'list' OR p_action IS NULL THEN RAISE EXCEPTION 'Action inconnue';
 END IF;
 IF p_action<>'list' THEN
  INSERT INTO public.combat_versions(campaign_id) VALUES(p_campaign) ON CONFLICT(campaign_id) DO UPDATE SET revision=gen_random_uuid();
 END IF;
 RETURN jsonb_build_object(
 'categories',ARRAY(SELECT to_jsonb(c) FROM public.npc_categories c WHERE campaign_id=p_campaign ORDER BY name),
 'items',ARRAY(SELECT to_jsonb(m) FROM public.combat_enemies m WHERE campaign_id=p_campaign AND fight IS NULL AND (stage IS NULL OR stage=b) ORDER BY name,created_at),
 'active',EXISTS(SELECT FROM public.combats c JOIN public.game_sessions g ON g.id=c.session_id WHERE g.campaign_id=p_campaign AND g.ended_at IS NULL AND c.ended_at IS NULL));
END $$;
REVOKE ALL ON FUNCTION public.npc_library(uuid,text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.npc_library(uuid,text,jsonb) TO authenticated;

SELECT pg_temp.register_edit('combat_base46',$$AND fight IS NULL ORDER BY name,id$$,$$AND fight IS NULL AND stage IS NULL ORDER BY name,id$$);
SELECT pg_temp.register_edit('combat_action',$$THEN fight IS NULL ELSE fight=fid END$$,$$THEN fight IS NULL AND stage IS NULL ELSE fight=fid END$$);
SELECT pg_temp.register_edit('combat_action',$$pawn_size,evasion) VALUES(cid,fid,label,e.portrait$$,$$
 pawn_size,evasion,category,details) VALUES(cid,fid,label,coalesce(e.portrait,p_data->>'portrait')$$);
SELECT pg_temp.register_edit('combat_action',$$e.notes,e.pawn_size,e.evasion);$$,$$
 e.notes,e.pawn_size,e.evasion,e.category,e.details-'asset'-'legacy');$$);

-- Seuls les attributs visuels rejoignent les projections du plateau.
SELECT pg_temp.register_edit('board_read',$$'journal_slot',e.journal_slot$$,$$
 'journal_slot',e.journal_slot,'color',e.details->>'color','symbol',e.details->>'symbol'$$);
SELECT pg_temp.register_edit('board_read',$$digest:=md5($$,$q$
 SELECT pawns||coalesce(jsonb_agg(jsonb_build_object('id',e.id,'npc',true,'name',e.name,'portrait',e.portrait,
  'color',e.details->>'color','symbol',e.details->>'symbol','x',e.px,'y',e.py,'w',e.pawn_size*0.8)
  || CASE WHEN master THEN jsonb_build_object('stamp',e.stamp) ELSE '{}'::jsonb END ORDER BY e.id),'[]') INTO pawns
 FROM public.combat_enemies e JOIN public.boards b ON b.id=e.stage AND b.campaign_id=e.campaign_id
 WHERE e.campaign_id=p_campaign AND b.id=coalesce((doc->>'id')::uuid,p_board)
 AND (master OR (b.active AND dc_register.visible(zones,veil,e.px,e.py)));
 digest:=md5($q$);

-- Une cible non joueuse utilise la même esquive et la même validation de dégâts.
SELECT pg_temp.register_edit('attack_action',$$SELECT * INTO STRICT c FROM public.characters WHERE id=victim AND campaign_id=cid AND status='active';$$,$q$
 INSERT INTO public.attack_targets(attack,target,name,reduction)
 SELECT a.id,v.id,v.name,v.reduction FROM public.combat_enemies v
 WHERE v.id=victim AND v.id<>a.enemy AND v.fight=fid AND NOT v.removed AND v.visible AND master;
 IF FOUND THEN CONTINUE; END IF;
 SELECT * INTO STRICT c FROM public.characters WHERE id=victim AND campaign_id=cid AND status='active';$q$);
SELECT pg_temp.register_edit('defend',$$foe:=a.attacker IS NOT NULL;$$,$$
 foe:=a.attacker IS NOT NULL OR EXISTS(SELECT FROM public.combat_enemies WHERE id=NEW.target AND fight=a.fight);$$);
SELECT pg_temp.register_edit('defend',$$'threshold',e.evasion,'die',n$$,$$
 'npc',true,'threshold',e.evasion,'die',n$$);
SELECT pg_temp.register_edit('attack_action',$$IF a.attacker IS NOT NULL THEN SELECT * INTO STRICT e FROM public.combat_enemies WHERE id=t.target$$,$$
 IF a.attacker IS NOT NULL OR EXISTS(SELECT FROM public.combat_enemies WHERE id=t.target AND fight=fid) THEN
 SELECT * INTO STRICT e FROM public.combat_enemies WHERE id=t.target$$);
SELECT pg_temp.register_edit('attack_action',$$INTO t.roll FROM dc_nature.pet p WHERE p.id=t.target;$$,$$
 INTO t.roll FROM dc_nature.pet p WHERE p.id=t.target;
 IF NOT FOUND THEN SELECT dc_nature.evade_pet(v.evasion) INTO t.roll FROM public.combat_enemies v WHERE v.id=t.target AND v.fight=fid; END IF;$$);
SELECT pg_temp.register_edit('combat_read',$$'journal_slot',journal_slot)$$,$$
 'journal_slot',journal_slot,'color',details->>'color','ally',details->'ally')$$);

-- Une correction ouverte avant une blessure ne doit pas écraser les nouveaux PV.
CREATE FUNCTION public.npc_stamp() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 NEW.stamp:=gen_random_uuid();
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.npc_stamp() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER npc_stamp BEFORE UPDATE ON public.combat_enemies FOR EACH ROW EXECUTE FUNCTION public.npc_stamp();
COMMIT;
