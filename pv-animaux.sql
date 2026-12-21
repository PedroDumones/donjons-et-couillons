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

-- Après deploiement.sql. Seul le MJ reçoit la version du compagnon dans combat_read.
SELECT pg_temp.register_edit('combat_read',$$'hero',p.hero,'name',p.info->>'name'$$,$$
 'hero',p.hero,'stamp',(SELECT z.stamp FROM dc_nature.pet z WHERE z.id=p.id),'name',p.info->>'name'$$);

-- La version de l'animal protège déjà l'édition contre les décisions répétées.
SELECT pg_temp.register_edit('nature_action',$$'edit','turn','release'$$,$$'edit','turn','release','pet_hp','pet_kill'$$);
SELECT pg_temp.register_edit('nature_action',$$ELSIF act='edit' THEN$$,$q$
  ELSIF act IN ('pet_hp','pet_kill') THEN
   SELECT * INTO pet FROM dc_nature.pet WHERE hero=c.id AND id=(d->>'id')::uuid
    AND stamp=(d->>'stamp')::uuid AND fight IS NULL AND wild_game IS NULL FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Compagnon absent ou modifié. Actualisez la fiche.'; END IF;
   IF act='pet_kill' THEN
    IF d->>'confirm' IS DISTINCT FROM pet.id::text THEN RAISE EXCEPTION 'Confirmation requise'; END IF;
    IF EXISTS(SELECT FROM public.attack_targets t JOIN public.attacks a ON a.id=t.attack
     WHERE t.target=(d->>'id')::uuid AND a.status='pending' AND t.applied IS NULL AND t.dodge NOT IN ('passed','cancelled'))
    THEN RAISE EXCEPTION 'Résolvez ou annulez d’abord l’attaque visant ce compagnon.'; END IF;
    DELETE FROM dc_nature.pet WHERE id=(d->>'id')::uuid;
   ELSE
    IF (d->>'delta' IN ('-1','1')) IS NOT TRUE THEN RAISE EXCEPTION 'Variation invalide'; END IF;
    v_hp:=(pet.info->>'hp')::int+(d->>'delta')::int;
    IF v_hp NOT BETWEEN 0 AND (pet.info->>'cap')::int THEN RAISE EXCEPTION 'Limite de PV atteinte'; END IF;
    UPDATE dc_nature.pet SET info=jsonb_set(info,'{hp}',to_jsonb(v_hp)),stamp=gen_random_uuid(),
      board=CASE WHEN v_hp>0 THEN board END WHERE id=(d->>'id')::uuid;
   END IF;
  ELSIF act='edit' THEN$q$);
COMMIT;
