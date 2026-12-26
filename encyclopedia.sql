-- Installation unique. Les pages existantes restent publiques dans leur campagne.
BEGIN;
ALTER TABLE public.book_pages ADD COLUMN revealed boolean NOT NULL DEFAULT true;
ALTER TABLE public.book_pages ALTER COLUMN revealed SET DEFAULT false;
ALTER TABLE public.book_pages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.book_pages, public.book_notices FROM PUBLIC,anon,authenticated;

-- Deux signaux sans données de page. Les travaux privés ne réveillent pas les clients joueurs.
CREATE TABLE public.book_editions(
 campaign uuid REFERENCES public.campaigns ON DELETE CASCADE,
 private boolean NOT NULL,
 edition uuid NOT NULL DEFAULT gen_random_uuid(),
 PRIMARY KEY(campaign,private));
ALTER TABLE public.book_editions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.book_editions FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.book_editions TO authenticated;
CREATE POLICY book_refresh ON public.book_editions FOR SELECT TO authenticated USING (
 CASE WHEN public.is_mj() THEN private AND public.owns_campaign(campaign)
 ELSE NOT private AND public.is_campaign_member(campaign) END);
DO $$ BEGIN
 IF EXISTS(SELECT FROM pg_publication WHERE pubname='supabase_realtime' AND NOT puballtables) THEN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.book_editions;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION public.book_action(p_campaign uuid, p_action text, p_data jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 u uuid:=auth.uid(); master boolean:=coalesce(public.is_mj() AND public.owns_campaign(p_campaign),false);
 d jsonb:=p_data; page public.book_pages; who text; hero_id uuid; msg text; pic bytea; ik uuid; changed int; target boolean;
BEGIN
 IF u IS NULL OR NOT(master OR coalesce(public.is_campaign_member(p_campaign),false)) THEN
   RAISE EXCEPTION 'Campagne inaccessible';
 END IF;
 IF p_action IS NULL THEN RAISE EXCEPTION 'Commande interdite'; END IF;
 IF p_action='visibility' THEN
   IF NOT master THEN RAISE EXCEPTION 'Action réservée au MJ'; END IF;
   IF jsonb_typeof(d->'revealed') IS DISTINCT FROM 'boolean' OR
      ((d?'ids')=(d?'category')) THEN RAISE EXCEPTION 'Sélection invalide'; END IF;
   target:=(d->>'revealed')::boolean;
   UPDATE public.book_pages SET revealed=target
    WHERE campaign=p_campaign AND revealed<>target AND
     (category=d->>'category' OR id IN (SELECT value::uuid FROM jsonb_array_elements_text(d->'ids')));
   GET DIAGNOSTICS changed = ROW_COUNT;
   IF changed>0 THEN
     INSERT INTO public.book_editions(campaign,private) VALUES(p_campaign,true),(p_campaign,false)
      ON CONFLICT(campaign,private) DO UPDATE SET edition=excluded.edition;
   END IF;
   RETURN to_jsonb(changed);
 ELSIF p_action='index' THEN
   RETURN jsonb_build_object('notice',(SELECT detail FROM public.book_notices WHERE campaign=p_campaign AND member=u),
    'pages',ARRAY(SELECT jsonb_build_object('id',id,'title',title,'category',category,'revision',revision,
       'pending',request_id IS NOT NULL) ||
       CASE WHEN master THEN jsonb_build_object('revealed',revealed) ELSE '{}'::jsonb END
       FROM public.book_pages WHERE campaign=p_campaign AND (master OR revealed) ORDER BY title,id));
 ELSIF p_action='reviews' AND master THEN
   RETURN jsonb_build_object('heroes',public.hero_reviews(p_campaign),'spells',public.spell_library(p_campaign),'requests',ARRAY(
    SELECT jsonb_build_object('id',b.id,'title',b.title,'revision',b.revision,'request',b.request_id,
       'name',p.username,'edited',b.edited>b.requested)
    FROM public.book_pages b LEFT JOIN public.profiles p ON p.id=b.requester
    WHERE b.campaign=p_campaign AND b.request_id IS NOT NULL ORDER BY b.requested));
 ELSIF p_action='read' THEN
   SELECT * INTO STRICT page FROM public.book_pages WHERE campaign=p_campaign AND (master OR revealed) AND id=(d->>'id')::uuid;
   RETURN jsonb_build_object('id',page.id,'title',page.title,'category',page.category,'body',page.body,
     'author',page.author,'contributor',page.contributor,'edited',page.edited,'revision',page.revision,
     'image',page.image_key,'picture',CASE WHEN page.image_key IS DISTINCT FROM (d->>'image')::uuid
       THEN replace(encode(page.picture,'base64'),chr(10),'') END);
 END IF;

 IF p_action<>'create' THEN
   SELECT * INTO STRICT page FROM public.book_pages WHERE campaign=p_campaign AND (master OR revealed) AND id=(d->>'id')::uuid FOR UPDATE;
   IF page.revision::text IS DISTINCT FROM d->>'revision' THEN RAISE EXCEPTION 'Page modifiée entre-temps. Copiez votre texte avant de recharger.'; END IF;
 END IF;
 IF p_action IN ('create','edit') THEN
   IF NOT master AND d?'revealed' THEN RAISE EXCEPTION 'Action réservée au MJ'; END IF;
   SELECT username INTO STRICT who FROM public.profiles WHERE id=u;
   pic:=page.picture; ik:=page.image_key;
   IF d?'picture' THEN
     pic:=decode(d->>'picture','base64');
     ik:=CASE WHEN pic IS NOT NULL THEN gen_random_uuid() END;
   END IF;
   IF p_action='create' THEN
     INSERT INTO public.book_pages(campaign,category,title,body,author,contributor,picture,image_key,revealed)
     VALUES(p_campaign,d->>'category',trim(d->>'title'),d->>'body',who,who,pic,ik,
       NOT master OR coalesce((d->>'revealed')::boolean,false)) RETURNING id,revealed INTO page.id,page.revealed;
   ELSE
     UPDATE public.book_pages SET title=trim(d->>'title'),category=d->>'category',body=d->>'body',
       contributor=who,edited=clock_timestamp(),revision=gen_random_uuid(),picture=pic,image_key=ik WHERE id=page.id;
   END IF;
 ELSIF p_action='request' AND NOT master THEN
   IF page.request_id IS NOT NULL THEN RAISE EXCEPTION 'Suppression déjà demandée'; END IF;
   UPDATE public.book_pages SET requester=u,requested=clock_timestamp(),request_id=gen_random_uuid() WHERE id=page.id;
 ELSIF master AND p_action IN ('delete','approve','reject') THEN
   IF p_action<>'delete' AND (page.request_id IS NULL OR page.request_id::text IS DISTINCT FROM d->>'request') THEN
     RAISE EXCEPTION 'Demande périmée';
   END IF;
   IF page.requester IS NOT NULL THEN
     msg:='Encyclopédie · Demande de suppression '||CASE WHEN p_action='reject' THEN 'refusée' ELSE 'acceptée' END;
     SELECT id INTO hero_id FROM public.characters WHERE campaign_id=p_campaign AND user_id=page.requester AND status='active' LIMIT 1;
     IF hero_id IS NOT NULL THEN PERFORM public.hero_notice(hero_id,msg,page.requested);
     ELSE
       INSERT INTO public.book_notices VALUES(p_campaign,page.requester,msg)
       ON CONFLICT(campaign,member) DO UPDATE SET detail=public.book_notices.detail||chr(10)||excluded.detail;
     END IF;
   END IF;
   IF p_action='reject' THEN
     UPDATE public.book_pages SET requester=NULL,requested=NULL,request_id=NULL WHERE id=page.id;
   ELSE DELETE FROM public.book_pages WHERE id=page.id; END IF;
 ELSE RAISE EXCEPTION 'Commande interdite'; END IF;
 INSERT INTO public.book_editions(campaign,private)
   SELECT p_campaign,v FROM (VALUES(true),(false)) AS signals(v) WHERE v OR page.revealed
   ON CONFLICT(campaign,private) DO UPDATE SET edition=excluded.edition;
 RETURN to_jsonb(page.id);
END $function$;
COMMIT;
