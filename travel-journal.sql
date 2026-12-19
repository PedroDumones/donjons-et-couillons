-- Installation unique. Aucun carnet prérempli.
BEGIN;
CREATE TABLE public.travel_notes (
  hero uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  id uuid NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  pinned boolean NOT NULL DEFAULT false,
  revision bigint NOT NULL DEFAULT 1,
  modified timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (hero,owner_id,id)
);
ALTER TABLE public.travel_notes ENABLE ROW LEVEL SECURITY;
-- La même condition s'applique aux écritures (WITH CHECK implicite).
CREATE POLICY travel_owner ON public.travel_notes FOR ALL TO authenticated USING (
  owner_id = (SELECT auth.uid()) AND NOT (SELECT public.is_mj())
  AND EXISTS (SELECT FROM public.characters c WHERE c.id=hero AND c.user_id=auth.uid()
    AND c.status='active' AND public.is_campaign_member(c.campaign_id))
);
REVOKE ALL ON public.travel_notes FROM PUBLIC,anon,authenticated;
GRANT SELECT,DELETE,INSERT(hero,id,title,body,pinned),UPDATE(title,body,pinned)
  ON public.travel_notes TO authenticated;

CREATE FUNCTION public.travel_stamp() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  NEW.revision := OLD.revision+1;
  NEW.modified := clock_timestamp();
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.travel_stamp() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER travel_modified BEFORE UPDATE ON public.travel_notes
  FOR EACH ROW EXECUTE FUNCTION public.travel_stamp();

-- L'appelant reste soumis aux droits de colonnes et à la RLS.
CREATE FUNCTION public.travel_journal(p_hero uuid,p_action text DEFAULT 'list',
 p_id uuid DEFAULT NULL,p_revision bigint DEFAULT 0,p_title text DEFAULT '',
 p_body text DEFAULT '',p_pinned boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE n public.travel_notes;
BEGIN
  IF NOT EXISTS (SELECT FROM public.characters c WHERE c.id=p_hero AND c.user_id=auth.uid()
    AND c.status='active' AND public.is_campaign_member(c.campaign_id) AND NOT public.is_mj())
  THEN RAISE insufficient_privilege; END IF;
  IF p_action='list' THEN
    RETURN (SELECT coalesce(jsonb_agg(to_jsonb(t) - 'owner_id' - 'hero' ORDER BY pinned DESC,modified DESC,id),'[]')
            FROM public.travel_notes t WHERE hero=p_hero);
  ELSIF p_action='delete' THEN
    DELETE FROM public.travel_notes WHERE hero=p_hero AND id=p_id AND revision=p_revision;
    IF NOT FOUND AND EXISTS(SELECT FROM public.travel_notes WHERE hero=p_hero AND id=p_id)
    THEN RETURN '{"conflict":true}'; END IF;
    RETURN '{"deleted":true}';
  ELSIF p_action<>'save' OR p_action IS NULL THEN RAISE EXCEPTION 'Action inconnue';
  END IF;
  IF p_revision=0 THEN
    INSERT INTO public.travel_notes(hero,id,title,body,pinned)
    VALUES(p_hero,p_id,p_title,p_body,p_pinned) ON CONFLICT DO NOTHING RETURNING * INTO n;
  ELSE
    UPDATE public.travel_notes SET title=p_title,body=p_body,pinned=p_pinned
      WHERE hero=p_hero AND id=p_id AND revision=p_revision RETURNING * INTO n;
  END IF;
  IF NOT FOUND THEN
    -- Réponse perdue après écriture ou autre onglet.
    SELECT * INTO n FROM public.travel_notes WHERE hero=p_hero AND id=p_id
      AND title=p_title AND body=p_body AND pinned=p_pinned;
    IF NOT FOUND THEN RETURN '{"conflict":true}'; END IF;
  END IF;
  RETURN jsonb_build_object('revision',n.revision,'modified',n.modified);
END $$;
REVOKE ALL ON FUNCTION public.travel_journal(uuid,text,uuid,bigint,text,text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.travel_journal(uuid,text,uuid,bigint,text,text,boolean) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
