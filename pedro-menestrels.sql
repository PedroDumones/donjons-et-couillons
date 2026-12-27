-- Après la migration Ménestrels. Ne touche pas aux choix, aux PI ni aux compteurs.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $$
DECLARE h constant uuid:='6130c369-dd0b-47e9-bc31-550889c80113';
BEGIN
 PERFORM FROM public.characters WHERE id=h AND status='active' AND first_name='Pedro' AND last_name='DumonHess' FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS(SELECT FROM dc_bard.songbook WHERE hero=h) THEN
   RAISE EXCEPTION 'Pedro actif ou migration Ménestrels introuvable';
 END IF;
 INSERT INTO dc_nature.test_skills(hero,skill,previous)
 SELECT h,skill_key,value FROM public.character_skills
 WHERE character_id=h AND skill_key='leadership' AND value<95 FOR UPDATE
 ON CONFLICT(hero,skill) DO NOTHING;
 UPDATE public.character_skills SET value=95 WHERE character_id=h AND skill_key='leadership' AND value<95;
 IF dc_bard.level(h)<>10 THEN RAISE EXCEPTION 'Compétence Chanter introuvable'; END IF;
END $$;
COMMIT;
SELECT skill_name AS competence,value AS niveau,dc_bard.level(character_id) AS rang
FROM public.character_skills WHERE character_id='6130c369-dd0b-47e9-bc31-550889c80113' AND skill_key='leadership';
