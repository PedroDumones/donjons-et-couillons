-- Même transaction pour le reçu et la création du pion. Aucun modèle modifié.
begin;
create schema if not exists dc_placement;
revoke all on schema dc_placement from public, anon, authenticated;
create table if not exists dc_placement.receipts (
  campaign uuid not null references public.campaigns(id) on delete cascade,
  actor uuid not null,
  command uuid not null,
  board uuid not null,
  model uuid not null,
  primary key(campaign, actor, command)
);
alter table dc_placement.receipts enable row level security;
revoke all on dc_placement.receipts from public, anon, authenticated;
create or replace function public.npc_place_once(p_campaign uuid, p_command uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  b uuid := (p_data->>'board')::uuid;
  k uuid := (p_data->>'id')::uuid;
begin
  if (public.is_mj() and public.owns_campaign(p_campaign)) is not true then
    raise exception 'Accès réservé au MJ' using errcode='42501';
  end if;
  -- Même ordre de verrouillage que npc_library.
  perform 1 from public.campaigns where id=p_campaign for update;
  insert into dc_placement.receipts values(p_campaign,auth.uid(),p_command,b,k)
    on conflict do nothing;
  if found then
    return public.npc_library(p_campaign,'place',p_data);
  end if;
  if not exists(select from dc_placement.receipts where campaign=p_campaign and actor=auth.uid()
    and command=p_command and board=b and model=k) then
    raise exception 'Identifiant de placement déjà utilisé';
  end if;
  -- Toujours reconstruire la projection autorisée, sans conserver de données de jeu.
  return public.npc_library(p_campaign,'list',jsonb_build_object('board',b));
end $$;
revoke all on function public.npc_place_once(uuid,uuid,jsonb) from public,anon;
grant execute on function public.npc_place_once(uuid,uuid,jsonb) to authenticated;
commit;
