-- Après registre.sql. Ne pas rejouer fluidite.sql.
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

-- Attendre la liste complète des cibles, notamment pour Rotation et les monstres.
CREATE FUNCTION dc_register.finish_evaded(hit uuid) RETURNS void
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NOT EXISTS(SELECT FROM public.attack_targets WHERE attack=hit AND dodge='passed') THEN RETURN; END IF;
 UPDATE public.attacks SET status='resolved',version=gen_random_uuid()
 WHERE id=hit AND status='pending' AND NOT EXISTS(
   SELECT FROM public.attack_targets WHERE attack=hit AND dodge NOT IN ('passed','cancelled'));
 IF FOUND THEN
   UPDATE public.attack_targets SET proposed=0,final=0,applied=0 WHERE attack=hit AND dodge='passed';
 END IF;
END $$;
REVOKE ALL ON FUNCTION dc_register.finish_evaded(uuid) FROM PUBLIC,anon,authenticated;

SELECT pg_temp.register_edit('attack_action', $$END LOOP; INSERT INTO public.attack_receipts$$,$q$
 IF a.id IS NOT NULL AND p_action NOT IN ('validate','cancel') THEN
   PERFORM dc_register.finish_evaded(a.id);
 END IF;
 END LOOP;
 INSERT INTO public.attack_receipts$q$);
-- Pas de deuxième événement « 0 PV » lors de la validation des autres cibles.
SELECT pg_temp.register_edit('attack_action', $$choice:=p_data->'values'->>t.target::text;$$,$q$
 IF t.dodge='passed' THEN
   UPDATE public.attack_targets SET final=0,applied=0 WHERE attack=a.id AND target=t.target;
   CONTINUE;
 END IF;
 choice:=p_data->'values'->>t.target::text;$q$);
SELECT pg_temp.register_edit('nature_action', $$greatest(0,(dice->>'total')::int-e.reduction));$$,$q$
 greatest(0,(dice->>'total')::int-e.reduction));
 PERFORM dc_register.finish_evaded(dest);$q$);

-- Sorts : une décision par cible. Conserver le jet et sa progression.
SELECT pg_temp.register_edit('magic_action', $$o.phase:='effects';$$,$q$
 UPDATE public.spell_effects SET applied=0 WHERE spell=o.id AND dodge='passed';
 o.phase:=CASE WHEN EXISTS(SELECT FROM public.spell_effects WHERE spell=o.id AND applied IS NULL)
   THEN 'effects' ELSE 'done' END;$q$);
SELECT pg_temp.register_edit('spell_resolve', $$txt:='esquive.';$$,$q$
 txt:='esquive.'; x.applied:=0;$q$);
COMMIT;
