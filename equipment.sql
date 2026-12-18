-- Après modules.sql. Conserver les permissions et la sélection des profils.
BEGIN;
DO $patch$
DECLARE
  definition text := pg_get_functiondef('public.company_profiles(uuid,uuid,boolean)'::regprocedure);
  anchor constant text := $s$'slot',g.slot,'name',i.name,$s$;
BEGIN
  IF position($s$'damage_formula',i.damage_formula$s$ IN definition)>0 THEN RETURN; END IF;
  IF cardinality(string_to_array(definition,anchor))<>2 THEN
    RAISE EXCEPTION 'Projection des équipements différente de la version attendue';
  END IF;
  EXECUTE replace(definition,anchor,anchor ||
    $s$'damage_formula',i.damage_formula,'healing_formula',i.healing_formula,$s$);
END
$patch$;
COMMIT;
