-- Couleur personnelle par personnage actif. Le rang du journal reste inchangé.
BEGIN;
SET LOCAL search_path='';
CREATE SCHEMA dc_colors;
REVOKE ALL ON SCHEMA dc_colors FROM PUBLIC,anon,authenticated;
CREATE TABLE dc_colors.choices(
 hero uuid PRIMARY KEY REFERENCES public.characters ON DELETE CASCADE,
 campaign uuid NOT NULL REFERENCES public.campaigns ON DELETE CASCADE,
 shade smallint NOT NULL CHECK(shade BETWEEN 1 AND 10),
 UNIQUE(campaign,shade)
);
ALTER TABLE dc_colors.choices ENABLE ROW LEVEL SECURITY;
LOCK TABLE public.characters IN SHARE ROW EXCLUSIVE MODE;
INSERT INTO dc_colors.choices
 SELECT id,campaign_id,rank FROM (
  SELECT id,campaign_id,row_number() OVER(PARTITION BY campaign_id ORDER BY finalized_at,id) rank
  FROM public.characters WHERE status='active'
 ) c WHERE rank<=10;

-- Réserver la première teinte libre à la finalisation sans limiter la création.
CREATE FUNCTION dc_colors.reserve() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.status='active' THEN
  PERFORM FROM public.campaigns WHERE id=NEW.campaign_id FOR UPDATE;
  INSERT INTO dc_colors.choices
   SELECT NEW.id,NEW.campaign_id,i FROM generate_series(1,10) i
   WHERE NOT EXISTS(SELECT FROM dc_colors.choices WHERE campaign=NEW.campaign_id AND shade=i)
   ORDER BY i LIMIT 1 ON CONFLICT(hero) DO NOTHING;
 ELSE DELETE FROM dc_colors.choices WHERE hero=NEW.id;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER reserve_color AFTER INSERT OR UPDATE OF status ON public.characters
 FOR EACH ROW EXECUTE FUNCTION dc_colors.reserve();

CREATE FUNCTION public.campaign_colors(cid uuid, choice integer DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE h uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.owns_campaign(cid) OR public.is_campaign_member(cid),false)
 THEN RAISE EXCEPTION 'Campagne inaccessible'; END IF;
 IF choice IS NOT NULL THEN
  IF public.is_mj() OR choice NOT BETWEEN 1 AND 10 THEN RAISE EXCEPTION 'Choix interdit'; END IF;
  PERFORM FROM public.campaigns WHERE id=cid FOR UPDATE;
  SELECT id INTO STRICT h FROM public.characters WHERE campaign_id=cid AND status='active' AND user_id=auth.uid() FOR UPDATE;
  INSERT INTO dc_colors.choices VALUES(h,cid,choice) ON CONFLICT(hero) DO UPDATE SET shade=excluded.shade;
 END IF;
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object(
   'rank',public.journal_ink(c.id)#>'{ink,hero}','shade',s.shade,
   'mine',c.user_id=auth.uid() AND NOT public.is_mj(),
   'name',CASE WHEN c.user_id=auth.uid() THEN concat_ws(' ',c.first_name,c.last_name) END) ORDER BY c.finalized_at,c.id)
   FROM public.characters c LEFT JOIN dc_colors.choices s ON s.hero=c.id
   WHERE c.campaign_id=cid AND c.status='active'),'[]');
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'Cette couleur est déjà utilisée.';
END $$;
REVOKE ALL ON FUNCTION public.campaign_colors(uuid,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.campaign_colors(uuid,integer) TO authenticated;
COMMIT;
