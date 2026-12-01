-- Run once in the Supabase SQL editor. All tables stay private; browser clients
-- never receive or use the service-role key. Vercel API routes use service_role.

create table if not exists public.daily_players (
  day date not null default (now() at time zone 'utc')::date,
  visitor_hash text not null check (char_length(visitor_hash) = 64),
  network_hash text not null check (char_length(network_hash) = 64),
  first_seen_at timestamptz not null default now(),
  primary key (day, visitor_hash)
);
create index if not exists daily_players_day_idx on public.daily_players (day desc);
create index if not exists daily_players_network_day_idx on public.daily_players (day, network_hash);
alter table public.daily_players enable row level security;
revoke all on public.daily_players from public, anon, authenticated;
grant select, insert on public.daily_players to service_role;

create table if not exists public.admin_login_limits (
  network_hash text primary key check (char_length(network_hash) = 64),
  window_started_at timestamptz not null,
  attempt_count integer not null check (attempt_count >= 0)
);
alter table public.admin_login_limits enable row level security;
revoke all on public.admin_login_limits from public, anon, authenticated;
grant select, insert, update on public.admin_login_limits to service_role;

create table if not exists public.game_notice (
  id smallint primary key check (id = 1),
  title text not null default '' check (char_length(title) <= 90),
  message text not null default '' check (char_length(message) <= 500),
  active boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.game_notice (id, title, message, active)
values (1, '', '', false)
on conflict (id) do nothing;
alter table public.game_notice enable row level security;
revoke all on public.game_notice from public, anon, authenticated;
grant select, insert, update on public.game_notice to service_role;

create or replace function public.record_daily_player(p_visitor_hash text, p_network_hash text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  today_utc date := (now() at time zone 'utc')::date;
  network_players bigint;
begin
  if p_visitor_hash !~ '^[0-9a-f]{64}$' or p_network_hash !~ '^[0-9a-f]{64}$' then
    return false;
  end if;
  -- Serialize per anonymized network hash, cap noisy sources, and count each
  -- browser ID only once per UTC day. Raw IP addresses are never stored.
  perform pg_advisory_xact_lock(hashtext(p_network_hash));
  if exists (select 1 from public.daily_players where day = today_utc and visitor_hash = p_visitor_hash) then
    return true;
  end if;
  select count(*) into network_players from public.daily_players
    where day = today_utc and network_hash = p_network_hash;
  if network_players >= 30 then return false; end if;
  insert into public.daily_players (day, visitor_hash, network_hash)
    values (today_utc, p_visitor_hash, p_network_hash)
    on conflict (day, visitor_hash) do nothing;
  return true;
end;
$$;
revoke all on function public.record_daily_player(text, text) from public, anon, authenticated;
grant execute on function public.record_daily_player(text, text) to service_role;

create or replace function public.consume_admin_login_attempt(p_network_hash text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  attempts integer;
begin
  if p_network_hash !~ '^[0-9a-f]{64}$' then return false; end if;
  if pg_try_advisory_xact_lock(88412001) then
    delete from public.admin_login_limits where window_started_at < now() - interval '1 day';
  end if;
  insert into public.admin_login_limits as current_limit (network_hash, window_started_at, attempt_count)
    values (p_network_hash, now(), 1)
  on conflict (network_hash) do update set
    window_started_at = case
      when current_limit.window_started_at <= now() - interval '15 minutes' then now()
      else current_limit.window_started_at
    end,
    attempt_count = case
      when current_limit.window_started_at <= now() - interval '15 minutes' then 1
      else current_limit.attempt_count + 1
    end
  returning current_limit.attempt_count into attempts;
  return attempts <= 5;
end;
$$;
revoke all on function public.consume_admin_login_attempt(text) from public, anon, authenticated;
grant execute on function public.consume_admin_login_attempt(text) to service_role;

create or replace function public.admin_dashboard_summary()
returns jsonb
language sql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select jsonb_build_object(
    'dailyPlayers', coalesce((
      select jsonb_agg(jsonb_build_object('day', daily.day, 'players', daily.players) order by daily.day desc)
      from (
        select day, count(*)::integer as players
        from public.daily_players
        where day >= (now() at time zone 'utc')::date - 29
        group by day
      ) daily
    ), '[]'::jsonb),
    'leaderboardEntries', (select count(*)::integer from public.leaderboard_entries),
    'feedbackMessages', (select count(*)::integer from public.player_feedback)
  );
$$;
revoke all on function public.admin_dashboard_summary() from public, anon, authenticated;
grant execute on function public.admin_dashboard_summary() to service_role;
