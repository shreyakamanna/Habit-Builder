create table if not exists public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  subject text not null check (char_length(trim(subject)) between 1 and 80),
  topic text not null check (char_length(trim(topic)) between 1 and 120),
  duration_seconds integer not null check (duration_seconds in (900, 1800, 3600)),
  elapsed_seconds integer not null default 0 check (elapsed_seconds >= 0),
  timezone text not null,
  study_date date not null,
  status text not null default 'active' check (status in ('active', 'paused', 'completed', 'abandoned')),
  started_at timestamptz not null default now(),
  last_resumed_at timestamptz default now(),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  check ((status = 'completed') = (completed_at is not null)),
  check (elapsed_seconds <= duration_seconds)
);

create index if not exists study_sessions_user_date_idx
  on public.study_sessions (user_id, study_date desc);

create unique index if not exists study_sessions_one_open_per_student
  on public.study_sessions (user_id)
  where status in ('active', 'paused');

alter table public.study_sessions enable row level security;

drop policy if exists "Students can read their own study sessions" on public.study_sessions;
create policy "Students can read their own study sessions"
  on public.study_sessions for select to authenticated
  using ((select auth.uid()) = user_id);

revoke insert, update, delete on public.study_sessions from anon, authenticated;
grant select on public.study_sessions to authenticated;

create or replace function public.start_study_session(
  p_subject text,
  p_topic text,
  p_duration_minutes integer,
  p_timezone text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.study_sessions;
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then raise exception 'Sign in to start a session.'; end if;
  if p_duration_minutes not in (15, 30, 60) then raise exception 'Choose a valid session duration.'; end if;
  if char_length(trim(p_topic)) not between 1 and 120 then raise exception 'Choose a valid topic.'; end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = v_user_id and p_subject = any(p.subjects)
  ) then raise exception 'Choose a subject from your profile.'; end if;

  insert into public.study_sessions (
    user_id, subject, topic, duration_seconds, timezone, study_date,
    status, started_at, last_resumed_at
  ) values (
    v_user_id, trim(p_subject), trim(p_topic), p_duration_minutes * 60,
    p_timezone, (now() at time zone p_timezone)::date, 'active', now(), now()
  ) returning * into v_session;
  return to_jsonb(v_session);
end;
$$;

create or replace function public.pause_study_session(p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.study_sessions;
begin
  update public.study_sessions s
  set elapsed_seconds = least(s.duration_seconds, s.elapsed_seconds + greatest(0, floor(extract(epoch from (now() - s.last_resumed_at)))::integer)),
      last_resumed_at = null,
      status = 'paused'
  where s.id = p_session_id and s.user_id = auth.uid() and s.status = 'active'
  returning * into v_session;
  if not found then raise exception 'This study session cannot be paused.'; end if;
  return to_jsonb(v_session);
end;
$$;

create or replace function public.resume_study_session(p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.study_sessions;
begin
  update public.study_sessions s
  set last_resumed_at = now(), status = 'active'
  where s.id = p_session_id and s.user_id = auth.uid() and s.status = 'paused'
  returning * into v_session;
  if not found then raise exception 'This study session cannot be resumed.'; end if;
  return to_jsonb(v_session);
end;
$$;

create or replace function public.complete_study_session(p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.study_sessions;
begin
  update public.study_sessions s
  set elapsed_seconds = s.duration_seconds,
      last_resumed_at = null,
      status = 'completed',
      completed_at = now()
  where s.id = p_session_id and s.user_id = auth.uid() and s.status = 'active'
    and s.elapsed_seconds + greatest(0, floor(extract(epoch from (now() - s.last_resumed_at)))::integer) >= s.duration_seconds;
  if not found then return null; end if;
  select * into v_session from public.study_sessions where id = p_session_id and user_id = auth.uid();
  return to_jsonb(v_session);
end;
$$;

create or replace function public.abandon_study_session(p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.study_sessions;
begin
  update public.study_sessions s
  set elapsed_seconds = case when s.status = 'active'
        then least(s.duration_seconds, s.elapsed_seconds + greatest(0, floor(extract(epoch from (now() - s.last_resumed_at)))::integer))
        else s.elapsed_seconds end,
      last_resumed_at = null,
      status = 'abandoned'
  where s.id = p_session_id and s.user_id = auth.uid() and s.status in ('active', 'paused')
  returning * into v_session;
  if not found then raise exception 'This study session has already ended.'; end if;
  return to_jsonb(v_session);
end;
$$;

revoke execute on function public.start_study_session(text, text, integer, text) from public, anon;
revoke execute on function public.pause_study_session(uuid) from public, anon;
revoke execute on function public.resume_study_session(uuid) from public, anon;
revoke execute on function public.complete_study_session(uuid) from public, anon;
revoke execute on function public.abandon_study_session(uuid) from public, anon;
grant execute on function public.start_study_session(text, text, integer, text) to authenticated;
grant execute on function public.pause_study_session(uuid) to authenticated;
grant execute on function public.resume_study_session(uuid) to authenticated;
grant execute on function public.complete_study_session(uuid) to authenticated;
grant execute on function public.abandon_study_session(uuid) to authenticated;
