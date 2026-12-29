-- Atlas collaboratif. Les cartes et les repères historiques restent intacts.
begin;
create schema if not exists dc_atlas;
revoke all on schema dc_atlas from public,anon,authenticated;
create table if not exists dc_atlas.notes (
 id uuid primary key default gen_random_uuid(),
 cid uuid not null, map uuid not null,
 foreign key(cid,map) references public.atlas_maps(cid,id) on delete cascade,
 author uuid not null, gm boolean not null, byline text not null,
 x numeric not null check(x>=0 and x<1), y numeric not null check(y>=0 and y<1),
 title text not null check(length(trim(title)) between 1 and 100),
 body text not null check(length(body)<=5000),
 symbol integer not null check(symbol between 0 and 14),
 color text not null check(color ~ '^#[0-9a-fA-F]{6}$'),
 scope text not null check(scope in ('private','shared','target')),
 targets uuid[] not null default '{}',
 version uuid not null default gen_random_uuid(),
 check((scope='target')=(cardinality(targets)>0))
);
create index if not exists atlas_notes_map on dc_atlas.notes(cid,map);
alter table dc_atlas.notes enable row level security;
revoke all on dc_atlas.notes from public,anon,authenticated;

create or replace function dc_atlas.visible(a dc_atlas.notes,m public.atlas_maps)
returns boolean language sql stable security definer set search_path='' as $$
 select a.cid=m.cid and a.map=m.id and (
 (public.is_mj() and public.owns_campaign(m.cid)) or (
 public.is_campaign_member(m.cid) and public.atlas_visible(m,floor(a.x*m.w)::int,floor(a.y*m.h)::int)
 and (a.scope='shared' or (a.scope='private' and a.author=auth.uid() and not a.gm)
 or (a.scope='target' and exists(select from public.characters c where c.campaign_id=m.cid
 and c.user_id=auth.uid() and c.status='active' and c.id=any(a.targets))))))
$$;
drop policy if exists atlas_notes_read on dc_atlas.notes;
create policy atlas_notes_read on dc_atlas.notes for select to authenticated using
 (exists(select from public.atlas_maps m where m.id=notes.map and dc_atlas.visible(notes,m)));
-- Aucun droit direct. La projection applique aussi le prédicat RLS et omet les destinataires.
create or replace function public.atlas_notes(p_campaign uuid,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); boss boolean:=coalesce(public.is_mj() and public.owns_campaign(p_campaign),false);
 mid uuid:=(p_data->>'map')::uuid; nid uuid:=(p_data->>'id')::uuid;
 m public.atlas_maps; a dc_atlas.notes; base jsonb; delta jsonb; roster jsonb;
 known jsonb:=coalesce(p_data->'known','{}'); recipients uuid[]:='{}';
begin
 if u is null or not (boss or coalesce(public.is_campaign_member(p_campaign),false)) then
   raise exception 'Accès refusé';
 end if;
 if p_action='read' then
   base:=public.atlas_action(p_campaign,'read',jsonb_build_object('revision',p_data->>'revision'));
   mid:=coalesce(mid,(base#>>'{maps,0,id}')::uuid);
   if boss and (p_data->>'roster')='true' then
     select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',concat_ws(' ',first_name,last_name)) order by first_name),'[]')
       into roster from public.characters where campaign_id=p_campaign and status='active';
   end if;
   select * into m from public.atlas_maps where cid=p_campaign and id=mid;
   if found and (boss or m.picture is not null) then
     with allowed as materialized (
       select n.* from dc_atlas.notes n where n.cid=p_campaign and n.map=mid and dc_atlas.visible(n,m)
     )
     select jsonb_build_object('put',coalesce((select jsonb_agg(
       (to_jsonb(t)-'author'-'cid'-'targets') || jsonb_build_object('mine',t.author=u)
       || case when boss then jsonb_build_object('targets',t.targets) else '{}'::jsonb end)
       from allowed t where known->>t.id::text is distinct from t.version::text),'[]'),
       'remove',coalesce((select jsonb_agg(k) from jsonb_object_keys(known) k
       where not exists(select from allowed t where t.id::text=k)),'[]')) into delta;
   end if;
   return jsonb_build_object('atlas',base,'map',mid,'delta',delta,'roster',roster);
 end if;
 select * into m from public.atlas_maps where id=mid and cid=p_campaign for share;
 if not found or (not boss and m.picture is null) then raise exception 'Carte inaccessible'; end if;
 if nid is not null then
   select * into a from dc_atlas.notes where id=nid and map=mid and cid=p_campaign for update;
   if not found or not coalesce(dc_atlas.visible(a,m),false) or (not boss and (a.author<>u or a.gm))
      or a.version::text is distinct from (p_data->>'version') then
     raise exception 'Annotation inaccessible ou modifiée. Rouvrez la fiche.';
   end if;
   if p_action='delete' then delete from dc_atlas.notes where id=nid; return null; end if;
 else
   a.author:=u; a.gm:=boss;
   a.byline:=case when boss then 'MJ' else coalesce((select concat_ws(' ',first_name,last_name)
     from public.characters where campaign_id=p_campaign and status='active' and user_id=u order by id limit 1),'Aventurier') end;
 end if;
 if p_action is distinct from 'save' then raise exception 'Action inconnue'; end if;
 a.x:=(p_data->>'x')::numeric; a.y:=(p_data->>'y')::numeric; a.scope:=p_data->>'scope';
 if not boss and not coalesce(public.atlas_visible(m,floor(a.x*m.w)::int,floor(a.y*m.h)::int),false)
 then raise exception 'Zone non révélée'; end if;
 if a.scope='target' then
   if not boss or not a.gm then raise exception 'Réservé aux annotations du MJ'; end if;
   select array_agg(distinct c.id) into recipients from public.characters c
     where c.campaign_id=p_campaign and c.status='active'
     and c.id in (select value::uuid from jsonb_array_elements_text(p_data->'targets'));
   if recipients is null or cardinality(recipients)<>jsonb_array_length(p_data->'targets') then
     raise exception 'Sélectionnez les aventuriers actifs'; end if;
 end if;
 a.title:=trim(p_data->>'title'); a.body:=p_data->>'body';
 a.symbol:=(p_data->>'symbol')::int; a.color:=p_data->>'color';
 if nid is null then
   insert into dc_atlas.notes(cid,map,author,gm,byline,x,y,title,body,symbol,color,scope,targets)
   values(p_campaign,mid,u,boss,a.byline,a.x,a.y,a.title,a.body,a.symbol,a.color,a.scope,recipients);
 else
   update dc_atlas.notes set x=a.x,y=a.y,title=a.title,body=a.body,symbol=a.symbol,color=a.color,
    scope=a.scope,targets=recipients,version=gen_random_uuid() where id=nid;
 end if;
 return null;
end $$;
revoke all on function public.atlas_notes(uuid,text,jsonb) from public,anon;
grant execute on function public.atlas_notes(uuid,text,jsonb) to authenticated;
commit;
