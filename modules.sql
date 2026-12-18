-- Production 1.0.1 · installation unique après validation, sans réécriture des fiches.
BEGIN;
SET LOCAL search_path='';
CREATE TABLE public.shared_profiles(
 hero uuid PRIMARY KEY REFERENCES public.characters ON DELETE CASCADE
);
ALTER TABLE public.shared_profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.shared_profiles FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.company_profiles(cid uuid, target uuid DEFAULT NULL, visible boolean DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE master boolean:=coalesce(public.owns_campaign(cid) AND public.is_mj(),false);
BEGIN
 IF auth.uid() IS NULL OR NOT(master OR coalesce(public.is_campaign_member(cid),false)) THEN
   RAISE EXCEPTION 'Campagne inaccessible';
 END IF;
 IF target IS NOT NULL THEN
   IF NOT master OR visible IS NULL OR NOT EXISTS(
     SELECT FROM public.characters WHERE id=target AND campaign_id=cid AND status='active'
   ) THEN RAISE EXCEPTION 'Partage interdit'; END IF;
   IF visible THEN INSERT INTO public.shared_profiles VALUES(target) ON CONFLICT DO NOTHING;
   ELSE DELETE FROM public.shared_profiles WHERE hero=target; END IF;
 END IF;
 RETURN to_jsonb(ARRAY(
  SELECT jsonb_build_object('id',c.id,'first_name',c.first_name,'last_name',c.last_name,
   'portrait_url',c.portrait_url,'journal_rank',c.journal_rank,'shared',p.hero IS NOT NULL,
   'hp_current',c.hp_current,'hp_max',c.hp_max,'mp_current',c.mp_current,'mp_max',c.mp_max,
   'attributes',jsonb_build_object('strength',a.strength,'dexterity',a.dexterity,'constitution',a.constitution,
     'intelligence',a.intelligence,'power',a.power,'charisma',a.charisma),
   'skills',ARRAY(SELECT jsonb_build_object('skill_key',s.skill_key,'skill_name',s.skill_name,'value',s.value)
      FROM public.character_skills s WHERE s.character_id=c.id ORDER BY s.skill_name),
   'talents',ARRAY(SELECT jsonb_build_object('name',t.name,'description',t.description)
      FROM public.character_talents ct JOIN public.talent_catalog t ON t.id=ct.talent_id
      WHERE ct.character_id=c.id AND ct.active ORDER BY t.sort_order),
   'worn',ARRAY(SELECT jsonb_build_object('slot',g.slot,'name',i.name,
      'damage_reduction',i.damage_reduction,'dodge_bonus',i.dodge_bonus)
      FROM public.character_equipment g JOIN public.character_inventory i ON i.id=g.inventory_id
       AND i.character_id=c.id WHERE g.character_id=c.id))
  FROM public.characters c JOIN public.character_attributes a ON a.character_id=c.id
  LEFT JOIN public.shared_profiles p ON p.hero=c.id
  WHERE c.campaign_id=cid AND c.status='active' AND (master OR (p.hero IS NOT NULL AND c.user_id<>auth.uid()))
  ORDER BY c.first_name,c.id));
END $$;
REVOKE ALL ON FUNCTION public.company_profiles(uuid,uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.company_profiles(uuid,uuid,boolean) TO authenticated;
