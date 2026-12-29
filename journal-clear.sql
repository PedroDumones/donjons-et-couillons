-- Installation uniquement. Aucun journal n'est vidé par cette migration.
begin;
create or replace function public.clear_session_journal(p_session uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.game_sessions s
    where s.id = p_session and s.ended_at is null
      and auth.uid() is not null and public.owns_campaign(s.campaign_id)
    for update;
  if not found then
    raise exception 'Session inactive ou accès refusé' using errcode = '42501';
  end if;
  -- Point de coupure public sans contenu privé. Les jets et modificateurs restent intacts.
  insert into public.session_events(session_id,actor,kind,payload)
  values (p_session,auth.uid(),'message',jsonb_build_object('clearJournal',true,'text','Journal vidé par le MJ.'));
end;
$$;
revoke all on function public.clear_session_journal(uuid) from public, anon;
grant execute on function public.clear_session_journal(uuid) to authenticated;
commit;
