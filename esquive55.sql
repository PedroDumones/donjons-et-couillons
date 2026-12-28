-- Après esquive.sql. Filtrer uniquement l'annonce de dégâts physiques.
BEGIN;
SET LOCAL search_path='';
DO $patch$
DECLARE src text; anchor text;
BEGIN
 SELECT pg_get_functiondef(p.oid) INTO STRICT src
 FROM pg_proc p WHERE p.pronamespace='public'::regnamespace
 AND p.proname='attack_action' AND p.pronargs=4;
 IF strpos(src,'dc_skip_evaded_55')>0 THEN RETURN; END IF;
 SELECT m[1] INTO STRICT anchor FROM regexp_matches(src,
  $re$(IF\s+extra\s+IS\s+NOT\s+NULL\s+THEN\s+SELECT\s+user_id\s+INTO\s+recipient\s+FROM\s+public\.characters\s+WHERE\s+id\s*=\s*a\.attacker\s*;)$re$,'gi') m;
 EXECUTE replace(src,anchor,$body$
 -- dc_skip_evaded_55 : garder un jet partagé si au moins une cible reste touchée.
 IF extra IS NOT NULL AND p_action IN ('strike','monster','approve','retry','restore')
    AND EXISTS (SELECT 1 FROM public.attack_targets ev WHERE ev.attack=a.id
                GROUP BY ev.attack HAVING bool_and(ev.dodge IS NOT DISTINCT FROM 'passed'))
 THEN extra:=NULL; END IF;
 $body$||anchor);
END
$patch$;
COMMIT;
