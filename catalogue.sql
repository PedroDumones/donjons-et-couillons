-- Après la migration privée du rééquilibrage. Une seule installation.
BEGIN;
SET LOCAL search_path='';
ALTER TABLE dc_trade.templates ADD COLUMN initial_pool boolean NOT NULL DEFAULT false;
UPDATE dc_trade.templates SET initial_pool=true;
CREATE TABLE dc_trade.discoveries(
 campaign uuid REFERENCES public.campaigns ON DELETE CASCADE,
 tile int REFERENCES dc_trade.templates ON DELETE CASCADE,
 PRIMARY KEY(campaign,tile));
ALTER TABLE dc_trade.discoveries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dc_trade.discoveries FROM PUBLIC,anon,authenticated;

-- Seule une invalidation, sans identifiant d'article, passe par Realtime.
CREATE TABLE public.gear_editions(
 campaign uuid PRIMARY KEY REFERENCES public.campaigns ON DELETE CASCADE,
 edition uuid NOT NULL DEFAULT gen_random_uuid());
ALTER TABLE public.gear_editions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gear_editions FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.gear_editions TO authenticated;
CREATE POLICY read_edition ON public.gear_editions FOR SELECT TO authenticated
 USING (public.is_campaign_member(campaign) OR public.owns_campaign(campaign));
DO $$ BEGIN
 IF EXISTS(SELECT FROM pg_publication WHERE pubname='supabase_realtime') THEN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.gear_editions;
 END IF;
END $$;

