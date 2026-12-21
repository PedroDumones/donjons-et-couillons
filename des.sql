BEGIN;
SET LOCAL search_path='';
CREATE OR REPLACE FUNCTION pg_temp.register_edit(fn text,anchor text,updated text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE src text; pattern text:=''; part text; matches text[]; pos int;
BEGIN
 SELECT pg_get_functiondef(oid) INTO STRICT src FROM pg_proc WHERE pronamespace=(CASE WHEN fn='defend' THEN 'dc_register' ELSE 'public' END)::regnamespace AND proname=fn;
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

-- Garder le détail du tirage existant, sans nouveau tirage.
SELECT pg_temp.register_edit('inventory_action','amount integer; healed integer;', 'amount integer; healed integer; drawn jsonb;');
SELECT pg_temp.register_edit('inventory_action',$$amount:=greatest(0,(public.damage_dice(i.healing_formula,true)->>'total')::int);$$,$q$
 drawn:=public.damage_dice(i.healing_formula,true);
 amount:=greatest(0,(drawn->>'total')::int);$q$);
SELECT pg_temp.register_edit('inventory_action',$$CASE WHEN master THEN result END) ON CONFLICT(hero) DO UPDATE SET revision=gen_random_uuid(),notice=excluded.notice; RETURN jsonb_build_object('message',result); END$$,$q$
 CASE WHEN master THEN result END) ON CONFLICT(hero) DO UPDATE SET revision=gen_random_uuid(),notice=excluded.notice;
 RETURN jsonb_strip_nulls(jsonb_build_object('message',result,'draw',drawn)); END$q$);

-- Notice éphémère à la lecture : même canal privé que les jets différés.
CREATE FUNCTION dc_register.draw_notice(g uuid,recipient_id uuid,title text,detail jsonb)
RETURNS void LANGUAGE sql SET search_path='' AS $$
 INSERT INTO public.session_events(session_id,actor,recipient,kind,payload)
 SELECT g,auth.uid(),recipient_id,'deferred_notice',jsonb_build_object('draw',detail,'label',title)
 WHERE g IS NOT NULL AND recipient_id IS NOT NULL AND jsonb_array_length(detail->'dice')>0
$$;
REVOKE ALL ON FUNCTION dc_register.draw_notice FROM PUBLIC,anon,authenticated;

SELECT pg_temp.register_edit('magic_action','picked integer; suit integer;','picked integer; suit integer; drawn jsonb;');
SELECT pg_temp.register_edit('magic_action',$$o.power:=1+floor(random()*die)::int;$$,$q$
 o.power:=1+floor(random()*die)::int;
 IF die IS NOT NULL THEN
  PERFORM dc_register.draw_notice(p_session,c.user_id,gift.name,jsonb_build_object(
   'formula','1D'||die,'dice',jsonb_build_array(o.power),'total',o.power));
 END IF;$q$);
SELECT pg_temp.register_edit('magic_action',$$o.power:=CASE WHEN o.prepared->>'kind'<>'story' THEN
 (public.damage_dice(o.prepared->>'formula',true)->>'total')::int END;$$,$q$
 drawn:=CASE WHEN o.prepared->>'kind'<>'story' THEN public.damage_dice(o.prepared->>'formula',true) END;
 o.power:=(drawn->>'total')::int;$q$);
SELECT pg_temp.register_edit('magic_action',$$o.phase:='rolled';$$,$q$
 o.phase:='rolled';
 PERFORM dc_register.draw_notice(p_session,c.user_id,o.prepared->>'name',drawn);$q$);
SELECT pg_temp.register_edit('nature_action',$$RETURN jsonb_build_object('roll',r,'animals',$$,$q$
 IF act IN ('cast','attack') THEN PERFORM dc_register.draw_notice(g,c.user_id,'Nature',dice); END IF;
 RETURN jsonb_build_object('roll',r,'animals',$q$);
SELECT pg_temp.register_edit('dawn_book',$$bonus:=public.damage_dice('1D8',true);$$,$q$
 bonus:=public.damage_dice('1D8',true);
 PERFORM dc_register.draw_notice(g,c.user_id,'Coup-de-Soleil',bonus);$q$);
-- Seul le MJ a le droit de commander cette attaque et de voir ce D100.
SELECT pg_temp.register_edit('attack_action',$$a.formula:=e.formula;$$,$q$
 IF master THEN PERFORM dc_register.draw_notice(p_session,who,e.name||' · Attaque',
  jsonb_build_object('formula','1D100','dice',jsonb_build_array(d),'total',d)); END IF;
 a.formula:=e.formula;$q$);

-- Le D100 défensif adverse reste strictement réservé au MJ de la campagne.
SELECT pg_temp.register_edit('defend',$$victim:=e.name; ink:=public.journal_ink(NULL,e.id);
   n:=1+floor(random()*100)::int;$$,$q$
 victim:=e.name; ink:=public.journal_ink(NULL,e.id);
 n:=1+floor(random()*100)::int;
 PERFORM dc_register.draw_notice(g,(SELECT owner_id FROM public.campaigns WHERE id=e.campaign_id),
   e.name||' · Esquive',jsonb_build_object('formula','1D100','dice',jsonb_build_array(n),'total',n));$q$);
SELECT pg_temp.register_edit('attack_action',$$t.roll:=jsonb_build_object('threshold',e.evasion,'die',d,'success',public.d100_success(d,e.evasion));$$,$q$
 t.roll:=jsonb_build_object('threshold',e.evasion,'die',d,'success',public.d100_success(d,e.evasion));
 IF master THEN PERFORM dc_register.draw_notice(p_session,who,e.name||' · Esquive',
  jsonb_build_object('formula','1D100','dice',jsonb_build_array(d),'total',d)); END IF;$q$);
SELECT pg_temp.register_edit('spell_resolve',$$x.roll:=jsonb_build_object('die',amount,'threshold',e.evasion,'success',public.d100_success(amount,e.evasion));$$,$q$
 x.roll:=jsonb_build_object('die',amount,'threshold',e.evasion,'success',public.d100_success(amount,e.evasion));
 IF public.owns_campaign(e.campaign_id) THEN PERFORM dc_register.draw_notice(o.game,auth.uid(),e.name||' · Esquive',
  jsonb_build_object('formula','1D100','dice',jsonb_build_array(amount),'total',amount)); END IF;$q$);
COMMIT;
