-- Après registre.sql. Aucun changement de données, droits ou délais.
BEGIN;
SET LOCAL search_path='';
CREATE TYPE dc_register.contour AS (shape polygon, reveal boolean);
-- Même construction de polygone et même priorité que board_visible.
CREATE FUNCTION dc_register.contours(scene jsonb) RETURNS dc_register.contour[]
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT ARRAY(
   SELECT ROW((
     SELECT ('('||string_agg(format('(%s,%s)',(v->>0)::numeric,(v->>1)::numeric),',' ORDER BY i)||')')::polygon
     FROM jsonb_array_elements(zone->'outline') WITH ORDINALITY AS a(v,i)
   ),(zone->>'reveal')::boolean)::dc_register.contour
   FROM jsonb_array_elements(scene->'items') WITH ORDINALITY AS z(zone,k)
   WHERE zone->>'type'='zone' ORDER BY k DESC
 );
$$;
CREATE FUNCTION dc_register.visible(zones dc_register.contour[], fog boolean,x numeric,y numeric)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE z dc_register.contour;
BEGIN
 IF zones IS NULL THEN RETURN false; END IF;
 FOREACH z IN ARRAY zones LOOP
   IF z.shape @> point(x,y) THEN RETURN z.reveal; END IF;
 END LOOP;
 RETURN NOT fog;
END $$;
REVOKE ALL ON FUNCTION dc_register.contours(jsonb),dc_register.visible(dc_register.contour[],boolean,numeric,numeric) FROM PUBLIC,anon,authenticated;

-- Conserver les projections, contrôles et signatures en place. Ne compiler
-- qu'après autorisation, pour le tableau courant, sans cache inter-requêtes.
DO $patch$
DECLARE fn text; src text; anchor text; inject text; expected int;
BEGIN
 FOREACH fn IN ARRAY ARRAY['board_read','board_read_base44','place_enemies'] LOOP
   SELECT pg_get_functiondef(oid) INTO STRICT src FROM pg_proc
     WHERE pronamespace='public'::regnamespace AND proname=fn;
   expected:=1;
   IF fn='board_read' THEN
     expected:=5;
     anchor:=$re$master\s*:=\s*coalesce\s*\([^;]+;$re$;
     inject:=$q$
       IF NOT master THEN
         SELECT dc_register.contours(b.scene),(b.scene->>'fog')::boolean INTO zones,veil
         FROM public.boards b WHERE b.id=coalesce((doc->>'id')::uuid,p_board)
         AND b.active AND b.campaign_id=p_campaign;
       END IF;$q$;
   ELSIF fn='board_read_base44' THEN
     anchor:=$re$IF master THEN RETURN result[^;]+;\s*END IF;$re$;
     inject:=$q$
       zones:=dc_register.contours(b.scene); veil:=(b.scene->>'fog')::boolean;$q$;
   ELSE
     anchor:=$re$ORDER BY m.created_at,\s*m.id LOOP$re$;
     inject:=$q$
       IF zones IS NULL THEN
         zones:=dc_register.contours(b.scene); veil:=(b.scene->>'fog')::boolean;
       END IF;$q$;
   END IF;
   IF regexp_count(src,anchor,1,'i')<>1 OR regexp_count(src,'public\.board_visible\(b\.scene,',1,'i')<>expected
      OR regexp_count(src,'\mDECLARE\M',1,'i')<>1 THEN
     RAISE EXCEPTION 'Version incompatible : %',fn;
   END IF;
   src:=regexp_replace(src,'\mDECLARE\M','DECLARE zones dc_register.contour[]; veil boolean; ','i');
   src:=regexp_replace(src,anchor,'\&'||inject,'i');
   src:=regexp_replace(src,'public\.board_visible\(b\.scene,','dc_register.visible(zones,veil,','gi');
   EXECUTE src;
 END LOOP;
END $patch$;
COMMIT;
