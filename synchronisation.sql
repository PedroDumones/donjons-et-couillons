BEGIN;
SET LOCAL search_path='';
CREATE OR REPLACE FUNCTION pg_temp.register_edit(fn text,anchor text,updated text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE src text; pattern text:=''; part text; matches text[]; pos int;
BEGIN
 SELECT pg_get_functiondef(oid) INTO STRICT src FROM pg_proc WHERE pronamespace=(CASE WHEN fn='steal' THEN 'dc_trade' ELSE 'public' END)::regnamespace AND proname=fn;
 FOR part IN SELECT token[1] FROM regexp_matches(anchor,
    $re$'(?:''|[^'])*'|[[:alnum:]_]+|->>|->|:=|::|\|\||<>|[^[:space:]]$re$,'g') token LOOP
   IF pattern<>'' THEN pattern:=pattern||'\s*'; END IF;
   pattern:=pattern||CASE
     WHEN part ~ '^[[:alnum:]_]+$' THEN '\m'||part||'\M'
     ELSE regexp_replace(part,$re$([\\.^$|(){}\[\]*+?])$re$,$re$\\\1$re$,'g')
   END;
 END LOOP;
 SELECT array_agg(hit[1]) INTO matches FROM regexp_matches(src,pattern,'g') hit;
 IF coalesce(cardinality(matches),0)<>1 THEN
   RAISE EXCEPTION 'Version incompatible : % — % correspondance(s) pour [%]',fn,coalesce(cardinality(matches),0),anchor;
 END IF;
 pos:=regexp_instr(src,pattern);
 EXECUTE overlay(src PLACING updated FROM pos FOR length(matches[1]));
END $$;

-- La version complète (bibliothèque et archives) reste disponible aux anciens clients.
SELECT pg_temp.register_edit('combat_base46',$$IF p_archive IS NULL THEN doc:=doc || jsonb_build_object('models',$$,$q$
 IF p_archive IS NULL AND p_known IS DISTINCT FROM 'light' THEN doc:=doc || jsonb_build_object('models',$q$);
SELECT pg_temp.register_edit('combat_read',$$doc:=public.combat_base46(p_session,NULL,p_archive);$$,$q$
 IF p_archive IS NULL AND left(p_known,6)='fight:' AND public.is_mj() THEN
   doc:=public.combat_base46(p_session,'light',NULL);
   p_known:=substr(p_known,7);
 ELSE
   doc:=public.combat_base46(p_session,NULL,p_archive);
 END IF;$q$);

-- Une seule lecture de la transformation par personnage dans les jauges.
DO $$
DECLARE src text:=pg_get_functiondef('public.vital_state(uuid)'::regprocedure);
BEGIN
 IF regexp_count(src,'\(dc_forms\.live\(c.id\)\)')<>4 OR regexp_count(src,'FROM public.characters c WHERE c.campaign_id=p_campaign')<>1 THEN
   RAISE EXCEPTION 'Version incompatible de vital_state';
 END IF;
 src:=replace(src,'(dc_forms.live(c.id))','current_form');
 EXECUTE replace(src,'FROM public.characters c WHERE c.campaign_id=p_campaign',
   'FROM public.characters c LEFT JOIN LATERAL dc_forms.live(c.id) current_form ON true WHERE c.campaign_id=p_campaign');
END $$;
COMMIT;