CREATE FUNCTION dc_trade.seed_book(cid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO public.gear_editions(campaign) VALUES(cid);
 INSERT INTO dc_trade.discoveries
 SELECT cid,t.tile FROM dc_trade.templates t LEFT JOIN dc_trade.ratings r
 ON r.campaign=cid AND r.ref='gear:'||t.tile
 WHERE t.initial_pool AND coalesce(r.rating,t.rating)<=3;
END $$;
CREATE FUNCTION dc_trade.new_book() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN PERFORM dc_trade.seed_book(NEW.id); RETURN NEW; END $$;
CREATE TRIGGER new_book AFTER INSERT ON public.campaigns FOR EACH ROW EXECUTE FUNCTION dc_trade.new_book();
SELECT dc_trade.seed_book(id) FROM public.campaigns;

-- Identifiant de modèle prioritaire, puis correspondances du marchand de création
-- et noms historiques. Aucun index de noms embarqué dans le client.
CREATE INDEX template_names ON dc_trade.templates(lower(replace(article#>>'{spec,name}','’','''')));
CREATE FUNCTION dc_trade.tile_for(label text,model text,starter text DEFAULT NULL)
RETURNS int LANGUAGE sql STABLE AS $$
 SELECT coalesce(
  CASE WHEN model ~ '^[0-9]{1,8}$' THEN model::int END,
  ('{"sword_short":16,"sword_long":19,"scimitar":22,"sword_bastard":35,"greatsword":30,
  "halberd":32,"armor_chainmail":51,"shield_buckler":56,"shield_pavise":61,"axe_battle":17,
  "armor_leather":46,"armor_plate":55,"shield_heater":58,"bow":38}'::jsonb->>starter)::int,
  (SELECT tile FROM dc_trade.templates WHERE lower(replace(article#>>'{spec,name}','’',''''))=
    lower(replace(trim(label),'’','''')) ORDER BY tile LIMIT 1),
  CASE label WHEN 'Arc' THEN 38 WHEN 'Hache d''arme' THEN 17 WHEN 'Armure de cuir' THEN 46
   WHEN 'Écu' THEN 58 WHEN 'Estoc' THEN 21 END)
$$;
CREATE FUNCTION dc_trade.owned_tile(i public.character_inventory) RETURNS int LANGUAGE sql STABLE AS $$
 SELECT dc_trade.tile_for(i.name,i.relic->>'tile',i.catalog_id)
$$;
INSERT INTO dc_trade.discoveries
 SELECT c.campaign_id,t.tile FROM public.characters c JOIN public.character_inventory i ON i.character_id=c.id
 JOIN dc_trade.templates t ON t.tile=dc_trade.owned_tile(i)
 WHERE c.status='active' AND i.quantity>0 ON CONFLICT DO NOTHING;

ALTER TABLE dc_trade.shops ADD COLUMN edition uuid DEFAULT gen_random_uuid() NOT NULL;
CREATE FUNCTION dc_trade.touch_book(cid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 UPDATE public.gear_editions SET edition=gen_random_uuid() WHERE campaign=cid;
 UPDATE dc_trade.shops s SET revision=gen_random_uuid(),edition=gen_random_uuid()
 FROM public.game_sessions g WHERE g.campaign_id=cid AND s.game=g.id;
END $$;
CREATE FUNCTION dc_trade.discover_owned() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE cid uuid; h uuid;
BEGIN
 IF TG_TABLE_NAME='characters' THEN
  IF NEW.status<>'active' OR OLD.status='active' THEN RETURN NEW; END IF;
  h:=NEW.id;
 ELSE
  IF TG_OP='UPDATE' AND NEW.character_id=OLD.character_id AND NEW.quantity<=OLD.quantity
   AND NEW.relic IS NOT DISTINCT FROM OLD.relic THEN RETURN NEW; END IF;
  h:=NEW.character_id;
 END IF;
 SELECT campaign_id INTO cid FROM public.characters WHERE id=h AND status='active';
 IF cid IS NULL THEN RETURN NEW; END IF;
 IF TG_TABLE_NAME='characters' THEN
  INSERT INTO dc_trade.discoveries SELECT cid,t.tile FROM public.character_inventory i
   JOIN dc_trade.templates t ON t.tile=dc_trade.owned_tile(i) WHERE i.character_id=h AND i.quantity>0
   ON CONFLICT DO NOTHING;
 ELSE
  INSERT INTO dc_trade.discoveries SELECT cid,tile FROM dc_trade.templates
   WHERE tile=dc_trade.owned_tile(NEW) AND NEW.quantity>0 ON CONFLICT DO NOTHING;
 END IF;
 IF FOUND THEN PERFORM dc_trade.touch_book(cid); END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER discover_gear AFTER INSERT OR UPDATE OF quantity,character_id,relic ON public.character_inventory
 FOR EACH ROW EXECUTE FUNCTION dc_trade.discover_owned();
CREATE TRIGGER discover_starter AFTER UPDATE OF status ON public.characters
 FOR EACH ROW EXECUTE FUNCTION dc_trade.discover_owned();

CREATE FUNCTION public.equipment_book(cid uuid,selection int[] DEFAULT NULL,shown boolean DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE boss boolean:=coalesce(public.is_mj() AND public.owns_campaign(cid),false);
BEGIN
 IF auth.uid() IS NULL OR NOT (boss OR coalesce(NOT public.is_mj() AND public.is_campaign_member(cid),false))
 THEN RAISE EXCEPTION 'Campagne inaccessible'; END IF;
 IF selection IS NOT NULL THEN
  IF NOT boss OR shown IS NULL THEN RAISE EXCEPTION 'Action réservée au MJ'; END IF;
  PERFORM FROM public.campaigns WHERE id=cid FOR UPDATE;
  IF shown THEN
   INSERT INTO dc_trade.discoveries SELECT cid,tile FROM dc_trade.templates WHERE tile=ANY(selection)
    ON CONFLICT DO NOTHING;
  ELSE
   DELETE FROM dc_trade.discoveries WHERE campaign=cid AND tile=ANY(selection);
   DELETE FROM dc_trade.ballots b USING dc_trade.shops s,public.game_sessions g
    WHERE b.shop=s.id AND s.game=g.id AND g.campaign_id=cid AND
    dc_trade.tile_for(s.doc->'items'->b.item->'spec'->>'name',s.doc->'items'->b.item->>'tile')=ANY(selection);
  END IF;
  PERFORM dc_trade.touch_book(cid);
 END IF;
 RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('tile',t.tile,'group',t.article->'group',
  'spec',t.article->'spec','price',t.article->'price',
  'special',coalesce(t.article->>'level'='5' OR t.article->'spec' ? 'magic'
   OR (t.article#>>'{spec,name}') ~ '[+][1-5]$',false)) ||
  CASE WHEN boss THEN jsonb_build_object('shown',d.tile IS NOT NULL,'score',coalesce(r.rating,t.rating))
   ELSE '{}'::jsonb END ORDER BY t.tile),'[]'::jsonb)
 FROM dc_trade.templates t LEFT JOIN dc_trade.discoveries d ON d.campaign=cid AND d.tile=t.tile
 LEFT JOIN dc_trade.ratings r ON boss AND r.campaign=cid AND r.ref='gear:'||t.tile
 WHERE boss OR d.tile IS NOT NULL);
END $$;
REVOKE ALL ON FUNCTION public.equipment_book FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.equipment_book TO authenticated;

CREATE FUNCTION dc_trade.offered(cid uuid,e jsonb) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT e IS NOT NULL AND (k IS NULL OR EXISTS(SELECT FROM dc_trade.discoveries WHERE campaign=cid AND tile=k))
 FROM dc_trade.tile_for(e#>>'{spec,name}',e->>'tile') k
$$;
DELETE FROM dc_trade.ballots b USING dc_trade.shops s,public.game_sessions g
 WHERE b.shop=s.id AND s.game=g.id AND NOT dc_trade.offered(g.campaign_id,s.doc->'items'->b.item);
UPDATE dc_trade.shops SET revision=gen_random_uuid();
REVOKE ALL ON FUNCTION dc_trade.offered,dc_trade.seed_book,dc_trade.new_book,dc_trade.tile_for,
 dc_trade.owned_tile,dc_trade.discover_owned,dc_trade.touch_book FROM PUBLIC,anon,authenticated;

-- Conserver les indices réels exclusivement sur le serveur. Le client achète par
-- position dans la liste filtrée et par édition, jamais par position dans le stock réel.
CREATE FUNCTION pg_temp.book_patch(fn regprocedure,anchor text,patch text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE src text:=pg_get_functiondef(fn);
BEGIN
 IF cardinality(string_to_array(src,anchor))<>2 THEN RAISE EXCEPTION 'Version incompatible de %',fn; END IF;
 EXECUTE replace(src,anchor,patch);
END $$;
SELECT pg_temp.book_patch('public.trade_action(uuid,text,jsonb,uuid)',
 $a$IF act='view' THEN
   RETURN jsonb_build_object('doc',CASE WHEN d->>'cached'=s.id::text THEN NULL ELSE s.doc END,$a$,
 $a$IF act='view' THEN
   doc:=s.doc;
   IF NOT master THEN
    doc:=jsonb_set(doc,'{items}',(SELECT coalesce(jsonb_agg(article ORDER BY pos),'[]'::jsonb)
     FROM jsonb_array_elements(s.doc->'items') WITH ORDINALITY a(article,pos)
     WHERE dc_trade.offered(cid,article)));
   END IF;
   RETURN jsonb_build_object('edition',s.edition,'doc',CASE WHEN d->>'cached'=s.edition::text THEN NULL ELSE doc END,$a$);
SELECT pg_temp.book_patch('public.trade_action(uuid,text,jsonb,uuid)',
 $a$'stocks',ARRAY(SELECT value->'stock' FROM jsonb_array_elements(s.doc->'items'))$a$,
 $a$'stocks',ARRAY(SELECT value->'stock' FROM jsonb_array_elements(doc->'items'))$a$);
SELECT pg_temp.book_patch('public.trade_action(uuid,text,jsonb,uuid)',
 $a$WHERE v.shop=s.id AND v.voters=roster$a$,
 $a$WHERE v.shop=s.id AND v.voters=roster AND dc_trade.offered(cid,s.doc->'items'->v.item)$a$);
SELECT pg_temp.book_patch('public.trade_action(uuid,text,jsonb,uuid)',
 $a$sku:=(d->>'sku')::int;$a$,
 $a$IF d->>'edition' IS DISTINCT FROM s.edition::text OR coalesce((d->>'sku')::int,-1)<0
    THEN RAISE EXCEPTION 'Offre modifiée, actualisez la boutique'; END IF;
    SELECT pos-1 INTO sku FROM jsonb_array_elements(s.doc->'items') WITH ORDINALITY a(article,pos)
     WHERE dc_trade.offered(cid,article) ORDER BY pos OFFSET (d->>'sku')::int LIMIT 1;
    IF sku IS NULL THEN RAISE EXCEPTION 'Article indisponible'; END IF;$a$);
SELECT pg_temp.book_patch('public.trade_action(uuid,text,jsonb,uuid)',
 $a$e:=s.doc->'items'->sku; spec:=e->'spec';$a$,
 $a$e:=s.doc->'items'->sku;
   IF NOT dc_trade.offered(cid,e) THEN RAISE EXCEPTION 'Article indisponible'; END IF;
   spec:=e->'spec';$a$);
-- Les images des achats antérieurs restent accessibles avec leur fiche autorisée.
SELECT pg_temp.book_patch('public.inventory_action(uuid,text,jsonb)',
 $a$'items',ARRAY(SELECT to_jsonb(x) FROM public.character_inventory x$a$,
 $a$'items',ARRAY(SELECT to_jsonb(x)||jsonb_build_object('art',dc_trade.owned_tile(x)) FROM public.character_inventory x$a$);
SELECT pg_temp.book_patch('public.company_profiles(uuid,uuid,boolean)',
 $a$'slot',g.slot,'name',i.name$a$,
 $a$'slot',g.slot,'name',i.name,'art',dc_trade.owned_tile(i)$a$);
SELECT pg_temp.book_patch('public.trade_action(uuid,text,jsonb,uuid)',
 $a$'spec',to_jsonb(x),'price',dc_trade.price(s,x)$a$,
 $a$'spec',to_jsonb(x)||jsonb_build_object('art',dc_trade.owned_tile(x)),'price',dc_trade.price(s,x)$a$);
-- Même droit de lecture que la fiche. Pas de service de recherche par nom libre.
CREATE FUNCTION public.equipment_bag(hero uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(jsonb_agg(to_jsonb(i)||jsonb_build_object('art',dc_trade.owned_tile(i))),'[]')
 FROM public.character_inventory i WHERE i.character_id=hero AND public.can_read_character(hero)
$$;
REVOKE ALL ON FUNCTION public.equipment_bag FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.equipment_bag TO authenticated;
COMMIT;
