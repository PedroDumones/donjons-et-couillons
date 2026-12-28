-- Nouveau point d'entrée limité aux gestes indépendants du tableau actif.
begin;
create or replace function public.board_live_member(topic text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists (
   select from public.game_sessions s
   where topic='dc-board:'||s.id::text and s.ended_at is null
   and (public.owns_campaign(s.campaign_id) or
     (public.is_campaign_member(s.campaign_id) and exists (
       select from public.session_participants p where p.session_id=s.id and p.user_id=auth.uid()
       and (p.last_left_at is null or p.last_left_at<p.last_joined_at))))
 )
$$;
revoke all on function public.board_live_member(text) from public;
grant execute on function public.board_live_member(text) to authenticated;
drop policy if exists board_live_read on realtime.messages;
drop policy if exists board_live_send on realtime.messages;
drop policy if exists board_live_guard on realtime.messages;
create policy board_live_read on realtime.messages for select to authenticated
 using (extension='broadcast' and public.board_live_member((select realtime.topic())));
create policy board_live_send on realtime.messages for insert to authenticated
 with check (extension='broadcast' and public.board_live_member((select realtime.topic())));
create policy board_live_guard on realtime.messages as restrictive for all to authenticated
 using (coalesce((select realtime.topic()),'') not like 'dc-board:%' or
        (extension='broadcast' and public.board_live_member((select realtime.topic()))));

create or replace function public.board_gesture(p_campaign uuid,p_session uuid,p_board uuid,p_revision bigint,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 b public.boards%rowtype;
 stroke jsonb:=p_data->'stroke';
 token jsonb;
 replay boolean:=false;
begin
 if not public.board_live_member('dc-board:'||p_session::text) then raise exception 'Session inaccessible'; end if;
 perform from public.campaigns where id=p_campaign for update;
 select * into b from public.boards where id=p_board and campaign_id=p_campaign and active for update;
 if not found or not exists(select from public.game_sessions where id=p_session and campaign_id=p_campaign and ended_at is null)
 then raise exception 'Tableau inactif'; end if;
 if stroke is not null then
   if public.owns_campaign(p_campaign) is not true or stroke->>'id' is null
      or coalesce(stroke->>'type','') not in ('pen','line','circle','rect','arrow')
   then raise exception 'Dessin interdit'; end if;
   select o into token from jsonb_array_elements(b.scene->'items') o where o->>'id'=stroke->>'id';
   if found then
     if token<>stroke then raise exception 'Identifiant déjà utilisé'; end if;
     replay:=true;
   elsif b.revision is distinct from p_revision and b.pixels::text is distinct from p_data->>'pixels' then
     return '{"rebase":true}'::jsonb;
   else
     -- Ne remplacer ni les positions courantes ni le masque par une ancienne copie.
     perform public.board_edit(p_campaign,'save',b.id,b.revision,jsonb_build_object(
       'scene',jsonb_set(b.scene,'{items}',(b.scene->'items')||jsonb_build_array(stroke)),
       'tiles',p_data->'tiles'),p_session);
   end if;
 else
   select o into token from jsonb_array_elements(b.scene->'items') o
    join public.session_participants sp on sp.session_id=p_session and sp.user_id=auth.uid()
      and (sp.last_left_at is null or sp.last_left_at<sp.last_joined_at)
    join public.characters c on c.id=sp.character_id and c.user_id=auth.uid() and c.status='active' and c.campaign_id=p_campaign
    where o->>'type'='hero' and o->>'id'=p_data->>'id' and o->>'hero'=c.id::text
      and not coalesce((o->>'hidden')::boolean,false) and not coalesce((o->>'locked')::boolean,false)
      and public.board_visible(b.scene,(o->>'x')::numeric,(o->>'y')::numeric);
   if not found or (b.scene->>'locked')::boolean then raise exception 'Pion inaccessible'; end if;
   if token->'x'=p_data->'x' and token->'y'=p_data->'y' then replay:=true;
   elsif token->'x' is distinct from p_data->'fromX' or token->'y' is distinct from p_data->'fromY'
     then raise exception 'Pion déjà déplacé';
   else
     perform public.board_edit(p_campaign,'move',b.id,b.revision,p_data,p_session);
   end if;
 end if;
 select * into b from public.boards where id=p_board;
 if stroke is null then
   select o into token from jsonb_array_elements(b.scene->'items') o where o->>'id'=p_data->>'id';
 end if;
 return jsonb_build_object('revision',b.revision,'pixels',b.pixels,'replay',replay,'x',token->'x','y',token->'y');
end $$;
revoke all on function public.board_gesture(uuid,uuid,uuid,bigint,jsonb) from public;
grant execute on function public.board_gesture(uuid,uuid,uuid,bigint,jsonb) to authenticated;
-- Le MJ ne reçoit à nouveau le décor que si son contenu ou son ordre change.
-- L'empreinte est calculée sur la projection autorisée, jamais sur une scène PJ.
create or replace function public.board_live_read(p_campaign uuid,p_session uuid,p_board uuid,
 p_revision bigint,p_pixels uuid,p_known jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare doc jsonb; stamp text; heroes jsonb;
begin
 doc:=public.board_read(p_campaign,p_session,p_board,p_revision,p_pixels,p_known);
 if doc is null or not (doc ? 'scene') or public.owns_campaign(p_campaign) is not true then return doc; end if;
 select md5(jsonb_agg(case when o->>'type'='hero' then o->'id' else o end order by i)::text),
        coalesce(jsonb_agg(o order by i) filter(where o->>'type'='hero'),'[]'::jsonb)
 into stamp,heroes from jsonb_array_elements(doc->'scene'->'items') with ordinality t(o,i);
 if stamp=p_known->>'decor' and doc->>'id'=p_board::text then
   doc:=(doc #- '{scene,items}')||jsonb_build_object('heroes',heroes);
 end if;
 return doc||jsonb_build_object('decor',stamp);
end $$;
revoke all on function public.board_live_read(uuid,uuid,uuid,bigint,uuid,jsonb) from public;
grant execute on function public.board_live_read(uuid,uuid,uuid,bigint,uuid,jsonb) to authenticated;
commit;
