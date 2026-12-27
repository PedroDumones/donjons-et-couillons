-- Facultatif hors session. Supprime les données de test des trois arbres et restaure également Chanter si sauvegardé de Pedro (dont ses animaux).
BEGIN;
SET LOCAL search_path='';
DO $$
DECLARE h constant uuid:='6130c369-dd0b-47e9-bc31-550889c80113';
BEGIN
 PERFORM FROM public.campaigns WHERE id=(SELECT campaign_id FROM public.characters WHERE id=h) FOR UPDATE;
 IF EXISTS(SELECT FROM public.game_sessions WHERE campaign_id=(SELECT campaign_id FROM public.characters WHERE id=h) AND ended_at IS NULL)
 OR (SELECT count(*) FROM dc_nature.test_skills WHERE hero=h AND skill IN ('tracking','unarmed_combat','pickpocketing'))<>3 THEN RAISE EXCEPTION 'Session active ou sauvegarde indisponible'; END IF;
 DELETE FROM dc_rogue.guild WHERE hero=h;
 DELETE FROM dc_dawn.monk WHERE hero=h;
 DELETE FROM dc_nature.druid WHERE hero=h;
 UPDATE public.character_skills k SET value=t.previous FROM dc_nature.test_skills t
 WHERE k.character_id=h AND t.hero=h AND t.skill=k.skill_key;
 DELETE FROM dc_nature.test_skills WHERE hero=h;
END $$;
COMMIT;
