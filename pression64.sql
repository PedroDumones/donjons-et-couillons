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
COMMIT;
