-- Production 1.0.1 · installation unique après validation, sans réécriture des fiches.
BEGIN;
SET LOCAL search_path='';
CREATE TABLE public.shared_profiles(
 hero uuid PRIMARY KEY REFERENCES public.characters ON DELETE CASCADE
);
ALTER TABLE public.shared_profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.shared_profiles FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.company_profiles(cid uuid, target uuid DEFAULT NULL, visible boolean DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE master boolean:=coalesce(public.owns_campaign(cid) AND public.is_mj(),false);
BEGIN
 IF auth.uid() IS NULL OR NOT(master OR coalesce(public.is_campaign_member(cid),false)) THEN
   RAISE EXCEPTION 'Campagne inaccessible';
 END IF;
 IF target IS NOT NULL THEN
   IF NOT master OR visible IS NULL OR NOT EXISTS(
     SELECT FROM public.characters WHERE id=target AND campaign_id=cid AND status='active'
   ) THEN RAISE EXCEPTION 'Partage interdit'; END IF;
   IF visible THEN INSERT INTO public.shared_profiles VALUES(target) ON CONFLICT DO NOTHING;
   ELSE DELETE FROM public.shared_profiles WHERE hero=target; END IF;
 END IF;
 RETURN to_jsonb(ARRAY(
  SELECT jsonb_build_object('id',c.id,'first_name',c.first_name,'last_name',c.last_name,
   'portrait_url',c.portrait_url,'journal_rank',public.journal_rank(c),'shared',p.hero IS NOT NULL,
   'hp_current',c.hp_current,'hp_max',c.hp_max,'mp_current',c.mp_current,'mp_max',c.mp_max,
   'attributes',jsonb_build_object('strength',a.strength,'dexterity',a.dexterity,'constitution',a.constitution,
     'intelligence',a.intelligence,'power',a.power,'charisma',a.charisma),
   'skills',ARRAY(SELECT jsonb_build_object('skill_key',s.skill_key,'skill_name',s.skill_name,'value',s.value)
      FROM public.character_skills s WHERE s.character_id=c.id ORDER BY s.skill_name),
   'talents',ARRAY(SELECT jsonb_build_object('name',t.name,'description',t.description)
      FROM public.character_talents ct JOIN public.talent_catalog t ON t.id=ct.talent_id
      WHERE ct.character_id=c.id AND ct.active ORDER BY t.sort_order),
   'worn',ARRAY(SELECT jsonb_build_object('slot',g.slot,'name',i.name,
      'damage_reduction',i.damage_reduction,'dodge_bonus',i.dodge_bonus)
      FROM public.character_equipment g JOIN public.character_inventory i ON i.id=g.inventory_id
       AND i.character_id=c.id WHERE g.character_id=c.id))
  FROM public.characters c JOIN public.character_attributes a ON a.character_id=c.id
  LEFT JOIN public.shared_profiles p ON p.hero=c.id
  WHERE c.campaign_id=cid AND c.status='active' AND (master OR (p.hero IS NOT NULL AND c.user_id<>auth.uid()))
  ORDER BY c.first_name,c.id));
END $$;
REVOKE ALL ON FUNCTION public.company_profiles(uuid,uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.company_profiles(uuid,uuid,boolean) TO authenticated;

CREATE TABLE public.saved_spells(
 id uuid PRIMARY KEY, hero uuid NOT NULL REFERENCES public.characters ON DELETE CASCADE,
 version uuid NOT NULL DEFAULT gen_random_uuid(), spec jsonb NOT NULL,
 status text NOT NULL CHECK(status IN ('draft','pending','approved','refused')),
 updated timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX saved_spells_hero ON public.saved_spells(hero);
ALTER TABLE public.saved_spells ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.saved_spells FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.spell_library(cid uuid, cmd text DEFAULT 'read', args jsonb DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
<<library_block>>
DECLARE
 master boolean:=coalesce(public.owns_campaign(cid) AND public.is_mj(),false);
 h uuid; old public.saved_spells; key_id uuid:=(args->>'id')::uuid;
 spec jsonb:=args->'spec'; school text:=spec->>'school'; shape text:=spec->>'shape';
 kind text:=spec->>'kind'; price int; result text;
BEGIN
 IF auth.uid() IS NULL OR NOT(master OR coalesce(public.is_campaign_member(cid),false)) THEN
   RAISE EXCEPTION 'Accès interdit';
 END IF;
 IF cmd='read' THEN
   RETURN to_jsonb(ARRAY(
     SELECT to_jsonb(s)||jsonb_build_object('author',concat_ws(' ',c.first_name,c.last_name),'rank',public.journal_rank(c),
       'forms',ARRAY(SELECT jsonb_build_object('school',t.skill_key,'threshold',t.threshold)
        FROM public.character_talents ct JOIN public.talent_catalog t ON t.id=ct.talent_id
        WHERE ct.character_id=c.id AND ct.active AND t.family IS NULL AND t.threshold IN (70,80,90)))
     FROM public.saved_spells s JOIN public.characters c ON c.id=s.hero
     WHERE c.campaign_id=cid AND c.status='active' AND
       ((master AND s.status='pending') OR (NOT master AND c.user_id=auth.uid()))
     ORDER BY s.updated,s.id));
 END IF;
 IF cmd IS NULL OR NOT ((master AND cmd IN ('approve','deny')) OR
   (NOT master AND cmd IN ('save','submit'))) OR key_id IS NULL THEN RAISE EXCEPTION 'Action interdite'; END IF;
 PERFORM FROM public.campaigns WHERE id=cid FOR UPDATE;
 SELECT id INTO STRICT h FROM public.characters WHERE id=(args->>'hero')::uuid AND campaign_id=cid
   AND status='active' AND (master OR user_id=auth.uid()) FOR UPDATE;
 SELECT * INTO old FROM public.saved_spells WHERE id=key_id FOR UPDATE;
 IF old.hero IS DISTINCT FROM h AND old.id IS NOT NULL OR old.version IS DISTINCT FROM (args->>'version')::uuid
   OR (master AND old.status IS DISTINCT FROM 'pending') OR (NOT master AND old.status='pending')
 THEN RAISE EXCEPTION 'Demande périmée ou interdite'; END IF;
 IF cmd='deny' THEN spec:=old.spec;
 ELSE
   price:=(spec->>'cost')::int;
   IF NOT coalesce(jsonb_typeof(spec)='object' AND
     jsonb_typeof(spec->'name')='string' AND length(btrim(spec->>'name')) BETWEEN 1 AND 70 AND
     jsonb_typeof(spec->'description')='string' AND length(btrim(spec->>'description')) BETWEEN 1 AND 850 AND
     shape IN ('single','cone','burst','columns') AND
     (shape='single' OR (school<>'magical_arts' AND EXISTS(
       SELECT FROM public.character_talents ct JOIN public.talent_catalog t ON t.id=ct.talent_id
       WHERE ct.character_id=h AND ct.active AND t.skill_key=school AND t.family IS NULL
        AND t.threshold=CASE shape WHEN 'cone' THEN 70 WHEN 'burst' THEN 80 ELSE 90 END)))
     AND price>=0 AND (school<>'magical_arts' OR price=0)
     AND school IN ('elemental_magic','mental_magic','summoning_magic','necromancy','healing_magic','magical_arts')
     AND (kind='story' OR (kind='heal' AND school='healing_magic') OR
        (kind='damage' AND school NOT IN ('healing_magic','magical_arts'))),false)
   THEN RAISE EXCEPTION 'Sort, école ou forme invalide'; END IF;
   IF kind<>'story' THEN
     IF length(spec->>'formula')>24 THEN RAISE EXCEPTION 'Formule trop longue'; END IF;
     PERFORM public.damage_dice(spec->>'formula',false);
   END IF;
   spec:=jsonb_build_object('name',btrim(spec->>'name'),'school',school,'kind',kind,'shape',shape,
     'cost',price,'description',btrim(spec->>'description'),'formula',CASE WHEN kind<>'story' THEN spec->>'formula' END);
 END IF;
 result:=CASE cmd WHEN 'save' THEN 'draft' WHEN 'submit' THEN 'pending' WHEN 'approve' THEN 'approved' ELSE 'refused' END;
 IF old.id IS NULL THEN INSERT INTO public.saved_spells(id,hero,spec,status) VALUES(key_id,h,spec,result);
 ELSE UPDATE public.saved_spells SET spec=library_block.spec,status=result,version=gen_random_uuid(),updated=clock_timestamp() WHERE id=key_id; END IF;
 IF master THEN
   PERFORM public.hero_notice(h,'Sort « '||(spec->>'name')||' » '||CASE WHEN cmd='deny' THEN 'refusé'
     WHEN old.spec IS DISTINCT FROM spec THEN 'modifié et approuvé' ELSE 'approuvé' END||
     ' · '||school||' · '||shape||' · '||coalesce(spec->>'formula','narratif')||' · '||(spec->>'cost')||' PM',old.updated);
 END IF;
 RETURN jsonb_build_object('id',key_id);
END $$;
REVOKE ALL ON FUNCTION public.spell_library(uuid,text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.spell_library(uuid,text,jsonb) TO authenticated;

-- Instantané immuable du lancement, indépendant des éditions ultérieures.
ALTER TABLE public.magic_orders ADD COLUMN prepared jsonb;
DO $patch$
DECLARE
 action_sql text:=pg_get_functiondef('public.magic_action(uuid,uuid,text,jsonb)'::regprocedure);
 read_sql text:=pg_get_functiondef('public.magic_read(uuid,uuid)'::regprocedure);
BEGIN
 IF action_sql NOT LIKE '%public.check_spell_preview%' OR read_sql NOT LIKE '%public.journal_ink%' THEN
   RAISE EXCEPTION 'Version du moteur incompatible';
 END IF;
 action_sql:=replace(action_sql,'cid uuid; master boolean;', 'saved public.saved_spells; cid uuid; master boolean;');
 action_sql:=replace(action_sql,$q$IF p_action NOT IN ('propose','reset','draw'$q$,$q$
   IF p_action='saved' THEN
     SELECT * INTO STRICT saved FROM public.saved_spells
       WHERE id=(p_data->>'saved')::uuid AND hero=h AND status='approved'
       AND version=(p_data->>'edition')::uuid FOR UPDATE;
     k:=saved.spec->>'school'; form:=saved.spec->>'shape';
     descr:=(saved.spec->>'name')||' · '||(saved.spec->>'description');
     p_data:=jsonb_build_object('targets',coalesce(p_data->'targets','[]'::jsonb),'preview',p_data->'preview');
     p_action:='propose';
   END IF;
   IF p_action NOT IN ('propose','reset','draw'$q$);
 action_sql:=replace(action_sql,$q$IF form<>'single' THEN
     UPDATE public.magic_orders SET preview$q$,$q$
   IF saved.id IS NOT NULL THEN
     IF form='single' AND saved.spec->>'kind'<>'story' AND cardinality(dest)<>1 THEN
       RAISE EXCEPTION 'Choisir une cible';
     END IF;
     o.prepared:=saved.spec;
     UPDATE public.magic_orders SET prepared=o.prepared WHERE id=o.id;
     IF form='single' THEN
       p_action:='accept';
       p_data:='{}';
     END IF;
   END IF;
   IF form<>'single' THEN
     UPDATE public.magic_orders SET preview$q$);
 action_sql:=replace(action_sql,$q$price:=CASE WHEN k='magical_arts' THEN 0 ELSE coalesce((p_data->>'cost')::integer,1) END;$q$,$q$
     price:=coalesce((o.prepared->>'cost')::int,CASE WHEN k='magical_arts' THEN 0 ELSE coalesce((p_data->>'cost')::integer,1) END);$q$);
 action_sql:=replace(action_sql,$q$o.initial_roll:=public.deferred_roll(p_session,h,k,true,'Sort libre');$q$,$q$
     IF o.prepared IS NOT NULL THEN
       o.power:=CASE WHEN o.prepared->>'kind'<>'story' THEN
         (public.damage_dice(o.prepared->>'formula',true)->>'total')::int END;
     END IF;
     o.initial_roll:=public.deferred_roll(p_session,h,k,true,coalesce(o.prepared->>'name','Sort libre'));$q$);
 -- Le lancement individuel ne constitue pas une nouvelle approbation du MJ.
 action_sql:=replace(action_sql,$q$ELSIF p_action IN ('accept','reject') AND o.talent IS NULL THEN$q$,
   $q$ELSIF master AND p_action IN ('accept','reject') AND o.talent IS NULL THEN$q$);
 action_sql:=replace(action_sql,'IF resolved AND cardinality(o.targets)>0 THEN',
   $q$IF resolved AND cardinality(o.targets)>0 AND (o.prepared->>'kind') IS DISTINCT FROM 'story' THEN$q$);
 read_sql:=replace(read_sql,$q$'remaining',52-$q$,$q$
     'saved',ARRAY(SELECT jsonb_build_object('id',s.id,'edition',s.version,'spec',s.spec)
       FROM public.saved_spells s WHERE s.hero=c.id AND s.status='approved' ORDER BY s.updated),
     'remaining',52-$q$);
 read_sql:=replace(read_sql,$q$'description',o.description$q$,$q$'prepared',o.prepared,'description',o.description$q$);
 IF action_sql NOT LIKE '%saved public.saved_spells%p_action=''saved''%o.prepared:=saved.spec%price:=coalesce((o.prepared%public.damage_dice(o.prepared%IS DISTINCT FROM ''story''%'
    OR read_sql NOT LIKE '%public.saved_spells%''prepared'',o.prepared%' THEN
   RAISE EXCEPTION 'Moteur inattendu, installation annulée';
 END IF;
 EXECUTE action_sql;
 EXECUTE read_sql;
END $patch$;

-- Les demandes de sorts suivent la lecture groupée des autres approbations.
DO $$
DECLARE src text:=pg_get_functiondef('public.book_action(uuid,text,jsonb)'::regprocedure);
BEGIN
 IF position('''heroes'',public.hero_reviews(p_campaign)' in src)=0 THEN
   RAISE EXCEPTION 'Lecture des demandes incompatible';
 END IF;
 EXECUTE replace(src,'''heroes'',public.hero_reviews(p_campaign)',
   $s$'heroes',public.hero_reviews(p_campaign),'spells',public.spell_library(p_campaign)$s$);
END $$;

CREATE FUNCTION public.approval_total(cid uuid) RETURNS bigint LANGUAGE plpgsql
 STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT coalesce(auth.uid() IS NOT NULL AND public.is_mj() AND public.owns_campaign(cid),false)
   THEN RAISE EXCEPTION 'MJ requis'; END IF;
 RETURN (WITH heroes AS (SELECT id FROM public.characters WHERE campaign_id=cid AND status='active'),
 games AS (SELECT id FROM public.game_sessions WHERE campaign_id=cid AND ended_at IS NULL)
 SELECT (SELECT count(*) FROM public.hero_pending WHERE hero IN (SELECT id FROM heroes))
 + (SELECT count(*) FROM public.bag_requests WHERE hero IN (SELECT id FROM heroes))
 + (SELECT count(*) FROM public.book_pages WHERE campaign=cid AND request_id IS NOT NULL)
 + (SELECT count(*) FROM public.saved_spells WHERE hero IN (SELECT id FROM heroes) AND status='pending')
 + (SELECT coalesce(sum(greatest(1,(SELECT count(*) FROM public.spell_effects x
      WHERE x.spell=o.id AND x.applied IS NULL))),0)::bigint FROM public.magic_orders o
      WHERE game IN (SELECT id FROM games) AND school<>'reset' AND phase NOT IN ('done','rescue'))
 + (SELECT count(*) FROM public.attacks a JOIN public.combats f ON f.id=a.fight
    WHERE f.session_id IN (SELECT id FROM games) AND f.ended_at IS NULL AND a.status IN ('pending','selecting')));
END $$;
REVOKE ALL ON FUNCTION public.approval_total(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.approval_total(uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
