-- Après aurore.sql. Autoriser le MJ propriétaire à consulter hors session.
BEGIN;
SET LOCAL search_path='';
DO $fix$
DECLARE
  fn regprocedure;
  src text;
  guard constant text := 'master AND EXISTS(SELECT FROM public.game_sessions gs WHERE gs.id=g AND gs.campaign_id=cid AND gs.ended_at IS NULL)';
  updated constant text := 'master AND (g IS NULL OR EXISTS(SELECT FROM public.game_sessions gs WHERE gs.id=g AND gs.campaign_id=cid AND gs.ended_at IS NULL))';
BEGIN
  FOREACH fn IN ARRAY ARRAY['public.nature_action(uuid,text,jsonb,uuid)'::regprocedure,
                            'public.dawn_book(uuid,uuid,text,jsonb)'::regprocedure] LOOP
    src:=pg_get_functiondef(fn);
    IF strpos(src,updated)>0 THEN CONTINUE; END IF;
    IF cardinality(string_to_array(src,guard))<>2 THEN
      RAISE EXCEPTION 'Version incompatible pour %',fn;
    END IF;
    EXECUTE replace(src,guard,updated);
  END LOOP;
END $fix$;
COMMIT;
