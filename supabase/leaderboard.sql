-- Public scores are stored under a chosen nickname. No accounts or contact details are collected.
create table if not exists public.leaderboard_entries (
  id uuid primary key default gen_random_uuid(),
  display_name text not null check (char_length(display_name) between 1 and 16),
  normalized_name text generated always as (lower(display_name)) stored unique,
  score integer not null check (score between 0 and 200000),
  subjects smallint not null default 6,
  created_at timestamptz not null default now()
);

-- Upgrade existing installs while keeping this file safe to run again.
alter table public.leaderboard_entries
  drop constraint if exists leaderboard_entries_subjects_check;
alter table public.leaderboard_entries
  add constraint leaderboard_entries_subjects_check check (subjects between 1 and 6);

alter table public.leaderboard_entries enable row level security;
revoke all on public.leaderboard_entries from anon, authenticated;

drop function if exists public.submit_leaderboard_score(text, integer);
drop function if exists public.submit_leaderboard_score(text, integer, integer);

create function public.submit_leaderboard_score(
  p_display_name text,
  p_score integer,
  p_subjects integer
)
returns table (
  id uuid,
  display_name text,
  score integer,
  subjects smallint,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  clean_name text;
  current_entry public.leaderboard_entries%rowtype;
begin
  clean_name := left(regexp_replace(trim(coalesce(p_display_name, '')), '[[:cntrl:]]', '', 'g'), 16);
  if char_length(clean_name) < 1 or p_score is null or p_score < 0 or p_score > 200000
     or p_subjects is null or p_subjects < 1 or p_subjects > 6 then
    raise exception 'Invalid leaderboard entry';
  end if;

  select * into current_entry
    from public.leaderboard_entries
    where normalized_name = lower(clean_name)
    for update;

  if found then
    if p_score > current_entry.score or (p_score = current_entry.score and p_subjects > current_entry.subjects) then
      update public.leaderboard_entries
        set display_name = clean_name, score = p_score, subjects = p_subjects, created_at = now()
        where public.leaderboard_entries.id = current_entry.id
        returning * into current_entry;
    end if;
  else
    insert into public.leaderboard_entries (display_name, score, subjects)
      values (clean_name, p_score, p_subjects)
      returning * into current_entry;
  end if;

  return query select current_entry.id, current_entry.display_name,
    current_entry.score, current_entry.subjects, current_entry.created_at;
end;
$$;

revoke all on function public.submit_leaderboard_score(text, integer, integer) from public, anon, authenticated;
grant execute on function public.submit_leaderboard_score(text, integer, integer) to service_role;
grant select on public.leaderboard_entries to service_role;

-- Private feedback is visible only to the project owner through the Supabase dashboard.
create table if not exists public.player_feedback (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('bug', 'idea', 'other')),
  message text not null check (char_length(message) between 5 and 500),
  created_at timestamptz not null default now()
);
alter table public.player_feedback enable row level security;
revoke all on public.player_feedback from anon, authenticated;
grant insert on public.player_feedback to service_role;
