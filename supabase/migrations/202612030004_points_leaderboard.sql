alter table public.profiles
  add column if not exists timezone text not null default 'Asia/Kolkata';

revoke update on table public.profiles from public, anon, authenticated;
grant update (full_name, username, grade, subjects, leaderboard_visible)
  on table public.profiles to authenticated;

create or replace function public.create_student_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_timezone text := coalesce(new.raw_user_meta_data ->> 'timezone', 'Asia/Kolkata');
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = v_timezone) then
    v_timezone := 'Asia/Kolkata';
  end if;

  insert into public.profiles (id, full_name, username, grade, subjects, timezone)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), 'Student'),
    coalesce(nullif(new.raw_user_meta_data ->> 'username', ''), '@student_' || left(replace(new.id::text, '-', ''), 8)),
    coalesce(nullif(new.raw_user_meta_data ->> 'grade', '')::smallint, 9),
    coalesce(
      array(select jsonb_array_elements_text(coalesce(new.raw_user_meta_data -> 'subjects', '[]'::jsonb))),
      '{}'::text[]
    ),
    v_timezone
  );
  return new;
end;
$$;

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
  v_timezone text;
begin
  if v_user_id is null then raise exception 'Sign in to start a session.'; end if;
  if p_duration_minutes not in (15, 30, 60) then raise exception 'Choose a valid session duration.'; end if;
  if char_length(trim(p_topic)) not between 1 and 120 then raise exception 'Choose a valid topic.'; end if;
  select p.timezone into v_timezone
  from public.profiles p
  where p.id = v_user_id and p_subject = any(p.subjects);
  if not found then raise exception 'Choose a subject from your profile.'; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = v_timezone) then
    v_timezone := 'Asia/Kolkata';
  end if;

  insert into public.study_sessions (
    user_id, subject, topic, duration_seconds, timezone, study_date,
    status, started_at, last_resumed_at
  ) values (
    v_user_id, trim(p_subject), trim(p_topic), p_duration_minutes * 60,
    v_timezone, (now() at time zone v_timezone)::date, 'active', now(), now()
  ) returning * into v_session;
  return to_jsonb(v_session);
end;
$$;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.compute_study_progress(p_student_id uuid, p_timezone text)
returns table(total_study_days bigint, total_points bigint, current_streak integer)
language sql
stable
security definer
set search_path = ''
as $$
  with completed_days as (
    select distinct s.study_date
    from public.study_sessions s
    where s.user_id = p_student_id and s.status = 'completed'
  ),
  grouped_days as (
    select d.study_date,
      d.study_date - (row_number() over (order by d.study_date))::integer as streak_group
    from completed_days d
  ),
  streak_lengths as (
    select g.streak_group, count(*)::integer as days_in_streak
    from grouped_days g
    group by g.streak_group
  ),
  local_day as (
    select (now() at time zone p_timezone)::date as today
  ),
  streak_anchor as (
    select case
      when exists (select 1 from completed_days d, local_day l where d.study_date = l.today)
      then local_day.today
      else local_day.today - 1
    end as anchor_day
    from local_day
  ),
  current_run as (
    select count(*)::integer as days
    from grouped_days g
    where g.streak_group = (
      select target.streak_group
      from grouped_days target, streak_anchor a
      where target.study_date = a.anchor_day
    )
  )
  select
    (select count(*)::bigint from completed_days),
    coalesce((select sum(l.days_in_streak / 5)::bigint from streak_lengths l), 0::bigint),
    coalesce((select r.days from current_run r), 0::integer);
$$;

revoke execute on function private.compute_study_progress(uuid, text) from public, anon, authenticated;

create or replace function public.get_my_progress()
returns table(total_study_days bigint, total_points bigint, current_streak integer)
language sql
stable
security definer
set search_path = ''
as $$
  select result.total_study_days, result.total_points, result.current_streak
  from public.profiles p
  cross join lateral private.compute_study_progress(p.id, p.timezone) result
  where p.id = auth.uid();
$$;

create or replace function public.get_grade_leaderboard()
returns table(rank_number integer, username text, points bigint, current_streak integer, is_self boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with caller as (
    select p.id, p.grade
    from public.profiles p
    where p.id = auth.uid()
  ),
  candidates as (
    select p.id, p.username, p.timezone
    from public.profiles p
    join caller c on c.grade = p.grade
    where p.leaderboard_visible or p.id = (select c2.id from caller c2)
  ),
  scored as (
    select c.id, c.username, progress.total_points, progress.current_streak
    from candidates c
    cross join lateral private.compute_study_progress(c.id, c.timezone) progress
  )
  select
    row_number() over (order by s.total_points desc, s.current_streak desc, lower(s.username) asc)::integer,
    s.username,
    s.total_points,
    s.current_streak,
    s.id = auth.uid()
  from scored s
  order by s.total_points desc, s.current_streak desc, lower(s.username) asc;
$$;

revoke execute on function public.get_my_progress() from public, anon;
revoke execute on function public.get_grade_leaderboard() from public, anon;
grant execute on function public.get_my_progress() to authenticated;
grant execute on function public.get_grade_leaderboard() to authenticated;
