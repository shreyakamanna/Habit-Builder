create table if not exists public.revision_activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid not null references public.study_sessions (id) on delete cascade,
  study_date date not null,
  activity_type text not null check (activity_type in ('flashcards', 'quiz')),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists revision_activity_user_date_idx
  on public.revision_activity (user_id, study_date desc);

create index if not exists revision_activity_session_idx
  on public.revision_activity (session_id, created_at);

alter table public.revision_activity enable row level security;

drop policy if exists "Students can read their own revision activity" on public.revision_activity;
create policy "Students can read their own revision activity"
  on public.revision_activity for select to authenticated
  using ((select auth.uid()) = user_id);

revoke insert, update, delete on public.revision_activity from anon, authenticated;
grant select on public.revision_activity to authenticated;

create or replace function public.record_revision_activity(
  p_session_id uuid,
  p_activity_type text,
  p_details jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.study_sessions;
  v_activity public.revision_activity;
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then raise exception 'Sign in to save revision activity.'; end if;
  if p_activity_type not in ('flashcards', 'quiz') then raise exception 'Choose a valid revision activity.'; end if;
  select * into v_session from public.study_sessions s
  where s.id = p_session_id and s.user_id = v_user_id and s.status = 'completed';
  if not found then raise exception 'Revision is available for completed study sessions.'; end if;

  insert into public.revision_activity (user_id, session_id, study_date, activity_type, details)
  values (v_user_id, v_session.id, v_session.study_date, p_activity_type, coalesce(p_details, '{}'::jsonb))
  returning * into v_activity;
  return to_jsonb(v_activity);
end;
$$;

revoke execute on function public.record_revision_activity(uuid, text, jsonb) from public, anon;
grant execute on function public.record_revision_activity(uuid, text, jsonb) to authenticated;
