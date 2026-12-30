-- Même type composite et droits invocateur. Plan réutilisable, sans expansion
-- de jsonb_populate_record pour chaque colonne ni calcul de forme si absent.
BEGIN;
CREATE OR REPLACE FUNCTION dc_forms.live(h uuid) RETURNS dc_forms.state
LANGUAGE plpgsql STABLE SECURITY INVOKER AS $$
DECLARE result dc_forms.state;
BEGIN
 SELECT * INTO result FROM dc_forms.state WHERE hero=h AND fight IS NOT NULL;
 IF FOUND THEN RETURN result; END IF;
 SELECT r.* INTO result FROM dc_nature.active a
 CROSS JOIN LATERAL jsonb_populate_record(NULL::dc_forms.state,jsonb_build_object(
 'hero',a.hero,'fight',a.game,'game',a.game,'hp',a.hp,'cap',a.cap,'portrait',a.info->>'portrait',
 'armor',a.info->'armor','power',a.info#>'{values,strength}')) r WHERE a.hero=h;
 IF FOUND THEN RETURN result; END IF;
 RETURN NULL;
END $$;

-- Trois consommateurs de présence, même délai pour la table et les votes.
-- Conserver les définitions installées, leurs contrôles et les droits existants.
DO $presence$
DECLARE f regprocedure; src text;
BEGIN
 FOREACH f IN ARRAY ARRAY['public.table_heartbeat(uuid,uuid,boolean)'::regprocedure,
                           'public.table_companions(uuid)'::regprocedure,
                           'dc_trade.present(uuid)'::regprocedure]
 LOOP
   src:=pg_get_functiondef(f);
   IF strpos(src,'interval ''20 seconds''')>0 THEN
     EXECUTE replace(src,'interval ''20 seconds''','interval ''50 seconds''');
   ELSIF strpos(src,'interval ''50 seconds''')=0 THEN
     RAISE EXCEPTION 'Délai de présence inattendu dans %',f;
   END IF;
 END LOOP;
END $presence$;
COMMIT;
