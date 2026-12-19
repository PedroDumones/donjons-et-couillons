-- Production après validation. Aucun changement du marchand de création.
BEGIN;
SET LOCAL search_path='';
CREATE SCHEMA dc_trade;
REVOKE ALL ON SCHEMA dc_trade FROM PUBLIC,anon,authenticated;
CREATE TABLE dc_trade.merchants(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), campaign uuid NOT NULL REFERENCES public.campaigns ON DELETE CASCADE,
 revision uuid NOT NULL DEFAULT gen_random_uuid(), doc jsonb NOT NULL);
CREATE TABLE dc_trade.shops(
 game uuid PRIMARY KEY REFERENCES public.game_sessions ON DELETE CASCADE,
 id uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(), merchant uuid REFERENCES dc_trade.merchants ON DELETE CASCADE,
 doc jsonb NOT NULL, revision uuid NOT NULL DEFAULT gen_random_uuid());
CREATE TABLE dc_trade.ballots(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), shop uuid REFERENCES dc_trade.shops(id) ON DELETE CASCADE,
 buyer uuid REFERENCES public.characters ON DELETE CASCADE, item int NOT NULL, quantity int NOT NULL,
 price int NOT NULL, voters uuid[] NOT NULL, yes uuid[] NOT NULL, UNIQUE(shop,buyer));
CREATE TABLE dc_trade.offers(
 shop uuid REFERENCES dc_trade.shops(id) ON DELETE CASCADE,
 item uuid REFERENCES public.character_inventory ON DELETE CASCADE, price int, snapshot jsonb NOT NULL, PRIMARY KEY(shop,item));
CREATE TABLE dc_trade.origin(
 item uuid PRIMARY KEY REFERENCES public.character_inventory ON DELETE CASCADE, spec jsonb NOT NULL);
CREATE TABLE dc_trade.receipts(actor uuid, id uuid, PRIMARY KEY(actor,id));
CREATE TABLE dc_trade.used(hero uuid PRIMARY KEY REFERENCES public.characters ON DELETE CASCADE);
CREATE TABLE dc_trade.audit(campaign uuid REFERENCES public.campaigns ON DELETE CASCADE,
 happened timestamptz NOT NULL DEFAULT clock_timestamp(), detail jsonb NOT NULL);
