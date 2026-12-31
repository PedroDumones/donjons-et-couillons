-- Après bestiaire et deploiement. Aucun changement de données.
BEGIN;
DO $migration$
DECLARE
 n text:=pg_get_functiondef('public.nature_action(uuid,text,jsonb,uuid)'::regprocedure);
 c text:=pg_get_functiondef('public.combat_read(uuid,text,uuid)'::regprocedure);
 old_filter text:=$a$AND stamp=(d->>'stamp')::uuid AND fight IS NULL AND wild_game IS NULL FOR UPDATE;$a$;
 new_filter text:=$a$AND stamp=(d->>'stamp')::uuid AND (
    (fight IS NULL AND wild_game IS NULL)
    OR (act='recall' AND wild_game=g AND board IS NOT NULL)
   ) FOR UPDATE;$a$;
 marker text:=$a$'permanent',p.fight IS NULL AND p.wild_game IS NULL,'armor',$a$;
 replacement text:=$a$'permanent',p.fight IS NULL AND p.wild_game IS NULL,'wild',p.wild_game=p_session,'armor',$a$;
BEGIN
 IF strpos(n,new_filter)=0 THEN
  IF cardinality(string_to_array(n,old_filter))<>2 OR strpos(n,$a$IF act='recall' OR$a$)=0 THEN
   RAISE EXCEPTION 'Version incompatible de nature_action';
  END IF;
  EXECUTE replace(n,old_filter,new_filter);
 END IF;
 IF strpos(c,replacement)=0 THEN
  IF cardinality(string_to_array(c,marker))<>2 THEN
   RAISE EXCEPTION 'Version incompatible de combat_read';
  END IF;
  EXECUTE replace(c,marker,replacement);
 END IF;
END
$migration$;
COMMIT;
