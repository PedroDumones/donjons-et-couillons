-- Installer après modules, Nature, Aurore, Mains sales, barde et pression64.
-- Supabase Realtime doit être disponible. Les fonctions métier et leurs droits restent intacts.
-- À sauvegarder avant réinstallation : public.portal_summary65(uuid),
-- public.portal_notify65(), public.portal_editions et les triggers portal_notify65 ci-dessous.
-- Aucune modification des RPC métier. RLS de la table de signal uniquement.
BEGIN;
CREATE TABLE IF NOT EXISTS public.portal_editions (
 campaign uuid NOT NULL REFERENCES public.campaigns ON DELETE CASCADE,
 private boolean NOT NULL,
 edition uuid NOT NULL DEFAULT gen_random_uuid(),
 PRIMARY KEY(campaign,private)
);
ALTER TABLE public.portal_editions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.portal_editions FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.portal_editions TO authenticated;
DROP POLICY IF EXISTS portal_read ON public.portal_editions;
CREATE POLICY portal_read ON public.portal_editions FOR SELECT TO authenticated USING (
 (public.is_mj() AND public.owns_campaign(campaign)) OR
 (NOT private AND public.is_campaign_member(campaign))
);
DO $$ BEGIN
 IF EXISTS(SELECT FROM pg_publication WHERE pubname='supabase_realtime' AND NOT puballtables)
 AND NOT EXISTS(SELECT FROM pg_publication_tables WHERE pubname='supabase_realtime'
 AND schemaname='public' AND tablename='portal_editions') THEN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.portal_editions;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION public.portal_notify65() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE cid uuid; k uuid; personal boolean:=TG_TABLE_NAME<>'game_sessions';
BEGIN
 IF TG_OP='DELETE' THEN EXECUTE format('SELECT ($1).%I',TG_ARGV[0]) INTO k USING OLD;
 ELSE EXECUTE format('SELECT ($1).%I',TG_ARGV[0]) INTO k USING NEW; END IF;
 CASE TG_ARGV[1]
 WHEN 'hero' THEN SELECT campaign_id INTO cid FROM public.characters WHERE id=k;
 WHEN 'fight' THEN SELECT g.campaign_id INTO cid FROM public.combats f JOIN public.game_sessions g ON g.id=f.session_id WHERE f.id=k;
 WHEN 'game' THEN SELECT campaign_id INTO cid FROM public.game_sessions WHERE id=k;
 WHEN 'spell' THEN SELECT g.campaign_id INTO cid FROM public.magic_orders o JOIN public.game_sessions g ON g.id=o.game WHERE o.id=k;
 ELSE cid:=k;
 END CASE;
 IF cid IS NULL OR NOT EXISTS(SELECT FROM public.campaigns WHERE id=cid) THEN RETURN NULL; END IF;
 INSERT INTO public.portal_editions(campaign,private) VALUES(cid,personal)
 ON CONFLICT(campaign,private) DO UPDATE SET edition=excluded.edition;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.portal_notify65() FROM PUBLIC,anon,authenticated;
-- Ne transmettre ni le contenu ni les identifiants des demandes.
DO $$
DECLARE t record;
BEGIN
 FOR t IN SELECT * FROM (VALUES
 ('public.game_sessions','campaign_id','direct','ended_at'),
 ('public.characters','campaign_id','direct','status'),
 ('public.hero_petitions','hero','hero',NULL),
 ('public.rest_requests','hero','hero','status'),
 ('public.bag_requests','hero','hero',NULL),
 ('public.book_pages','campaign','direct','request_id'),
 ('public.saved_spells','hero','hero','status'),
 ('public.magic_orders','game','game','phase'),
 ('public.spell_effects','spell','spell','applied'),
 ('public.attacks','fight','fight','status'),
 ('public.combats','session_id','game','ended_at'),
 ('dc_nature.requests','hero','hero',NULL),
 ('dc_rogue.requests','hero','hero','phase'),
 ('dc_forms.state','hero','hero','proposal')
 ) x(tbl,keycol,kind,watched) LOOP
 EXECUTE format('DROP TRIGGER IF EXISTS portal_notify65 ON %s',t.tbl::regclass);
 EXECUTE format('CREATE TRIGGER portal_notify65 AFTER INSERT OR DELETE OR UPDATE %s ON %s FOR EACH ROW EXECUTE FUNCTION public.portal_notify65(%L,%L)',
 CASE WHEN t.watched IS NULL THEN '' ELSE 'OF '||quote_ident(t.watched) END,t.tbl::regclass,t.keycol,t.kind);
 END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.portal_summary65(cid uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE boss boolean:=coalesce(public.is_mj() AND public.owns_campaign(cid),false);
BEGIN
 IF auth.uid() IS NULL OR NOT (boss OR coalesce(public.is_campaign_member(cid),false))
 THEN RAISE EXCEPTION 'Accès refusé'; END IF;
 RETURN jsonb_build_object(
 'heroes',ARRAY(SELECT jsonb_build_object('name',btrim(concat_ws(' ',c.first_name,c.last_name)))
 FROM public.characters c JOIN public.campaign_members m ON m.user_id=c.user_id AND m.campaign_id=c.campaign_id
 WHERE c.campaign_id=cid AND c.status='active' ORDER BY c.first_name,c.id),
 'powers',ARRAY(SELECT jsonb_build_object('id',c.id,'name',concat_ws(' ',c.first_name,c.last_name),
 'nature',EXISTS(SELECT FROM dc_nature.druid WHERE hero=c.id),
 'dawn',EXISTS(SELECT FROM dc_dawn.monk WHERE hero=c.id),
 'rogue',EXISTS(SELECT FROM dc_rogue.guild WHERE hero=c.id),
 'bard',jsonb_build_object('rank',CASE WHEN EXISTS(SELECT FROM dc_bard.songbook WHERE hero=c.id) THEN dc_bard.level(c.id) END))
 FROM public.characters c WHERE c.campaign_id=cid AND c.status='active' AND (boss OR c.user_id=auth.uid()) ORDER BY c.id));
END $$;
REVOKE ALL ON FUNCTION public.portal_summary65(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.portal_summary65(uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