DO $$
DECLARE t text; src text; anchor text:='IF p_action=''group'' THEN';
BEGIN
 FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='dc_trade' LOOP
   EXECUTE format('ALTER TABLE dc_trade.%I ENABLE ROW LEVEL SECURITY',t);
 END LOOP;
 -- Même reçu et même verrou que le repos, même quand toutes les jauges sont pleines.
 SELECT pg_get_functiondef(oid) INTO STRICT src FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname='vital_action';
 IF strpos(src,anchor)=0 OR strpos(src,'IF NOT FOUND THEN RETURN; END IF;')=0 OR strpos(src,anchor)<strpos(src,'IF NOT FOUND THEN RETURN; END IF;') THEN
   RAISE EXCEPTION 'Version de vital_action inattendue';
 END IF;
 EXECUTE overlay(src placing anchor||' DELETE FROM dc_trade.used WHERE hero IN
 (SELECT id FROM public.characters WHERE campaign_id=p_campaign); ' from strpos(src,anchor) for length(anchor));
END $$;

CREATE FUNCTION dc_trade.present(g uuid) RETURNS SETOF public.characters LANGUAGE sql AS $$
 SELECT c.* FROM public.session_participants p JOIN public.characters c ON c.id=p.character_id AND c.user_id=p.user_id
 JOIN public.game_sessions s ON s.id=p.session_id AND s.campaign_id=c.campaign_id
 JOIN public.campaign_members m ON m.campaign_id=c.campaign_id AND m.user_id=c.user_id
 JOIN public.profiles u ON u.id=c.user_id AND u.role='player'
 WHERE p.session_id=g AND s.ended_at IS NULL AND c.status='active'
 AND (p.last_left_at IS NULL OR p.last_left_at<p.last_joined_at)
 AND EXISTS(SELECT FROM public.table_presence t WHERE t.session_id=g AND t.user_id=c.user_id
 AND t.seen_at>=clock_timestamp()-interval '20 seconds')
$$;

CREATE FUNCTION dc_trade.cleanup() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE g uuid; roster uuid[];
BEGIN
 IF TG_TABLE_NAME='game_sessions' THEN
   DELETE FROM dc_trade.shops WHERE game=NEW.id;
 ELSE
   g:=coalesce(NEW.session_id,OLD.session_id);
   IF EXISTS(SELECT FROM dc_trade.shops s JOIN dc_trade.ballots b ON b.shop=s.id WHERE s.game=g) THEN
     roster:=ARRAY(SELECT id FROM dc_trade.present(g) ORDER BY id);
     DELETE FROM dc_trade.ballots b USING dc_trade.shops s WHERE s.game=g AND b.shop=s.id AND b.voters<>roster;
     IF FOUND THEN UPDATE dc_trade.shops SET revision=gen_random_uuid() WHERE game=g; END IF;
   END IF;
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER trade_end AFTER UPDATE OF ended_at ON public.game_sessions FOR EACH ROW WHEN(NEW.ended_at IS NOT NULL) EXECUTE FUNCTION dc_trade.cleanup();
CREATE TRIGGER trade_leave AFTER INSERT OR UPDATE OR DELETE ON public.session_participants FOR EACH ROW EXECUTE FUNCTION dc_trade.cleanup();
CREATE TRIGGER trade_presence AFTER INSERT OR DELETE ON public.table_presence FOR EACH ROW EXECUTE FUNCTION dc_trade.cleanup();

CREATE FUNCTION dc_trade.steal(g uuid,c public.characters,target text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE victim public.characters; sk public.character_skills; modif int; die int; threshold int; won boolean;
 loot jsonb; growth jsonb; result jsonb; amount int:=0; available int; formula text;
 thief text:=concat_ws(' ',c.first_name,c.last_name); label text:='le trésor commun'; notice text;
BEGIN
 IF target IS DISTINCT FROM 'chest' THEN
   SELECT * INTO STRICT victim FROM dc_trade.present(g) v WHERE v.id<>c.id AND md5(g::text||v.id::text)=target;
   label:=concat_ws(' ',victim.first_name,victim.last_name);
   SELECT gold INTO STRICT available FROM public.characters WHERE id=victim.id FOR UPDATE;
 ELSE
   SELECT balance INTO available FROM public.campaign_funds WHERE campaign=c.campaign_id FOR UPDATE;
 END IF;
 INSERT INTO dc_trade.used VALUES(c.id) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RAISE EXCEPTION 'Tentative déjà utilisée'; END IF;
 SELECT * INTO STRICT sk FROM public.character_skills WHERE character_id=c.id AND skill_key='pickpocketing' FOR UPDATE;
 SELECT (payload->>'amount')::int INTO modif FROM public.session_events WHERE session_id=g AND hero=c.id AND kind='modifier' ORDER BY id DESC LIMIT 1;
 modif:=coalesce(modif,0);
 formula:=CASE WHEN sk.value>=90 THEN '5D10' WHEN sk.value>=80 THEN '3D10' WHEN sk.value>=60 THEN '2D10' WHEN sk.value>=40 THEN '1D10' ELSE '1D6' END;
 die:=1+floor(random()*100)::int;
 -- Même seuil temporaire et même suspension de progression que table_action_base46.
 threshold:=sk.value+modif;
 IF (dc_forms.live(c.id)).fight IS NOT NULL THEN
   threshold:=10+modif;
 ELSE
   growth:=public.advance_hero(c.id,sk.skill_key,false)||jsonb_build_object('id',c.id,'name',thief);
 END IF;
 won:=public.d100_success(die,threshold);
 IF won THEN
   loot:=public.damage_dice(formula,true,die);
   amount:=least(coalesce(available,0),(loot->>'total')::int);
   IF amount>0 THEN
     IF victim.id IS NULL THEN UPDATE public.campaign_funds SET balance=balance-amount WHERE campaign=c.campaign_id;
     ELSE UPDATE public.characters SET gold=gold-amount WHERE id=victim.id; END IF;
     UPDATE public.characters SET gold=gold+amount WHERE id=c.id;
   END IF;
 ELSE
   notice:=thief||' a été surpris en train de '||CASE WHEN victim.id IS NULL THEN 'dérober des pièces dans le trésor commun' ELSE 'fouiller dans la bourse de '||label END||' !';
   INSERT INTO public.session_events(session_id,actor,hero,kind,payload) VALUES(g,c.user_id,c.id,'commerce',jsonb_build_object('text',notice));
 END IF;
 result:=jsonb_build_object('name',thief,'target',label,'skill',sk.skill_name,'success',won,'die',die,'threshold',threshold,
   'formula',coalesce(loot->>'formula',formula),'dice',loot->'dice','amount',amount,'criticalFailure',NOT won AND die>=96);
 INSERT INTO dc_trade.audit(campaign,detail) VALUES(c.campaign_id,result||jsonb_build_object('hero',c.id,'victim',victim.id,'session',g));
 INSERT INTO public.session_events(session_id,actor,recipient,hero,kind,payload) VALUES
 (g,c.user_id,c.user_id,c.id,'theft',result);
 IF growth IS NOT NULL THEN
   INSERT INTO public.session_events(session_id,actor,recipient,hero,kind,payload) VALUES(g,c.user_id,c.user_id,c.id,'progress',growth);
 END IF;
 IF modif<>0 THEN
   INSERT INTO public.session_events(session_id,actor,recipient,hero,kind,payload)
   VALUES(g,c.user_id,c.user_id,c.id,'modifier',jsonb_build_object('id',c.id,'name',thief,'amount',0,'consumed',true));
 END IF;
 RETURN result;
END $$;

-- Les objets sans provenance vérifiable passent par un devis individuel.
CREATE FUNCTION dc_trade.price(s dc_trade.shops,i public.character_inventory) RETURNS int LANGUAGE sql AS $$
 SELECT coalesce(
  (SELECT price FROM dc_trade.offers WHERE shop=s.id AND item=i.id AND snapshot=to_jsonb(i)),
  (SELECT (e->>'back')::int FROM dc_trade.origin o CROSS JOIN jsonb_array_elements(s.doc->'items') e
   WHERE o.item=i.id AND o.spec=e->'spec' AND to_jsonb(i) @> o.spec LIMIT 1))
$$;
CREATE FUNCTION public.trade_action(cid uuid,act text DEFAULT 'library',d jsonb DEFAULT '{}',g uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 u uuid:=auth.uid(); master boolean:=coalesce(public.is_mj() AND public.owns_campaign(cid),false);
 request uuid; mid uuid; m dc_trade.merchants; s dc_trade.shops; c public.characters; i public.character_inventory;
 b dc_trade.ballots; roster uuid[]; common boolean:=false; selling boolean:=false;
 doc jsonb; e jsonb; spec jsonb; sku int; qty int; unit int; cost int; stock int; label text; new_item uuid;
 writing boolean:=act NOT IN ('library','pulse','view','audit','pocket');
BEGIN
 IF u IS NULL OR act IS NULL OR NOT(master OR (NOT public.is_mj() AND coalesce(public.is_campaign_member(cid),false)))
 THEN RAISE EXCEPTION 'Accès interdit'; END IF;
 IF writing THEN
   PERFORM FROM public.campaigns WHERE id=cid FOR UPDATE;
   request:=(d->>'request')::uuid;
   INSERT INTO dc_trade.receipts VALUES(u,request) ON CONFLICT DO NOTHING;
   IF NOT FOUND THEN RETURN jsonb_build_object('message','Commande déjà reçue'); END IF;
 END IF;
 IF master AND act='audit' THEN
   RETURN coalesce((SELECT jsonb_agg(detail||jsonb_build_object('date',happened) ORDER BY happened DESC)
      FROM dc_trade.audit WHERE campaign=cid),'[]');
 END IF;
 IF master AND act='library' THEN
   RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'revision',revision,'doc',mer.doc) ORDER BY mer.doc->>'name')
      FROM dc_trade.merchants mer WHERE campaign=cid),'[]');
 END IF;
 IF master AND act IN ('save','remove','open') THEN
   mid:=(d->>'id')::uuid;
   IF mid IS NOT NULL THEN
     SELECT * INTO STRICT m FROM dc_trade.merchants WHERE campaign=cid AND id=mid AND revision=(d->>'revision')::uuid;
   END IF;
   IF act='remove' THEN
     IF EXISTS(SELECT FROM dc_trade.shops WHERE merchant=mid) THEN RAISE EXCEPTION 'Fermez la boutique'; END IF;
     DELETE FROM dc_trade.merchants WHERE id=mid;
     RETURN '{}';
   ELSIF act='save' THEN
     doc:=d->'doc';
     IF coalesce(length(trim(doc->>'name')),0) NOT BETWEEN 1 AND 100 OR octet_length(doc::text)>900000
       OR jsonb_typeof(doc->'items') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Fiche invalide'; END IF;
     FOR e IN SELECT value FROM jsonb_array_elements(doc->'items') LOOP
       spec:=e->'spec';
       IF coalesce((e->>'price')::int,0)<1 OR coalesce((e->>'back')::int,0)<1 OR (e->>'stock')::int<0
         OR coalesce(length(trim(spec->>'name')),0) NOT BETWEEN 1 AND 120 OR length(spec->>'description')>2000
         OR coalesce(spec->>'category','') NOT IN ('weapon','armor','shield','accessory','potion','misc')
         OR (spec->>'category'='weapon' AND (coalesce((spec->>'hands')::int,0) NOT IN (1,2) OR spec->>'damage_formula' IS NULL))
         OR (spec->>'category' IN ('misc','potion') AND ((spec->>'damage_reduction')::int<>0 OR (spec->>'dodge_bonus')::int<>0))
         OR (spec->>'damage_reduction')::int NOT BETWEEN 0 AND 100000 OR (spec->>'dodge_bonus')::int NOT BETWEEN 0 AND 100000
         THEN RAISE EXCEPTION 'Article invalide'; END IF;
       IF jsonb_typeof(spec) IS DISTINCT FROM 'object'
         OR coalesce((spec->>'hands')::int,-1)<>(CASE spec->>'category' WHEN 'shield' THEN 1 WHEN 'weapon' THEN (spec->>'hands')::int ELSE 0 END)
         OR (spec->>'category'<>'weapon' AND (spec->>'damage_formula' IS NOT NULL OR (spec->>'is_bow')::boolean))
         OR (spec->>'category'<>'potion' AND spec->>'healing_formula' IS NOT NULL)
         OR (spec->>'is_bow')::boolean IS NULL OR spec->>'description' IS NULL
         OR spec->>'damage_reduction' IS NULL OR spec->>'dodge_bonus' IS NULL THEN RAISE EXCEPTION 'Caractéristiques invalides'; END IF;
       IF spec->>'damage_formula' IS NOT NULL THEN PERFORM public.damage_dice(spec->>'damage_formula',false); END IF;
       IF spec->>'healing_formula' IS NOT NULL THEN PERFORM public.damage_dice(spec->>'healing_formula',false); END IF;
     END LOOP;
     IF mid IS NULL THEN INSERT INTO dc_trade.merchants(campaign,doc) VALUES(cid,doc) RETURNING id INTO mid;
     ELSE UPDATE dc_trade.merchants SET doc=d->'doc',revision=gen_random_uuid() WHERE id=mid; END IF;
     RETURN jsonb_build_object('id',mid);
   END IF;
 END IF;
 IF writing THEN PERFORM FROM public.game_sessions WHERE id=g AND campaign_id=cid AND ended_at IS NULL FOR UPDATE;
 ELSE PERFORM FROM public.game_sessions WHERE id=g AND campaign_id=cid AND ended_at IS NULL; END IF;
 IF NOT FOUND THEN RAISE EXCEPTION 'Session fermée'; END IF;
 IF writing THEN
   -- Sérialiser un départ avec le dernier vote ou la résolution d'un vol.
   PERFORM FROM public.session_participants WHERE session_id=g ORDER BY user_id FOR SHARE;
   PERFORM FROM public.table_presence WHERE session_id=g ORDER BY user_id,connection_id FOR SHARE;
 END IF;
 IF NOT master THEN
   SELECT * INTO c FROM dc_trade.present(g) WHERE user_id=u;
   IF NOT FOUND THEN RAISE EXCEPTION 'Présence requise à la table'; END IF;
 END IF;
 SELECT * INTO s FROM dc_trade.shops WHERE game=g;
 IF act='pulse' THEN
   RETURN jsonb_build_object('shop',s.id,'revision',s.revision,'gold',c.gold,'balance',coalesce((SELECT balance FROM public.campaign_funds WHERE campaign=cid),0));
 END IF;
 IF NOT master AND act='pocket' THEN
   RETURN jsonb_build_object('value',(SELECT value FROM public.character_skills WHERE character_id=c.id AND skill_key='pickpocketing'),
    'available',NOT EXISTS(SELECT FROM dc_trade.used WHERE hero=c.id),
    'targets',ARRAY(SELECT jsonb_build_object('id',md5(g::text||v.id::text),'name',concat_ws(' ',v.first_name,v.last_name)) FROM dc_trade.present(g) v WHERE v.id<>c.id));
 END IF;
 IF NOT master AND act='steal' THEN RETURN dc_trade.steal(g,c,d->>'target'); END IF;
 IF master AND act='open' AND m.id IS NOT NULL THEN
   IF s.id IS NOT NULL THEN RAISE EXCEPTION 'Une boutique est ouverte'; END IF;
   INSERT INTO dc_trade.shops(game,merchant,doc) VALUES(g,m.id,m.doc);
   RETURN '{}';
 END IF;
 IF s.id IS NULL OR s.id IS DISTINCT FROM (d->>'shop')::uuid THEN RAISE EXCEPTION 'Boutique fermée ou remplacée'; END IF;
 IF master AND act='close' THEN DELETE FROM dc_trade.shops WHERE game=g; RETURN '{}'; END IF;
 roster:=ARRAY(SELECT id FROM dc_trade.present(g) ORDER BY id);
 IF act='view' THEN
   RETURN jsonb_build_object('doc',CASE WHEN d->>'cached'=s.id::text THEN NULL ELSE s.doc END,
    'stocks',ARRAY(SELECT value->'stock' FROM jsonb_array_elements(s.doc->'items')),'gold',c.gold,'balance',coalesce((SELECT balance FROM public.campaign_funds WHERE campaign=cid),0),
    'votes',ARRAY(SELECT jsonb_build_object('id',v.id,'buyer',concat_ws(' ',h.first_name,h.last_name),'quantity',v.quantity,
      'item',s.doc->'items'->v.item->'spec'->>'name','price',v.price,'accepted',cardinality(v.yes),'total',cardinality(v.voters),
      'canVote',c.id=ANY(v.voters) AND NOT c.id=ANY(v.yes))
      FROM dc_trade.ballots v JOIN public.characters h ON h.id=v.buyer WHERE v.shop=s.id AND v.voters=roster),
    'offers',ARRAY(SELECT jsonb_build_object('id',x.id,'name',concat_ws(' ',h.first_name,h.last_name),'spec',o.snapshot)
      FROM dc_trade.offers o JOIN public.character_inventory x ON x.id=o.item JOIN public.characters h ON h.id=x.character_id
      WHERE master AND o.shop=s.id AND o.price IS NULL AND o.snapshot=to_jsonb(x)),
    'bag',ARRAY(SELECT jsonb_build_object('id',x.id,'spec',to_jsonb(x),'price',dc_trade.price(s,x),
      'asked',EXISTS(SELECT FROM dc_trade.offers o WHERE o.shop=s.id AND o.item=x.id AND o.snapshot=to_jsonb(x)))
      FROM public.character_inventory x WHERE x.character_id=c.id AND NOT EXISTS(SELECT FROM public.character_equipment WHERE inventory_id=x.id)));
 END IF;
 IF NOT writing THEN RAISE EXCEPTION 'Opération non autorisée'; END IF;
 UPDATE dc_trade.shops SET revision=gen_random_uuid() WHERE game=g;
 IF master THEN
   IF act<>'quote' OR coalesce((d->>'price')::int,0)<1 THEN RAISE EXCEPTION 'Devis invalide'; END IF;
   UPDATE dc_trade.offers o SET price=(d->>'price')::int FROM public.character_inventory x
     WHERE o.shop=s.id AND o.item=(d->>'item')::uuid AND o.price IS NULL AND x.id=o.item AND o.snapshot=to_jsonb(x);
   IF NOT FOUND THEN RAISE EXCEPTION 'Demande périmée'; END IF;
   RETURN '{}';
 END IF;
 DELETE FROM dc_trade.ballots WHERE shop=s.id AND voters<>roster;
 IF act IN ('sell','ask') THEN
   SELECT * INTO STRICT i FROM public.character_inventory WHERE character_id=c.id AND id=(d->>'item')::uuid FOR UPDATE;
   IF EXISTS(SELECT FROM public.character_equipment WHERE inventory_id=i.id) OR EXISTS(SELECT FROM public.bag_requests WHERE bag_requests.item=i.id)
      OR (dc_forms.live(c.id)).fight IS NOT NULL THEN RAISE EXCEPTION 'Objet indisponible'; END IF;
   PERFORM public.bag_guard(i);
   unit:=dc_trade.price(s,i);
   IF act='ask' AND unit IS NULL THEN
     INSERT INTO dc_trade.offers VALUES(s.id,i.id,NULL,to_jsonb(i)) ON CONFLICT(shop,item) DO UPDATE SET snapshot=excluded.snapshot,price=NULL;
     RETURN '{}';
   END IF;
   IF act<>'sell' OR unit IS NULL OR unit IS DISTINCT FROM (d->>'unit')::int THEN RAISE EXCEPTION 'Prix de rachat à confirmer'; END IF;
   selling:=true; qty:=(d->>'qty')::int;
   IF coalesce(qty,0)<1 OR qty>i.quantity THEN RAISE EXCEPTION 'Quantité indisponible'; END IF;
   cost:=qty*unit;
   IF qty=i.quantity THEN DELETE FROM public.character_inventory WHERE id=i.id;
   ELSE UPDATE public.character_inventory SET quantity=quantity-qty WHERE id=i.id; END IF;
   UPDATE public.characters SET gold=gold+cost WHERE id=c.id;
 ELSE
   IF act IN ('yes','no') THEN
     SELECT * INTO b FROM dc_trade.ballots WHERE shop=s.id AND id=(d->>'vote')::uuid;
     IF NOT FOUND THEN RETURN jsonb_build_object('message','Vote expiré'); END IF;
     IF NOT c.id=ANY(b.voters) OR c.id=ANY(b.yes) THEN RAISE EXCEPTION 'Vote interdit'; END IF;
     IF act='no' THEN DELETE FROM dc_trade.ballots WHERE id=b.id; RETURN jsonb_build_object('message','Achat refusé'); END IF;
     b.yes:=array_append(b.yes,c.id);
     IF cardinality(b.yes)<cardinality(roster) THEN UPDATE dc_trade.ballots SET yes=b.yes WHERE id=b.id; RETURN '{}'; END IF;
     DELETE FROM dc_trade.ballots WHERE id=b.id;
     SELECT * INTO STRICT c FROM dc_trade.present(g) WHERE id=b.buyer;
     sku:=b.item; qty:=b.quantity; common:=true;
   ELSIF act IN ('buy','fund') THEN
     sku:=(d->>'sku')::int; qty:=(d->>'qty')::int; common:=act='fund';
   ELSE RAISE EXCEPTION 'Opération inconnue'; END IF;
   e:=s.doc->'items'->sku; spec:=e->'spec'; unit:=(e->>'price')::int; stock:=(e->>'stock')::int;
   IF sku<0 OR unit IS NULL OR coalesce(qty,0)<1 THEN RAISE EXCEPTION 'Commande incorrecte'; END IF;
   cost:=qty*unit;
   IF qty>stock OR (common AND cost>coalesce((SELECT balance FROM public.campaign_funds WHERE campaign=cid),0))
     OR (b.id IS NOT NULL AND cost<>b.price) THEN RETURN jsonb_build_object('message','Achat annulé · stock ou trésor insuffisant'); END IF;
   IF common AND b.id IS NULL AND cardinality(roster)>1 THEN
     INSERT INTO dc_trade.ballots(shop,buyer,item,quantity,price,voters,yes) VALUES(s.id,c.id,sku,qty,cost,roster,ARRAY[c.id]);
     RETURN jsonb_build_object('message','Vote ouvert');
   END IF;
   IF common THEN UPDATE public.campaign_funds SET balance=balance-cost WHERE campaign=cid AND balance>=cost;
   ELSE UPDATE public.characters SET gold=gold-cost WHERE id=c.id AND gold>=cost; END IF;
   IF NOT FOUND THEN RAISE EXCEPTION 'Solde insuffisant'; END IF;
   IF stock IS NOT NULL THEN UPDATE dc_trade.shops SET doc=jsonb_set(s.doc,ARRAY['items',sku::text,'stock'],to_jsonb(stock-qty)) WHERE game=g; END IF;
   SELECT * INTO i FROM jsonb_populate_record(NULL::public.character_inventory,spec);
   INSERT INTO public.character_inventory(character_id,name,category,quantity,description,hands,is_bow,damage_formula,healing_formula,damage_reduction,dodge_bonus,source)
    VALUES(c.id,i.name,i.category,qty,i.description,i.hands,i.is_bow,i.damage_formula,i.healing_formula,i.damage_reduction,i.dodge_bonus,'custom') RETURNING id INTO new_item;
   INSERT INTO dc_trade.origin VALUES(new_item,spec);
 END IF;
 INSERT INTO public.bag_versions(hero) VALUES(c.id) ON CONFLICT(hero) DO UPDATE SET revision=gen_random_uuid();
 label:=concat_ws(' ',c.first_name,c.last_name)||CASE WHEN selling THEN ' vend ' ELSE ' achète ' END||qty||' × '||i.name||' pour '||cost||' PO'||CASE WHEN common THEN ' avec le trésor commun' ELSE '' END||'.';
 INSERT INTO public.campaign_ledger(campaign,actor,request,sender,shared,label,amount) VALUES(cid,u,gen_random_uuid(),c.user_id,common,label,cost);
 INSERT INTO public.session_events(session_id,actor,hero,kind,payload) VALUES(g,c.user_id,c.id,'commerce',jsonb_build_object('text',label));
 RETURN jsonb_build_object('message',label);
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA dc_trade FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.trade_action(uuid,text,jsonb,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.trade_action(uuid,text,jsonb,uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
